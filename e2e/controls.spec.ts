// Every other screen a guest can open, and the four widths. Each test checks the effect, not only the click.
import { analysed, box, callsFor, expect, REQUEST, saved, section, tag, test } from "./helpers";

for (const width of [360, 390, 768, 1440]) {
  test(`${width}px: no page is wider than the screen and no label is cut off`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 800 });
    await analysed(page);
    const project = new URL(page.url()).pathname.replace("/overview", "");
    const paths = ["/", "/projects", "/portfolio", "/activity", "/settings", "/demo", "/sign-in", "/sign-up", "/privacy", ...["overview", "requirements", "alignment", "clarifications", "preview", "engineering", "brief", "history"].map((s) => `${project}/${s}`)];
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('nav[aria-label="Main"] a, nav[aria-label="Main"] button')].filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > innerWidth).length }));
      expect(wide, path).toEqual({ page: 0, cut: 0 });
    }
  });
}

test("home: samples, both modes, own reading, agent mode and drafts survive a reload", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Bakery", "Logistics", "Dental clinic", "Badminton academy", "Online shop"]) {
    await page.getByRole("button", { name, exact: true }).click();
    expect((await box(page).inputValue()).length).toBeGreaterThan(50);
  }
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeEnabled();
  await box(page).fill("   ");
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeDisabled();
  await page.getByRole("button", { name: "Add your own reading" }).click();
  await page.getByLabel("What you think they want").fill("They want online booking.");
  await page.getByRole("button", { name: "How the agent works" }).click();
  await page.getByText("Manual", { exact: true }).click();
  await page.getByRole("button", { name: "My description" }).click();
  await page.getByLabel("What the client told you").fill("They want a page for coaching.");
  await page.reload();
  await expect(page.getByLabel("What the client told you")).toHaveValue("They want a page for coaching.");
  await expect(page.getByLabel("What you think they want")).toHaveValue("They want online booking.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.waitForURL(/overview/);
  await expect(page.getByRole("button", { name: "Analyse now" })).toBeVisible(); // Manual reads nothing by itself
  expect((await saved(page))[0]).toMatchObject({ revision: 0, messages: [{ notes: true }] });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Bakery", exact: true })).toBeVisible(); // samples stay after the first project
});

test("files: text and email are read, others are refused with a reason", async ({ page }) => {
  await page.goto("/");
  const pick = page.getByLabel("Choose a text file");
  await pick.setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("We need a cake for 40 people.") });
  await expect(box(page)).toHaveValue("We need a cake for 40 people.");
  await pick.setInputFiles({ name: "a.eml", mimeType: "message/rfc822", buffer: Buffer.from("From: a@example.com\r\nSubject: Cake\r\nContent-Type: text/plain\r\n\r\nPlease bake two cakes.\r\n") });
  await expect(box(page)).toHaveValue(/Please bake two cakes/);
  await pick.setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from([0, 1, 2, 0]) });
  await expect(page.locator("main").getByRole("alert")).toContainText("no readable text");
  await pick.setInputFiles({ name: "big.txt", mimeType: "text/plain", buffer: Buffer.alloc(300_000, "a") });
  await expect(page.locator("main").getByRole("alert")).toContainText("too large");
});

test("phone numbers and emails never leave the browser, and never name the project", async ({ page }) => {
  let sent = "";
  await page.route("**/api/extract", (route) => { sent = route.request().postData() ?? ""; return route.fallback(); });
  await analysed(page, `Call me on 98765 43210 or asha@example.com. ${REQUEST}`);
  expect(sent).toContain("[phone]");
  expect(sent).not.toMatch(/98765|asha@/);
  expect((await saved(page) as unknown as { messages: { text: string }[] }[])[0].messages[0].text).toContain("98765 43210"); // the user's own copy is whole
  expect(String((await saved(page) as unknown as { title: string }[])[0].title)).not.toMatch(/98765|\[phone/);
});

test("Ctrl and Enter sends, and a double press starts one job", async ({ page }) => {
  const mark = tag();
  await page.goto("/");
  await box(page).fill(`${REQUEST} ${mark}`);
  await box(page).press("Control+Enter");
  await page.waitForURL(/overview/);
  await expect(page.getByRole("link", { name: "Open the requirements" })).toBeVisible({ timeout: 20_000 });
  expect(await saved(page)).toHaveLength(1);
  expect((await callsFor(mark)).filter((c) => c.task === "turn")).toHaveLength(1);
});

test("demo: eight steps, keys, autoplay, and it does not start with a login", async ({ page }) => {
  await page.goto("/demo");
  const steps = page.getByRole("navigation", { name: "Demo steps" }).getByRole("button");
  await expect(steps).toHaveCount(8);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paste what the client sent");
  await page.getByRole("button", { name: "Pause" }).click();
  for (let i = 0; i < 8; i++) {
    await steps.nth(i).click();
    await expect(page.getByText(`Step ${i + 1} of 8`)).toBeVisible();
  }
  await page.getByRole("button", { name: "Previous step" }).click();
  await expect(page.getByText("Step 7 of 8")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("link", { name: "Try it yourself" })).toBeVisible();
  await page.getByRole("button", { name: "Watch again" }).click();
  await expect(page.getByText("Step 1 of 8")).toBeVisible();
  await expect(page.getByText("Step 2 of 8")).toBeVisible({ timeout: 15_000 }); // plays by itself
  await page.getByRole("link", { name: "Close demo" }).click();
  await expect(box(page)).toBeVisible();
});

test("search, keyboard, theme, notifications, sidebar, back and tab titles", async ({ page }) => {
  await analysed(page);
  await expect(page).toHaveTitle(/North Star.*Overview \| Brief Ready/);
  await section(page, "Requirements");
  await expect(page).toHaveTitle(/Requirements \| Brief Ready/);
  await page.goBack();
  await expect(page).toHaveURL(/overview$/);
  await page.goForward();
  await expect(page).toHaveURL(/requirements$/);
  await page.keyboard.press("Control+k");
  const search = page.getByLabel("Search projects, requirements and commands");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await page.getByRole("button", { name: "Search" }).click();
  await search.fill("Settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/settings/);
  await page.goBack();
  await expect(page.locator("html")).not.toHaveClass(/dark/); // light is the default
  await page.getByRole("button", { name: "Profile and settings" }).click();
  await page.getByRole("radio", { name: "Dark" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Collapse the sidebar" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Expand the sidebar" }).click();
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Notifications" })).toHaveCount(0);
});

test("projects: pin, rename, duplicate, archive, trash, delete for good, search and layout", async ({ page }) => {
  await analysed(page);
  await page.goto("/projects");
  const menu = (item: string, name: RegExp = /^Options for/) => page.getByRole("button", { name }).first().click().then(() => page.getByRole("button", { name: item, exact: true }).click());
  await menu("Pin");
  await expect(page.locator("main").getByLabel("Pinned").first()).toBeVisible();
  await menu("Rename");
  await page.getByLabel("Project name").fill("Court page");
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.getByRole("link", { name: /Court page/ })).toBeVisible();
  await menu("Duplicate");
  await page.getByRole("button", { name: "Copy everything" }).click();
  await page.goto("/projects");
  await menu("Duplicate", /^Options for Court page$/);
  await page.getByRole("button", { name: "Without client information" }).click();
  await page.goto("/projects");
  let all = await saved(page) as unknown as { title: string; messages: unknown[]; shelf: { deletedAt: string | null; archivedAt: string | null } }[];
  expect(all).toHaveLength(3);
  expect(all.filter((p) => p.messages.length === 0)).toHaveLength(1);
  await menu("Archive", /^Options for Court page$/);
  await page.getByRole("button", { name: /^Archived/ }).click();
  await expect(page.getByRole("link", { name: /Court page/ })).toBeVisible();
  await page.getByRole("button", { name: /^Options for/ }).click();
  await page.getByRole("button", { name: /Unarchive|Move back|Restore|out of the archive/i }).click();
  await page.getByRole("button", { name: /^All/ }).click();
  await menu("Delete", /^Options for Court page$/);
  await page.getByRole("button", { name: /^Deleted/ }).click();
  await page.getByRole("button", { name: /Restore/ }).click();
  await page.getByRole("button", { name: /^All/ }).click();
  await menu("Delete", /^Options for Court page$/);
  await page.getByRole("button", { name: /^Deleted/ }).click();
  await page.locator("main").getByRole("button", { name: "Delete Court page for good" }).click();
  await page.getByRole("button", { name: "Delete for good", exact: true }).click();
  await expect.poll(async () => (await saved(page)).length).toBe(2);
  await page.reload();
  all = await saved(page) as unknown as typeof all;
  expect(all.map((p) => p.title)).not.toContain("Court page");
  await page.getByLabel("Search projects").fill("no such words");
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(page.getByLabel("Search projects")).toHaveValue("");
  await page.getByRole("button", { name: "Show as cards" }).click();
  await page.getByLabel("Sort by").selectOption("name");
  await page.reload();
  await expect(page.getByLabel("Sort by")).toHaveValue("name");
});

test("a reading that goes against the client is shown with both quotes", async ({ page }) => {
  await analysed(page);
  await section(page, "Alignment");
  await page.getByLabel("Your reading").fill("I will build online booking for the courts.");
  await page.locator("main form").getByRole("button").last().click();
  await expect(page.getByText("Goes against what the client said")).toBeVisible();
  await expect(page.locator("main")).toContainText("No online booking");
  await page.reload();
  await expect(page.getByText("Goes against what the client said")).toBeVisible();
});

test("engineering, Ask AI, brief printing and activity", async ({ page }) => {
  await analysed(page);
  await section(page, "Engineering");
  await page.locator("main").getByRole("button", { name: /Investigate|Check/ }).first().click();
  await expect(page.getByText("Checking the open points")).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole("button", { name: "Ask AI" }).click();
  await page.getByLabel("Your question").fill("What should the page show?");
  await page.getByLabel("Your question").press("Enter");
  await expect(page.getByText("The client asked for coaching hours.")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).first().click();
  await section(page, "Brief");
  await page.evaluate(() => { (window as unknown as { printed: number }).printed = 0; window.print = () => { (window as unknown as { printed: number }).printed++; }; });
  await page.getByRole("button", { name: /Print/ }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.locator("main")).toContainText("No online booking");
  expect((await page.pdf()).length).toBeGreaterThan(5_000);
  await page.emulateMedia({ media: null });
  await analysed(page, "A cake for 40 people."); // the project filter appears with a second project
  await page.goto("/activity");
  await page.getByLabel("Project", { exact: true }).selectOption({ index: 1 });
  await expect(page.getByRole("heading", { name: "AI activity" })).toBeVisible();
});

test("link tags and security headers are sent", async ({ page }) => {
  const reply = await page.goto("/");
  expect(reply!.headers()).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin" });
  const image = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect((await page.request.get(new URL(image!).pathname)).headers()["content-type"]).toBe("image/png");
});
