// node e2e/live-check.mjs <base url> safe|one <screenshot dir>
// safe: opens every page and the example, with every AI route blocked. one: exactly one real analysis, everything else blocked.
import { chromium } from "@playwright/test";
const [base, kind, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: "msedge" });
const c = await b.newContext({ viewport: { width: 1366, height: 800 } });
const seen = [], errors = [];
let sent = 0;
await c.route("**/api/**", (r) => {
  const path = new URL(r.request().url()).pathname;
  if (path === "/api/health") return r.continue();
  seen.push(path);
  if (kind === "one" && path === "/api/extract" && sent++ === 0) return r.continue({ headers: { ...r.request().headers(), "x-brief-ready-single-call": "1" } });
  return r.abort();
});
c.on("weberror", (e) => errors.push(String(e.error())));
c.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
const p = await c.newPage();
p.setDefaultTimeout(15_000);
if (process.env.OPEN_FIRST) await p.goto(process.env.OPEN_FIRST); // a share link that unlocks a protected preview
const ok = (name, v = true) => console.log(v ? "ok  " : "FAIL", name);
try {
  if (kind === "safe") {
    for (const path of ["/", "/workspace", "/projects", "/portfolio", "/activity", "/settings", "/sign-in", "/sign-up", "/forgot-password", "/privacy", "/demo"]) {
      const r = await p.goto(base + path); await p.locator("h1").first().waitFor();
      ok(`${path} ${r.status()} "${(await p.locator("h1").first().innerText()).slice(0, 40)}"`, r.status() === 200);
    }
    const r = await p.goto(base + "/no-such-page"); ok(`/no-such-page ${r.status()}`, r.status() === 404);
    await p.goto(base + "/"); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/live-landing.png` });
    await p.getByRole("link", { name: "Try as Guest" }).click(); await p.waitForURL(/workspace/);
    await p.getByRole("button", { name: "Profile and settings" }).filter({ hasText: "Guest" }).waitFor(); ok("guest label");
    await p.goto(base + "/sign-in"); await p.getByRole("link", { name: "Continue as Guest" }).click(); await p.waitForURL(/workspace/); ok("continue as guest");
    await p.goto(base + "/sign-in"); await p.getByRole("button", { name: "Open your workspace" }).click(); await p.getByLabel("Email").waitFor(); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/live-sign-in.png` }); ok("paper sign-in opens the form");
    await p.goto(base + "/sign-in#form"); await p.locator("h1").first().waitFor();
    if (await p.getByText("Accounts are not set up yet").count()) console.log("skip Google button: this deployment has no Firebase settings"); else ok("Google button enabled", await p.getByRole("button", { name: "Continue with Google" }).isEnabled());
    await p.goto(base + "/demo#clarifications");
    await p.getByRole("button", { name: "Simulate this reply" }).click(); await p.getByRole("region", { name: "Waiting for your approval" }).waitFor(); ok("example reply waits for approval");
    await p.getByRole("button", { name: /Reset/ }).click();
    await p.getByRole("navigation", { name: "Example" }).getByRole("link", { name: /Not That/ }).click();
    await p.locator("main").getByRole("button", { name: /^Customers pay online at checkout/ }).first().click();
    await p.getByRole("button", { name: "Not that!", exact: true }).click(); await p.getByRole("button", { name: "No online payments", exact: true }).click();
    await p.getByRole("button", { name: "Approve", exact: true }).click(); await p.getByText("Online checkout excluded. WhatsApp ordering retained.").waitFor(); ok("example correction");
    await p.screenshot({ path: `${out}/live-demo.png` });
    await p.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/", "/demo", "/workspace", "/sign-in"]) { await p.goto(base + path); await p.locator("h1").first().waitFor(); ok(`phone width ${path}`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
    ok("AI requests made: " + seen.length, seen.length === 0);
  } else {
    await p.goto(base + "/workspace");
    await p.getByLabel("What your client wrote").fill("Hi, I run a small yoga studio in Chennai. I need a simple website with our class timings and a WhatsApp button. No online payments please. Can you finish it before Pongal?");
    await p.getByRole("button", { name: "How the agent works" }).click(); await p.getByText("Manual", { exact: true }).click();
    await p.waitForTimeout(1500); ok("nothing sent on load or while typing", seen.length === 0);
    await p.getByRole("button", { name: "Analyse request" }).click(); await p.waitForURL(/overview/);
    await p.waitForTimeout(1500); ok("manual mode waits", seen.length === 0);
    const t = Date.now();
    const [res] = await Promise.all([p.waitForResponse((r) => r.url().includes("/api/extract"), { timeout: 70_000 }), p.getByRole("button", { name: "Analyse now" }).click()]);
    console.log("status", res.status(), Date.now() - t, "ms"); console.log((await res.text()).slice(0, 6000));
    await p.waitForTimeout(3000);
    await p.goto(p.url().replace("overview", "requirements")); await p.locator("h1").first().waitFor(); await p.waitForTimeout(1500);
    console.log("--- screen\n" + (await p.locator("main").innerText()).slice(0, 2500));
    await p.screenshot({ path: `${out}/live-analysis.png`, fullPage: true });
    console.log("AI requests from the page:", seen.length, seen.join(" "));
  }
} catch (e) { ok(String(e).slice(0, 600), false); await p.screenshot({ path: `${out}/live-failure.png` }); }
console.log("console errors:", errors.length, errors.slice(0, 5));
await b.close();
