// Accounts and client links, in the Firebase emulators. No real account, mailbox or client is used.
import type { BrowserContext, Page } from "@playwright/test";
import { analysed, expect, section, tag, test } from "./helpers";

const AUTH = "http://127.0.0.1:9099";
const PASSWORD = "test-only-password";
type Code = { email: string; requestType: string; oobLink: string };
const newest = async (email: string, type: string) => ((await (await fetch(`${AUTH}/emulator/v1/projects/demo-briefready/oobCodes`)).json()) as { oobCodes: Code[] }).oobCodes.filter((c) => c.email === email && c.requestType === type).at(-1)!.oobLink;

async function join(page: Page, email: string) {
  await page.goto("/sign-up#form");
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
  await page.goto("/sign-in#form");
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

test("the confirmation email can be sent again and again, and a refusal by Firebase is waited out", async ({ page }) => {
  await page.clock.install();
  const email = mail();
  const sent = async () => ((await (await fetch(`${AUTH}/emulator/v1/projects/demo-briefready/oobCodes`)).json()) as { oobCodes: Code[] }).oobCodes.filter((c) => c.email === email).length;
  await page.goto("/sign-up#form");
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  const again = page.getByRole("button", { name: /Send the link again/ });
  for (let emails = 1; emails <= 4; emails++) {
    await expect.poll(sent).toBe(emails);
    await expect(again).toBeDisabled();
    await expect(again).toHaveText(/in [01]:\d\d/);
    if (emails === 2) {
      await page.reload(); // a reload does not forget the wait
      await expect(again).toBeDisabled();
    }
    await page.clock.fastForward(61_000);
    await expect(again).toBeEnabled();
    if (emails < 4) await again.click();
  }
  await page.route("**/accounts:sendOobCode**", (r) => r.fulfill({ status: 400, json: { error: { code: 400, message: "TOO_MANY_ATTEMPTS_TRY_LATER" } } }));
  await again.click();
  await expect(page.locator("main").getByRole("alert").filter({ hasText: /\w/ })).toContainText("No new email was sent");
  await expect(again).toBeDisabled();
  await page.unroute("**/accounts:sendOobCode**");
  await page.clock.fastForward(5 * 60_000 + 1_000);
  await again.click();
  await expect(page.getByText("A new link was sent.")).toBeVisible();
  await expect.poll(sent).toBe(5);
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
  await page.goto("/sign-in#form");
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
  await section(page, "Review");
  await page.getByRole("button", { name: "Check for misunderstandings" }).click();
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

  await section(page, "Questions");
  await page.getByLabel("Add the client's reply").fill(answers);
  await page.getByRole("button", { name: "Update project" }).click();
  await section(page, "Overview");
  const queue = page.getByRole("region", { name: "Waiting for your approval" });
  await expect(queue).toBeVisible({ timeout: 20_000 });
  await queue.getByRole("button", { name: "Approve", exact: true }).first().click();
  await section(page, "Brief");
  await expect(page.locator("main")).toContainText("The first way");
  await section(page, "Questions");
  await page.getByLabel("Add the client's reply").fill(answers);
  await page.getByRole("button", { name: "Update project" }).click();
  await expect(page.getByText(/already (?:recorded|been added|added)/)).toBeVisible();
});

test("sign-in stays after a refresh, in a second tab and with Back, and ends in every tab", async ({ page, context }) => {
  test.setTimeout(90_000);
  const email = mail();
  await join(page, email);
  await page.goto("/workspace");
  await expect(page.getByRole("button", { name: "Profile and settings" })).not.toHaveText("Guest", { timeout: 15_000 });
  await page.reload();
  await expect(page.getByRole("button", { name: "Profile and settings" })).not.toHaveText("Guest", { timeout: 15_000 });
  // A signed-in person has no use for the sign-in page, and Back does not loop.
  await page.goto("/sign-in#form");
  await expect(page).toHaveURL(/\/workspace$/, { timeout: 15_000 });
  await page.goto("/");
  await page.locator("main").getByRole("link", { name: "Open workspace" }).first().click();
  await expect(page).toHaveURL(/\/workspace$/);
  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  const second = await context.newPage();
  await second.goto("/settings");
  await expect(second.getByRole("button", { name: "Sign out" })).toBeVisible({ timeout: 15_000 });
  await signOut(page);
  await expect(second.getByRole("button", { name: "Sign out" })).toHaveCount(0, { timeout: 15_000 });
});

test("the next person on the same browser sees nothing of the one before", async ({ page }) => {
  test.setTimeout(120_000);
  const first = mail();
  await analysed(page);
  await join(page, first);
  await synced(page);
  await signOut(page);
  await join(page, mail());
  await page.goto("/projects");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /North Star/ })).toHaveCount(0);
  await signOut(page);
  // Signing in again brings the work back once, not twice.
  await signIn(page, first);
  await page.waitForURL((u) => !u.pathname.startsWith("/sign"));
  await synced(page);
  await page.goto("/projects");
  await expect(page.locator("main").getByRole("link", { name: /North Star/ }).first()).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.locator("main").getByRole("button", { name: /^Options for/ })).toHaveCount(1);
});

test("mistakes in the form are explained, and a double press creates one account", async ({ page }) => {
  test.setTimeout(90_000);
  const email = mail();
  await page.goto("/sign-up#form");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/sign-up/);
  let created = 0;
  page.on("request", (r) => { if (r.url().includes("accounts:signUp")) created++; });
  await page.getByLabel("Full name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).dblclick();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  expect(created).toBe(1);
  await page.evaluate(() => new Promise((ok) => { const all = indexedDB.deleteDatabase("firebaseLocalStorageDb"); all.onsuccess = all.onerror = all.onblocked = ok; }));
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  const again = await (await page.context().browser()!.newContext()).newPage();
  await again.goto("/sign-up#form");
  await again.getByLabel("Full name").fill("Test Person");
  await again.getByLabel("Email").fill(email);
  await again.getByLabel("Password").fill(PASSWORD);
  await again.getByRole("button", { name: "Create account" }).click();
  await expect(again.locator("main").getByRole("alert").filter({ hasText: /\w/ })).toContainText(/already/i);
  // No connection to the sign-in service: a plain message, and the form is usable again.
  await again.goto("/sign-in#form");
  await again.route("**/identitytoolkit.googleapis.com/**", (r) => r.abort());
  await again.getByLabel("Email").fill(email);
  await again.getByLabel("Password").fill(PASSWORD);
  await again.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(again.locator("main").getByRole("alert").filter({ hasText: /\w/ })).toContainText(/connection|reach|network/i, { timeout: 20_000 });
  await expect(again.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await again.context().close();
});

test("Google: a closed window and a blocked window leave a usable page", async ({ page }) => {
  await page.goto("/sign-in#form");
  await page.waitForTimeout(1500);
  const google = page.getByRole("button", { name: "Continue with Google" });
  const [popup] = await Promise.all([page.waitForEvent("popup"), google.click()]);
  await popup.close();
  await expect(google).toBeEnabled({ timeout: 20_000 });
  await page.evaluate(() => { window.open = () => null; });
  await google.click();
  await expect(page.locator("main").getByRole("alert").filter({ hasText: /\w/ })).toContainText(/pop-?up|window/i);
  await expect(google).toBeEnabled();
});
