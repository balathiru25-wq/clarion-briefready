// What Gemini returns when it plans the next message to the client.
import { z } from "zod";
import { list, obj, oneOf, str, type Json } from "@/lib/agent/contract";
import { AnswerType, CATEGORIES, Category, Route } from "@/lib/state/project";

export const MAX_DECISIONS = 3;
const text = (max: number) => z.string().trim().transform((s) => s.slice(0, max));

export const PlanOutput = z.object({
  opening: text(200),
  showLine: text(200),
  nudge: text(200),
  whichPart: text(200),
  decisions: z.array(z.object({ topic: z.string(), label: text(60), category: Category.catch("scope"), undo: z.enum(["easy", "costly"]).catch("costly"), say: text(240), reason: text(240) })),
  items: z.array(
    z.object({
      topic: z.string(),
      route: Route.exclude(["decide"]).catch("leave"),
      question: text(240),
      answer: AnswerType.catch("open"),
      options: z.array(text(60)),
      covers: z.array(z.string()).default([]),
      reason: text(240),
    }),
  ),
});
export type PlanOutput = z.infer<typeof PlanOutput>;

export const PLAN_SCHEMA: Json = obj({
  opening: str("a short, warm first line to the client, such as thanking them for the message; no question"),
  showLine: str("one sentence saying the link shows some ways this could go wrong, and to tap whatever is not right or just reply here"),
  nudge: str("one short line introducing exactly one question, with no pressure, in the sense of: just one thing I need from you"),
  whichPart: str("one short question asking which part of the plan they would like changed"),
  decisions: list(
    obj({
      topic: str("key of the open topic it settles, or a new short kebab-case key"),
      label: str("the choice in 2 to 5 plain words"),
      category: str(`one of: ${CATEGORIES.join(", ")}`),
      undo: oneOf(["easy", "costly"], "costly when changing it later means redoing real work or paying more"),
      say: str("one sentence to the client stating the choice in everyday words, starting with I'll or an equivalent"),
      reason: str("one sentence to the freelancer on why this suits the client"),
    }),
    "1 to 3 new professional choices the freelancer makes for this client; may be empty only when alreadyDecided has entries",
  ),
  items: list(
    obj({
      topic: str("the exact key of one open topic"),
      route: oneOf(["show", "ask", "leave"], "how it gets settled"),
      question: str("one natural question to the client"),
      answer: oneOf(AnswerType.options, "yes_no, choice between options, or open"),
      options: list({ type: "string" }, "choice only: 2 or 3 short options; otherwise empty"),
      covers: list({ type: "string" }, "ask only: keys of other open topics the same question would also settle; otherwise empty"),
      reason: str("one sentence to the freelancer on why this route"),
    }),
    "one item for every open topic not settled in decisions, most costly to get wrong first",
  ),
});
