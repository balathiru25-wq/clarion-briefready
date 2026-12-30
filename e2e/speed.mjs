// Measures the built front page: node e2e/speed.mjs [address]
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:3300";
const browser = await chromium.launch({ channel: "msedge", headless: !process.argv.includes("--window") });
for (const [name, width, height, slow] of [["laptop", 1440, 900, 1], ["phone, processor slowed 4 times", 390, 844, 4]]) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: slow > 1 ? 2 : 1, hasTouch: slow > 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  await page.addInitScript(() => {
    window.seen = { lcp: 0, what: "", cls: 0, inp: 0 };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.seen.lcp = e.startTime; window.seen.what = e.element?.className?.slice?.(0, 40) ?? ""; })).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.seen.cls += e.value; })).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.interactionId) window.seen.inp = Math.max(window.seen.inp, e.duration); })).observe({ type: "event", durationThreshold: 16, buffered: true });
  });
  await page.goto(base);
  await page.waitForTimeout(2500);
  const { lcp, what } = await page.evaluate(() => window.seen); // before the scripted scroll, which would reveal more text
  const rest = await page.evaluate(() => new Promise((done) => { const t = []; const f = (n) => { t.push(n); if (t.length < 120) requestAnimationFrame(f); else done(1000 / ((t.at(-1) - t[0]) / 119)); }; requestAnimationFrame(f); }));
  const scroll = await page.evaluate(() => new Promise((done) => {
    const end = document.documentElement.scrollHeight - innerHeight, start = performance.now(), gaps = []; let last = start;
    const f = (n) => { gaps.push(n - last); last = n; const k = (n - start) / 9000; scrollTo({ top: end * k, behavior: "instant" }); if (k < 1) requestAnimationFrame(f); else { gaps.sort((a, b) => a - b); done({ average: Math.round(1000 / (gaps.reduce((a, b) => a + b) / gaps.length)), slowest5percent: Math.round(gaps[Math.floor(gaps.length * 0.95)]) }); } };
    requestAnimationFrame(f);
  }));
  await page.getByRole("button", { name: /Cream, soft/ }).click();
  await page.locator("#laboratory").getByRole("button", { name: "affordable" }).first().click();
  await page.waitForTimeout(400);
  const bytes = await page.evaluate(() => { const r = performance.getEntriesByType("resource"); const kb = (f) => Math.round(r.filter(f).reduce((a, e) => a + e.transferSize, 0) / 1024); return { scripts: kb((e) => /\.js/.test(e.name)), fonts: kb((e) => /woff/.test(e.name)), all: kb(() => true) }; });
  console.log(name, JSON.stringify({ ...(await page.evaluate(() => window.seen)), lcp, what, framesAtRest: Math.round(rest), scroll, kB: bytes }));
  await context.close();
}
await browser.close();
