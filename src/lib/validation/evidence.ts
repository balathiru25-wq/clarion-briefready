// Finds which client message a quote came from. Plain code only, no AI.
import { isClientMessage, type Message } from "@/lib/state/project";
import { quoteExists } from "./quotes";

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** True when the quote is made of whole words from the text, so "art" does not match "start". */
export function isEvidence(text: string, quote: string): boolean {
  if (!quoteExists(text, quote)) return false;
  const q = words(quote);
  if (q.length === 0) return false;
  return ` ${words(text).join(" ")} `.includes(` ${q.join(" ")} `);
}

/** True when two quotes from the client cover the same words, such as a sentence and a phrase inside it. */
export const quotesOverlap = (a: string, b: string) => isEvidence(a, b) || isEvidence(b, a);

/** The newest client message containing the quote, because later words replace earlier ones. */
export function findSource(messages: Message[], quote: string): Message | undefined {
  return messages.findLast((m) => isClientMessage(m) && isEvidence(m.text, quote));
}
