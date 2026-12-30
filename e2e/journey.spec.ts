// The journey from the release test: request, preview, reply, approvals. In Assisted mode, as a guest.
import { analysed, callsFor, done, expect, reply, REPLY, REQUEST, saved, section, submit, tag, test } from "./helpers";

test("reading survives History, Review, the example and Continue, with one job", async ({ page, context }) => {
  const mark = tag();
  await submit(page, `${REQUEST} SLOWREAD ${mark}`);
  await expect(page.getByRole("status").filter({ hasText: "Reading the request" })).toBeVisible();
  await section(page, "History");
  await section(page, "Review");
  await expect(page.getByText("Reading the request")).toBeVisible();
  await page.getByRole("link", { name: "Brief Ready, home" }).first().click();
  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole("button", { name: "Profile and settings" }).click();
  // The example opens beside the app, so the reading that is under way goes on.
  const [example] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: /See how it works/ }).first().click()]);
  await expect(example).toHaveURL(/\/demo$/);
  await expect(example.getByText("Example data")).toBeVisible();
  await example.close();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/preview$/);
  await expect(page.getByRole("button", { name: "Check for misunderstandings" })).toBeVisible({ timeout: 15_000 });
  await section(page, "Overview");
  await done(page);
  expect((await callsFor(mark)).filter((c) => c.task === "turn")).toHaveLength(1);
});

test("scope, exclusions, deferred gallery and open budget rest on the client's words", async ({ page }) => {
  await analysed(page);
  await section(page, "Request");
  const points = page.locator("main");
  for (const text of ["A WhatsApp enquiry button", "No online booking", "No payments", "Maybe add a gallery later", "We have no fixed budget yet"]) await expect(points.getByText(text).first()).toBeVisible();
  const [project] = await saved(page) as unknown as { facts: { status: string; category: string; quote?: string; nature: string }[]; details: { label: string }[]; messages: { text: string }[] }[];
  const by = (quote: string) => project.facts.find((f) => f.quote === quote)!;
  expect(by("Maybe add a gallery later")).toMatchObject({ status: "unclear", nature: "requirement" });
  expect(by("We have no fixed budget yet")).toMatchObject({ status: "unclear", nature: "requirement" });
  expect(project.facts.filter((f) => f.category === "audience")).toEqual([]);
  expect(project.details.map((d) => d.label)).toEqual(["Place"]);
  for (const f of project.facts) if (f.quote) expect(project.messages[0].text).toContain(f.quote);
  await points.getByRole("button", { name: /WhatsApp enquiry/ }).first().click();
  await expect(points.locator("mark").first()).toContainText("WhatsApp enquiry button");
});

test("preview quotes only what a decision rests on, and survives switches, views and a remake", async ({ page }) => {
  await analysed(page);
  await section(page, "Review");
  await page.getByRole("button", { name: "Check for misunderstandings" }).click();
  const list = page.locator("main li").filter({ has: page.getByRole("switch") });
  await expect(list.first()).toBeVisible();
  const row = (label: string) => list.filter({ hasText: label });
  for (const label of ["completion date", "text ownership"]) {
    await expect(row(label)).toContainText("Assumption, not from the client");
    await expect(row(label)).not.toContainText(/budget|gallery/i);
  }
  await expect(row("gallery").first()).toContainText("Maybe add a gallery later");
  await expect(page.locator("main")).not.toContainText("luxury");
  await page.getByRole("button", { name: "Phone" }).click();
  await expect(page.getByRole("button", { name: "Phone" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Wide screen" }).click();
  await page.getByRole("button", { name: "Full view" }).click();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await page.getByRole("button", { name: "Exit full view" }).click();
  const toggle = page.getByRole("switch", { name: "Show text ownership" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("link", { name: /Sign in|Create a free account/ }).first()).toBeVisible(); // a guest cannot share, and is told how to
  await page.getByRole("button", { name: "Make a new one" }).click();
  await expect(toggle).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
});

test("a preview saved by the live version loses its unrelated quotes", async ({ page }) => {
  await analysed(page);
  await section(page, "Review");
  await page.getByRole("button", { name: "Check for misunderstandings" }).click();
  await expect(page.getByRole("switch").first()).toBeVisible();
  await page.evaluate(() => {
    const [key, raw] = Object.entries(localStorage).find(([, v]) => v.startsWith('{"projects":['))!;
    const data = JSON.parse(raw);
    const flaw = data.projects[0].preview.flaws.find((f: { topic: string }) => f.topic === "completion-date");
    flaw.quote = "We have no fixed budget yet";
    flaw.why = "The client has no budget, so any date fits.";
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const row = page.locator("main li").filter({ has: page.getByRole("switch", { name: "Show completion date" }) });
  await expect(row).toContainText("Assumption, not from the client");
  await expect(row).not.toContainText("budget");
});

test("the reply is recorded once, waits for approval, and the exclusion does not argue with itself", async ({ page }) => {
  await analysed(page);
  await section(page, "Questions");
  await page.getByRole("button", { name: /Draft the message|Plan|message/i }).first().click();
  await page.getByRole("button", { name: "Copy message" }).first().click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.length).toBeGreaterThan(20);
  expect(copied).not.toMatch(/budget is|₹/);
  const before = (await saved(page))[0] as unknown as { facts: { status: string }[] };
  await reply(page);
  await section(page, "Overview");
  const queue = page.getByRole("region", { name: "Waiting for your approval" });
  await expect(queue.getByRole("heading", { name: "No gallery" })).toBeVisible();
  const item = queue.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "No gallery" }) });
  await expect(item).toContainText("Settles an open point");
  await expect(item).not.toContainText(/do not say that they do not want|may not want/);
  type Saved = { facts: { topic: string; status: string; nature: string }[]; messages: { kind: string }[]; agent: { proposals: { status: string }[] } };
  let now = (await saved(page))[0] as unknown as Saved;
  expect(now.messages.filter((m) => m.kind === "reply")).toHaveLength(1);
  expect(now.agent.proposals.filter((x) => x.status === "pending")).toHaveLength(3);
  expect(now.facts.filter((f) => f.status === "confirmed")).toHaveLength(before.facts.filter((f) => f.status === "confirmed").length); // nothing before approval
  // The same reply again is noticed.
  await reply(page);
  await expect(page.getByText("already recorded")).toBeVisible();
  await section(page, "Overview");
  // Later, back, edit, turn down, reconsider, approve.
  await item.getByRole("button", { name: "Later" }).click();
  await page.getByText("Set aside for later (1)").click();
  await item.getByRole("button", { name: "Bring back" }).click();
  await item.getByRole("button", { name: "Edit wording" }).click();
  await queue.getByLabel("Wording of this requirement").fill("No gallery in this version");
  await queue.getByRole("button", { name: "Save wording" }).click();
  const edited = queue.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "No gallery in this version" }) });
  await edited.getByRole("button", { name: "Turn down" }).click();
  await expect(edited).toHaveCount(0);
  await section(page, "History");
  await page.getByRole("button", { name: "Reconsider" }).first().click();
  await section(page, "Overview");
  await edited.getByRole("button", { name: "Approve", exact: true }).click();
  await queue.getByText(/Approve 2 clear answers together/).click();
  await queue.getByRole("button", { name: "Approve these 2" }).click();
  await expect(queue).toHaveCount(0);
  await page.reload();
  await done(page);
  now = (await saved(page))[0] as unknown as Saved;
  expect(now.facts.find((f) => f.topic === "completion-date")).toMatchObject({ status: "confirmed" });
  expect(now.facts.find((f) => f.topic === "gallery")).toMatchObject({ status: "confirmed", nature: "exclusion" });
});

for (const [name, text] of [["Don't", "Don't leave the gallery out of this version."], ["Maybe", "Maybe leave the gallery out."]]) {
  test(`“${name} leave the gallery out” stays open`, async ({ page }) => {
    await analysed(page);
    await reply(page, text);
    await section(page, "Overview");
    const queue = page.getByRole("region", { name: "Waiting for your approval" });
    await expect(queue).toBeVisible();
    await expect(queue).not.toContainText("The client does not want this");
    await expect(queue.getByRole("button", { name: /Keep it open|Approve/ }).first()).toBeVisible();
    const facts = ((await saved(page))[0] as unknown as { facts: { nature: string; status: string; text: string }[] }).facts;
    expect(facts.filter((f) => f.nature === "exclusion" && f.status === "confirmed" && /gallery/i.test(f.text))).toEqual([]);
  });
}

test("a settled decision leaves the preview", async ({ page }) => {
  await analysed(page);
  await section(page, "Review");
  await page.getByRole("button", { name: "Check for misunderstandings" }).click();
  await expect(page.getByRole("switch", { name: "Show completion date" })).toBeVisible();
  await reply(page);
  await section(page, "Overview");
  const item = page.getByRole("region", { name: "Waiting for your approval" }).getByRole("listitem").filter({ hasText: "Launch by 15 March 2027" });
  await item.getByRole("button", { name: "Approve", exact: true }).click();
  await section(page, "Review");
  await expect(page.getByText("The project has changed since this was made")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Show completion date" })).toHaveCount(0);
  await expect(page.locator("main li").filter({ hasText: "completion date" }).filter({ hasText: "Settled" })).toBeVisible();
});

test("edited deliverables and exports agree", async ({ page }) => {
  await analysed(page);
  await section(page, "Brief");
  const line = page.locator("main textarea, main input[type=text], main [contenteditable=true]").filter({ visible: true });
  const deliverable = page.getByRole("textbox", { name: /Deliverables/ }).first();
  await deliverable.fill("A single mobile-friendly page with coaching hours");
  await deliverable.blur();
  await expect(line.first()).toBeVisible();
  await page.getByRole("button", { name: "Copy brief" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Markdown|Download/ }).first().click()]);
  const text = (await (await file.createReadStream()).toArray()).join("");
  expect(file.suggestedFilename()).toMatch(/\.md$/);
  for (const out of [copied, text]) {
    expect(out).toContain("A single mobile-friendly page with coaching hours");
    expect(out).toContain("No online booking");
    expect(out).toMatch(/budget/i);
    expect(out).not.toMatch(/₹|\$\d|15 March/);
  }
  await page.reload();
  await expect(deliverable).toHaveValue("A single mobile-friendly page with coaching hours");
});
void REPLY;
