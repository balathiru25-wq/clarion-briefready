// Reads replies that carry almost no information, such as "ok", "no" or "2". Plain code only, no AI.
import type { Message, Project } from "@/lib/state/project";
import { isNotSure } from "@/lib/validation/values";

const OK = new Set("ok okay okey k kk yes yeah yep yup ya fine good great nice cool super perfect done agreed correct right sure alright go ahead looks sounds all that thats s is it do to me 👍 👌 ✅ 🙏 சரி ஓகே ஆமா ஆமாம் seri aama haan theek thik hai हाँ ठीक है".split(" "));
const NO = new Set("no nope nah 👎 ❌ இல்லை வேண்டாம் illa vendam nahi नहीं".split(" "));
const POLITE = new Set("thanks thank you thx sir madam mam bro please pls dear நன்றி".split(" "));
// Words that only count next to a real "ok", so that "do it to me" or "that is it" is not taken as one.
const FILLER = new Set("looks sounds all that thats s is it do to me".split(" "));

// "[28/12/26, 10:02 PM] Asha: " or "28/12/26, 10:02 pm - Asha: "
const CHAT_PREFIX = /^\s*\[?\d{1,4}[/.-]\d{1,2}[^\]\n]*?(?:\]|\s-)\s*[^:\n]{1,40}:\s*/;

export type Bare = "ok" | "no" | number;

/** What a reply amounts to when it holds nothing but an "ok", a "no" or one digit. Otherwise null. */
export function bareReply(text: string): Bare | null {
  const words = text.replace(CHAT_PREFIX, "").toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}]+|\p{N}+|👍|👌|✅|🙏|👎|❌/gu) ?? [];
  const rest = words.filter((w) => !POLITE.has(w) && w !== "option");
  if (rest.length === 1 && /^[1-9]$/.test(rest[0])) return Number(rest[0]);
  if (rest.length === 0) return words.some((w) => POLITE.has(w)) ? "ok" : null;
  if (rest.every((w) => NO.has(w))) return "no";
  return rest.every((w) => OK.has(w)) && rest.some((w) => !FILLER.has(w)) ? "ok" : null;
}

const numbered = (options: string[]) => options.map((o, i) => `${i + 1}) ${o}`).join(" ");
/** What a bare answer to this question means in words. */
export function optionText(asked: string, bare: Bare): string {
  if (typeof bare !== "number") return `${asked} ${bare === "ok" ? "Yes" : "No"}`;
  return asked.match(new RegExp(`(?:^|\\s)${bare}\\) (.+?)(?=\\s\\d\\) |$)`))?.[1] ?? asked;
}

export const lastSent = (p: Project): Message | undefined => p.messages.findLast((m) => m.kind === "sent");

export type Reading = { kind: "read" } | { kind: "answer"; context: string } | { kind: "later"; topic: string; context: string } | { kind: "vague"; bare: Bare };

/** Decides whether a reply needs Gemini, answers one known question, or settles nothing. */
export function readReply(p: Project, text: string): Reading {
  const bare = bareReply(text);
  const sent = lastSent(p)?.sent;
  const only = sent?.questions.length === 1 ? sent.questions[0] : undefined;
  if (isNotSure(text) && only && !p.facts.some((f) => f.topic === only.topic && f.status === "confirmed")) return { kind: "later", topic: only.topic, context: only.question };
  if (bare === null) return { kind: "read" };
  if (only && !p.facts.some((f) => f.topic === only.topic && f.status === "confirmed")) {
    // The options were numbered only when there was one question, so a number cannot be misread.
    if (typeof bare === "number" && only.options[bare - 1]) {
      return { kind: "answer", context: `${only.question} ${numbered(only.options)}` };
    }
    // "Yes" is clear only when a yes/no question was the whole message.
    if (typeof bare !== "number" && only.answer === "yes_no" && sent!.decisions.length === 0) return { kind: "answer", context: only.question };
  }
  return { kind: "vague", bare };
}
