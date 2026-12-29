// Scenarios from the team's Python engine (clarion-engine/tests/test_engine.py), written for this engine and for any kind of work.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { approvalRequest, clientApproval, readApproval, recordClientApproval } from "@/lib/agent/clientApproval";
import { settleConflict } from "@/lib/agent/conflict";
import { TurnOutput } from "@/lib/agent/contract";
import { basis, briefKey, isOutOfDate, isRepeat, proposalKey, questionKey } from "@/lib/agent/interaction";
import { approve, approveAll, clearAnswers, reject } from "@/lib/agent/propose";
import { readiness, setStage } from "@/lib/agent/readiness";
import { restoreVersion } from "@/lib/agent/versions";
import { approvalLine, briefMarkdown, openQuestions } from "@/lib/export/text";
import { leaveForLater } from "@/lib/plan/flow";
import { readReply } from "@/lib/plan/reply";
import { answersOlderPreview, buildReply } from "@/lib/share/reply";
import { openTopics } from "@/lib/preview/check";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";
import { canonical, figuresHold, isNotSure, putsOff, sameValue } from "@/lib/validation/values";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-29T10:00:00.000Z" };
const said = (id: string, text: string, over: Partial<Message> = {}): Message => ({ id, kind: "request", text, at: stamp.now, ...over });
const begin = (text: string): Project => ({ ...blankProject("p", stamp.now), messages: [said("m1", text)], pending: "request" });
const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "scope", text: quote, status: "confirmed", quote, why: "", nature: "requirement", relation: "answers", impact: "", ...over });
const answer = (over: object) => TurnOutput.parse({ title: "T", reply: "", found: [], gaps: [], mismatches: [], questions: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over });
const turn = (p: Project, event: "request" | "reply", over: object) => takeTurn(p, event, checkTurn(p, answer(over)).output, stamp);
const reply = (p: Project, id: string, text: string): Project => ({ ...p, messages: [...p.messages, said(id, text, { kind: "reply" })], pending: "reply" });
const gap = (topic: string, over: object = {}) => ({ topic, category: "scope", text: topic, importance: "important", why: "", ...over });
const ask = (topic: string) => ({ topic, question: `What about the ${topic}?`, why: "", risk: "", importance: "important", options: [] });
const fact = (p: Project, topic: string) => p.facts.find((f) => f.topic === topic);

const robes = () => turn(begin("Our choir needs 24 robes. My budget is ₹25,000. We need them within two weeks."), "request", {
  found: [found("robes", "24 robes"), found("budget", "My budget is ₹25,000", { category: "budget" }), found("deadline", "within two weeks", { category: "timeline" })],
  details: [{ label: "Deadline", value: "Two weeks", quote: "within two weeks" }],
  gaps: [gap("fabric"), gap("sizes"), gap("lining")], questions: [ask("fabric"), ask("sizes"), ask("lining")],
});

describe("values written in different ways", () => {
  it.each([["₹25,000", "25k"], ["Rs. 25000", "25 thousand rupees"], ["2.5 lakh", "₹2,50,000"], ["within two weeks", "14 days"], ["a month", "30 days"], ["14th March", "March 14"], ["on 3 Feb", "3rd of February"]])("%s is %s", (a, b) => expect(canonical(a)).toBe(canonical(b)));
  it.each([["budget", "My budget is ₹25,000", "Budget is 25k like I said", true], ["budget", "₹25,000", "₹30,000", false], ["budget", "25k", "$25,000", true], ["budget", "₹25k", "$25k", false], ["budget", "25k", "25k excluding fabric", false], ["budget", "25k", "25k per person", false], ["timeline", "within two weeks", "14 days is the limit", true], ["timeline", "by 3 March", "after 3 March", false], ["scope", "24 robes", "24 hoods", false]] as const)("%s: %s / %s", (category, a, b, same) => expect(sameValue(category, a, b)).toBe(same));
  it("sees a figure the client never gave", () => {
    expect(figuresHold("Budget is ₹90,000", "my budget is 25k")).toBe(false);
    expect(figuresHold("Two weeks, ₹25,000", "14 days and 25k")).toBe(true);
  });
  it.each(["idk", "Not sure yet", "I don't know", "later please", "we'll decide later", "தெரியாது"])("“%s” means nothing is decided", (s) => expect(isNotSure(s)).toBe(true));
  it.each(["not sure about red, take blue", "deliver it later in March", "no"])("“%s” says more than that", (s) => expect(isNotSure(s)).toBe(false));
  it("tells a decision put off from a wish for later", () => {
    expect(putsOff("The lining we will decide later")).toBe(true);
    expect(putsOff("We may add photos later")).toBe(false);
  });
});

describe("the client's figures", () => {
  it("shows their own words when the AI changes an amount", () => {
    const p = turn(begin("My budget is ₹25,000 for the boat."), "request", { found: [found("budget", "My budget is ₹25,000", { category: "budget", text: "Budget is ₹90,000" })] });
    expect(fact(p, "budget")?.text).toBe("My budget is ₹25,000");
  });
  it("does not call the same amount or time in other words a change", () => {
    const p = turn(reply(robes(), "m2", "Budget is 25k like I said, and 14 days is the limit."), "reply", {
      found: [found("budget", "Budget is 25k like I said", { category: "budget", relation: "corrects", text: "Budget is 25k" }), found("deadline", "14 days is the limit", { category: "timeline", relation: "corrects", text: "Due in 14 days" })],
      details: [{ label: "Deadline", value: "14 days", quote: "14 days is the limit" }],
    });
    expect(pendingProposals(p)).toEqual([]);
    expect(p.details[0].offer).toBeNull();
    expect(fact(p, "budget")?.quote).toBe("My budget is ₹25,000");
  });
  it("still asks about a real change", () => {
    const p = turn(reply(robes(), "m2", "Budget is 30k now"), "reply", { found: [found("budget", "Budget is 30k now", { category: "budget", relation: "corrects" })] });
    expect(pendingProposals(p).map((x) => x.kind)).toEqual(["change"]);
  });
  it("does not propose an agreed point again under a new name", () => {
    const p = turn(reply(robes(), "m2", "And yes, 24 robes"), "reply", { found: [found("robe-count", "24 robes", { relation: "adds" })] });
    expect(pendingProposals(p)).toEqual([]);
  });
});

describe("decide later", () => {
  it("is not new work and is not asked again", () => {
    const p = turn(reply(robes(), "m2", "The lining we will decide later."), "reply", { found: [found("lining", "The lining we will decide later", { relation: "adds", status: "unclear" })], questions: [ask("lining"), ask("fabric")] });
    expect(pendingProposals(p)).toEqual([]);
    expect(p.agent.later.map((x) => x.topic)).toEqual(["lining"]);
    expect(openQuestions(p).map((q) => q.topic)).toEqual(["fabric"]);
    expect(openTopics(p).map((f) => f.topic)).not.toContain("lining");
    expect(fact(p, "lining")?.status).toBe("missing");
    expect(briefMarkdown(p)).toContain('the client will decide later: "The lining we will decide later"');
  });
  it("keeps a new open point the client put off", () => {
    const p = turn(reply(robes(), "m2", "We will confirm the embroidery later."), "reply", { undecided: [{ topic: "embroidery", text: "Embroidery on the robes", quote: "We will confirm the embroidery later" }] });
    expect(fact(p, "embroidery")).toMatchObject({ status: "missing", text: "Embroidery on the robes" });
  });
  it("needs the client's real words", () => {
    const p = turn(reply(robes(), "m2", "Cotton please"), "reply", { undecided: [{ topic: "sizes", text: "Sizes", quote: "sizes we decide later" }, { topic: "fabric", text: "Fabric", quote: "Cotton please" }] });
    expect(p.agent.later).toEqual([]);
  });
  it("comes back when the client says something about it", () => {
    let p = leaveForLater(robes(), "fabric", "What about the fabric?", "not sure", stamp);
    expect(openQuestions(p).map((q) => q.topic)).not.toContain("fabric");
    p = turn(reply(p, "m3", "Cotton for the fabric"), "reply", { found: [found("fabric", "Cotton for the fabric")] });
    expect(p.agent.later).toEqual([]);
    expect(pendingProposals(p).map((x) => x.fact.topic)).toEqual(["fabric"]);
  });
  it("keeps a postponed question in the brief, even without an open point of its own", () => {
    const p = leaveForLater(robes(), "thread", "Which thread?", "idk", stamp);
    expect(briefMarkdown(p)).toContain('Which thread? (the client will decide later: "idk")');
  });
  it("reads “not sure” as an answer only when one question was asked", () => {
    const sent = (topics: string[]) => ({ ...robes(), messages: [...robes().messages, said("s", "?", { kind: "sent", sent: { decisions: [], questions: topics.map((t) => ({ topic: t, question: t, answer: "open" as const, options: [], covers: [] })) } })] });
    expect(readReply(sent(["fabric"]), "not sure yet")).toMatchObject({ kind: "later", topic: "fabric" });
    expect(readReply(sent(["fabric", "sizes"]), "not sure yet").kind).toBe("read");
  });
});

describe("answers meant for an older screen", () => {
  const waiting = () => turn(reply(robes(), "m2", "Make it 30 robes. Cotton. Sizes are all medium."), "reply", { found: [found("robes", "Make it 30 robes", { relation: "corrects" }), found("fabric", "Cotton"), found("sizes", "Sizes are all medium")] });
  it("a double click or an old screen approves nothing", () => {
    const p = waiting();
    const x = pendingProposals(p).find((y) => y.fact.topic === "fabric")!;
    const seen = proposalKey(p, x);
    const done = approve(p, x.id, stamp, seen);
    expect(fact(done, "fabric")?.status).toBe("confirmed");
    expect(approve(done, x.id, stamp, seen)).toBe(done);
    expect(approve(p, x.id, stamp, "OLD")).toBe(p);
  });
  it("a proposal is compared again when the requirement changed underneath it", () => {
    const p = waiting();
    const x = pendingProposals(p).find((y) => y.fact.topic === "robes")!;
    const moved: Project = { ...p, facts: p.facts.map((f) => (f.topic === "robes" ? { ...f, text: "26 robes", quote: "26 robes" } : f)) };
    expect(isOutOfDate(moved, x)).toBe(true);
    const once = approve(moved, x.id, stamp);
    expect(fact(once, "robes")?.quote).toBe("26 robes");
    expect(pendingProposals(once).find((y) => y.id === x.id)?.before?.quote).toBe("26 robes");
    expect(fact(approve(once, x.id, stamp), "robes")?.quote).toBe("Make it 30 robes");
  });
  it("an older message never undoes a newer confirmed point", () => {
    let p = waiting();
    p = approve(p, pendingProposals(p).find((y) => y.fact.topic === "robes")!.id, stamp);
    const next = turn(reply(p, "m3", "Thanks"), "reply", { found: [found("robes", "24 robes", { relation: "corrects" })] });
    expect(fact(next, "robes")?.quote).toBe("Make it 30 robes");
    expect(pendingProposals(next).map((x) => x.fact.topic)).not.toContain("robes");
  });
  it("recognises the same reply added twice, but not a new yes", () => {
    const p = reply(robes(), "m2", "Cotton, please");
    expect(isRepeat(p, { text: " cotton please " })).toBe(true);
    expect(isRepeat(p, { text: "Silk" })).toBe(false);
    expect(isRepeat({ ...p, messages: [...p.messages, said("s", "And the lining?", { kind: "sent" })] }, { text: "Cotton, please" })).toBe(false);
  });
  it("gives every state its own code", () => {
    const p = robes();
    expect(basis(p)).toBe(basis(structuredClone(p)));
    expect(basis(reply(p, "m2", "hello"))).not.toBe(basis(p));
    const [q] = p.questions;
    expect(questionKey({ ...q, question: "Another?" })).not.toBe(questionKey(q));
  });
});

describe("an answer to an older preview", () => {
  const flaws = [{ id: "a", label: "Fabric", bad: "Shiny plastic" }, { id: "b", label: "Sizes", bad: "One size for all" }];
  it.each([[{ a: "Cotton" }], [{ a: "Shiny plastic", b: "By age" }], [{ a: null }]])("is told apart from the current one", (answers) => {
    const text = buildReply(flaws, answers);
    for (const sent of [text, text.replaceAll("\n", " ")]) expect(answersOlderPreview(sent, flaws)).toBe(false);
    if (answers.a) expect(answersOlderPreview(text, [flaws[1]])).toBe(true);
  });
  it("is not approved together with others", () => {
    const p = turn(reply(robes(), "m2", buildReply(flaws, { a: "Cotton", b: "By age" })), "reply", { found: [found("fabric", "Cotton"), found("sizes", "By age")] });
    expect(pendingProposals(p)).toHaveLength(2);
    expect(clearAnswers(p)).toEqual([]);
    const now = { ...p, preview: { surface: "cards" as const, revision: 1, at: "", flaws: flaws.map((f) => ({ ...f, topic: f.id, part: "card" as const, quote: "", why: "", ask: "", options: [], theme: "loud" as const, on: true })) } };
    expect(clearAnswers(now)).toHaveLength(2);
  });
});

describe("approving several answers at once", () => {
  const p = () => turn(reply(robes(), "m2", "Make it 30 robes. Cotton. Sizes are all medium. Also sew a banner. Maybe silk lining."), "reply", {
    found: [found("robes", "Make it 30 robes", { relation: "corrects" }), found("fabric", "Cotton"), found("sizes", "Sizes are all medium"), found("banner", "Also sew a banner", { relation: "adds" }), found("lining", "Maybe silk lining")],
  });
  const listed = (x: Project) => clearAnswers(x).map((y) => ({ id: y.id, seen: proposalKey(x, y) }));
  it("offers only plain answers, never a change, new work or something unclear", () => {
    expect(clearAnswers(p()).map((x) => x.fact.topic).sort()).toEqual(["fabric", "sizes"]);
  });
  it("approves what was listed and nothing else", () => {
    const before = p();
    const after = approveAll(before, listed(before), stamp);
    expect([fact(after, "fabric")?.status, fact(after, "sizes")?.status]).toEqual(["confirmed", "confirmed"]);
    expect(pendingProposals(after).map((x) => x.fact.topic).sort()).toEqual(["banner", "lining", "robes"]);
    expect(fact(after, "robes")?.quote).toBe("24 robes");
  });
  it("approves none when one of them changed, or one does not belong in the list", () => {
    const before = p();
    const robesId = pendingProposals(before).find((x) => x.fact.topic === "robes")!;
    expect(approveAll(before, [...listed(before), { id: robesId.id, seen: proposalKey(before, robesId) }], stamp)).toBe(before);
    expect(approveAll(before, listed(before).map((l, i) => (i ? l : { ...l, seen: "OLD" })), stamp)).toBe(before);
    expect(approveAll(before, [], stamp)).toBe(before);
  });
});

describe("what was turned down", () => {
  it("does not return under a new name, unless the client says it again", () => {
    const words = { found: [found("banner", "Also sew a banner", { relation: "adds", text: "Sew a banner for the choir" })] };
    let p = turn(reply(robes(), "m2", "Also sew a banner"), "reply", words);
    p = reject(p, pendingProposals(p)[0].id, stamp);
    const again = { found: [found("choir-banner", "sew a banner", { relation: "adds", text: "A banner for the choir" })] };
    expect(pendingProposals(turn(reply(p, "m3", "Thanks"), "reply", again))).toEqual([]);
    expect(pendingProposals(turn(reply(p, "m3", "I really want you to sew a banner"), "reply", again))).toHaveLength(1);
  });
  it("covers the AI's own ideas too", () => {
    let p = turn(begin("24 robes"), "request", { suggestions: [{ topic: "labels", text: "Sew name labels inside each robe", reason: "" }] });
    p = { ...p, suggestions: p.suggestions.map((s) => ({ ...s, status: "dismissed" as const })) };
    p = turn(reply(p, "m2", "hello"), "reply", { suggestions: [{ topic: "name-tags", text: "Sew name labels inside every robe", reason: "" }] });
    expect(p.suggestions.filter((s) => s.status === "open")).toEqual([]);
  });
});

describe("two statements that cannot both hold", () => {
  const clash = { kind: "client_conflict", topic: "finish", freelancerQuote: "", clientQuote: "Paint the outside blue", otherClientQuote: "keep the bare wood visible", explanation: "", severity: "blocker" };
  const boat = () => turn(begin("Paint the outside blue. And keep the bare wood visible."), "request", { found: [found("paint", "Paint the outside blue"), found("wood", "keep the bare wood visible")], mismatches: [clash], questions: [ask("finish")], gaps: [gap("finish")] });
  it.each([["first", "paint", "wood"], ["second", "wood", "paint"]] as const)("the %s holds: one stays, one is left out, and the client's part is a note", (choice, kept, dropped) => {
    const before = boat();
    expect(before.facts.filter((f) => f.status === "confirmed")).toEqual([]);
    const p = settleConflict(before, before.mismatches[0].id, choice, stamp);
    expect(fact(p, kept)).toMatchObject({ status: "confirmed", nature: "requirement", messageId: "m1" });
    expect(fact(p, dropped)).toMatchObject({ status: "confirmed", nature: "exclusion" });
    expect(p.messages.at(-1)).toMatchObject({ notes: true });
    expect(fact(p, "finish")).toBeUndefined();
    expect(openQuestions(p)).toEqual([]);
    expect(readiness(p).blocked("estimation")).toEqual([]);
    // The AI may report the old clash again. It stays settled.
    const next = turn(reply(p, "m9", "Thanks"), "reply", { mismatches: [clash] });
    expect(fact(next, kept)?.status).toBe("confirmed");
    expect(next.mismatches.filter((m) => m.status === "open")).toEqual([]);
  });
  it("stays open when the AI no longer mentions it", () => {
    const next = turn(reply(boat(), "m2", "Please hurry"), "reply", {});
    expect(next.mismatches.map((m) => m.status)).toEqual(["open"]);
    expect(next.facts.filter((f) => f.status === "confirmed")).toEqual([]);
  });
  it("both can be right", () => {
    const before = boat();
    const p = settleConflict(before, before.mismatches[0].id, "both", stamp);
    expect([fact(p, "paint")?.status, fact(p, "wood")?.status]).toEqual(["confirmed", "confirmed"]);
  });
  it("settles a new statement that was still waiting for approval", () => {
    let p = turn(begin("Paint the outside blue."), "request", { found: [found("paint", "Paint the outside blue")] });
    p = turn(reply(p, "m2", "Please keep the bare wood visible"), "reply", { found: [found("wood", "keep the bare wood visible", { relation: "adds" })], mismatches: [clash] });
    p = settleConflict(p, p.mismatches[0].id, "second", stamp);
    expect(fact(p, "wood")).toMatchObject({ status: "confirmed", nature: "requirement" });
    expect(fact(p, "paint")?.nature).toBe("exclusion");
    expect(pendingProposals(p)).toEqual([]);
  });
});

describe("approving the brief", () => {
  const written = (): Project => {
    const p = turn(begin("24 robes in cotton."), "request", { found: [found("robes", "24 robes"), found("fabric", "cotton")] });
    return { ...p, brief: { overview: "Robes for a choir", overviewEdited: false, deliverables: [], acceptance: [], revision: p.revision, at: "" } };
  };
  const approved = () => setStage(written(), "approved", "", stamp);
  it("refuses an approval of a brief that was not the one on screen", () => {
    const p = written();
    expect(setStage(p, "approved", "", stamp, "OLD")).toBe(p);
    expect(readiness(approved())).toMatchObject({ stage: "approved", outdated: false });
  });
  it("loses the approval when the content changes without a new analysis, and keeps it when nothing did", () => {
    const p = approved();
    const more: Project = { ...p, decisions: [{ id: "d", topic: "thread", text: "I use silver thread", state: "own", messageId: "" }] };
    expect(readiness(more).outdated).toBe(true);
    expect(approvalLine(more)).toBe("");
    expect(readiness({ ...p, revision: p.revision + 1 }).outdated).toBe(false);
  });
  it("never shows the freelancer's approval as the client's", () => {
    const p = approved();
    expect(approvalLine(p)).toContain("The client's approval is not recorded");
    expect(clientApproval(p)).toBeNull();
    const yes = recordClientApproval(p, `I approve brief ${briefKey(p)}`, stamp);
    expect(clientApproval(yes)).toMatchObject({ current: true, coded: true });
    expect(approvalLine(yes)).toContain("Approved by the client");
    expect(approvalRequest(p)).toContain(briefKey(p));
    expect(clientApproval({ ...yes, title: "Other" })?.current).toBe(false);
  });
  it.each(["ok", "I approve brief ZZZZZZZZ", "Looks good but change the colour", "I do not approve this", "Maybe, looks fine", "When can we meet?"])("does not take “%s” as the client's approval", (words) => {
    const p = approved();
    expect(readApproval(p, words).ok).toBe(false);
    expect(recordClientApproval(p, words, stamp)).toBe(p);
  });
  it("takes clear words, and says when they do not name the brief", () => {
    expect(readApproval(approved(), "Yes, I approve the brief you sent")).toEqual({ ok: true, coded: false });
    expect(readApproval(written(), "Yes, I approve the brief you sent").ok).toBe(false);
  });
  it("going back to an earlier version needs a new approval", () => {
    const p = approved();
    const changed = { ...p, facts: p.facts.map((f) => ({ ...f, text: `${f.text}!` })) };
    expect(readiness(restoreVersion(changed, p.versions[0].id, stamp)).stage).toBe("draft");
  });
});

describe("a slow AI answer", () => {
  let kept: Map<string, string>;
  let sent: ((r: Response) => void)[];
  let onStorage: (e: { key: string; newValue: string }) => void;
  beforeEach(() => {
    vi.resetModules();
    kept = new Map();
    sent = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("window", { addEventListener: (type: string, f: typeof onStorage) => type === "storage" && (onStorage = f) });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", (_: string, init?: RequestInit) => (init?.body ? new Promise<Response>((release) => sent.push(release)) : Promise.resolve(Response.json({ aiConfigured: true }))));
  });
  it("is not used when the project changed in another tab meanwhile", async () => {
    const { actions, currentState, leaveAccount } = await import("@/lib/store/store");
    leaveAccount({ forget: false });
    const id = actions.createProject("24 robes please");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const key = "briefready.projects.v1";
    const saved = JSON.parse(kept.get(key)!) as { projects: Project[] };
    saved.projects[0].messages.push(said("m2", "Sorry, 30 robes", { kind: "reply" }));
    kept.set(key, JSON.stringify(saved));
    onStorage({ key, newValue: kept.get(key)! });
    sent[0](Response.json({ output: answer({ found: [found("robes", "24 robes")] }), dropped: 0 }));
    await vi.waitFor(() => expect(currentState().errors[id]?.code).toBe("stale"));
    const p = currentState().projects[0];
    expect([p.facts.length, p.revision, p.pending]).toEqual([0, 0, "request"]);
  });
});
