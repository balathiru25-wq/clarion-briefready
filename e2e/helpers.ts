import { randomBytes } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";

export const REQUEST = "We need a single mobile-friendly page for North Star Badminton in Chennai. Show coaching hours and a WhatsApp enquiry button. No online booking or payments. Maybe add a gallery later. We have no fixed budget yet.";
export const REPLY = "Launch by 15 March 2027. We will provide all photos and text. Leave the gallery out of this version.";
/** Marks one test's words, so the calls it caused can be counted. */
export const tag = () => `T${randomBytes(4).toString("hex").toUpperCase()}`;
export const callsFor = async (mark: string): Promise<{ task: string; model: string }[]> => (await (await fetch("http://127.0.0.1:3199/")).json() as { tag: string; task: string; model: string }[]).filter((c) => c.tag === mark);

/** Every test is a visitor of its own to the request limits, and fails when the page reports a problem of its own. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ context }, use) => {
    const address = [10, ...randomBytes(3)].join(".");
    await context.route("**/api/**", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": address } }));
    // The development badge covers controls that a visitor of the built app can press.
    await context.addInitScript(() => addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal{display:none!important}" }))));
    const problems: string[] = [];
    context.on("weberror", (e) => problems.push(String(e.error())));
    context.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::/.test(m.text())) problems.push(m.text()); });
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export const box = (page: Page) => page.getByLabel("What your client wrote");
export async function submit(page: Page, text = REQUEST) {
  await page.goto("/workspace");
  await box(page).fill(text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.waitForURL(/\/projects\/.+\/overview/);
}
export const done = (page: Page) => expect(page.getByRole("link", { name: "Open the requirements" })).toBeVisible({ timeout: 20_000 });
export async function analysed(page: Page, text = REQUEST) {
  await submit(page, text);
  await done(page);
}
export const section = async (page: Page, name: "Overview" | "Request" | "Understanding" | "Questions" | "Review" | "Engineering" | "Brief" | "History") => {
  const id = { Overview: "overview", Request: "requirements", Understanding: "alignment", Questions: "clarifications", Review: "preview", Engineering: "engineering", Brief: "brief", History: "history" }[name];
  const wide = (page.viewportSize()?.width ?? 1440) >= 768;
  if (!wide) await page.locator("div.fixed.top-14 button").first().click();
  const nav = page.locator(wide ? "aside nav" : "div.fixed.top-14");
  const link = nav.locator(`a[href$="/${id}"]`).first();
  // The sections needed less often wait under More.
  if (!(await link.isVisible())) await nav.getByText("More", { exact: true }).click();
  await link.click();
  await page.waitForURL(new RegExp(`/${id}$`));
};
export const saved = (page: Page) => page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([, v]) => v.startsWith('{"projects":['))?.[1] ?? '{"projects":[]}').projects as Record<string, never>[]);
export async function reply(page: Page, text = REPLY) {
  await section(page, "Questions");
  await page.getByLabel("Add the client's reply").fill(text);
  await page.getByRole("button", { name: "Update project" }).click();
}
