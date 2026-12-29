import { describe, expect, it } from "vitest";
import { newAgentState } from "@/lib/state/project";
import { checkTurn } from "@/lib/agent/check";
import type { TurnOutput } from "@/lib/agent/contract";
import { applyTurn } from "@/lib/agent/apply";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import type { PreviewOutput } from "@/lib/preview/contract";
import { previewContext } from "@/lib/preview/run";
import { packPreview, unpackPreview } from "@/lib/share/link";
import { buildReply, isPreviewReply, wantedText } from "@/lib/share/reply";
import { Project, type Fact, type Flaw } from "@/lib/state/project";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "now" };
const fact = (topic: string, status: Fact["status"], quote?: string): Fact => ({
  id: topic, topic, text: topic, status, quote, addedAfterOriginal: false, category: "scope", importance: "important", why: "", nature: "requirement",
});
const project = (over: Partial<Project> = {}): Project => ({
  id: "p", schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title: "Bakery", titleEdited: false,
  messages: [{ id: "m1", kind: "request", text: "A modern website for my bakery with a way to order. Launch in March.", at: "" }],
  interpretation: "PRIVATE reading", mismatches: [], questions: [], suggestions: [],
  facts: [fact("ordering", "unclear", "a way to order"), fact("style", "unclear", "modern"), fact("payment", "missing"), fact("launch", "confirmed", "Launch in March")],
  next: null, brief: null, plan: null, decisions: [], preview: null, agent: newAgentState(), revision: 1, pending: null, createdAt: "", updatedAt: "", ...over,
});
type Raw = PreviewOutput["flaws"][number];
const raw = (over: Partial<Raw> = {}): Raw => ({
  topic: "ordering", label: "How to order", part: "action", quote: "a way to order", bad: "Please phone us",
  why: "A phone counts.", ask: "How should people order?", options: ["Online basket", "Order form"], theme: "bare", ...over,
});
const check = (flaws: Raw[], p = project(), surface: "page" | "cards" = "page") => checkPreview(p, { surface, flaws });
const flaw = (over: Partial<Flaw> = {}): Flaw => ({ ...raw(), id: "f1", on: true, ...over });
const turn = (over: Partial<TurnOutput>): TurnOutput => ({
  title: "", kind: "", details: [], reply: "", found: [], gaps: [], mismatches: [], matches: [], questions: [], undecided: [], suggestions: [], next: { action: "write_brief", reason: "" }, ...over,
});

describe("creating flaws", () => {
  it("still opens projects saved before previews existed", () => {
    const old: Partial<Project> = project();
    delete old.preview;
    expect(Project.parse(old).preview).toBeNull();
  });
  it("keeps a flaw backed by the client's words, or by silence on a missing topic", () => {
    const { output, problems } = check([raw(), raw({ topic: "payment", part: "payment", quote: "" })]);
    expect(problems).toEqual([]);
    expect(output.flaws).toHaveLength(2);
  });
  it.each([
    ["a confirmed topic", raw({ topic: "launch", quote: "Launch in March" })],
    ["an unknown topic", raw({ topic: "parking", quote: "" })],
    ["words the client never used", raw({ quote: "an online shop" })],
    ["an unclear topic without a quote", raw({ quote: "" })],
    ["an invented web address", raw({ bad: "Order at free-bakery.example.com" })],
    ["a single option", raw({ options: ["Online basket"] })],
  ])("drops %s", (_, f) => {
    const { output, problems } = check([f]);
    expect(output.flaws).toEqual([]);
    expect(problems).toHaveLength(1);
  });
  it("drops a skipped question", () => {
    const q = { id: "q", topic: "ordering", question: "", why: "", risk: "", importance: "nice" as const, options: [], status: "skipped" as const };
    expect(check([raw()], project({ questions: [q] })).output.flaws).toEqual([]);
  });
  it("uses each page part once, but allows many cards", () => {
    const two = [raw(), raw({ topic: "payment", quote: "" })];
    expect(check(two).output.flaws).toHaveLength(1);
    expect(check(two, project(), "cards").output.flaws.map((f) => f.part)).toEqual(["card", "card"]);
  });
  it("splits a vague word into related topics only while showing taste, and only with the client's words", () => {
    const photos = raw({ topic: "photo-style", part: "photos", quote: "modern" });
    const item = { topic: "style", label: "", question: "", answer: "open" as const, options: [], covers: [], route: "show" as const, say: "", reason: "" };
    const plan = { opening: "", showLine: "", nudge: "", whichPart: "", items: [item], stage: "first" as const, draft: true, revision: 1, at: "" };
    expect(check([photos]).output.flaws).toEqual([]);
    expect(check([photos], project({ plan })).output.flaws).toHaveLength(1);
    expect(check([{ ...photos, quote: "" }], project({ plan })).output.flaws).toEqual([]);
    expect(check([{ ...photos, topic: "launch" }], project({ plan })).output.flaws).toEqual([]);
  });
  it("never sends the freelancer's reading to Gemini", () => expect(previewContext(project())).not.toContain("PRIVATE"));
  it("switches a flaw off once its topic is confirmed", () => {
    const before = applyPreview(project(), { surface: "page", flaws: [raw(), raw({ topic: "style", part: "look", quote: "modern" })] }, stamp);
    const after = applyTurn(before, "reply", turn({ found: [{ topic: "ordering", category: "scope", text: "", status: "confirmed", quote: "a way to order", why: "", nature: "requirement", relation: "answers", impact: "" }] }), stamp);
    expect(liveFlaws(before)).toHaveLength(2);
    expect(liveFlaws(after).map((f) => f.topic)).toEqual(["style"]);
  });
});

describe("the client link", () => {
  it("keeps the client's language and leaves internal data out", async () => {
    const code = await packPreview({ surface: "page", flaws: [flaw({ label: "ஆர்டர்", topic: "secret-topic" })] });
    const shared = await unpackPreview(code);
    expect(shared).toMatchObject({ surface: "page", flaws: [{ label: "ஆர்டர்", options: ["Online basket", "Order form"] }] });
    expect(JSON.stringify(shared)).not.toMatch(/secret-topic|A phone counts/);
  });
  it("removes phone numbers and emails", async () => {
    const shared = await unpackPreview(await packPreview({ surface: "cards", flaws: [flaw({ quote: "call 98765 43210 or a@b.com" })] }));
    expect(shared?.flaws[0].quote).toBe("call [phone] or [email]");
  });
  it("refuses a link that was cut short or changed", async () => {
    const code = await packPreview({ surface: "page", flaws: [flaw(), flaw({ id: "f2", bad: "Pay by cheque" })] });
    expect(await unpackPreview(code.slice(0, -12))).toBeNull();
    expect(await unpackPreview("not a link!")).toBeNull();
    expect(await unpackPreview("")).toBeNull();
  });
  it("refuses a small link that unpacks to something huge", async () => {
    const huge = new Blob([`["${"a".repeat(5_000_000)}"]`]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const code = Buffer.from(await new Response(huge).arrayBuffer()).toString("base64url");
    expect(code.length).toBeLessThan(20_000);
    expect(await unpackPreview(code)).toBeNull();
  });
});

describe("the client's reply", () => {
  const flaws = [flaw(), flaw({ id: "f2", label: "Payment" }), flaw({ id: "f3", label: "Photos" }), flaw({ id: "f4", label: "Hours" })];
  const reply = buildReply(flaws, { f1: "Online basket", f2: null });

  it("reads like a normal message", () =>
    expect(reply).toBe(
      'My feedback on the preview:\n1. How to order. Not that: "Please phone us". I want: Online basket\n2. Payment. Not sure yet.\nNot answered: Photos, Hours',
    ));
  it("keeps typed answers on one line", () =>
    expect(buildReply([flaw()], { f1: "By phone\n\nor in the shop" })).toContain("I want: By phone or in the shop"));
  it("is recognised after a chat app adds a name or joins the lines", () => {
    expect(isPreviewReply(`[28/12, 10:02] Asha: ${reply}`)).toBe(true);
    expect(isPreviewReply("Yes, online basket")).toBe(false);
    expect(wantedText(reply.replaceAll("\n", " "))).toBe("Online basket");
  });
  it("counts what they want, never what they rejected or left open", () => {
    expect(wantedText(`${reply}\nAlso, we close on Mondays`)).toBe("Online basket\nAlso, we close on Mondays");
    const p = project();
    p.messages.push({ id: "m2", kind: "reply", text: reply, at: "" });
    const found = (topic: string, quote: string) => ({ topic, category: "scope" as const, text: topic, status: "confirmed" as const, quote, why: "", nature: "requirement" as const, relation: "answers" as const, impact: "" });
    const { output } = checkTurn(p, turn({ found: [found("ordering", "Online basket"), found("phone", "Please phone us"), found("photos", "Photos")] }));
    expect(output.found.map((f) => f.topic)).toEqual(["ordering"]);
    const facts = applyTurn(p, "reply", output, stamp).facts;
    expect(facts.find((f) => f.topic === "ordering")).toMatchObject({ source: "client_choice", messageId: "m2" });
  });
});
