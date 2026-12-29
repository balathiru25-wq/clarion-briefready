// What the agent keeps about a project besides the client's requirements: proposals, alternatives, readiness, history and counts.
import { z } from "zod";

/** How far the agent goes without being asked. Nothing in any mode replaces the freelancer's approval. See lib/agent/authority. */
export const Mode = z.enum(["manual", "assisted", "autonomous"]);
export type Mode = z.infer<typeof Mode>;

/** What kind of statement a client's sentence is. Only a requirement asks for something to be built. */
export const Nature = z.enum([
  "requirement",
  "exclusion", // the client said they do not want it
  "practice", // how the business works today
  "reference", // about another business, or something the client likes elsewhere
]);
export type Nature = z.infer<typeof Nature>;

export const IMPACTS = ["scope", "cost", "timeline", "security", "effort", "rework"] as const;
export const Risk = z.enum(["blocking", "judgement", "deferrable"]);
export type Risk = z.infer<typeof Risk>;
export const Handler = z.enum(["evidence", "freelancer", "client", "demonstrate", "defer"]);
export type Handler = z.infer<typeof Handler>;

export const Triage = z.object({ topic: z.string(), risk: Risk, handler: Handler, affects: z.array(z.enum(IMPACTS)), reason: z.string() });
export type Triage = z.infer<typeof Triage>;

const Level = z.enum(["low", "medium", "high"]);
/** Different things that could be built from the same words, and the one decision that separates them. */
export const Alternatives = z.object({
  topic: z.string(),
  quote: z.string(), // empty when the client never mentioned it
  decision: z.string(),
  question: z.string(),
  options: z.array(
    z.object({ title: z.string(), works: z.string(), complexity: Level, effort: Level, dependencies: z.array(z.string()), consequence: z.string() }),
  ),
});
export type Alternatives = z.infer<typeof Alternatives>;

/** Something the AI concludes from the client's words. Never a requirement. */
export const Inference = z.object({ topic: z.string(), text: z.string(), quote: z.string() });

/** A claim in the freelancer's reading that the client's words support. */
export const Match = z.object({ topic: z.string(), freelancerQuote: z.string(), clientQuote: z.string() });

export const STAGES = ["draft", "discussion", "estimation", "development", "approved"] as const;
export const Stage = z.enum(STAGES);
export type Stage = z.infer<typeof Stage>;

export const Activity = z.object({
  id: z.string(),
  at: z.string(),
  by: z.enum(["agent", "you", "client"]),
  text: z.string(),
});
export type Activity = z.infer<typeof Activity>;

/** One uncertainty from the moment it was found until it was settled. Counts on screen come only from these. */
export const Tracked = z.object({
  topic: z.string(),
  initial: z.boolean(),
  settledBy: z.enum(["evidence", "judgement", "client", "merged"]).nullable(),
});
export type Tracked = z.infer<typeof Tracked>;

export const DEFAULT_QUESTION_BUDGET = 3;
export const MAX_ACTIVITY = 250;
