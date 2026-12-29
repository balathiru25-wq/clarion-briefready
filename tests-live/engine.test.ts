// The rules ported from the Python engine, with real Gemini calls on requests from unfamiliar fields.
// Set REPORT to a file name to keep what each conversation led to, so two versions of the engine can be compared.
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { evidenceMessages } from "@/lib/agent/check";
import { runTurn } from "@/lib/agent/run";
import { AiError } from "@/lib/ai/gemini";
import { blankProject, pendingProposals, type Message, type Project } from "@/lib/state/project";
import { findSource } from "@/lib/validation/evidence";

beforeAll(() => process.loadEnvFile(".env.local"));
let n = 0;
const stamp = () => ({ newId: () => `id${++n}`, now: new Date().toISOString() });
async function patient<T>(call: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof AiError && (err.code === "busy" || err.code === "rate_limit")) || tries === 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 12_000));
    }
  }
}
const lines: string[] = [];
async function turn(p: Project, event: "request" | "reply", step: string) {
  const next = takeTurn(p, event, (await patient(() => runTurn(p, event))).output, stamp());
  for (const f of next.facts.filter((x) => x.status === "confirmed")) expect(findSource(evidenceMessages(next), f.quote ?? ""), `no evidence for "${f.text}"`).toBeTruthy();
  lines.push(
    `\n== ${next.id}, ${step} [${next.kind}]`,
    ...next.facts.map((f) => `  ${f.status}/${f.nature}: ${f.text}${f.quote ? ` <${f.quote}>` : ""}`),
    ...pendingProposals(next).map((x) => `  PROPOSED ${x.kind}: ${x.fact.status}/${x.fact.nature} ${x.fact.text} <${x.fact.quote}>`),
    ...next.details.filter((d) => d.offer).map((d) => `  OFFER ${d.label}: ${d.value} -> ${d.offer?.value}`),
    ...next.mismatches.filter((m) => m.status === "open").map((m) => `  CLASH ${m.clientQuote} / ${m.otherClientQuote}`),
    ...next.questions.map((q) => `  ${q.status}: ${q.question}`),
  );
  return next;
}
const begin = (id: string, text: string): Project => ({ ...blankProject(id, new Date().toISOString()), messages: [{ id: "m0", kind: "request", text, at: "" } as Message], pending: "request" });
const reply = (p: Project, text: string): Project => ({ ...p, messages: [...p.messages, { id: `r${++n}`, kind: "reply", text, at: "" }], pending: "reply" });

describe.concurrent("unfamiliar requests, before and after the port", () => {
  it("choir robes: the same amount in other words, an undecided point, a correction and new work", async () => {
    let p = await turn(begin("robes", "Our church choir needs 24 robes stitched. My budget is ₹25,000. We need them within two weeks. No zips please, only buttons."), "request", "request");
    p = await turn(reply(p, "Budget is 25k like I said, and 14 days is the limit. The lining we will decide later. Actually it is 30 robes, not 24. Can you also embroider our logo?"), "reply", "reply");
    expect(pendingProposals(p).some((x) => /embroider/i.test(x.fact.text) && x.kind === "scope")).toBe(true);
    expect(p.facts.some((f) => f.status === "confirmed" && /\b30\b/.test(f.text))).toBe(false);
  });
  it("wooden boat: two statements that cannot both hold", async () => {
    const p = await turn(begin("boat", "I have a 1962 wooden fishing boat to restore. Paint the whole outside blue. I want the bare wood grain to stay visible on the whole outside, no paint anywhere. It should float again by June."), "request", "request");
    expect(p.facts.some((f) => f.status === "confirmed" && f.nature === "requirement" && /blue/i.test(f.text))).toBe(false);
  });
  it("oral history: a vague reply settles nothing", async () => {
    let p = await turn(begin("history", "Please record interviews with 12 old weavers in our village before they forget everything. Something like a small book at the end maybe."), "request", "request");
    const agreed = p.facts.filter((f) => f.status === "confirmed").length;
    p = await turn(reply(p, "hmm whatever you think, not sure really, we will see about the book"), "reply", "reply");
    expect(p.facts.filter((f) => f.status === "confirmed").length).toBeLessThanOrEqual(agreed);
    expect(pendingProposals(p).some((x) => x.fact.status === "confirmed" && /book/i.test(x.fact.text) && x.fact.nature === "requirement")).toBe(false);
  });
}, 150_000);

afterAll(() => {
  if (process.env.REPORT) writeFileSync(process.env.REPORT, lines.join("\n"));
  else console.log(lines.join("\n"));
});
