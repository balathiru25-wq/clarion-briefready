// The part of a profile that is sent with an AI request, and how it is described to the AI.
import { z } from "zod";
import { DEFAULT_QUESTION_BUDGET } from "@/lib/state/agent";
import { redactPii } from "@/lib/ai/redact";
import { AiPreferences, AUTONOMY, MAX_MEMORIES, MAX_MEMORY_LENGTH, TONES, type Memory, type Profile } from "./profile";

export const Preferences = z.object({
  ai: AiPreferences,
  role: z.string().max(80),
  services: z.array(z.string().max(60)).max(20),
  stack: z.array(z.string().max(60)).max(20),
  remembered: z.array(z.string().max(MAX_MEMORY_LENGTH)).max(MAX_MEMORIES),
});
export type Preferences = z.infer<typeof Preferences>;

export const toPreferences = (p: Profile, memories: Memory[]): Preferences => ({
  ai: { ...p.ai, language: p.ai.language || p.language },
  role: p.role,
  services: p.services,
  stack: p.stack,
  remembered: memories.map((m) => m.text),
});

/** Leaves out anything not set, so an empty profile changes nothing about a request. */
export function describe(prefs: Preferences | undefined): Record<string, unknown> {
  if (!prefs) return {};
  const { ai } = prefs;
  const all = {
    role: prefs.role,
    services: prefs.services,
    tools: prefs.stack,
    toneOfMessages: ai.tone && TONES[ai.tone],
    languageOfNotesToFreelancer: ai.language,
    designTaste: ai.design,
    howMuchToDecide: ai.autonomy && AUTONOMY[ai.autonomy],
    remembered: prefs.remembered,
  };
  const set = Object.entries(all).filter(([, v]) => v.length > 0);
  if (set.length === 0) return {};
  return { freelancerPreferences: JSON.parse(redactPii(JSON.stringify(Object.fromEntries(set)))) };
}

export const PREFERENCE_RULES = `"freelancerPreferences", when present, describes how this freelancer likes to work. It is not from the client. Use it only for tone, how much to decide, and which suggestion to prefer. Client messages and confirmed facts always win over it. Never present a preference as something the client said, and never quote it as evidence. "languageOfNotesToFreelancer" applies only to text the freelancer reads.`;

/** Limits that hold even when the AI ignores the preference. */
export const planLimits = (prefs?: Preferences, budget = DEFAULT_QUESTION_BUDGET) => ({
  decisions: prefs?.ai.autonomy === "ask_more" ? 1 : 3,
  questions: Math.min(budget, prefs?.ai.clarification === "one" ? 1 : prefs?.ai.clarification === "two" ? 2 : budget),
});
