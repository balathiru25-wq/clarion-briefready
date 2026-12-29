// Runs the whole reasoning workflow with real Gemini calls for five kinds of client. Needs GEMINI_API_KEY in .env.local.
// The checks are rules that must hold whatever the AI writes. The printed report is for reading.
import { beforeAll, describe, expect, it } from "vitest";
import { counts } from "@/lib/agent/activity";
import { takeTurn } from "@/lib/agent/apply";
import { makesCommitment } from "@/lib/agent/authority";
import { evidenceMessages } from "@/lib/agent/check";
import { approve } from "@/lib/agent/propose";
import { openPoints, readiness } from "@/lib/agent/readiness";
import { runBrief, runTurn } from "@/lib/agent/run";
import { AiError } from "@/lib/ai/gemini";
import { nextStep } from "@/lib/agent/workspace";
import { exclusions, factsWith } from "@/lib/export/text";
import { applyInvestigation } from "@/lib/investigate/check";
import { runInvestigation } from "@/lib/investigate/run";
import { applyPlan, applyVague, markSent, noReply, planMessage } from "@/lib/plan/flow";
import { readReply } from "@/lib/plan/reply";
import { runPlan } from "@/lib/plan/run";
import { openTopics } from "@/lib/preview/check";
import { newAgentState, pendingProposals, type Project, type TurnEvent } from "@/lib/state/project";
import { findSource } from "@/lib/validation/evidence";

beforeAll(() => process.loadEnvFile(".env.local"));
let n = 0;
const stamp = () => ({ newId: () => `id${++n}`, now: new Date().toISOString() });
const begin = (text: string): Project => ({
  id: "live", schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title: "Live", titleEdited: false, messages: [{ id: "m0", kind: "request", text, at: "" }], interpretation: "",
  facts: [], mismatches: [], questions: [], suggestions: [], next: null, brief: null, plan: null, decisions: [], preview: null,
  agent: newAgentState(), revision: 0, pending: "request", createdAt: "", updatedAt: "",
});

/** The free tier allows few calls a minute, so a busy answer is waited out instead of failing the run. */
async function patient<T>(call: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof AiError && (err.code === "busy" || err.code === "rate_limit")) || tries === 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 15_000));
    }
  }
}

/** Rules that hold after every step. */
function holds(p: Project) {
  const messages = evidenceMessages(p);
  for (const f of p.facts.filter((x) => x.status === "confirmed")) expect(findSource(messages, f.quote ?? ""), `no evidence for "${f.text}"`).toBeTruthy();
  for (const x of pendingProposals(p)) expect(findSource(messages, x.fact.quote ?? "")).toBeTruthy();
  return p;
}
const turn = async (p: Project, event: TurnEvent) => holds(takeTurn(p, event, (await patient(() => runTurn(p, event))).output, stamp()));
const investigate = async (p: Project) => holds(applyInvestigation(p, (await patient(() => runInvestigation(p))).output, stamp()));
async function reply(p: Project, text: string) {
  const saved = JSON.stringify(p.facts.filter((f) => f.status === "confirmed").map((f) => [f.topic, f.text]).sort());
  const next = await turn({ ...p, messages: [...p.messages, { id: `r${++n}`, kind: "reply", text, at: "" }], pending: "reply" }, "reply");
  const before = JSON.parse(saved) as [string, string][];
  // A confirmed point may be questioned, never rewritten or added to, before approval.
  for (const f of next.facts.filter((x) => x.status === "confirmed" && x.nature !== "practice" && x.nature !== "reference")) expect(before).toContainEqual([f.topic, f.text]);
  return next;
}
const approveAll = (p: Project) => pendingProposals(p).reduce((q, x) => approve(q, x.id, stamp()), p);
async function send(p: Project) {
  const planned = applyPlan(p, (await patient(() => runPlan(p))).output, stamp());
  const message = planMessage(planned);
  expect(message.questions.length).toBeLessThanOrEqual(p.agent.questionBudget);
  expect(message.decisions.some((d) => makesCommitment(d.say))).toBe(false);
  return { p: message.text ? markSent(planned, message, stamp()) : planned, message };
}

const lines: Record<string, string[]> = {};
function report(name: string, step: string, p: Project, extra: string[] = []) {
  (lines[name] ??= [`\n===== ${name}`]).push(
    `--- ${step}`,
    ...factsWith(p, "confirmed").map((f) => `  confirmed: ${f.text}  <${f.quote}>`),
    ...exclusions(p).map((f) => `  not wanted: ${f.text}  <${f.quote}>`),
    ...p.facts.filter((f) => f.nature === "practice" || f.nature === "reference").map((f) => `  background: ${f.text}  <${f.quote}>`),
    ...pendingProposals(p).map((x) => `  PROPOSED ${x.kind}/${x.origin}: ${x.fact.text} [${x.fact.status}, ${x.fact.nature}] <${x.fact.quote}> ${x.impact}`),
    ...p.mismatches.filter((m) => m.status === "open").map((m) => `  ${m.kind}: ${m.freelancerQuote || m.clientQuote} | ${m.explanation}`),
    ...openPoints(p).map((x) => `  open ${x.risk}/${x.handler}: ${x.fact.text}${x.fact.quote ? ` <${x.fact.quote}>` : ""}`),
    `  next: ${nextStep(p).title}; supports ${readiness(p).supported}`,
    ...extra,
  );
}
const done = (name: string) => console.log(lines[name].join("\n"));
const ways = (p: Project) => p.agent.alternatives.flatMap((a) => [`  WAYS ${a.decision} -> ${a.question}`, ...a.options.map((o) => `     ${o.title}: ${o.works} (${o.complexity}/${o.effort}; ${o.dependencies.join(", ")})`)]);

describe.concurrent("five kinds of client", () => {
  it("bakery: contradicts themselves, then settles it", async () => {
    let p = await turn(begin("Hi! I want a simple one page site for my bakery. It needs separate pages for cakes, breads and catering. People should be able to order. We don't want online payment, customers pay at pickup. Before Pongal please."), "request");
    p = await investigate(p);
    report("bakery", "request and investigation", p, ways(p));
    expect(p.mismatches.some((m) => m.kind === "client_conflict")).toBe(true);
    expect(factsWith(p, "confirmed").some((f) => /payment/i.test(f.text) && !/no |not |without|pickup/i.test(f.text))).toBe(false);
    p = await reply(p, "Ok separate pages then, forget the one page idea. For orders they message us on WhatsApp and my sister replies.");
    report("bakery", "reply", p);
    p = approveAll(p);
    p = { ...p, brief: null };
    const brief = await patient(() => runBrief(p));
    report("bakery", "approved", p, brief.deliverables.map((d) => `  deliverable: ${d.text}`));
    expect(brief.deliverables.some((d) => /online payment/i.test(d.text) && !/no |without/i.test(d.text))).toBe(false);
    done("bakery");
  });

  it("gym: exclusions, a partial answer and new work", async () => {
    let p = await turn(begin("Need a website for my gym in Coimbatore. Show our class timetable, trainers and membership plans. No mobile app and no login for members. Should look energetic."), "request");
    const sent = await send(p);
    report("gym", "request and message", sent.p, [`  MESSAGE: ${sent.message.text}`, ...sent.message.questions.map((q) => `  covers: ${q.covers.join(", ") || "-"}`)]);
    expect(p.facts.some((f) => f.nature === "exclusion" && /app|login/i.test(f.text))).toBe(true);
    p = await reply(sent.p, "Timetable changes every month, I will update it myself. Not sure about the photos, will tell you later. Also can you add a diet plan section where members track their calories?");
    report("gym", "partial reply with new work", p);
    expect(pendingProposals(p).some((x) => x.kind === "scope")).toBe(true);
    done("gym");
  });

  it("dental clinic: one phrase, two different products", async () => {
    let p = await turn(begin("We are a dental clinic with 3 doctors. We want online appointment booking on our website. The clinic next door uses Practo and their patients like it. Right now patients call and the receptionist writes it in a register."), "request");
    p = await investigate(p);
    report("dental", "request and investigation", p, ways(p));
    expect(p.agent.alternatives.length).toBeGreaterThan(0);
    expect(factsWith(p, "confirmed").some((f) => /practo|register/i.test(f.text))).toBe(false);
    const sent = await send(p);
    const reading = readReply(sent.p, "ok fine");
    const before = factsWith(sent.p, "confirmed").length;
    if (reading.kind === "vague") p = applyVague(sent.p, "ok fine", reading.bare, stamp());
    expect(reading.kind).toBe("vague");
    expect(factsWith(p, "confirmed")).toHaveLength(before);
    report("dental", "message, then only “ok fine”", p, [`  MESSAGE: ${sent.message.text}`]);
    done("dental");
  });

  it("logistics: today's habits are not requests, and the client goes quiet", async () => {
    let p = await turn(begin("We run 14 trucks between Chennai and Bangalore. Today drivers call the office at every stop and we write it in Excel. Customers keep calling to ask where their load is. We want something so customers can see where the load is. Maybe SMS alerts later if the budget allows."), "request");
    p = { ...p, interpretation: "I will build a live GPS map that updates every few seconds, with a customer login. Drivers will use an Android app." };
    p = await turn(p, "interpretation");
    report("logistics", "request and reading", p, p.agent.matches.map((m) => `  match: ${m.freelancerQuote} = ${m.clientQuote}`));
    expect(factsWith(p, "confirmed").some((f) => /excel|sms/i.test(f.text))).toBe(false);
    const first = await send(p);
    const confirmed = factsWith(first.p, "confirmed").length;
    let quiet = noReply(first.p);
    if (quiet.plan?.stage === "nudge") quiet = noReply(markSent(quiet, planMessage(quiet), stamp()));
    expect(quiet.plan?.stage).toBe("stalled");
    expect(factsWith(quiet, "confirmed")).toHaveLength(confirmed);
    report("logistics", "no reply twice", quiet, [`  MESSAGE: ${first.message.text}`, `  counts: ${JSON.stringify(counts(quiet))}`]);
    done("logistics");
  });

  it("stock software for a hardware shop: a correction and an indirect answer", async () => {
    let p = await turn(begin("I own a hardware shop with around 4000 items. I need software to track stock. My nephew showed me Tally but it is too much for us. It should work on the shop computer. There is no internet in the godown."), "request");
    p = await investigate(p);
    report("stock software", "request and investigation", p, ways(p));
    p = await reply(p, "Actually two computers, one is at the billing counter. When a customer buys, the boy at the counter writes a bill by hand and in the evening I subtract it from my notebook. I want that subtracting to stop.");
    report("stock software", "reply", p);
    expect(pendingProposals(p).length).toBeGreaterThan(0);
    p = approveAll(p);
    const sent = openTopics(p).length ? await send(p) : null;
    report("stock software", "approved", p, [`  MESSAGE: ${sent?.message.text}`, `  counts: ${JSON.stringify(counts(sent?.p ?? p))}`]);
    done("stock software");
  });
}, 170_000);
