// Owner: Balakrishnan (backend)
// Rule: a point read from the client's message counts only if its quote really appears there.
import type { Requirement } from "@/lib/state/schema";

const normalise = (s: string) =>
  s.toLowerCase().replace(/[“”‘’"']/g, "").replace(/\s+/g, " ").trim();

export function quoteExists(message: string, quote: string | undefined): boolean {
  const q = normalise(quote ?? "");
  return q.length > 0 && normalise(message).includes(q);
}

/** Marks a point as "missing" when its quote is not in the message. */
export function enforceQuotes(message: string, reqs: Requirement[]): Requirement[] {
  return reqs.map((r) => {
    const needsQuote = r.status === "confirmed" || r.status === "unclear";
    // Choices the client made later have no quote in the original message.
    const chosenLater = r.source === "client_choice" || r.source === "ai_suggestion_accepted";
    if (needsQuote && !chosenLater && !quoteExists(message, r.quote)) {
      return { ...r, status: "missing", quote: undefined };
    }
    return r;
  });
}
