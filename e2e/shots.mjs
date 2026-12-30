// Takes the pictures of the app that the front page shows.
// Needs the local test server on port 3100 with the stand-in for Gemini (see playwright.config.ts). It never talks to the real one.
// node e2e/shots.mjs            writes public/shots/*.webp
// node e2e/shots.mjs <folder> <width> <height> [dark]   writes every workspace page to a folder, to look at
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const [folder, width = "1440", height = "900", dark] = process.argv.slice(2);
const base = "http://localhost:3100";
const REQUEST = "We need a single mobile-friendly page for North Star Badminton in Chennai. Show coaching hours and a WhatsApp enquiry button. No online booking or payments. Maybe add a gallery later. We have no fixed budget yet.";
const REPLY = "Launch by 15 March 2027. We will provide all photos and text. Leave the gallery out of this version.";
const phone = Number(width) < 768;
const out = folder ?? "public/shots";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({ viewport: { width: +width, height: +height }, colorScheme: dark ? "dark" : "light", hasTouch: phone, reducedMotion: "reduce", extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
await context.addInitScript(() => addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal{display:none!important}" }))));
if (dark) await context.addInitScript(() => localStorage.setItem("briefready.theme", "dark"));
const page = await context.newPage();
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 300)));
page.on("pageerror", (e) => console.log("page:", String(e).slice(0, 300)));
const shot = async (name, inShowcase) => {
  if (!folder && !inShowcase) return;
  await page.waitForTimeout(500);
  const png = await page.screenshot();
  await (folder ? sharp(png).jpeg({ quality: 75 }).toFile(`${out}/${name}.jpg`) : sharp(png).webp({ quality: 82 }).toFile(`${out}/${name}.webp`));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) console.log(name, "is", wide, "px too wide");
};

await page.goto(`${base}/workspace`);
await page.getByLabel("What your client wrote").waitFor();
await shot("first-visit");
await page.getByLabel("What your client wrote").fill(REQUEST);
await page.getByRole("button", { name: "Analyse request" }).click();
await page.waitForURL(/\/projects\/.+\/overview/);
await page.getByRole("link", { name: "Open the requirements" }).waitFor({ timeout: 20000 });
await shot("analyse", true);
const project = page.url().replace(/\/overview$/, "");
const go = async (section) => { await page.goto(`${project}/${section}`); await page.locator("h1").first().waitFor(); };
await go("requirements");
await page.locator("main").getByRole("button", { name: /WhatsApp enquiry/ }).first().click();
await shot("source", true);
await go("clarifications");
await shot("clarify", true);
await go("preview");
await page.getByRole("button", { name: "Check for misunderstandings" }).click();
await page.getByRole("switch").first().waitFor({ timeout: 20000 });
await shot("review", false);
if (!folder) {
  // The prepared example has a complete early version to correct.
  const own = page.url();
  await page.goto(`${base}/demo#preview`);
  await page.locator("main").getByRole("button", { name: /^Customers pay online at checkout/ }).first().click();
  await shot("correct", true);
  await page.goto(own);
}
await go("clarifications");
await page.getByLabel("Add the client's reply").fill(REPLY);
await page.getByRole("button", { name: "Update project" }).click();
await page.waitForTimeout(2500);
await go("overview");
await page.getByRole("region", { name: "Waiting for your approval" }).waitFor({ timeout: 15000 });
await page.getByRole("region", { name: "Waiting for your approval" }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90));
await shot("approve", true);
if (folder) {
  for (const s of ["overview", "alignment", "engineering", "history"]) { await go(s); await shot(s); }
  for (const s of ["workspace", "projects", "activity", "settings", "nowhere", "demo"]) { await page.goto(`${base}/${s}`); await page.locator("h1,h2").first().waitFor(); await shot(s); }
}
await go("brief");
const draft = page.getByRole("button", { name: /^(Write|Make|Create|Draft).*brief/i }).first();
if (await draft.isVisible().catch(() => false)) { await draft.click(); await page.waitForTimeout(3500); }
await shot("brief", true);
await browser.close();
