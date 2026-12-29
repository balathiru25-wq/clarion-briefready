import { describe, PREFERENCE_RULES, type Preferences } from "@/lib/account/preferences";
import { askChecked, redactProject, said } from "@/lib/agent/run";
import { isClientOnly } from "@/lib/plan/check";
import { clientMessages, type Project } from "@/lib/state/project";
import { checkInvestigation, toExamine, type Investigation } from "./check";
import { INVESTIGATE_SCHEMA, INVESTIGATE_SYSTEM, InvestigateOutput } from "./contract";

export function runInvestigation(input: Project, preferences?: Preferences): Promise<{ output: Investigation; dropped: number }> {
  const p = redactProject(input);
  const { open, features } = toExamine(p);
  const context = JSON.stringify({
    ...describe(preferences),
    clientMessages: clientMessages(p).map(said),
    freelancerReading: p.interpretation || null,
    confirmed: p.facts.filter((f) => f.status === "confirmed").map(({ topic, text, quote, nature }) => ({ topic, text, quote, nature })),
    confirmedFeatures: features.map(({ topic, text, quote }) => ({ topic, text, quote })),
    freelancerDecisions: p.decisions.map((d) => d.text),
    openTopics: open.map((f) => ({ topic: f.topic, status: f.status, text: f.text, quote: f.quote, why: f.why, importance: f.importance, clientOnly: isClientOnly(p, f.topic) })),
  });
  return askChecked({ system: `${INVESTIGATE_SYSTEM}\n\n${PREFERENCE_RULES}`, jsonSchema: INVESTIGATE_SCHEMA, schema: InvestigateOutput, input: context }, (raw) => checkInvestigation(p, raw));
}
