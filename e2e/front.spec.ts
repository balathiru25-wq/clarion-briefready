// The public pages: the front page, the way in as a guest, and the example project.
import type { Page } from "@playwright/test";
import { analysed, box, expect, saved, test } from "./helpers";

/** Every request a page makes to our own server's AI routes. */
const aiRequests = (page: Page) => {
  const all: string[] = [];
  page.on("request", (r) => { if (/\/api\//.test(r.url())) all.push(new URL(r.url()).pathname); });
  return all;
};

test("front page: says what it is, offers the login first, lets a guest in, and asks no AI", async ({ page }) => {
  const asked = aiRequests(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("“That’s not what I meant.”");
  await expect(page.getByText("Great work starts with clarity.")).toBeVisible();
  const hero = page.locator("#top");
  await expect(hero.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/sign-in");
  await expect(hero.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/sign-up");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [name, href] of [["How it works", "#how-it-works"], ["Not That!", "#not-that"], ["Intelligence", "#intelligence"], ["Demo", "/demo"], ["Log in", "/sign-in"]]) await expect(nav.getByRole("link", { name })).toHaveAttribute("href", href);
  await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/sign-in");
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await page.getByRole("link", { name: "Try as Guest" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(box(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Profile and settings" })).toHaveText("Guest");
  await expect(page.getByText("Your projects are saved in this browser.").first()).toBeVisible();
});

test("front page: someone with work is offered the way back, and is not sent away", async ({ page }) => {
  await analysed(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("not what I meant");
  await page.locator("main").getByRole("link", { name: "Continue working" }).first().click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("link", { name: /North Star/ }).first()).toBeVisible();
});

test("front page: keyboard and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the page" })).toBeFocused();
  // Every piece of the long scenes is in its place, and the drawing stands still.
  for (const text of ["A website for my bakery", "How customers pay"]) expect(await page.getByText(text, { exact: true }).evaluate((e) => getComputedStyle(e).transform)).toBe("none");
  await expect(page.locator("canvas").first()).not.toHaveAttribute("data-running", "true");
});

test("front page: the visitor guesses, takes a request apart and corrects a sample, with no AI", async ({ page }) => {
  const asked = aiRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Black, gold/ }).click();
  await expect(page.getByRole("heading", { name: "Neither was wrong. The request was ambiguous." })).toBeVisible();
  await expect(page.getByText("Warm, like our shop.")).toBeVisible();
  const lab = page.locator("#laboratory");
  await lab.getByRole("button", { name: "affordable" }).first().focus();
  await page.keyboard.press("Enter");
  await expect(lab.locator("[aria-live] p").nth(0)).toHaveText("affordable");
  await expect(lab.locator("[aria-live]")).toContainText("The question to send");
  await lab.getByRole("button", { name: "No online payments" }).click();
  await expect(lab.locator("[aria-live]")).toContainText("I don't want online payments");
  await expect(lab.getByText("The source check dropped it")).toBeVisible();
  const story = page.locator("#not-that");
  await story.getByRole("button", { name: "That’s not what I meant" }).click();
  await story.getByRole("button", { name: "No online payments", exact: true }).click();
  await expect(story.getByRole("heading", { name: "Now you are the freelancer" })).toBeFocused();
  await expect(story.getByText("Pay now").first()).toBeVisible(); // an answer alone changes nothing
  await story.getByRole("button", { name: "Approve" }).click();
  await expect(story.getByText("Pay now")).toHaveCount(0);
  await expect(story.getByText("Not included")).toBeVisible();
  expect(asked).toEqual([]);
  expect(await saved(page)).toEqual([]);
});

test("front page: the dock follows the page and its icons answer the pointer", async ({ page }) => {
  await page.goto("/");
  const dock = page.getByRole("navigation", { name: "Main" });
  await expect(dock.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "location");
  const icon = dock.getByRole("link", { name: "Demo" }).locator("svg");
  const small = (await icon.boundingBox())!.width;
  await dock.getByRole("link", { name: "Demo" }).hover();
  await expect.poll(async () => (await icon.boundingBox())!.width).toBeGreaterThan(small * 1.3);
  await dock.getByRole("link", { name: "Intelligence" }).click();
  await expect(dock.getByRole("link", { name: "Intelligence" })).toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("heading", { name: "Six steps between a guess and a brief" })).toBeInViewport();
  // The drawing rests once nobody can see it.
  await expect(page.locator("canvas").first()).not.toHaveAttribute("data-running", "true");
});

test("way in: the stack opens by keyboard, and stays open", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByLabel("Email")).toBeHidden();
  await page.getByRole("button", { name: "Log in", exact: true }).press("Enter");
  await page.getByLabel("Email").fill("someone@example.com");
  const at = () => page.getByLabel("Email").boundingBox();
  await page.waitForTimeout(900);
  const before = await at();
  await page.mouse.move(40, 40);
  await page.mouse.move(900, 500);
  expect(await at()).toEqual(before); // the form never follows the pointer
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByLabel("Full name")).toBeVisible();
});

test("way in: reduced motion and the direct way skip the stack", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByRole("button", { name: "Go straight to the form" }).click();
  await expect(page.getByLabel("Full name")).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sign-in");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Log in to Brief Ready" })).toHaveCount(0);
});

for (const path of ["/sign-in", "/sign-up"]) {
  test(`${path}: a guest can go on without an account`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("link", { name: "Continue as Guest" }).or(page.getByRole("button", { name: "Continue as Guest" })).click();
    await expect(page).toHaveURL(/\/workspace$/);
    await expect(box(page)).toBeVisible();
  });
}

const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Example" }).getByRole("link", { name }).click();

test("example: explore in any order, with no AI and no trace in the browser", async ({ page }) => {
  await analysed(page);
  const before = JSON.stringify(await saved(page));
  const keys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k !== "briefready.ui.v1").sort());
  const had = await keys();
  const asked = aiRequests(page);
  await page.goto("/demo");
  const main = page.locator("main");
  await expect(page.getByText("Example data")).toBeVisible();
  for (const text of ["Bakery website", "Customers can order custom cakes", "Payment method", "Delivery expectations"]) await expect(main.getByText(text, { exact: true }).first()).toBeVisible();
  // Evidence: a point marks the words it rests on.
  await main.getByRole("button", { name: /modern/ }).first().click();
  await expect(main.locator("mark").first()).toHaveText("modern");
  // The brief first, then the questions: no order is forced.
  await tab(page, "Brief");
  await expect(main.getByRole("heading", { name: "Deliverables" })).toBeVisible();
  await page.getByRole("textbox", { name: "Overview" }).fill("My own words about the bakery.");
  await tab(page, "Clarify");
  await main.getByLabel("Message, change anything you like").fill("Hello! One question first.");
  await main.getByRole("button", { name: "Copy message" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Hello! One question first.");
  await main.getByRole("button", { name: "Simulate this reply" }).click();
  const queue = page.getByRole("region", { name: "Waiting for your approval" });
  await expect(queue.getByRole("heading", { name: "No online payments" })).toBeVisible();
  while (await queue.count()) {
    const left = await queue.getByRole("listitem").count();
    await queue.getByRole("button", { name: /^(Approve|Accept the change|Accept into scope)$/ }).first().click();
    await expect.poll(async () => (await queue.count()) ? queue.getByRole("listitem").count() : 0).toBeLessThan(left);
  }
  await expect(page.getByRole("heading", { name: "What the reply changed" })).toBeVisible();
  await tab(page, "Brief");
  await expect(main).toContainText("Not included, at the client's request");
  await expect(main).toContainText("Only WhatsApp orders for now");
  await expect(page.getByRole("textbox", { name: "Overview" })).toHaveValue("My own words about the bakery."); // what the visitor wrote stays
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).click()]);
  expect((await (await file.createReadStream()).toArray()).join("")).toContain("No online payments");
  await page.getByRole("button", { name: /Reset/ }).click();
  await expect(main.getByText("Payment method", { exact: true })).toBeVisible();
  expect(asked).toEqual([]);
  // The real project is as it was, and the example left nothing behind.
  await page.getByRole("link", { name: /Exit/ }).click();
  await expect(page).toHaveURL(/3100\/$/);
  expect(JSON.stringify(await saved(page))).toBe(before);
  expect(await keys()).toEqual(had);
});

test("example: correcting the checkout nobody asked for changes the requirements", async ({ page }) => {
  await page.goto("/demo#preview");
  const main = page.locator("main");
  await expect(main.getByText("Pay now").first()).toBeVisible();
  await main.getByRole("button", { name: /^Customers pay online at checkout/ }).first().click();
  await page.getByRole("button", { name: "Not that!", exact: true }).click();
  await page.getByRole("button", { name: "No online payments", exact: true }).click();
  await page.getByRole("region", { name: "Waiting for your approval" }).getByRole("button", { name: "Approve", exact: true }).click();
  await expect(main.getByText("Online checkout excluded. WhatsApp ordering retained.")).toBeVisible();
  await expect(main.getByText("Pay now")).toHaveCount(0);
  await tab(page, "Brief");
  await expect(main).toContainText("No online payments");
  await page.getByRole("link", { name: "Try with your own request" }).first().click();
  await expect(box(page)).toBeVisible();
  expect(await saved(page)).toEqual([]);
});
