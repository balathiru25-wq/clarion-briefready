// Merges a checked AI turn into a project. Pure functions, shared by the store and the tests.
import { redactPii } from "@/lib/ai/redact";
import { isSettled } from "@/lib/preview/apply";
import { waitingFor } from "@/lib/plan/flow";
import { isPreviewReply } from "@/lib/share/reply";
import { clientMessages, putOff, type Fact, type Mismatch, type Project, type Question, type TurnEvent } from "@/lib/state/project";
import { findSource } from "@/lib/validation/evidence";
import { alike } from "@/lib/validation/values";
import { log, plural, track, type Stamp } from "./activity";
import type { TurnOutput } from "./contract";
import { firstDraft } from "./draft";
export { applyBrief } from "./draft";
import { mergeDetails } from "./details";
import { confirmedRequirements, propose } from "./propose";
import { keepVersion } from "./versions";

const briefBasis = (p: Project) => JSON.stringify([confirmedRequirements(p).map((f) => [f.topic, f.text, f.quote]).sort(), p.facts.filter((f) => f.nature === "exclusion").map((f) => [f.topic, f.text, f.status]).sort()]);
/** A message that changed nothing the brief rests on does not make the brief old, so it is not written again. */
const keepBriefCurrent = (before: Project, after: Project): Project =>
  after.brief && before.brief?.revision === before.revision && briefBasis(before) === briefBasis(after) ? { ...after, brief: { ...after.brief, revision: after.revision } } : after;

const LOGGED: Record<TurnEvent, string> = { request: "Read the client's request", interpretation: "Compared your reading with the client's words", reply: "Read the client's reply" };

/** One finished analysis: merge it, hold changes to saved requirements for approval, and record what happened. */
export function takeTurn(project: Project, event: TurnEvent, output: TurnOutput, stamp: Stamp): Project {
  const merged = applyTurn(project, event, output, stamp);
  const conflicts = merged.mismatches.filter((m) => m.status === "open" && !project.mismatches.some((b) => b.id === m.id && b.status === "open")).length;
  const open = merged.facts.filter((f) => f.status !== "confirmed").length;
  const noted = log(merged, "agent", `${LOGGED[event]}${event === "request" && project.interpretation.trim() ? " and compared your reading with it" : ""}. ${project.revision === 0 ? `Found ${plural(merged.facts.length - open, "clear point")} and ${plural(open, "open point")}` : "Updated the open points"}${conflicts ? `, and ${plural(conflicts, "new difference")}` : ""}.`, stamp);
  const extra = Object.fromEntries(output.found.map((f) => [f.topic, { impact: f.impact, adds: f.relation === "adds" }]));
  const read = track(keepBriefCurrent(project, propose(project, noted, extra, stamp)));
  // A request that has just been read always has a draft, however much is still open.
  const done = read.brief ? read : firstDraft(read, output.draft, stamp);
  return project.revision === 0 ? keepVersion(project, done, "first", "First analysis of the request", stamp) : done;
}

export function applyTurn(project: Project, event: TurnEvent, output: TurnOutput, { newId, now }: Stamp): Project {
  const messages = clientMessages(project);
  const redacted = messages.map((m) => ({ ...m, text: redactPii(m.text) }));
  const byTopic = new Map(project.facts.map((f) => [f.topic, f]));

  const found: Fact[] = output.found.map((f) => {
    const before = byTopic.get(f.topic);
    const from = findSource(messages, f.quote) ?? findSource(redacted, f.quote);
    return {
      id: before?.id ?? newId(),
      topic: f.topic,
      text: f.text,
      status: f.status,
      quote: f.quote,
      source: from && isPreviewReply(from.text) ? "client_choice" : "client_message",
      addedAfterOriginal: before ? before.addedAfterOriginal : event === "reply",
      category: f.category,
      importance: before?.importance ?? "important",
      why: f.status === "unclear" ? f.why : "",
      messageId: from?.id,
      nature: f.nature,
      ...(f.meaning ? { meaning: f.meaning } : {}),
    };
  });
  const foundTopics = new Set(found.map((f) => f.topic));
  const kept = project.facts.filter((f) => f.status !== "missing" && !foundTopics.has(f.topic));
  const settled = new Set([...kept, ...found].map((f) => f.topic));
  const gaps: Fact[] = output.gaps
    .filter((g) => !settled.has(g.topic))
    .map((g) => ({
      id: byTopic.get(g.topic)?.id ?? newId(),
      topic: g.topic,
      text: g.text,
      status: "missing",
      addedAfterOriginal: false,
      category: g.category,
      importance: g.importance,
      why: g.why,
      nature: "requirement",
    }));
  // A point that was put aside stays on record, even if the AI no longer lists it.
  const aside = new Set([...putOff(project), ...output.undecided.map((u) => u.topic)]);
  const listed = new Set(gaps.map((f) => f.topic));
  const waiting = project.facts.filter((f) => f.status === "missing" && aside.has(f.topic) && !settled.has(f.topic) && !listed.has(f.topic));
  const facts = [...kept, ...found, ...gaps, ...waiting];
  // The client's own words replace a freelancer's decision. Silence about it only means no objection.
  const latest = messages.at(-1)?.id;
  const touched = new Set(facts.filter((f) => f.status === "confirmed" || (event === "reply" && f.messageId === latest)).map((f) => f.topic));
  const decisions = project.decisions
    .filter((d) => !touched.has(d.topic))
    .map((d) => (event === "reply" && d.state === "told" ? { ...d, state: "no_objection" as const } : d));

  // What was left for later stops being so once the client says something about it.
  const later = [...project.agent.later.filter((x) => !touched.has(x.topic) && !output.undecided.some((u) => u.topic === x.topic)), ...output.undecided.map(({ topic, quote }) => ({ topic, quote, at: now }))];

  return {
    ...project,
    title: project.titleEdited || !output.title ? project.title : output.title,
    kind: project.kind || output.kind.replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
    details: mergeDetails(project.details, output.details, project.revision === 0, newId),
    messages: output.reply
      ? [...project.messages, { id: newId(), kind: "assistant", text: output.reply, at: now }]
      : project.messages,
    facts,
    mismatches: mergeMismatches(project.mismatches, output.mismatches, newId),
    questions: mergeQuestions(project.questions, output.questions, facts, newId).map((q) => {
      if (later.some((x) => x.topic === q.topic)) return q.status === "open" ? { ...q, status: "skipped" as const } : q;
      return q.status === "skipped" && project.agent.later.some((x) => x.topic === q.topic) ? { ...q, status: "open" as const } : q;
    }),
    suggestions: [
      ...project.suggestions.filter((s) => s.status === "dismissed"),
      ...output.suggestions
        .filter((s) => !project.suggestions.some((old) => old.status === "dismissed" && (old.topic === s.topic || alike(old.text, s.text))))
        .map((s) => ({ ...s, id: newId(), status: "open" as const })),
    ],
    next: output.next,
    decisions,
    // A reply changes what is worth sending. While a message is out, a new reading must not lose track of it.
    plan: event === "interpretation" && waitingFor(project) ? project.plan : null,
    // A settled decision must not be mocked, even if it is questioned again later.
    preview: project.preview && { ...project.preview, flaws: project.preview.flaws.map((f) => (isSettled({ facts }, f) ? { ...f, on: false } : f)) },
    agent: { ...project.agent, matches: output.matches, later },
    revision: project.revision + 1,
    pending: null,
    updatedAt: now,
  };
}

function mergeMismatches(before: Mismatch[], incoming: TurnOutput["mismatches"], newId: () => string): Mismatch[] {
  // The kind can change as the client says more, but a client's own conflict is never the same item as a freelancer's reading.
  const same = (a: Pick<Mismatch, "topic" | "kind">, b: Pick<Mismatch, "topic" | "kind">) =>
    a.topic === b.topic && (a.kind === "client_conflict") === (b.kind === "client_conflict");
  // Dismissing "the client never said this" must not hide the client later saying the opposite.
  const stillDismissed = (m: TurnOutput["mismatches"][number]) =>
    before.some((d) => d.status === "dismissed" && same(d, m) && (m.kind !== "contradiction" || d.kind === "contradiction"));
  const open = incoming
    .filter((m) => !stillDismissed(m))
    .map((m) => ({ ...m, id: before.find((b) => same(b, m))?.id ?? newId(), status: "open" as const, choice: null }));
  const ids = new Set(open.map((m) => m.id));
  const dismissed = before.filter((m) => m.status === "dismissed" && !ids.has(m.id));
  // One the AI no longer reports has been settled by the client's words or the freelancer's new reading.
  const settled = before
    .filter((m) => m.status !== "dismissed" && !ids.has(m.id))
    .map((m) => ({ ...m, status: "resolved" as const }));
  return [...open, ...dismissed, ...settled];
}

function mergeQuestions(before: Question[], incoming: TurnOutput["questions"], facts: Fact[], newId: () => string): Question[] {
  const open = incoming.map((q) => ({
    ...q,
    id: before.find((b) => b.status === "open" && b.topic === q.topic)?.id ?? newId(),
    status: "open" as const,
  }));
  const openIds = new Set(open.map((q) => q.id));
  const closed = before.flatMap((q): Question[] => {
    if (q.status !== "open") return [q];
    if (openIds.has(q.id)) return [];
    const fact = facts.find((f) => f.topic === q.topic && f.status === "confirmed");
    return fact ? [{ ...q, status: "answered", answer: fact.quote }] : [];
  });
  return [...open, ...closed];
}
