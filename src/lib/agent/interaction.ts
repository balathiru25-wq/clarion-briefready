// Short codes for what was on screen or sent to the AI, so an answer meant for an older state is noticed. Plain code only, no AI.
// Adapted from interaction_id and brief_hash in the team's Python engine.
import { exclusions, factsWith, openFacts } from "@/lib/export/text";
import type { Message, Project, Proposal, Question } from "@/lib/state/project";

/** A short code that changes when the content changes. It is not a security measure. */
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).toUpperCase().padStart(11, "0").slice(-8);
}

/** Goes with a client link, so a reply can be matched to its project and to the preview it answers. */
export const reviewRef = (p: Pick<Project, "id" | "preview">, shows: boolean) => `${fingerprint(p.id).slice(-4)}-${shows && p.preview ? fingerprint(p.preview.at).slice(-4) : "ASKS"}`;

/** What an AI answer rests on. An answer about an older state is never merged into a newer one. */
export const basis = (p: Project) => fingerprint([p.revision, p.pending, p.interpretation, p.messages.filter((m) => m.kind !== "assistant").map((m) => [m.id, m.text]), p.agent.proposals.map((x) => [x.id, x.status]), p.decisions.map((d) => [d.topic, d.text])]);

const savedFor = (p: Project, x: Proposal) => p.facts.find((f) => f.topic === x.fact.topic);

/** One proposed change exactly as it is shown, together with the requirement it would replace. */
export function proposalKey(p: Project, x: Proposal): string {
  const now = savedFor(p, x);
  return fingerprint([x.id, x.status, x.fact.text, x.fact.quote, x.before?.quote, now?.quote]);
}
/** The saved requirement has changed since this was proposed, so the comparison on screen no longer holds. */
export const isOutOfDate = (p: Project, x: Proposal) => (savedFor(p, x)?.quote ?? "") !== (x.before?.quote ?? "");

export const questionKey = (q: Question) => fingerprint([q.id, q.status, q.question, q.options.map((o) => o.label)]);

/** Everything the brief promises. Notes, ticks and ideas are left out, because they change nothing that was agreed. */
export const briefKey = (p: Project) =>
  fingerprint([
    p.title, p.kind, p.brief?.overview, p.brief?.deliverables.map((i) => i.text), p.brief?.acceptance.map((i) => i.text),
    p.details.filter((d) => d.value).map((d) => [d.label, d.value]),
    [...factsWith(p, "confirmed"), ...exclusions(p)].map((f) => [f.topic, f.text, f.quote]).sort(),
    openFacts(p).map((f) => f.topic).sort(),
    p.decisions.map((d) => [d.topic, d.text, d.state === "objected"]).sort(),
  ]);

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const LONG = 40;

/** The same reply added twice. A short "yes" can be right again once something new has been asked. */
export function isRepeat(p: Project, message: Pick<Message, "text" | "context">): boolean {
  const lastSent = p.messages.findLastIndex((m) => m.kind === "sent");
  return p.messages.some((m, i) => (m.kind === "reply" || m.kind === "answer") && (i > lastSent || message.text.length > LONG) && plain(m.text) !== "" && plain(m.text) === plain(message.text) && (m.context ?? "") === (message.context ?? ""));
}
