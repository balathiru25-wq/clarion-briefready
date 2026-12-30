// Accounts and client links, in the Firebase emulators. No real account, mailbox or client is used.
import type { BrowserContext, Page } from "@playwright/test";
import { analysed, expect, section, tag, test } from "./helpers";

const AUTH = "http://127.0.0.1:9099";
const PASSWORD = "test-only-password";
type Code = { email: string; requestType: string; oobLink: string };
const newest = async (email: string, type: string) => ((await (await fetch(`${AUTH}/emulator/v1/projects/demo-briefready/oobCodes`)).json()) as { oobCodes: Code[] }).oobCodes.filter((c) => c.email === email && c.requestType === type).at(-1)!.oobLink;

async function join(page: Page, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await expect.poll(() => newest(email, "VERIFY_EMAIL").catch(() => "")).not.toBe("");
  await fetch(await newest(email, "VERIFY_EMAIL"));
  // The page also checks by itself when the window comes back, so the button may already be gone.
  await expect(async () => {
    const confirm = page.getByRole("button", { name: "I have confirmed it" });
    if (await confirm.isVisible()) await confirm.click({ timeout: 1_000 });
    await expect(page.getByRole("button", { name: "Skip" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign"));
}
async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
const mail = () => `${tag().toLowerCase()}@example.test`;
const synced = (page: Page) => expect(page.getByLabel("Saved to your account")).toBeVisible({ timeout: 15_000 });
const signOut = async (page: Page) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
};

test("guest work moves into the account, survives signing out, and stays out of other accounts", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const email = mail();
  await analysed(page);
  await join(page, email);
  await synced(page);
  await page.goto("/projects");
  await expect(page.locator("main").getByRole("link", { name: /North Star/ }).first()).toBeVisible();
  await signOut(page);
  await page.goto("/projects");
  await expect(page.locator("main").getByRole("link", { name: /North Star/ })).toHaveCount(0);
  await signIn(page, email, "wrong-password");
  await expect(page.locator("main").getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
  // Another device sees the project. Another account does not.
  const device = await (await browser.newContext()).newPage();
  await signIn(device, email);
  await device.waitForURL((u) => !u.pathname.startsWith("/sign"));
  await device.goto("/projects");
  await expect(device.locator("main").getByRole("link", { name: /North Star/ }).first()).toBeVisible({ timeout: 15_000 });
  const project = await device.locator("main").getByRole("link", { name: /North Star/ }).first().getAttribute("href");
  const other = await (await browser.newContext()).newPage();
  await join(other, mail());
  await other.goto(project!);
  await expect(other.getByText("This project is not here")).toBeVisible({ timeout: 15_000 });
  await device.context().close();
  await other.context().close();
});

test("password reset", async ({ page }) => {
  const email = mail();
  await join(page, email);
  await signOut(page);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await fetch(`${await newest(email, "PASSWORD_RESET")}&newPassword=another-test-password`);
  await signIn(page, email, "another-test-password");
  await page.waitForURL((u) => !u.pathname.startsWith("/sign"));
});

test("Google sign-in, with the emulator's own account window", async ({ page }) => {
  await page.goto("/sign-in");
  await page.waitForTimeout(1500); // the window's code is fetched ahead
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: "Continue with Google" }).click()]);
  await popup.waitForLoadState("load");
  await expect(async () => {
    await popup.getByRole("button", { name: /Add new account/ }).click({ timeout: 1_000 });
    await expect(popup.locator("#email-input")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await popup.locator("#email-input").fill(mail());
  await popup.locator("#display-name-input").fill("Test Person");
  await popup.getByRole("button", { name: /Sign in with Google/ }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign"));
});

test("a real client link: a signed-out phone answers, the freelancer imports once and approves", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await analysed(page);
  await join(page, mail());
  await synced(page);
  await page.goto("/projects");
  await page.locator("main").getByRole("link", { name: /North Star/ }).first().click();
  await section(page, "Preview");
  await page.getByRole("button", { name: "Make the wrong version" }).click();
  await expect(page.getByRole("heading", { name: "Send it to your client" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Copy link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/client#.{50,}/);

  const phone: BrowserContext = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
  const client = await phone.newPage();
  await client.goto(link);
  await client.getByRole("button", { name: /^(Start|Show me)$/ }).click();
  await expect(client.locator("body")).not.toContainText(/luxury|not from the client|North Star Badminton in Chennai/i);
  expect(await client.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // One point is corrected. The rest is left alone, which must not count as a yes.
  await client.getByRole("button", { name: /^completion date\./ }).first().click();
  await client.getByRole("button", { name: "Not that!", exact: true }).click();
  await client.getByRole("button", { name: "The first way" }).first().click();
  await expect(async () => {
    const close = client.getByRole("dialog").getByRole("button", { name: "Close" });
    if (await close.isVisible()) await close.click({ timeout: 1_000 });
    const next = client.getByRole("button", { name: "Review answers", exact: true }).last();
    if (await next.isVisible()) await next.click({ timeout: 1_000 });
    await expect(client.getByRole("button", { name: "Copy my answers" })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await client.getByRole("button", { name: "Copy my answers" }).click();
  const answers = await client.evaluate(() => navigator.clipboard.readText());
  expect(answers).toContain("I want: The first way");
  await phone.close();

  await section(page, "Clarifications");
  await page.getByLabel("Add the client's reply").fill(answers);
  await page.getByRole("button", { name: "Update project" }).click();
  await section(page, "Overview");
  const queue = page.getByRole("region", { name: "Waiting for your approval" });
  await expect(queue).toBeVisible({ timeout: 20_000 });
  await queue.getByRole("button", { name: "Approve", exact: true }).first().click();
  await section(page, "Brief");
  await expect(page.locator("main")).toContainText("The first way");
  await section(page, "Clarifications");
  await page.getByLabel("Add the client's reply").fill(answers);
  await page.getByRole("button", { name: "Update project" }).click();
  await expect(page.getByText(/already (?:recorded|been added|added)/)).toBeVisible();
});
