// What a decision in a preview may say it rests on. A quote can be real and still be about something else,
// so it is compared with the point it is shown for, not only with the message. Plain code only, no AI.
import { clientMessages, type Flaw, type Project } from "@/lib/state/project";
import { unsupported } from "@/lib/validation/claims";
import { isEvidence, quotesOverlap } from "@/lib/validation/evidence";
import { LIMITS } from "./contract";

export const ASSUMED = "The client has not said anything about this. What is shown is an assumption.";

/** The start of a long quote, cut between words so it can still be found in the message. */
const short = (quote: string) => (quote.length <= LIMITS.quote ? quote : quote.slice(0, LIMITS.quote + 1).replace(/\s+\S*$/, ""));

function quoteFor(p: Project, { topic, quote }: Pick<Flaw, "topic" | "quote">): string {
  const fact = p.facts.find((f) => f.topic === topic);
  if (fact?.status === "missing") return "";
  if (fact?.quote) return quote && quotesOverlap(quote, fact.quote) ? quote : short(fact.quote);
  // One vague word is sometimes split into several decisions. It has to be a word that is still being settled.
  return quote && p.facts.some((f) => f.quote && f.status !== "missing" && quotesOverlap(quote, f.quote)) ? quote : "";
}

const CLAIMS = /\bclient\b[^.!?]*\b(?:said|says|asked|asks|wants?|wanted|needs?|needed|prefers?|likes?|expects?|confirmed|agreed|mentioned|told)\b/i;
/** Keeps a reason only when everything it says about the client can be found in the client's words. */
function reasonFor(p: Project, why: string, about: string, quote: string): string {
  if (!quote) return ASSUMED;
  const said = clientMessages(p).map((m) => m.text);
  const quoted = [...why.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1].replace(/[.,;!?]+$/, ""));
  const invented = quoted.some((q) => !said.some((t) => isEvidence(t, q)) && !isEvidence(about, q))
    || (why.match(/[^.!?]+[.!?]*/g) ?? []).some((s) => CLAIMS.test(s) && unsupported(s, `${said.join(". ")}. ${about}`).length > 0);
  return why && !invented ? why : "These words leave this open, so what is shown is one possible reading.";
}

/** The same decision with only a quote and a reason that hold. Also used for previews saved by earlier versions. */
export function grounded<T extends Pick<Flaw, "topic" | "quote" | "why" | "label" | "bad" | "options">>(p: Project, flaw: T): T {
  const quote = quoteFor(p, flaw);
  const why = reasonFor(p, flaw.why, [flaw.label, flaw.bad, ...flaw.options].join(". "), quote);
  return quote === flaw.quote && why === flaw.why ? flaw : { ...flaw, quote, why };
}
