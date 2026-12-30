// The example at /demo: prepared answers that must hold up against the same rules as real ones.
import { describe, expect, it } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { reviewRef } from "@/lib/agent/interaction";
import { approve, briefProblem } from "@/lib/agent/propose";
import { exampleAnswer, exampleProject, REPLY, REQUEST } from "@/lib/demo/answers";
import { briefMarkdown, exclusions, factsWith, openFacts } from "@/lib/export/text";
import { currentLayout } from "@/lib/preview/adapt";
import { liveFlaws } from "@/lib/preview/apply";
import { readAnswers } from "@/lib/share/read";
import { buildReply } from "@/lib/share/reply";
import { pendingProposals, type Project } from "@/lib/state/project";

let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-30T09:00:00.000Z" };
const topics = (list: { topic: string }[]) => list.map((f) => f.topic).sort();
const approveAll = (p: Project) => pendingProposals(p).reduce((x, y) => approve(x, y.id, stamp), p);
const withReply = (p: Project) => {
  const asked: Project = { ...p, messages: [...p.messages, { id: stamp.newId(), kind: "reply", text: REPLY, at: stamp.now }], pending: "reply" };
  const answer = exampleAnswer("respond", asked) as ReturnType<typeof checkTurn>;
  expect(answer.problems).toEqual([]);
  return takeTurn(asked, "reply", answer.output, stamp);
};

describe("the example project", () => {
  const start = exampleProject(stamp);
  it("separates what is confirmed, unclear and missing", () => {
    if (process.env.SHOW) console.log(JSON.stringify(start.facts.map((f) => [f.topic, f.status, f.nature, f.text, f.why]), null, 1), start.questions.map((q) => [q.status, q.question]), start.agent.later);
    expect(topics(factsWith(start, "confirmed"))).toEqual(["custom-cakes", "website"]);
    expect(topics(openFacts(start))).toEqual(["budget", "delivery", "exact-deadline", "like-big-brands", "modern", "ordering-method", "payment-method", "quickly", "simple"]);
    expect(start.facts.find((f) => f.topic === "background-whatsapp-orders")?.nature).toBe("practice");
  });
  it("does not read the Pongal question as a deadline", () => {
    const f = start.facts.find((x) => x.topic === "exact-deadline")!;
    expect(f.status).toBe("unclear");
    expect(briefMarkdown(start)).toContain("Pongal");
  });
  it("quotes only words from the request", () => {
    for (const f of start.facts) if (f.quote) expect(REQUEST).toContain(f.quote);
  });
  it("shows an online checkout that nobody asked for", () => {
    expect(topics(liveFlaws(start))).toEqual(["delivery", "like-big-brands", "payment-method"]);
    expect(JSON.stringify(currentLayout(start))).toContain("Pay now");
  });
  it("changes nothing after the reply until it is approved", () => {
    const read = withReply(start);
    expect(topics(factsWith(read, "confirmed"))).toEqual(["custom-cakes", "website"]);
    expect(topics(pendingProposals(read).map((x) => x.fact))).toEqual(["exact-deadline", "modern", "ordering-method", "payment-method"]);
    const after = approveAll(read);
    if (process.env.SHOW) console.log(briefMarkdown(after));
    expect(topics(exclusions(after))).toEqual(["payment-method"]);
    expect(factsWith(after, "confirmed").map((f) => f.topic)).toContain("ordering-method");
    expect(JSON.stringify(currentLayout(after))).toContain("Order on WhatsApp");
    expect(JSON.stringify(currentLayout(after))).not.toContain("Pay now");
  });
  it("turns a correction of the checkout into an exclusion", () => {
    const flaw = start.preview!.flaws.find((f) => f.topic === "payment-method")!;
    const text = buildReply(start.preview!.flaws, { [flaw.id]: "No online payments" }, { ref: reviewRef(start, true) });
    const turn = readAnswers(start, text)!;
    const said: Project = { ...start, messages: [...start.messages, { id: "r", kind: "reply", text, at: stamp.now }] };
    const after = approveAll(takeTurn(said, "reply", turn, stamp));
    expect(exclusions(after).map((f) => f.text)).toEqual(["No online payments"]);
    expect(after.facts.some((f) => f.topic === "background-whatsapp-orders")).toBe(true);
    expect(JSON.stringify(currentLayout(after))).not.toContain("Pay now");
  });
  it("has a brief that rests on confirmed points", () => {
    expect(briefProblem(start)).toBeNull();
    expect(start.brief!.deliverables.map((d) => d.text)).toEqual(["Bakery website", "Customers can order custom cakes"]);
  });
  it("has no answer for anything else", () => {
    expect(exampleAnswer("assist", start)).toBeNull();
    expect(exampleAnswer("extract", start)).toBeNull();
  });
});
