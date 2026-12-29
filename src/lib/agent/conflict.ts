// Settles two statements of the client that cannot both hold, once the client has said which one does. Plain code only, no AI.
import type { Fact, Mismatch, Project } from "@/lib/state/project";
import { pendingProposals, withAgent } from "@/lib/state/project";
import { quotesOverlap } from "@/lib/validation/evidence";
import { doubtAbout } from "@/lib/validation/meaning";
import { log, type Stamp } from "./activity";
import { keepVersion } from "./versions";

export type Choice = NonNullable<Mismatch["choice"]>;

/** The choice is kept as the freelancer's note of what the client told them, never as words the client wrote. */
export function settleConflict(p: Project, id: string, choice: Choice, stamp: Stamp): Project {
  const m = p.mismatches.find((x) => x.id === id && x.kind === "client_conflict" && x.status === "open");
  if (!m) return p;
  const waiting = pendingProposals(p);
  const about = (f: Fact, quote: string) => Boolean(f.quote) && quotesOverlap(f.quote!, quote);
  // The newer statement is often still waiting for approval, so it is looked for there too.
  const all = [...p.facts, ...waiting.filter((x) => !p.facts.some((f) => f.topic === x.fact.topic && about(f, x.fact.quote ?? ""))).map((x) => x.fact)];
  const kept = choice === "both" ? [m.clientQuote, m.otherClientQuote] : [choice === "first" ? m.clientQuote : m.otherClientQuote];
  const dropped = choice === "both" ? null : choice === "first" ? m.otherClientQuote : m.clientQuote;
  const holds = all.filter((f) => f.nature !== "practice" && f.nature !== "reference" && kept.some((q) => about(f, q)) && !(dropped && about(f, dropped)));
  const gone = dropped ? all.filter((f) => about(f, dropped)) : [];

  const noteId = stamp.newId();
  const goneWords = `This no longer holds: “${dropped}”`;
  const note = { id: noteId, kind: "reply" as const, notes: true, at: stamp.now, text: dropped ? `The client was asked which one is right. ${goneWords}` : "The client said that both statements are right." };

  const category = [...holds, ...gone][0]?.category ?? "scope";
  // A statement the AI never recorded as a point of its own still has to be kept.
  const missing = kept.filter((q) => !holds.some((f) => about(f, q)));
  const settled: Fact[] = [
    ...holds.map((f): Fact => (choice === "both" && doubtAbout(f.quote!, f.quote!, f.text) ? f : { ...f, status: "confirmed", why: "" })),
    ...missing.map((q, i): Fact => ({ id: stamp.newId(), topic: `${m.topic}-choice${i || ""}`, text: q, quote: q, status: "confirmed", source: "client_message", addedAfterOriginal: true, category, importance: "important", why: "", nature: "requirement", messageId: p.messages.findLast((x) => x.kind !== "sent" && x.kind !== "assistant" && x.text.includes(q))?.id })),
    ...gone.map((f): Fact => ({ ...f, text: `No longer wanted: ${f.text}`, status: "confirmed", nature: "exclusion", quote: goneWords, why: "", messageId: noteId })),
  ];
  // Two statements under one subject: the one that was dropped gives way.
  const byTopic = new Map(settled.toReversed().map((f) => [f.topic, f]));
  const quotes = [m.clientQuote, m.otherClientQuote];
  const next: Project = {
    ...withAgent(p, {
      proposals: p.agent.proposals.map((x) => (x.status === "pending" && quotes.some((q) => about(x.fact, q)) ? { ...x, status: gone.includes(x.fact) ? "rejected" : "approved" } : x)),
      later: p.agent.later.filter((x) => x.topic !== m.topic && !byTopic.has(x.topic)),
    }),
    messages: [...p.messages, note],
    // The missing decision "which of the two" is answered as well.
    facts: [...p.facts.filter((f) => !byTopic.has(f.topic) && !(f.topic === m.topic && f.status === "missing")), ...byTopic.values()],
    mismatches: p.mismatches.map((x) => (x.id === id ? { ...x, status: "resolved", choice } : x)),
    questions: p.questions.map((q) => (q.status === "open" && (q.topic === m.topic || byTopic.has(q.topic)) ? { ...q, status: "answered", answer: choice === "both" ? "Both are right" : kept[0] } : q)),
    revision: p.revision + 1,
  };
  const text = choice === "both" ? "Recorded that both of the client's statements are right" : `Recorded that the client meant “${kept[0]}”`;
  return keepVersion(p, log(next, "you", text, stamp), "saved", text, stamp);
}
