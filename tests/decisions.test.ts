// What the agent chooses to do in different projects, when it stops, what it asks first, and how it treats other words for the same thing.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { decide, MOVES, type Move } from "@/lib/agent/decide";
import { alreadyAnswered, byPriority, questionLimit, sameQuestion } from "@/lib/agent/priority";
import { briefProblem } from "@/lib/agent/propose";
import { applyInvestigation, toExamine } from "@/lib/investigate/check";
import { checkPlan } from "@/lib/plan/check";
import type { PlanOutput } from "@/lib/plan/contract";
import type { Mode, Triage } from "@/lib/state/agent";
import { blankProject, pendingProposals, withAgent, type Fact, type Message, type Mismatch, type Project } from "@/lib/state/project";
import { explained, inventedInTitle, separateThings, unsupported } from "@/lib/validation/claims";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-29T10:00:00.000Z" };
const said = (id: string, text: string, over: Partial<Message> = {}): Message => ({ id, kind: "request", text, at: stamp.now, ...over });
const fact = (topic: string, over: Partial<Fact> = {}): Fact => ({ id: topic, topic, text: topic, status: "confirmed", quote: topic, category: "feature", addedAfterOriginal: false, importance: "important", why: "", nature: "requirement", messageId: "m1", ...over });
const missing = (topic: string, over: Partial<Fact> = {}) => fact(topic, { status: "missing", quote: undefined, messageId: undefined, importance: "blocker", ...over });
const triage = (topic: string, over: Partial<Triage> = {}): Triage => ({ topic, risk: "blocking", handler: "client", affects: [], reason: "", ...over });
const project = (facts: Fact[], over: Partial<Project> = {}, mode: Mode = "autonomous"): Project => withAgent({ ...blankProject("p", stamp.now), messages: [said("m1", facts.map((f) => f.quote ?? "").join(". "))], facts, revision: 1, ...over }, { ...over.agent, mode });
const looked = (p: Project) => applyInvestigation(p, { resolved: [], doubts: [], inferences: [], alternatives: [], triage: toExamine(p).open.map((f) => triage(f.topic)) }, stamp);
const clash: Mismatch = { id: "x", kind: "contradiction", topic: "robes", freelancerQuote: "a", clientQuote: "robes", otherClientQuote: "", explanation: "They differ.", consequence: "", severity: "blocker", status: "open" } as Mismatch;

describe("the next move depends on the project", () => {
  const change = { id: "c", kind: "change" as const, origin: "client" as const, fact: fact("robes", { text: "30 robes" }), before: fact("robes"), impact: "", status: "pending" as const, later: false, at: "" };
  const draft = { opening: "Hi", showLine: "", nudge: "", whichPart: "", items: [], stage: "first" as const, draft: true, revision: 1, at: "" };
  const cases: [string, Project, Move, string | null][] = [
    ["a new request", project([], { pending: "request", revision: 0 }), "extract", null],
    ["a changed reading", project([fact("robes")], { pending: "interpretation" }), "compare", null],
    ["a change to approve", { ...project([fact("robes"), missing("fabric")]), agent: { ...project([]).agent, proposals: [change] } }, "wait", "you"],
    ["a contradiction", project([fact("robes")], { mismatches: [clash] }), "wait", "you"],
    ["points nobody has looked at", project([fact("robes"), missing("fabric")]), "investigate", null],
    ["a decision only the client can make", looked(project([fact("robes"), missing("fabric")])), "clarify", null],
    ["a matter of taste", withAgent(looked(project([fact("robes"), missing("look")])), { triage: [triage("look", { handler: "demonstrate" })] }), "preview", "you"],
    ["a draft that is ready to check", { ...looked(project([fact("robes"), missing("fabric")])), plan: draft }, "wait", "you"],
    ["a question already with the client", { ...looked(project([fact("robes"), missing("fabric")])), messages: [said("m1", "robes"), said("s", "Which fabric?", { kind: "sent", sent: { decisions: [], questions: [{ topic: "fabric", question: "Which fabric?", answer: "open", options: [], covers: [] }] } })] }, "wait", "client"],
    ["nothing serious open", looked(project([fact("robes")])), "brief", null],
  ];
  it.each(cases)("%s", (_, p, move, waitsFor) => expect(decide(p)).toMatchObject({ move, waitsFor, alone: waitsFor === null }));
  it("explains every move, and says what it needs and when it stops", () => {
    for (const [, p] of cases) expect(decide(p).purpose).toMatch(/\w+ \w+/);
    for (const [move, rule] of Object.entries(MOVES)) if (move !== "wait") expect([rule.needs, rule.stops, rule.does].every(Boolean)).toBe(true);
  });
  it("keeps to the chosen mode, and never makes a preview unasked", () => {
    const open = project([fact("robes"), missing("fabric")]);
    const as = (mode: Mode) => decide(withAgent(open, { mode }));
    expect(as("manual")).toMatchObject({ move: "clarify", alone: false });
    expect(as("assisted")).toMatchObject({ move: "clarify", alone: false });
    for (const mode of ["manual", "assisted", "autonomous"] as const) expect(decide(withAgent(cases[6][1], { mode })).alone).toBe(false);
  });
  it("never makes the same move twice in one run", () => {
    for (const [, p, move] of cases) if (move !== "wait") expect(decide(p, new Set([move])).move).not.toBe(move);
  });
});

describe("a brief needs evidence", () => {
  it("is not started from a date and a budget alone, or while something serious is open", () => {
    const thin = project([fact("deadline", { category: "timeline" }), fact("budget", { category: "budget" })]);
    expect(briefProblem(thin)).toMatch(/not yet what they want/);
    expect(decide(looked(thin)).move).not.toBe("brief");
    expect(decide(withAgent(looked(project([fact("robes"), missing("fabric")])), { mode: "assisted" })).move).not.toBe("brief");
    expect(briefProblem(project([missing("fabric")]))).toMatch(/at least one point/);
  });
});

describe("an investigation looks only at what is new", () => {
  it("keeps what it found out about the rest", () => {
    const first = looked(project([fact("robes"), missing("fabric")]));
    expect(toExamine(first).repeated).toBe(true);
    const more = { ...first, facts: [...first.facts, missing("lining")] };
    expect(toExamine(more)).toMatchObject({ repeated: false, open: [{ topic: "lining" }], features: [] });
    expect(looked(more).agent.triage.map((t) => t.topic).sort()).toEqual(["fabric", "lining"]);
  });
  it("looks again when the client's words behind a point have changed", () => {
    const first = looked(project([fact("robes")]));
    expect(toExamine({ ...first, facts: [fact("robes", { quote: "long robes" })] }).features).toHaveLength(1);
  });
});

describe("what to ask first", () => {
  const p = withAgent(project([missing("colour", { category: "design", importance: "nice" }), missing("fabric", { importance: "important" }), missing("size"), missing("venue")]), {
    triage: [triage("fabric", { affects: ["cost", "rework"] }), triage("size", { affects: ["scope", "cost", "rework"] }), triage("venue", { risk: "deferrable" })],
  });
  const ask = (topic: string, question: string) => ({ topic, route: "ask" as const, question, answer: "open" as const, options: [], covers: [], reason: "" });
  const raw = (...items: PlanOutput["items"]): PlanOutput => ({ opening: "Hi.", showLine: "Look.", nudge: "One thing.", whichPart: "Which?", decisions: [], items });
  const sent = (from: Project, r: PlanOutput) => checkPlan(from, r).output.items.filter((i) => i.route === "ask");
  it("puts scope, cost and rework before taste", () => expect(byPriority(p, ["colour", "venue", "fabric", "size"], (t) => t)).toEqual(["size", "fabric", "venue", "colour"]));
  it("sends the ones that matter when there are too many", () => {
    const all = raw(ask("colour", "Any colour in mind?"), ask("venue", "Where is it held?"), ask("fabric", "Which cloth suits you?"), ask("size", "How tall are the singers?"));
    expect(sent(withAgent(p, { questionBudget: 2 }), all).map((i) => i.topic)).toEqual(["size", "fabric"]);
    expect(sent(withAgent(p, { questionBudget: 5 }), all)).toHaveLength(3);
    expect(questionLimit(withAgent(p, { questionBudget: 5 }))).toBe(3);
  });
  it("sends two wordings of one question once, and different questions separately", () => {
    const [one] = sent(p, raw(ask("size", "What body sizes do the singers wear?"), ask("fabric", "Which body sizes will the singers wear?")));
    expect(one).toMatchObject({ topic: "size", covers: ["fabric"] });
    expect(sameQuestion("How do you want delivery handled?", "How do you want payment handled?")).toBe(false);
  });
  it("does not ask what the client has answered", () => {
    const answered = { ...p, messages: [...p.messages, said("a", "Cotton", { kind: "answer", context: "Which cloth should the robes have?" })], facts: [...p.facts, fact("cloth", { quote: "Cotton", messageId: "a" })] };
    expect(alreadyAnswered(answered, "Which cloth do the robes need?")).toBe(true);
    expect(sent(answered, raw(ask("fabric", "Which cloth do the robes need?"), ask("size", "How tall are the singers?"))).map((i) => i.topic)).toEqual(["size"]);
    expect(alreadyAnswered({ ...answered, facts: p.facts }, "Which cloth do the robes need?")).toBe(false); // an answer nobody could use
  });
});

describe("other words for the same thing", () => {
  const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "feature", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
  const answer = (over: object) => TurnOutput.parse({ title: "", reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
  const begin = (text: string): Project => ({ ...blankProject("p", stamp.now), messages: [said("m1", text)], pending: "request" });
  const first = (text: string, over: object) => checkTurn(begin(text), answer({ found: [over] })).output.found[0];
  it.each([["Customers can log in", "customers should sign in"], ["Table reservation", "table booking"], ["Food for the wedding", "kalyanam ku sapadu"], ["Payment by card", "pay by card"], ["Store photos", "pictures of the shop"]])("“%s” says the same as “%s”", (claim, words) => expect(unsupported(claim, words)).toEqual([]));
  it.each([["Customer accounts", "customers should sign in"], ["Delivery tracking", "we need shipping"], ["Card payments", "pay at the counter"]])("“%s” says more than “%s”", (claim, words) => expect(unsupported(claim, words)).not.toEqual([]));

  it("shows a translation as the AI's reading, and keeps the client's words as the requirement", () => {
    const f = first("Enaku periya pandhal venum", found("tent", "periya pandhal", { text: "Large tent", sameWords: [{ mine: "Large", theirs: "periya" }, { mine: "tent", theirs: "pandhal" }] }));
    expect(f).toMatchObject({ status: "confirmed", text: "periya pandhal", meaning: "Large tent" });
  });
  it.each([
    ["a word nobody said", { text: "Large tent with lights", sameWords: [{ mine: "Large", theirs: "periya" }, { mine: "tent", theirs: "pandhal" }] }],
    ["one client word used for two things", { text: "Tent lights", sameWords: [{ mine: "tent", theirs: "pandhal" }, { mine: "lights", theirs: "pandhal" }] }],
    ["a word that only asks", { text: "periya pandhal booking app", quote: "periya pandhal venum", sameWords: [{ mine: "booking app", theirs: "venum" }] }],
    ["a figure", { text: "3 periya pandhal", sameWords: [{ mine: "3", theirs: "periya" }] }],
  ])("does not accept %s", (_, over) => {
    const f = first("Enaku periya pandhal venum", found("tent", "periya pandhal", over));
    expect(f.meaning).toBeUndefined();
    expect(f.text).toMatch(/^periya pandhal( venum)?$/);
  });
  it("never lets a likeness confirm something uncertain, or an AI set its own reading", () => {
    expect(first("Maybe a pandhal later", found("tent", "a pandhal", { text: "Tent", sameWords: [{ mine: "Tent", theirs: "pandhal" }] })).status).toBe("unclear");
    expect(first("We need robes", found("robes", "We need robes", { meaning: "Robes and hats" })).meaning).toBeUndefined();
    expect(explained("Tent", "pandhal", [])).toBe(false);
  });

  const agreed = () => { const p = begin("We need 24 choir robes."); return takeTurn(p, "request", checkTurn(p, answer({ found: [found("robes", "24 choir robes")] })).output, stamp); };
  const later = (text: string, quote: string) => {
    const p = { ...agreed(), messages: [...agreed().messages, said("m2", text, { kind: "reply" })], pending: "reply" as const };
    return takeTurn(p, "reply", checkTurn(p, answer({ found: [found("robes", quote, { relation: "repeats" })] })).output, stamp);
  };
  it("the same point again changes nothing", () => {
    const p = later("As I said, robes for the singers", "robes for the singers");
    expect(pendingProposals(p)).toEqual([]);
    expect(p.facts.map((f) => f.text)).toEqual(["24 choir robes"]);
    expect(p.messages.at(-1)!.text).toContain("same point");
  });
  it.each(["Actually 30 choir robes", "No choir robes", "Maybe the choir robes", "choir robes under ₹500 each"])("“%s” is not a repetition, whatever the AI says", (text) => {
    const p = later(text, text);
    expect(pendingProposals(p).length + p.facts.filter((f) => f.status !== "confirmed").length).toBeGreaterThan(0);
    expect(p.facts.find((f) => f.topic === "robes")?.text).toBe("24 choir robes");
  });
});

describe("titles and lists", () => {
  it.each([["Pottery Studio Lamps", "I need lamps for my pottery studio", ""], ["Wedding Catering", "Food for 200 at my wedding", "Catering"], ["Choir Robe Order", "24 robes for the choir", ""]])("“%s” is a fair title", (title, words, kind) => expect(inventedInTitle(title, words, kind)).toEqual([]));
  it.each([["Bakery Website", "I sell cakes and want more orders", "Website"], ["Bakery Loyalty Program", "I sell cakes", "Bakery"], ["50 Choir Robes", "24 choir robes", ""]])("“%s” is not", (title, words, kind) => expect(inventedInTitle(title, words, kind)).not.toEqual([]));
  it("a refused or invented title leaves the old one in place", () => {
    const p = { ...blankProject("p", stamp.now), title: "I need a menu", messages: [said("m1", "I need a menu for my cafe. No online payments.")], pending: "request" as const };
    const title = (t: string) => takeTurn(p, "request", checkTurn(p, TurnOutput.parse({ title: t, reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" } })).output, stamp).title;
    expect(title("Cafe Menu")).toBe("Cafe Menu");
    expect(title("Cafe Online Payments")).toBe("I need a menu");
  });
  it.each([["We need cakes, cookies and bread", 3], ["photos, videos and brochures", 3], ["modern, clean and simple cards", 0], ["blue, white and gold", 0], ["Mondays, Tuesdays and Fridays", 0], ["photos of cakes, cookies and bread", 0], ["salt and pepper", 0], ["for teachers, parents and students", 0]])("“%s” gives %i separate points", (s, count) => expect(separateThings(s)).toHaveLength(count));
});

describe("the agent stops by itself", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
  });
  const run = async (answers: Record<string, () => Response>) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.body ? (asked.push(url.split("/").at(-1)!), answers[asked.at(-1)!]()) : Response.json({ aiConfigured: true })));
    const { actions, currentState, leaveAccount } = await import("@/lib/store/store");
    leaveAccount({ forget: false });
    const id = actions.createProject("We need robes", { mode: "autonomous" });
    await new Promise((r) => setTimeout(r, 120));
    return { asked, state: currentState(), project: currentState().projects[0], id };
  };
  const read = (over: object) => () => Response.json({ output: { ...TurnOutput.parse({ title: "", reply: "", found: [{ topic: "robes", category: "feature", text: "robes", status: "confirmed", quote: "We need robes", why: "" }], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over }) }, dropped: 0 });
  const nothing = () => Response.json({ output: { resolved: [], doubts: [], triage: [], alternatives: [], inferences: [] }, dropped: 0 });
  const fails = () => Response.json({ error: { code: "daily_limit", message: "Used up." } }, { status: 503 });
  it("after a failure, with the words kept and nothing else started", async () => {
    const { asked, state, project: p, id } = await run({ extract: fails });
    expect(asked).toEqual(["extract"]);
    expect(state.errors[id].code).toBe("daily_limit");
    expect(p).toMatchObject({ pending: "request", facts: [] });
  });
  it("when a move brings nothing usable, instead of trying again", async () => {
    const { asked, project: p } = await run({ extract: read({ gaps: [{ topic: "fabric", category: "feature", text: "Which fabric", importance: "blocker", why: "It changes the cost" }] }), investigate: nothing, plan: () => Response.json({ output: { opening: "", showLine: "", nudge: "", whichPart: "", decisions: [], items: [] }, dropped: 0 }) });
    expect(asked).toEqual(["extract", "investigate", "plan"]);
    expect(p.brief?.deliverables).toHaveLength(1);
    expect(p.agent.activity.at(-1)!.text).toMatch(/gave nothing I could use/);
  });
  it("half way, when a later step fails", async () => {
    const { asked, state, id } = await run({ extract: read({}), investigate: fails });
    expect(asked).toEqual(["extract", "investigate"]);
    expect(state.errors[id].during).toBe("investigate");
  });
});
