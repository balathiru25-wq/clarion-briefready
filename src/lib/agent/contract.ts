// What one AI turn returns, as JSON Schema for Gemini and as Zod for checking the reply.
import { z } from "zod";
import { Nature } from "@/lib/state/agent";
import { CATEGORIES, Category, Importance, MismatchKind, NextAction } from "@/lib/state/project";

/** One item the AI got wrong must not cost the whole answer, so it is left out and the rest is kept. */
const listOf = <T extends z.ZodType>(item: T) =>
  z.array(z.unknown()).transform((items, ctx): z.output<T>[] => {
    const good = items.flatMap((i) => {
      const read = item.safeParse(i);
      return read.success ? [read.data] : [];
    });
    if (items.length && !good.length) ctx.addIssue({ code: "custom", message: "no item could be read" });
    return good;
  });

const text = (max: number) => z.string().trim().transform((s) => s.slice(0, max));

export const BriefOutput = z.object({
  overview: text(1600),
  deliverables: z.array(z.object({ text: text(400), topics: z.array(z.string()) })),
  acceptance: z.array(z.object({ text: text(400), topics: z.array(z.string()) })),
});
export type BriefOutput = z.infer<typeof BriefOutput>;

export const TurnOutput = z.object({
  title: text(90).catch(""),
  kind: text(40).catch("").default(""),
  details: z.array(z.object({ label: text(40), value: text(200), quote: text(500) })).catch([]).default([]),
  reply: text(900).catch(""),
  found: listOf(
    z.object({
      topic: text(60),
      category: Category.catch("scope"),
      text: text(400),
      status: z.enum(["confirmed", "unclear"]).catch("unclear"),
      quote: text(500),
      why: text(400).catch(""),
      nature: Nature.catch("requirement").default("requirement"),
      relation: z.enum(["answers", "corrects", "adds", "repeats"]).catch("answers").default("answers"),
      impact: text(300).default(""),
      sameWords: z.array(z.object({ mine: text(80), theirs: text(120) })).catch([]).optional(),
      meaning: text(400).optional(), // set by code only, never taken from the AI as it is
    }),
  ),
  gaps: listOf(
    z.object({
      topic: text(60),
      category: Category.catch("scope"),
      text: text(200),
      importance: Importance.catch("important"),
      why: text(400).catch(""),
    }),
  ).catch([]),
  mismatches: listOf(
    z.object({
      kind: MismatchKind,
      topic: text(60),
      freelancerQuote: text(500),
      clientQuote: text(500),
      otherClientQuote: text(500),
      explanation: text(600),
      consequence: text(300).default(""),
      severity: Importance.catch("important"),
    }),
  ).catch([]),
  matches: listOf(z.object({ topic: text(60), freelancerQuote: text(500), clientQuote: text(500) })).catch([]).default([]),
  questions: listOf(
    z.object({
      topic: text(60),
      question: text(300),
      why: text(400).catch(""),
      risk: text(400).catch(""),
      importance: Importance.catch("important"),
      options: listOf(z.object({ label: text(100), consequence: text(260).catch("") })).catch([]),
    }),
  ).catch([]),
  undecided: z.array(z.object({ topic: text(60), text: text(200), quote: text(500) })).catch([]).default([]),
  suggestions: listOf(z.object({ topic: text(60), text: text(300), reason: text(400) })).catch([]),
  next: NextAction.catch({ action: "ask_client", reason: "" }),
  draft: BriefOutput.optional().catch(undefined), // only with the first request
});
export type TurnOutput = z.infer<typeof TurnOutput>;

export type Json = Record<string, unknown>;
export const str = (description: string): Json => ({ type: "string", description });
export const oneOf = (values: readonly string[], description: string): Json => ({ type: "string", enum: values, description });
export const obj = (properties: Record<string, Json>): Json => ({ type: "object", properties, required: Object.keys(properties) });
export const list = (items: Json, description: string): Json => ({ type: "array", items, description });

const topic = str("short kebab-case key; reuse the existing key when the subject is the same");
// Categories stay a described string: large enums can push a schema over Gemini's size limit.
const category = str(`one of: ${CATEGORIES.join(", ")}`);
const importance = oneOf(Importance.options, "blocker = wrong guess means rebuilding");

export const TURN_SCHEMA: Json = obj({
  title: str("3 to 6 word project title, made of words the client used"),
  kind: str("the sort of job in 1 to 3 words, whatever the field, such as Wedding catering, Legal translation, Drone survey or Website"),
  details: list(
    obj({ label: str("1 to 3 words that suit this job, such as Event date, Guests, Language pair, Venue, Word count, Deadline, Budget"), value: str("the value in a few words, adding nothing to the quote"), quote: str("exact words copied from one client message") }),
    "the facts someone would want on the cover of this project, 3 to 8, only those the client stated",
  ),
  reply: str("one or two sentences to the freelancer on what this message changed"),
  found: list(
    obj({
      topic,
      category,
      text: str("a short plain sentence of your own, adding nothing to the quote. For an exclusion name only what is left out, such as: No one-page site"),
      status: oneOf(["confirmed", "unclear"], "unclear when two people could build different things from it"),
      quote: str("exact words copied from one client message"),
      why: str("if unclear, what the words could mean; otherwise empty"),
      nature: oneOf(Nature.options, "requirement = wants it made; exclusion = does not want it; practice = how the business works today; reference = about another business"),
      relation: oneOf(["answers", "corrects", "adds", "repeats"], "adds = work nobody mentioned before; repeats = says a confirmed fact again in other words, with nothing new"),
      sameWords: list(obj({ mine: str("the word you used in text"), theirs: str("the client's word in the quote that means the same") }), "one entry for each word in text that translates or replaces a different word in the quote; usually empty"),
      impact: str("what accepting this changes in work, effort or timing; empty if nothing"),
    }),
    "facts from client messages that are new or changed",
  ),
  gaps: list(obj({ topic, category, text: str("the missing decision"), importance, why: str("what goes wrong if nobody decides") }), "every decision still missing, most important first, at most 8. Nothing about work marked adds in this answer"),
  mismatches: list(
    obj({
      kind: oneOf(MismatchKind.options, "type of mismatch"),
      topic,
      freelancerQuote: str("exact words copied from the freelancer's reading; empty for client_conflict and omission"),
      clientQuote: str("exact client words it conflicts with or stretches; empty if the client never mentioned it"),
      otherClientQuote: str("client_conflict only: the second exact client quote; otherwise empty"),
      explanation: str("one or two sentences on the difference"),
      consequence: str("what goes wrong if the freelancer builds from their reading"),
      severity: importance,
    }),
    "every mismatch that is still open",
  ),
  matches: list(obj({ topic, freelancerQuote: str("exact words from the reading"), clientQuote: str("exact client words that support them") }), "claims in the reading that the client's words support; empty without a reading"),
  questions: list(
    obj({
      topic,
      question: str("one decision, under 25 words, no jargon"),
      why: str("what the answer changes"),
      risk: str("the worst reasonable misreading if nobody asks"),
      importance,
      options: list(obj({ label: str("2 to 6 words"), consequence: str("what it means in effort, cost or limits") }), "2 to 4 real alternatives, or empty when the answer is open-ended"),
    }),
    "every question still worth asking, most important first, at most 6",
  ),
  undecided: list(obj({ topic, text: str("the decision, in a few plain words"), quote: str("the client's exact words putting it off") }), "decisions the client says they will make later or do not know yet; usually empty"),
  suggestions: list(obj({ topic, text: str("the recommendation"), reason: str("the confirmed fact it builds on") }), "at most 3, or empty"),
  next: obj({ action: oneOf(NextAction.shape.action.options, "the single most useful next step"), reason: str("one sentence to the freelancer on what to settle and why it comes first") }),
});

const briefItems = (description: string) =>
  list(obj({ text: str("one concrete item"), topics: list({ type: "string" }, "topic keys of the confirmed facts it comes from") }), description);

export const BRIEF_SCHEMA: Json = obj({
  overview: str("two to four plain sentences"),
  deliverables: briefItems("things the freelancer hands over"),
  acceptance: briefItems("checks a non-technical client can perform"),
});

/** The first request also brings back a draft brief, so the draft needs no call of its own. */
export const REQUEST_SCHEMA: Json = obj({ ...(TURN_SCHEMA.properties as Record<string, Json>), draft: BRIEF_SCHEMA });
