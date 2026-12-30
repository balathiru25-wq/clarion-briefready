// What a first-time visitor meets when signing up goes wrong. Accounts live in the Firebase emulator, and failures are made on this computer.
import type { Page } from "@playwright/test";
import { done, expect, box, tag, test } from "./helpers";

const AUTH = "http://127.0.0.1:9099";
const PASSWORD = "test-only-password";
const mail = () => `${tag().toLowerCase()}@example.test`;
const problem = (page: Page) => page.locator("main").getByRole("alert").filter({ hasText: /\w/ });
const guest = (page: Page) => page.getByRole("link", { name: "Continue as Guest" });
const refuse = (page: Page, call: string, message: string, status = 400) => page.route(`**/accounts:${call}**`, (r) => r.fulfill({ status, json: { error: { code: status, message } } }));

async function signUp(page: Page, email: string) {
  await page.goto("/sign-up#form");
  await page.getByLabel("Full name").fill("First Visitor");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}
async function signIn(page: Page, email: string) {
  await page.goto("/sign-in#form");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
const emulator = (path: string, body: object) => fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer owner" }, body: JSON.stringify(body) }).then((r) => r.json());

test("a late confirmation email does not stop anyone: they work as a guest, and the work moves in later", async ({ page }) => {
  test.setTimeout(90_000);
  const email = mail();
  await signUp(page, email);
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await guest(page).click();
  await page.waitForURL(/workspace/);
  await box(page).fill("A cake for 40 people.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.waitForURL(/\/projects\/.+\/overview/);
  await done(page);
  const project = new URL(page.url()).pathname;
  const { users } = await emulator("projects/demo-briefready/accounts:lookup", { email: [email] });
  await emulator("accounts:update", { localId: users[0].localId, emailVerified: true, targetProjectId: "demo-briefready" });
  await page.goto("/sign-in#form");
  const confirm = page.getByRole("button", { name: "I have confirmed it" });
  const skip = page.getByRole("button", { name: "Skip" });
  await expect(confirm.or(skip)).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();
  await skip.click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign"));
  await page.goto(project);
  await done(page);
  await expect(page.getByLabel("Saved to your account")).toBeVisible({ timeout: 15_000 });
});

test("an email that could not be sent is never called sent", async ({ page }) => {
  await refuse(page, "sendOobCode", "INTERNAL", 500);
  await signUp(page, mail());
  await expect(page.locator("main")).toContainText("The email could not be sent.");
  await expect(page.locator("main")).not.toContainText("Open the link sent to");
  await expect(guest(page)).toBeVisible();
  await page.getByRole("button", { name: "Send the link again" }).click();
  await expect(problem(page)).toBeVisible();
  await expect(page.locator("main")).not.toContainText("A new link was sent");
});

test("Firebase that never answers: the page gives up, says so and offers the guest way", async ({ page }) => {
  await page.route("**/identitytoolkit.googleapis.com/**", () => undefined);
  await signIn(page, mail());
  await expect(page.getByRole("button", { name: "Signing in" })).toBeDisabled();
  await expect(problem(page)).toContainText("This took too long", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await expect(guest(page)).toBeVisible();
});

test("too many tries are explained when signing in and when resetting a password", async ({ page }) => {
  await refuse(page, "signInWithPassword", "TOO_MANY_ATTEMPTS_TRY_LATER");
  await signIn(page, mail());
  await expect(problem(page)).toContainText("Too many attempts");
  await expect(guest(page)).toBeVisible();
  await refuse(page, "sendOobCode", "TOO_MANY_ATTEMPTS_TRY_LATER");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(mail());
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(problem(page)).toContainText("No email was sent");
  await expect(page.getByRole("heading", { name: "Check your email" })).toHaveCount(0);
});

test("a sign-in that is no longer valid ends quietly in the guest view", async ({ page }) => {
  const email = mail();
  const { localId } = await emulator("projects/demo-briefready/accounts", { email, password: PASSWORD, emailVerified: true });
  await signIn(page, email);
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForURL(/workspace/);
  await emulator("projects/demo-briefready/accounts:delete", { localId });
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile and settings" }).filter({ hasText: "Guest" })).toBeVisible({ timeout: 15_000 });
  await expect(box(page)).toBeVisible();
  await page.goto("/sign-in#form");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});
