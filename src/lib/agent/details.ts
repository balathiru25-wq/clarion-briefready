// The short facts that identify a project, such as an event date or a word count. The AI chooses the labels to suit the job.
// After the first analysis a different value waits as an offer until the freelancer takes it. Plain code only, no AI.
import type { Detail, Project } from "@/lib/state/project";
import { quotesOverlap } from "@/lib/validation/evidence";
import { canonical } from "@/lib/validation/values";

export const MAX_DETAILS = 16;
export interface FoundDetail { label: string; value: string; quote: string }

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const same = (a: string, b: string) => key(a) === key(b);

/** What is worth showing. A detail that was removed or refused stays in the record, so it is not offered again. */
export const shownDetails = (p: Project) => p.details.filter((d) => d.value || d.offer);

export function mergeDetails(before: Detail[], found: FoundDetail[], first: boolean, newId: () => string): Detail[] {
  const next = [...before];
  for (const f of found) {
    const i = next.findIndex((d) => same(d.label, f.label));
    const old = next[i];
    if (!old) {
      if (next.length < MAX_DETAILS) next.push({ id: newId(), label: f.label, value: first ? f.value : "", quote: first ? f.quote : "", by: "client", offer: first ? null : { value: f.value, quote: f.quote }, refused: "" });
      continue;
    }
    // The same words described differently are not a change.
    const known = same(old.value, f.value) || (old.value && old.quote === f.quote) || same(old.refused, f.value) || (old.value && canonical(old.value) === canonical(f.value));
    if (!known) next[i] = { ...old, offer: { value: f.value, quote: f.quote } };
  }
  return next;
}

const take = (d: Detail): Detail => (d.offer ? { ...d, ...d.offer, by: "client", offer: null, refused: "" } : d);
const refuse = (d: Detail): Detail => (d.offer ? { ...d, refused: d.offer.value, offer: null } : d);

export const settleDetail = (details: Detail[], id: string, agreed: boolean) => details.map((d) => (d.id === id ? (agreed ? take : refuse)(d) : d));

/** Settling a requirement also settles the details that rest on the same words, so nobody is asked twice. */
export const settleByQuote = (details: Detail[], quote: string | undefined, agreed: boolean) =>
  quote ? details.map((d) => (d.offer && quotesOverlap(d.offer.quote, quote) ? (agreed ? take : refuse)(d) : d)) : details;

/** The freelancer's own wording is never shown as the client's. An empty value removes the detail. */
export function editDetail(details: Detail[], id: string | null, label: string, value: string, newId: () => string): Detail[] {
  const name = label.trim().slice(0, 40);
  const text = value.trim().slice(0, 200);
  if (id === null) {
    if (!name || !text) return details;
    const old = details.find((d) => same(d.label, name));
    if (!old) return details.length < MAX_DETAILS ? [...details, { id: newId(), label: name, value: text, quote: "", by: "you", offer: null, refused: "" }] : details;
    return editDetail(details, old.id, name, text, newId);
  }
  return details.flatMap((d) => {
    if (d.id !== id) return [d];
    if (!text) return d.by === "you" && !d.refused ? [] : [{ ...d, value: "", quote: "", offer: null, refused: d.value }];
    if (text === d.value) return [name && name !== d.label ? { ...d, label: name } : d];
    return [{ ...d, label: name || d.label, value: text, quote: "", by: "you" as const, refused: d.by === "client" ? d.value : d.refused }];
  });
}
