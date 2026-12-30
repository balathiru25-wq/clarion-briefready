// The public pages: the front page, the way in as a guest, and the example project.
import type { Page } from "@playwright/test";
import { analysed, box, expect, saved, test } from "./helpers";

/** Every request a page makes to our own server's AI routes. */
const aiRequests = (page: Page) => {
  const all: string[] = [];
  page.on("request", (r) => { if (/\/api\//.test(r.url())) all.push(new URL(r.url()).pathname); });
  return all;
};

test("front page: says what it is, needs no account, and asks no AI", async ({ page }) => {
  const asked = aiRequests(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("“That’s not what I meant.”");
  await expect(page.getByText("Every freelancer hates hearing it. BriefReady helps you catch misunderstandings before you build.")).toBeVisible();
  await expect(page.getByText("No account required.")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [name, href] of [["How it works", "#how-it-works"], ["Sign in", "/sign-in"], ["Get started", "/sign-up"]]) await expect(nav.getByRole("link", { name })).toHaveAttribute("href", href);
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
  await page.locator("main").getByRole("link", { name: "Continue working" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("link", { name: /North Star/ }).first()).toBeVisible();
});

test("front page: keyboard and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the page" })).toBeFocused();
  const time = await page.locator(".swept").evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
  expect(time).toBeLessThan(0.05);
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
