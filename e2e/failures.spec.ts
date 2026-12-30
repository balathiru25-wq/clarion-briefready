// What the freelancer sees when a reading fails or is stopped. The text stays, the reason is right, and one press tries again.
import type { Page } from "@playwright/test";
import { analysed, callsFor, done, expect, reply, REQUEST, saved, section, submit, tag, test } from "./helpers";

const unread = (page: Page) => page.locator("main").getByRole("status").filter({ hasText: "has not been read yet" });
const recover = async (page: Page) => {
  await section(page, "Review");
  await expect(unread(page)).toBeVisible();
  await unread(page).getByRole("button").click();
  await expect(page.getByRole("button", { name: "Check for misunderstandings" })).toBeVisible({ timeout: 20_000 });
};

for (const [name, answer, message] of [
  ["408", { status: 408, body: "<html>" }, "took too long"],
  ["429", { status: 429, body: "Too many" }, "Wait a minute"],
  ["502 page", { status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }, "did not answer"],
  ["504 page", { status: 504, contentType: "text/html", body: "<html>FUNCTION_INVOCATION_TIMEOUT</html>" }, "took too long"],
  ["cut off JSON", { status: 200, contentType: "application/json", body: '{"output":{"found":[' }, "could not be read"],
] as const) {
  test(`${name}: says what happened, and the Preview screen can try again`, async ({ page }) => {
    let asked = 0;
    await page.route("**/api/extract", (route) => (asked++ ? route.fallback() : route.fulfill(answer)));
    await submit(page);
    await expect(page.locator("[aria-live=polite]").getByText(message).first()).toBeVisible();
    expect(asked).toBe(1);
    await recover(page);
    expect(asked).toBe(2);
  });
}

test("offline: keeps the text and works once the connection is back", async ({ page, context }) => {
  await page.goto("/workspace");
  await page.getByLabel("What your client wrote").fill(REQUEST);
  await page.route("**/api/extract", (route) => route.abort("internetdisconnected"), { times: 1 });
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.waitForURL(/overview/);
  await expect(page.getByText("could not be reached").first()).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("You are offline.").first()).toBeVisible();
  await section(page, "Review");
  await unread(page).getByRole("button").click();
  await expect(unread(page)).toContainText("offline");
  await context.setOffline(false);
  await recover(page);
});

test("Stop, then reload: shows it is unread and nothing runs by itself", async ({ page }) => {
  const mark = tag();
  await submit(page, `${REQUEST} SLOWREAD ${mark}`);
  await page.getByRole("button", { name: "Stop" }).first().click();
  await expect(page.getByRole("button", { name: "Analyse now" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Analyse now" })).toBeVisible();
  expect((await saved(page))[0]).toMatchObject({ pending: "request", revision: 0 });
  await section(page, "Review");
  await unread(page).getByRole("button", { name: "Read the request" }).dblclick();
  await expect(page.getByRole("button", { name: "Check for misunderstandings" })).toBeVisible({ timeout: 20_000 });
  expect((await callsFor(mark)).filter((c) => c.task === "turn").length).toBeLessThanOrEqual(2); // the stopped one and one more
});

test("reload in the middle: the request is kept and can be read again", async ({ page }) => {
  await submit(page, `${REQUEST} SLOWREAD ${tag()}`);
  await expect(page.getByText("Reading the request").first()).toBeVisible();
  await page.reload();
  await recover(page);
});

test("a main model that never answers is replaced by the backup within the time limit", async ({ page }) => {
  test.setTimeout(75_000);
  const mark = tag();
  const began = Date.now();
  await submit(page, `${REQUEST} HANGMAIN ${mark}`);
  await expect(page.getByRole("link", { name: "Open the requirements" })).toBeVisible({ timeout: 50_000 });
  expect(Date.now() - began).toBeLessThan(45_000);
  expect((await callsFor(mark)).filter((c) => c.task === "turn").map((c) => c.model)).toEqual(["main", "backup"]);
});

test("a busy service is named as such", async ({ page }) => {
  await submit(page, `${REQUEST} BUSYALL ${tag()}`);
  await expect(page.getByText("Gemini is busy").first()).toBeVisible({ timeout: 20_000 });
});

test("a failed reply keeps earlier results and is recorded once", async ({ page }) => {
  await analysed(page);
  const before = (await saved(page))[0] as unknown as { facts: unknown[] };
  let asked = 0;
  await page.route("**/api/reply", (route) => (asked++ ? route.fallback() : route.fulfill({ status: 504, body: "<html>" })));
  await reply(page);
  await expect(page.getByText("took too long").first()).toBeVisible();
  let now = (await saved(page))[0] as unknown as { facts: unknown[]; messages: { kind: string }[] };
  expect(now.facts).toEqual(before.facts);
  await page.locator("main").getByRole("status").getByRole("button", { name: "Try again" }).dblclick();
  await section(page, "Overview");
  await expect(page.getByRole("region", { name: "Waiting for your approval" })).toBeVisible();
  now = (await saved(page))[0] as unknown as typeof now;
  expect(now.messages.filter((m) => m.kind === "reply")).toHaveLength(1);
  expect(asked).toBe(2);
  await done(page);
});
