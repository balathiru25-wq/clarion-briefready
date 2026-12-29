// The approval gate. After the first analysis, nothing changes a saved requirement until the freelancer agrees.
import { isSettled } from "@/lib/preview/apply";
import { clientMessages, isRequirement, pendingProposals, withAgent, type Fact, type Project, type Proposal } from "@/lib/state/project";
import { isOldReply } from "@/lib/share/read";
import { unsupported } from "@/lib/validation/claims";
import { quotesOverlap } from "@/lib/validation/evidence";
import { alike, canonical, sameValue } from "@/lib/validation/values";
import { log, plural, type Stamp } from "./activity";
import { settleByQuote } from "./details";
import { isOutOfDate, proposalKey } from "./interaction";
import { keepVersion } from "./versions";

const isBackground = (f: Fact) => f.nature === "practice" || f.nature === "reference";
/** The same sentence worded differently is not a change. */
const sameMeaning = (a: Fact, b: Fact) => a.status === b.status && a.nature === b.nature && Boolean(a.quote && b.quote) && (canonical(a.text) === canonical(b.text) || (a.category === b.category && sameValue(a.category, a.quote!, b.quote!)));
const changed = (a: Fact | undefined, b: Fact) => !a || (!sameMeaning(a, b) && differs(a, b));
const differs = (a: Fact, b: Fact) => (a.status !== b.status && a.status !== "confirmed") || a.nature !== b.nature || (a.quote !== b.quote && a.text !== b.text);
/** Holding back a confirmation is safe without approval. Its wording and quote stay the same. */
const heldBack = (a: Fact | undefined, b: Fact) => a?.status === "confirmed" && b.status === "unclear" && a.quote === b.quote;

export type Extra = Record<string, { impact: string; adds: boolean }>;

/** Turns what an analysis would change into proposals, and puts the saved requirements back as they were. */
export function propose(before: Project, after: Project, extra: Extra, stamp: Stamp): Project {
  if (before.revision === 0) return after;
  const saved = new Map(before.facts.map((f) => [f.topic, f]));
  const waiting = after.facts.filter((f) => f.quote && !isBackground(f) && changed(saved.get(f.topic), f) && !heldBack(saved.get(f.topic), f));
  const topics = new Set(waiting.map((f) => f.topic));
  const held = new Set(after.facts.filter((f) => heldBack(saved.get(f.topic), f)).map((f) => f.topic));
  // The same point in other words keeps the wording that was saved.
  const same = (f: Fact) => (f.quote && !isBackground(f) && !topics.has(f.topic) && !held.has(f.topic) && saved.get(f.topic)?.quote ? saved.get(f.topic)! : f);
  const latest = clientMessages(after).at(-1)?.id;
  const proposals = waiting.map((fact): Proposal => {
    const old = saved.get(fact.topic) ?? null;
    const kind = old?.status === "confirmed" ? "change" : !old && extra[fact.topic]?.adds ? "scope" : "answer";
    return { id: stamp.newId(), kind, origin: fact.messageId === latest ? "client" : "evidence", fact, before: old, impact: extra[fact.topic]?.impact ?? "", status: "pending", later: false, at: stamp.now };
  });
  const next: Project = {
    ...after,
    facts: [...after.facts.filter((f) => !topics.has(f.topic)).map(same), ...before.facts.filter((f) => topics.has(f.topic))],
    questions: after.questions.map((q) => (topics.has(q.topic) && before.questions.some((b) => b.id === q.id && b.status === "open") ? { ...q, status: "open", answer: undefined } : q)),
    decisions: [...after.decisions, ...before.decisions.filter((d) => topics.has(d.topic) && !after.decisions.some((x) => x.id === d.id))],
    // The switches on a preview follow approved facts only.
    preview: before.preview,
  };
  const kept = before.agent.proposals.filter((x) => x.status !== "pending" || !topics.has(x.fact.topic));
  return addProposals(withAgent(next, { proposals: kept }), proposals, stamp);
}

export function addProposals(p: Project, proposals: Proposal[], stamp: Stamp): Project {
  if (proposals.length === 0) return p;
  return log(withAgent(p, { proposals: [...p.agent.proposals, ...proposals].slice(-120) }), "agent", `Proposed ${plural(proposals.length, "change")} to the requirements: ${proposals.map((x) => x.fact.text).join("; ")}`, stamp);
}

const settle = (p: Project, id: string, status: "approved" | "rejected") => withAgent(p, { proposals: p.agent.proposals.map((x) => (x.id === id ? { ...x, status } : x)) });
const NAMES: Record<Proposal["kind"], string> = { answer: "client's answer", change: "changed requirement", scope: "scope change", doubt: "doubt about a requirement" };

/** The requirement changed after this was proposed. The proposal is compared with what is saved now, and nothing is approved yet. */
function refreshed(p: Project, x: Proposal, stamp: Stamp): Project {
  const now = p.facts.find((f) => f.topic === x.fact.topic) ?? null;
  // A doubt about words that are gone has nothing left to doubt.
  const proposals = p.agent.proposals.flatMap((y) => (y.id !== x.id ? [y] : x.kind === "doubt" ? [] : [{ ...y, before: now, kind: now?.status === "confirmed" ? ("change" as const) : y.kind === "change" ? ("answer" as const) : y.kind }]));
  return log(withAgent(p, { proposals }), "agent", `Held back an approval, because the requirement had changed since: ${x.fact.text}`, stamp);
}

/** `seen` is what was on screen. If that is no longer what would be saved, nothing is approved. */
export function approve(p: Project, id: string, stamp: Stamp, seen?: string): Project {
  const proposal = pendingProposals(p).find((x) => x.id === id);
  if (!proposal) return p;
  if (isOutOfDate(p, proposal)) return refreshed(p, proposal, stamp);
  if (seen !== undefined && seen !== proposalKey(p, proposal)) return p;
  const { fact } = proposal;
  const facts = [...p.facts.filter((f) => f.topic !== fact.topic), fact];
  const done = fact.status === "confirmed";
  const next: Project = {
    ...settle(p, id, "approved"),
    facts,
    details: settleByQuote(p.details, fact.quote, true),
    // The client's own words replace what the freelancer had decided.
    decisions: p.decisions.filter((d) => d.topic !== fact.topic),
    questions: p.questions.map((q) => (done && q.topic === fact.topic && q.status === "open" ? { ...q, status: "answered", answer: fact.quote } : q)),
    preview: p.preview && { ...p.preview, flaws: p.preview.flaws.map((f) => (isSettled({ facts }, f) ? { ...f, on: false } : f)) },
    revision: p.revision + 1,
  };
  return keepVersion(p, log(next, "you", `Approved the ${NAMES[proposal.kind]}: ${fact.text}`, stamp), "approved", `Approved: ${fact.text}`, stamp);
}

/** The client answered an older Not That! link, so the choice may no longer fit what they were shown last. */
export const fromOldPreview = (p: Project, x: Proposal) => isOldReply(p, p.messages.find((m) => m.id === x.fact.messageId)?.text ?? "");

/** What can be approved together: plain answers to open points. A change, new work, a doubt or a partial answer needs its own look. */
export const clearAnswers = (p: Project) =>
  pendingProposals(p).filter((x) => x.kind === "answer" && !x.later && x.fact.status === "confirmed" && !isOutOfDate(p, x) && !fromOldPreview(p, x) && !p.mismatches.some((m) => m.status === "open" && m.topic === x.fact.topic));

/** Approves exactly the points that were listed on screen. If one of them has changed, none is approved. */
export function approveAll(p: Project, listed: { id: string; seen: string }[], stamp: Stamp): Project {
  const allowed = new Map(clearAnswers(p).map((x) => [x.id, proposalKey(p, x)]));
  if (listed.length === 0 || listed.some((l) => allowed.get(l.id) !== l.seen)) return p;
  return listed.reduce((next, l) => approve(next, l.id, stamp), p);
}

export function reject(p: Project, id: string, stamp: Stamp): Project {
  const proposal = pendingProposals(p).find((x) => x.id === id);
  return proposal ? log({ ...settle(p, id, "rejected"), details: settleByQuote(p.details, proposal.fact.quote, false) }, "you", `Turned down the ${NAMES[proposal.kind]}: ${proposal.fact.text}`, stamp) : p;
}

/** Changes only the wording. The client's quote stays as it is, so the proof can still be compared with it. */
export function reword(p: Project, id: string, text: string, stamp: Stamp): Project {
  const proposal = pendingProposals(p).find((x) => x.id === id);
  const words = text.trim().slice(0, 400);
  if (!proposal || !words || words === proposal.fact.text) return p;
  const { fact } = proposal;
  const source = p.messages.find((m) => m.id === fact.messageId);
  // The freelancer may word it better, but what they add was not confirmed by the client.
  const adds = unsupported(words, [fact.text, fact.quote, source?.text, source?.context, proposal.before?.text, ...confirmedRequirements(p).map((f) => f.text)].join(". "));
  const held = fact.status === "confirmed" && adds.length ? { status: "unclear" as const, why: `Your wording adds something the client did not say: ${adds.join(", ")}.` } : {};
  const next = withAgent(p, { proposals: p.agent.proposals.map((x) => (x.id === id ? { ...x, fact: { ...fact, text: words, ...held } } : x)) });
  return log(next, "you", `Reworded a proposed change from “${proposal.fact.text}” to “${words}”`, stamp);
}

/** Putting a change aside does not settle it. It keeps standing in the way of the stages it blocks. */
export const setLater = (p: Project, id: string, later: boolean): Project => withAgent(p, { proposals: p.agent.proposals.map((x) => (x.id === id && x.status === "pending" ? { ...x, later } : x)) });

/** An approval can be taken back only while the requirement is still the one that was approved. */
export function canReconsider(p: Project, x: Proposal): boolean {
  if (x.status === "pending" || pendingProposals(p).some((y) => y.fact.topic === x.fact.topic)) return false;
  if (p.agent.proposals.findLast((y) => y.fact.topic === x.fact.topic)?.id !== x.id) return false;
  if (x.status === "rejected") return true;
  const now = p.facts.find((f) => f.topic === x.fact.topic);
  return Boolean(now && now.text === x.fact.text && now.quote === x.fact.quote && now.status === x.fact.status);
}

export function reconsider(p: Project, id: string, stamp: Stamp): Project {
  const x = p.agent.proposals.find((y) => y.id === id);
  if (!x || !canReconsider(p, x)) return p;
  const waiting = withAgent(p, { proposals: p.agent.proposals.map((y) => (y.id === id ? { ...y, status: "pending", later: false } : y)) });
  const undone: Project = x.status === "rejected" ? waiting : {
    ...waiting,
    facts: [...p.facts.filter((f) => f.topic !== x.fact.topic), ...(x.before ? [x.before] : [])],
    questions: p.questions.map((q) => (q.topic === x.fact.topic && q.status === "answered" && q.answer === x.fact.quote ? { ...q, status: "open", answer: undefined } : q)),
    revision: p.revision + 1,
  };
  return log(undone, "you", `Took back the decision on the ${NAMES[x.kind]}: ${x.fact.text}`, stamp);
}

/** True when the freelancer already turned this reading of the same message down. */
export const wasRejected = (p: Project, f: Pick<Fact, "topic" | "text" | "quote">, messageId: string | undefined) =>
  p.agent.proposals.some((x) => x.status === "rejected" && x.fact.messageId === messageId && (x.fact.topic === f.topic || alike(x.fact.text, f.text) || Boolean(x.fact.quote && f.quote && quotesOverlap(x.fact.quote, f.quote))));

export const confirmedRequirements = (p: Project) => p.facts.filter((f) => f.status === "confirmed" && isRequirement(f));

/** Why a brief cannot be written yet, or null when it can. A date and a budget alone say nothing about what to make. */
export const briefProblem = (p: Project): string | null =>
  confirmedRequirements(p).length === 0
    ? "A brief needs at least one point confirmed by the client."
    : confirmedRequirements(p).every((f) => f.category === "budget" || f.category === "timeline")
      ? "The client has confirmed when or for how much, but not yet what they want. Settle that first."
      : null;
