import { describe, expect, it } from "vitest";
import { newAgentState } from "@/lib/state/project";
import { applyBrief, applyTurn } from "@/lib/agent/apply";
import { checkBrief, checkTurn } from "@/lib/agent/check";
import type { TurnOutput } from "@/lib/agent/contract";
import { classify } from "@/lib/ai/gemini";
import { redactPii } from "@/lib/ai/redact";
import { assumptions, briefMarkdown, questionsMessage } from "@/lib/export/text";
import type { Project } from "@/lib/state/project";
import { isEvidence } from "@/lib/validation/evidence";

const request = "I need clear photos of 12 products for our store. We start in March.";
const project = (over: Partial<Project> = {}): Project => ({
  id: "p", schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title: "Photos", titleEdited: false,
  messages: [{ id: "m1", kind: "request", text: request, at: "" }],
  interpretation: "", facts: [], mismatches: [], questions: [], suggestions: [],
  next: null, brief: null, plan: null, decisions: [], preview: null, agent: newAgentState(), revision: 0, pending: "request", createdAt: "", updatedAt: "", ...over,
});
const turn = (over: Partial<TurnOutput> = {}): TurnOutput => ({
  title: "Product photos", kind: "", details: [], reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [],
  next: { action: "ask_client", reason: "r" }, ...over,
});
const found = (topic: string, quote: string, status: "confirmed" | "unclear" = "confirmed") =>
  ({ topic, category: "scope" as const, text: topic, status, quote, why: "", nature: "requirement" as const, relation: "answers" as const, impact: "" });
const question = (topic: string) => ({ topic, question: `${topic}?`, why: "", risk: "", importance: "blocker" as const, options: [] });
const mismatch = (over: Partial<TurnOutput["mismatches"][number]>) =>
  ({ kind: "contradiction" as const, topic: "count", freelancerQuote: "20 products", clientQuote: "12 products", otherClientQuote: "", explanation: "", consequence: "", severity: "blocker" as const, ...over });
let n = 0;
const stamp = { newId: () => `id${++n}`, now: "now" };

describe("evidence", () => {
  it("matches whole words only", () => {
    expect(isEvidence("We start in March", "art")).toBe(false);
    expect(isEvidence("We start in March", "start in  march")).toBe(true);
  });
  it("works for scripts other than Latin", () => expect(isEvidence("எனக்கு ஒரு வலைத்தளம் வேண்டும்", "வலைத்தளம்")).toBe(true));
});

describe("checking an AI turn", () => {
  it("drops facts whose quote the client never wrote", () => {
    const { output, problems } = checkTurn(project(), turn({ found: [found("count", "12 products"), found("budget", "under $500")] }));
    expect(output.found.map((f) => f.topic)).toEqual(["count"]);
    expect(problems).toHaveLength(1);
  });
  it("never accepts the freelancer's reading as client evidence", () => {
    const p = project({ interpretation: "They want 360 degree video" });
    expect(checkTurn(p, turn({ found: [found("video", "360 degree video")] })).output.found).toEqual([]);
  });
  it("does not accept the question itself as the client's words", () => {
    const p = project({ messages: [{ id: "a", kind: "answer", text: "yes", context: "Do you want retouching?", at: "" }] });
    expect(checkTurn(p, turn({ found: [found("retouching", "want retouching")] })).output.found).toEqual([]);
  });
  it("requires real quotes from both sides of a mismatch", () => {
    const p = project({ interpretation: "I will shoot 20 products" });
    expect(checkTurn(p, turn({ mismatches: [mismatch({})] })).output.mismatches).toHaveLength(1);
    expect(checkTurn(p, turn({ mismatches: [mismatch({ clientQuote: "ten items" })] })).output.mismatches).toEqual([]);
    expect(checkTurn(p, turn({ mismatches: [mismatch({ freelancerQuote: "99 products" })] })).output.mismatches).toEqual([]);
  });
  it("does not ask about confirmed or skipped topics", () => {
    const p = project({ questions: [{ ...question("rights"), id: "q", status: "skipped" }] });
    const { output } = checkTurn(p, turn({ found: [found("count", "12 products")], questions: [question("count"), question("rights"), question("style")] }));
    expect(output.questions.map((q) => q.topic)).toEqual(["style"]);
  });
  it("replaces a next step that is not possible", () =>
    expect(checkTurn(project(), turn({ next: { action: "ask_client", reason: "" } })).output.next.action).toBe("collect_interpretation"));
});

describe("a client who contradicts themselves", () => {
  const p = project({ messages: [{ id: "m", kind: "request", text: "One page site please. It needs separate pages for classes.", at: "" }] });
  const clash = mismatch({ kind: "client_conflict", topic: "structure", freelancerQuote: "", clientQuote: "One page site please.", otherClientQuote: "separate pages for classes" });

  it("has neither statement confirmed, and can be asked about it", () => {
    const { output } = checkTurn(p, turn({ found: [found("size", "One page site"), found("pages", "separate pages")], mismatches: [clash], questions: [question("size")] }));
    expect(output.found.map((f) => f.status)).toEqual(["unclear", "unclear"]);
    expect(output.questions).toHaveLength(1);
  });
  it("loses an earlier confirmation when the conflict is noticed later", () => {
    const before = applyTurn(p, "request", turn({ found: [found("size", "One page site")] }), stamp);
    const after = applyTurn(before, "reply", checkTurn(before, turn({ mismatches: [clash] })).output, stamp);
    expect(after.facts.find((f) => f.topic === "size")?.status).toBe("unclear");
  });
});

describe("applying a turn", () => {
  it("updates a mismatch whose kind changed instead of listing it twice", () => {
    const p = project({ mismatches: [{ ...mismatch({ kind: "unsupported_assumption" }), id: "x", status: "open" }] });
    expect(applyTurn(p, "reply", turn({ mismatches: [mismatch({})] }), stamp).mismatches).toMatchObject([{ id: "x", kind: "contradiction", status: "open" }]);
  });
  it("reopens a dismissed assumption when the client says the opposite", () => {
    const p = project({ mismatches: [{ ...mismatch({ kind: "unsupported_assumption" }), id: "x", status: "dismissed" }] });
    expect(applyTurn(p, "reply", turn({ mismatches: [mismatch({})] }), stamp).mismatches).toMatchObject([{ id: "x", status: "open" }]);
  });

  const first = applyTurn(project(), "request", turn({
    found: [found("style", "clear photos", "unclear")],
    gaps: [{ topic: "budget", category: "budget", text: "Budget", importance: "important", why: "" }],
    questions: [question("style")],
  }), stamp);

  it("lets a reply settle an unclear point and answer its question", () => {
    const replied = { ...first, messages: [...first.messages, { id: "m2", kind: "reply" as const, text: "Plain white background please", at: "" }] };
    const next = applyTurn(replied, "reply", turn({ found: [found("style", "Plain white background")] }), stamp);
    expect(next.facts.find((f) => f.topic === "style")).toMatchObject({ status: "confirmed", messageId: "m2", id: first.facts[0].id, addedAfterOriginal: false });
    expect(next.questions[0]).toMatchObject({ status: "answered", answer: "Plain white background" });
    expect(next.pending).toBeNull();
  });
  it("marks new scope that arrives after the request", () =>
    expect(applyTurn(first, "reply", turn({ found: [found("video", "photos")] }), stamp).facts.find((f) => f.topic === "video")?.addedAfterOriginal).toBe(true));
  it("keeps a title the freelancer chose", () =>
    expect(applyTurn(project({ titleEdited: true }), "request", turn(), stamp).title).toBe("Photos"));
  it("keeps dismissed mismatches dismissed and resolves settled ones", () => {
    const base = { ...mismatch({}), id: "x" };
    const p = project({ mismatches: [{ ...base, status: "dismissed" }, { ...base, id: "y", topic: "date", status: "open" }] });
    expect(applyTurn(p, "reply", turn({ mismatches: [mismatch({})] }), stamp).mismatches.map((m) => m.status)).toEqual(["dismissed", "resolved"]);
  });
});

describe("the brief", () => {
  const ready = applyTurn(project({ interpretation: "I will shoot 20 products" }), "interpretation", turn({
    found: [found("count", "12 products")], mismatches: [mismatch({})], questions: [question("style")],
  }), stamp);

  it("keeps only lines backed by a confirmed fact", () =>
    expect(checkBrief(ready, { overview: "o", deliverables: [{ text: "Photos", topics: ["count"] }, { text: "Video", topics: ["video"] }], acceptance: [] }).deliverables).toHaveLength(1));
  it("keeps the freelancer's own lines when it is written again", () => {
    const one = applyBrief(ready, { overview: "o", deliverables: [{ text: "Photos", topics: ["count"] }], acceptance: [] }, stamp);
    one.brief!.deliverables[0] = { ...one.brief!.deliverables[0], text: "12 edited photos", origin: "freelancer" };
    const two = applyBrief(one, { overview: "new", deliverables: [{ text: "Fresh", topics: ["count"] }], acceptance: [] }, stamp);
    expect(two.brief!.deliverables.map((d) => d.text)).toEqual(["Fresh", "12 edited photos"]);
  });
  it("keeps the freelancer's private assumptions out of the document", () => {
    const assumed = { ...ready, mismatches: [{ ...mismatch({ kind: "unsupported_assumption" }), id: "x", status: "open" as const }] };
    const md = briefMarkdown(assumed);
    expect(md).not.toContain("20 products");
    expect(md).toContain('(client: "12 products")');
  });
  it("leaves out a reading the client contradicts, also when the freelancer keeps it", () => {
    expect(briefMarkdown(ready)).not.toContain("20 products");
    const kept = { ...ready, mismatches: ready.mismatches.map((m) => ({ ...m, status: "dismissed" as const })) };
    expect(assumptions(kept)).toHaveLength(1);
    expect(briefMarkdown(kept)).not.toContain("20 products");
  });
  it("does not show the freelancer's reading to the client", () => expect(questionsMessage(ready)).not.toContain("20 products"));
});

describe("Gemini boundary", () => {
  it("removes contact details but keeps prices and dates", () =>
    expect(redactPii("Call 98765 43210 or a@b.com, budget Rs 1,50,000 by 2027-03-01")).toBe("Call [phone] or [email], budget Rs 1,50,000 by 2027-03-01"));
  it("names a bad key even though Google returns 400", () =>
    expect(classify(Object.assign(new Error("API key not valid"), { status: 400 }))).toBe("bad_key"));
});
