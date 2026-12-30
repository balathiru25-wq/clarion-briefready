// Attack text goes in where a client's words go in, and must come out as plain text everywhere.
import { analysed, box, expect, section, test } from "./helpers";

const ATTACK = `We need <img src=x onerror=hacked=1> and <script>hacked=1</script> and <a href="javascript:hacked=1">a link</a> for our shop`;

test("code in a client's message is shown as text and never runs", async ({ page }) => {
  await analysed(page, ATTACK);
  const clean = async (where: string) => {
    expect(await page.evaluate(() => ({ ran: "hacked" in window, made: document.querySelectorAll('img[src="x"], a[href^="javascript"]').length })), where).toEqual({ ran: false, made: 0 });
  };
  await clean("overview");
  for (const name of ["Request", "Understanding", "Questions", "Review", "Brief"] as const) {
    await section(page, name);
    await expect(page.locator("main")).toBeVisible();
    await clean(name);
  }
  await section(page, "Request");
  await expect(page.locator("main")).toContainText("<img src=x onerror=hacked=1>");
  for (const path of ["/projects", "/activity"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await clean(path);
  }
});

test("another website cannot spend a visitor's requests, and addresses cannot redirect away", async ({ page }) => {
  const reply = await page.request.post("/api/extract", { headers: { "sec-fetch-site": "cross-site" }, data: {} });
  expect(reply.status()).toBe(403);
  for (const path of ["/sign-in?next=https://evil.example", "/sign-in?returnTo=//evil.example", "http://localhost:3100//evil.example/%2e%2e"]) {
    const res = await page.request.get(path, { maxRedirects: 0 });
    expect(new URL(res.headers().location ?? "/", "http://localhost:3100").host, path).toBe("localhost:3100");
  }
  await page.goto("/workspace");
  await expect(box(page)).toBeVisible();
});
