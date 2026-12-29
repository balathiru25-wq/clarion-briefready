// The client's review page from link to approval: what it shows, what comes back, and what may change.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { reviewRef } from "@/lib/agent/interaction";
import { approve, clearAnswers, fromOldPreview } from "@/lib/agent/propose";
import { readThread } from "@/lib/agent/thread";
import { briefMarkdown, exclusions, questionsMessage } from "@/lib/export/text";
import { markSent, planMessage } from "@/lib/plan/flow";
import { checkPreview } from "@/lib/preview/check";
import { packPreview, unpackPreview } from "@/lib/share/link";
import { isForeign, isOldReply, readAnswers } from "@/lib/share/read";
import { buildReply, NOT_THIS, wantedText, type Answers } from "@/lib/share/reply";
import { blankProject, pendingProposals, type Fact, type Flaw, type Project, type Question } from "@/lib/state/project";
import { clashes } from "@/lib/validation/money";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-29T10:00:00.000Z" };
const WORDS = "I need a platform for a local music academy. Students should see class schedules and teachers should record attendance. Fees are collected offline. I need it soon.";
const fact = (topic: string, status: Fact["status"], text: string, quote?: string, over: Partial<Fact> = {}): Fact => ({ id: topic, topic, text, status, quote, messageId: quote && "m1", addedAfterOriginal: false, category: "feature", importance: "important", why: "", nature: "requirement", ...over });
const question = (topic: string, text: string, options: string[], over: Partial<Question> = {}): Question => ({ id: `q-${topic}`, topic, question: text, why: "PRIVATE why", risk: "PRIVATE risk", importance: "blocker", options: options.map((label) => ({ label, consequence: "PRIVATE cost" })), status: "open", ...over });
const flaw = (topic: string, bad: string, options: string[], over: Partial<Flaw> = {}): Flaw => ({ id: `f-${topic}`, topic, label: topic, part: "list", quote: "", bad, why: "PRIVATE note", ask: `About ${topic}?`, options, theme: "bare", screen: "Teachers", on: true, ...over });
const TYPE = "Should this be a website or a mobile app?";
const academy = (over: Partial<Project> = {}): Project => ({
  ...blankProject("academy", stamp.now), title: "Music academy", interpretation: "PRIVATE reading", revision: 1,
  messages: [{ id: "m1", kind: "request", text: WORDS, at: "" }],
  facts: [
    fact("schedules", "confirmed", "Students should see class schedules", "Students should see class schedules"),
    fact("fees", "confirmed", "Fees are collected offline", "Fees are collected offline", { nature: "exclusion" }),
    fact("deadline", "unclear", "soon", "soon", { category: "timeline" }),
    fact("platform-type", "missing", "Website or app", undefined, { category: "technical" }),
    fact("sign-in", "missing", "How people sign in"),
  ],
  questions: [question("platform-type", TYPE, ["Website", "Mobile app"]), question("sign-in", "Does each student need their own login?", ["Yes", "No"], { importance: "important" }), question("deadline", "What date do you need it by?", [], { importance: "important" }), question("colours", "Any colours?", [], { importance: "nice" })],
  preview: { surface: "app", at: "t1", revision: 1, flaws: [flaw("attendance-fix", "Attendance cannot be corrected", ["Teachers can correct it", "Only the office can"]), flaw("who-sees", "Every student sees every class", ["Only their own classes", "All classes"])] },
  ...over,
});
/** What the client sends after opening the link this project makes. */
async function answered(p: Project, answers: Answers, show = true) {
  const shared = (await unpackPreview(await packPreview({ surface: p.preview!.surface, flaws: show ? p.preview!.flaws : [], questions: p.questions.slice(0, 3).map((q) => ({ question: q.question, options: q.options.map((o) => o.label) })), ref: reviewRef(p, show) })))!;
  return buildReply(shared.flaws, answers, shared);
}
const receive = (p: Project, text: string) => {
  const read = readAnswers(p, text)!;
  return takeTurn({ ...p, messages: [...p.messages, { id: stamp.newId(), kind: "reply", text, at: stamp.now }] }, "reply", read, stamp);
};

describe("the client link", () => {
  it("holds the questions and the preview, and nothing private", async () => {
    const p = academy();
    const shared = await unpackPreview(await packPreview({ surface: "app", flaws: p.preview!.flaws, questions: p.questions.map((q) => ({ question: q.question, options: q.options.map((o) => o.label) })), ref: reviewRef(p, true) }));
    expect(shared!.questions.map((q) => q.question)).toHaveLength(3);
    expect(shared!.flaws[0]).toMatchObject({ screen: "Teachers", bad: "Attendance cannot be corrected" });
    expect(JSON.stringify(shared)).not.toMatch(/PRIVATE|attendance-fix-|academy"/);
  });
  it("works with questions only, and is refused when it holds neither", async () => {
    expect(await unpackPreview(await packPreview({ surface: "cards", flaws: [], questions: [{ question: "When?", options: [] }], ref: "" }))).toMatchObject({ flaws: [], questions: [{ id: "q0", question: "When?" }] });
    expect(await unpackPreview(await packPreview({ surface: "cards", flaws: [] }))).toBeNull();
  });
  it("still opens links that were sent before this version", async () => {
    const old = new Blob([JSON.stringify([2, "page", [["Order", "action", "", "Call us", "How?", ["A", "B"], "bare"]]])]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    expect(await unpackPreview(Buffer.from(await new Response(old).arrayBuffer()).toString("base64url"))).toMatchObject({ surface: "page", questions: [], ref: "", flaws: [{ label: "Order", screen: "" }] });
  });
});

describe("a message with only what matters", () => {
  it("asks the three costliest questions, and lets them say not sure", () => {
    const text = questionsMessage(academy());
    expect(text.match(/^\d\. /gm)).toHaveLength(3);
    expect(text).not.toMatch(/colours|PRIVATE/);
    expect(text).toContain("not sure");
  });
  it("numbers the options of a single question, so “2” can be read", () => {
    const p = academy({ questions: academy().questions.slice(0, 1) });
    expect(questionsMessage(p)).toContain("1) Website\n2) Mobile app");
  });
  it("offers tapping without calling it a wrong version when nothing is shown", () => {
    const item = { topic: "platform-type", label: "", route: "ask" as const, say: "", question: TYPE, answer: "choice" as const, options: ["Website", "Mobile app"], covers: [], reason: "" };
    const p = academy({ preview: null, plan: { opening: "Thanks!", showLine: "Some ways this could go wrong", nudge: "", whichPart: "", items: [item], stage: "first", draft: true, revision: 1, at: "" } });
    expect(planMessage(p, "LINK").text).toContain("Or tap your answers here:\nLINK");
    expect(planMessage(p, "LINK").text).not.toContain("go wrong");
  });
});

describe("tapped answers", () => {
  it("are matched to their requirements without AI, and wait for approval", async () => {
    const p = academy();
    const text = await answered(p, { q0: "Website", q2: null, "0": "Only the office can", "1": "Every student sees every class" });
    const after = receive(p, text);
    expect(after.facts.find((f) => f.topic === "platform-type")!.status).toBe("missing"); // nothing saved yet
    expect(pendingProposals(after).map((x) => [x.fact.topic, x.fact.text])).toEqual([["platform-type", "Platform type: Website"], ["attendance-fix", "attendance-fix: Only the office can"], ["who-sees", "who-sees: Every student sees every class"]]);
    expect(after.agent.later).toMatchObject([{ topic: "deadline" }]);
    const x = pendingProposals(after)[0];
    const done = approve(after, x.id, stamp);
    expect(done.facts.find((f) => f.topic === "platform-type")).toMatchObject({ status: "confirmed", quote: "Website", source: "client_choice" });
    expect(done.questions.find((q) => q.topic === "platform-type")!.status).toBe("answered");
    expect(done.facts.find((f) => f.topic === "schedules")).toEqual(p.facts[0]); // untouched
    expect(briefMarkdown(done)).toContain("Platform type: Website");
  });
  it("never take a skipped item for a yes", async () => {
    const p = academy();
    const text = await answered(p, { q0: "Website" });
    expect(text).toMatch(/Not answered: Does each student.*attendance-fix, who-sees/);
    const after = receive(p, text);
    expect(pendingProposals(after)).toHaveLength(1);
    expect(after.facts.filter((f) => f.status !== "confirmed").map((f) => f.topic).sort()).toEqual(["deadline", "platform-type", "sign-in"]);
  });
  it("record a “not this” as ruled out, and keep the decision open", async () => {
    const p = academy({ facts: [...academy().facts, fact("who-sees", "missing", "Who sees which class")] });
    const text = await answered(p, { "1": NOT_THIS });
    expect(wantedText(text)).toBe("");
    const after = receive(p, text);
    const [x] = pendingProposals(after);
    expect(x.fact).toMatchObject({ nature: "exclusion", text: "Every student sees every class" });
    const done = approve(after, x.id, stamp);
    expect(exclusions(done).map((f) => f.text)).toContain("Every student sees every class");
    expect(done.facts.find((f) => f.topic === "who-sees")!.status).toBe("missing");
  });
  it("read yes and no together with their question", async () => {
    const p = academy();
    expect(receive(p, await answered(p, { q1: "Yes" }, false)).agent.proposals[0].fact).toMatchObject({ nature: "requirement", text: "Does each student need their own login? Yes" });
    expect(receive(p, await answered(p, { q1: "No" }, false)).agent.proposals[0].fact).toMatchObject({ nature: "exclusion", text: "Does each student need their own login? No" });
  });
  it("keep the question with a yes or no from the preview", async () => {
    const p = academy();
    p.preview!.flaws[0] = { ...p.preview!.flaws[0], ask: "Can teachers correct it?", options: ["Yes, anytime", "No"] };
    const yes = await answered(p, { "0": "Yes, anytime" });
    expect(yes).toContain("I want: Can teachers correct it? Yes, anytime");
    expect(receive(p, yes).agent.proposals[0].fact).toMatchObject({ nature: "requirement", text: "Can teachers correct it? Yes, anytime" });
    expect(receive(p, await answered(p, { "0": "No" })).agent.proposals[0].fact).toMatchObject({ nature: "exclusion", text: "Can teachers correct it? No" });
  });
  it("show what a changed decision was before, and never replace it alone", async () => {
    const p = academy();
    const first = receive(p, await answered(p, { q0: "Website" }, false));
    const agreed = approve(first, pendingProposals(first)[0].id, stamp);
    const again = receive(agreed, await answered(p, { q0: "Mobile app" }, false));
    const [x] = pendingProposals(again);
    expect(x).toMatchObject({ kind: "change", before: { text: "Platform type: Website" }, fact: { text: "Platform type: Mobile app" } });
    expect(again.facts.find((f) => f.topic === "platform-type")!.text).toBe("Platform type: Website");
    expect(clearAnswers(again)).toEqual([]);
    // The same answer once more changes nothing.
    expect(pendingProposals(receive(agreed, `${await answered(p, { q0: "Website" }, false)}`))).toEqual([]);
  });
  it.each([
    ["something typed", { q0: "A website, and a shop too" }],
    ["online payment, which the client ruled out", { q0: "Pay online" }],
  ])("leave %s to a full reading", async (_, answers) => {
    const p = academy({ questions: [question("platform-type", TYPE, ["Website", "Pay online"]), ...academy().questions.slice(1)] });
    expect(readAnswers(p, await answered(p, answers))).toBeNull();
  });
  it("leave an edited reply to a full reading", async () => expect(readAnswers(academy(), `${await answered(academy(), { q0: "Website" })}\nAlso add a shop`)).toBeNull());
  it("work after a chat app adds a name or joins the lines, and are not taken for a chat", async () => {
    const p = academy();
    const text = await answered(p, { q0: "Website", "0": "Only the office can" });
    expect(readAnswers(p, `[29/12/26, 10:02 PM] Asha: ${text}`)?.found).toHaveLength(2);
    expect(readAnswers(p, text.replaceAll("\n", " "))?.found).toHaveLength(2);
    expect(readThread(text)?.speakers.length ?? 0).toBeLessThan(2);
  });
});

describe("the wrong project or an older preview", () => {
  it("is noticed", async () => {
    const p = academy();
    const text = await answered(p, { "0": "Only the office can" });
    expect(isForeign(p, text)).toBe(false);
    expect(isForeign({ ...p, id: "clinic" }, text)).toBe(true);
    const newer = { ...p, preview: { ...p.preview!, at: "t2" } };
    expect([isOldReply(p, text), isOldReply(newer, text)]).toEqual([false, true]);
    expect(readAnswers(newer, text)).toBeNull();
    const after = receive(p, text);
    expect(fromOldPreview({ ...after, preview: newer.preview }, pendingProposals(after)[0])).toBe(true);
  });
});

describe("previews that fit the work", () => {
  const raw = (topic: string, bad: string, options: string[], over = {}) => ({ topic, label: topic, part: "access" as const, quote: "", bad, why: "w", ask: "Which?", options, theme: "bare" as const, screen: "Students", ...over });
  it("shows software as screens, and turns app parts into cards on a public page", () => {
    const flaws = [raw("platform-type", "Works on office computers only", ["Phones too", "Any browser"]), raw("sign-in", "One shared password", ["Own login", "Phone code"])];
    expect(checkPreview(academy(), { surface: "app", flaws }).output).toMatchObject({ surface: "app", flaws: [{ part: "access", screen: "Students" }, { part: "access" }] });
    expect(checkPreview(academy(), { surface: "page", flaws }).output.flaws.map((f) => f.part)).toEqual(["card", "card"]);
  });
  it("keeps the stage of work for a job that is not on a screen", () => expect(checkPreview(academy(), { surface: "cards", flaws: [raw("sign-in", "Guests queue once", ["Two queues", "Table service"], { screen: "On the day" })] }).output.flaws[0]).toMatchObject({ part: "card", screen: "On the day" }));
  it("never offers online payment when fees are collected offline", () => {
    const p = academy({ facts: [...academy().facts, fact("fee-record", "missing", "How fees are noted")] });
    expect(checkPreview(p, { surface: "app", flaws: [raw("fee-record", "Students pay fees by card in the app", ["Office notes it", "Nobody notes it"])] }).output.flaws).toEqual([]);
    expect(checkPreview(p, { surface: "app", flaws: [raw("fee-record", "Fees are not shown anywhere", ["Pay fees online", "Office ticks who paid", "Teachers tick who paid"])] }).output.flaws[0].options).toEqual(["Office ticks who paid", "Teachers tick who paid"]);
    expect([clashes(p, "Record cash fees"), clashes(p, "Fee payment gateway"), clashes(p, "Class schedules online")]).toEqual([false, true, false]);
  });
});

describe("in the app", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
  });
  it("a tapped reply costs no AI call, a repeat is refused, and another project's answers are turned away", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => { if (init?.body) asked.push(url); return Response.json({ aiConfigured: true, output: { ...EMPTY, found: [], questions: academy().questions.map(({ topic, question: q, why, risk, importance, options }) => ({ topic, question: q, why, risk, importance, options })), gaps: [{ topic: "platform-type", category: "scope", text: "Type", importance: "blocker", why: "" }] }, dropped: 0 }); });
    const { actions, currentState, leaveAccount } = await import("@/lib/store/store");
    leaveAccount({ forget: false });
    const wait = () => new Promise((r) => setTimeout(r, 60));
    const id = actions.createProject(WORDS, { mode: "manual" });
    actions.analyse(id);
    await wait();
    const other = actions.createProject("A menu card for my cafe", { mode: "manual" });
    actions.analyse(other);
    await wait();
    const get = (x: string) => currentState().projects.find((p) => p.id === x)!;
    const text = buildReply([], { q0: "Website" }, { questions: [{ id: "q0", question: TYPE, options: [] }], ref: reviewRef(get(id), false) });
    actions.markAsked(id, "Hello", get(id).questions.slice(0, 1));
    const calls = asked.length;
    expect(actions.addReply(other, text)).toBe(false);
    expect(currentState().notice).toContain(`belong to “${get(id).title}”`);
    expect(actions.addReply(id, text)).toBe(true);
    expect(pendingProposals(get(id)).map((x) => x.fact.quote)).toEqual(["Website"]);
    expect(actions.addReply(id, text)).toBe(false);
    expect(get(id).messages.filter((m) => m.kind === "reply")).toHaveLength(1);
    expect(asked).toHaveLength(calls);
  });
  const EMPTY = { title: "", kind: "", details: [], reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [], next: { action: "ask_client", reason: "" } };
});

it("questions sent without a plan are remembered with their options", () => {
  const p = markSent(academy(), { text: "Hi", decisions: [], questions: [{ topic: "platform-type", label: "", route: "ask", say: "", question: TYPE, answer: "choice", options: ["Website", "Mobile app"], covers: [], reason: "" }] }, stamp);
  expect(p.messages.at(-1)).toMatchObject({ kind: "sent", sent: { questions: [{ topic: "platform-type", options: ["Website", "Mobile app"] }] } });
});
