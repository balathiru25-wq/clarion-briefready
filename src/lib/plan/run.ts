import { describe, planLimits, PREFERENCE_RULES, type Preferences } from "@/lib/account/preferences";
import { askChecked, redactProject, said } from "@/lib/agent/run";
import { byPriority, questionLimit } from "@/lib/agent/priority";
import { openTopics } from "@/lib/preview/check";
import { clientMessages, type Project } from "@/lib/state/project";
import { checkPlan, isClientOnly, timesAsked, type CheckedPlan } from "./check";
import { PLAN_SCHEMA, PlanOutput } from "./contract";
import { PLAN_SYSTEM } from "./prompt";

/** A message that greets, shows the freelancer is in charge and asks what matters needs no second call, even if a line was left out of it. */
const sendable = (p: Project, out: CheckedPlan) => Boolean(out.opening) && out.items.some((i) => i.route === "ask" || i.route === "show") && (p.decisions.length > 0 || out.items.some((i) => i.route === "decide"));

export function runPlan(input: Project, preferences?: Preferences): Promise<{ output: CheckedPlan; dropped: number }> {
  const p = redactProject(input);
  const limits = planLimits(preferences, questionLimit(p));
  const context = JSON.stringify({
    ...describe(preferences),
    mostImportantFirst: byPriority(p, openTopics(p), (f) => f.topic).map((f) => f.topic),
    questionLimit: limits.questions,
    clientMessages: clientMessages(p).map(said),
    alreadySent: p.messages.filter((m) => m.kind === "sent").map((m) => m.text),
    freelancerReading: p.interpretation || null,
    confirmed: p.facts.filter((f) => f.status === "confirmed").map((f) => ({ topic: f.topic, text: f.text })),
    alreadyDecided: p.decisions.map((d) => d.text),
    openTopics: openTopics(p).map((f) => ({ topic: f.topic, status: f.status, text: f.text, quote: f.quote, why: f.why, importance: f.importance, clientOnly: isClientOnly(p, f.topic), ...(timesAsked(p, f.topic) ? { alreadyAsked: timesAsked(p, f.topic) } : {}) })),
    investigated: p.agent.triage.map(({ topic, risk, handler }) => ({ topic, risk: p.agent.risks[topic] ?? risk, handler })),
    waysToBuild: p.agent.alternatives.map((a) => ({ topic: a.topic, decision: a.decision, question: a.question, options: a.options.map((o) => o.title) })),
    openQuestions: p.questions.filter((q) => q.status === "open").map((q) => ({ topic: q.topic, question: q.question, options: q.options.map((o) => o.label) })),
  });
  return askChecked({ system: `${PLAN_SYSTEM}\n\n${PREFERENCE_RULES}`, jsonSchema: PLAN_SCHEMA, schema: PlanOutput, input: context }, (raw) => checkPlan(p, raw, limits), (out) => sendable(p, out));
}
