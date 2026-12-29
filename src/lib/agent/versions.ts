// Saved versions of what was agreed. One is kept when the agreement changes, not on every edit. Plain code only, no AI.
import { waitingFor } from "@/lib/plan/flow";
import { clientMessages, isRequirement, withAgent, type Fact, type Project, type Version } from "@/lib/state/project";
import { log, plural, track, type Stamp } from "./activity";

const MAX_VERSIONS = 15;
const MAX_BYTES = 160_000; // a project in the account may hold 1 MB in all
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

const contents = (p: Project): Version["saved"] => {
  const { interpretation, facts, decisions, questions, mismatches, details, brief, revision } = p;
  return { interpretation, facts, decisions, questions, mismatches, details, brief, revision };
};

/** Drops the oldest versions when there are too many, but never the first one or the newest. Approved briefs go last. */
function fit(all: Version[]): Version[] {
  const kept = [...all];
  while (kept.length > 2 && (kept.length > MAX_VERSIONS || bytes(kept) > MAX_BYTES)) kept.splice(Math.max(1, kept.findIndex((v, i) => i > 0 && i < kept.length - 1 && v.kind !== "brief")), 1);
  return kept;
}

function add(p: Project, kind: Version["kind"], reason: string, { newId, now }: Stamp): Project {
  const last = p.versions.at(-1);
  const messages = clientMessages(p).length;
  // Approving five points from one reply is one change to the agreement, not five.
  if (kind === "approved" && last?.kind === "approved" && last.messages === messages) {
    const count = last.count + 1;
    return { ...p, versions: fit([...p.versions.slice(0, -1), { ...last, at: now, count, reason: `Approved ${plural(count, "change")}`, saved: contents(p) }]) };
  }
  return { ...p, versions: fit([...p.versions, { id: newId(), n: (last?.n ?? 0) + 1, at: now, kind, reason: reason.slice(0, 160), count: 1, messages, saved: contents(p) }]) };
}

/** Keeps a version after a change. A project from before versions existed also keeps how it was until now. */
export function keepVersion(before: Project, after: Project, kind: Version["kind"], reason: string, stamp: Stamp): Project {
  if (after === before) return after;
  if (after.versions.length > 0 || before.revision === 0) return add(after, kind, reason, stamp);
  const { versions } = add(before, "saved", "Before versions were kept", stamp);
  return add({ ...after, versions }, kind, reason, stamp);
}

const agreed = (facts: Fact[]) => facts.filter((f) => f.status === "confirmed" && (isRequirement(f) || f.nature === "exclusion"));

/** What differs in the agreement between two moments, by subject. */
export function compare(from: Pick<Project, "facts">, to: Pick<Project, "facts">) {
  const [a, b] = [agreed(from.facts), agreed(to.facts)].map((list) => new Map(list.map((f) => [f.topic, f.text])));
  return {
    added: [...b].filter(([t]) => !a.has(t)).map(([, text]) => text),
    removed: [...a].filter(([t]) => !b.has(t)).map(([, text]) => text),
    changed: [...b].filter(([t, text]) => a.has(t) && a.get(t) !== text).map(([t, text]) => ({ before: a.get(t)!, after: text })),
  };
}
export const agreedCount = (facts: Fact[]) => agreed(facts).length;
export const isCurrent = (p: Project, v: Version) => JSON.stringify({ ...v.saved, revision: 0 }) === JSON.stringify({ ...contents(p), revision: 0 });

export function saveVersion(p: Project, name: string, stamp: Stamp): Project {
  if (p.revision === 0) return p;
  const reason = name.trim() || "Saved by you";
  return log(add(p, "saved", reason, stamp), "you", `Saved a version: ${reason}`, stamp);
}

/** Brings back what was agreed. The conversation stays as it is, and the present state is kept as a version first. */
export function restoreVersion(p: Project, id: string, stamp: Stamp): Project {
  const v = p.versions.find((x) => x.id === id);
  if (!v || isCurrent(p, v)) return p;
  const last = p.versions.at(-1);
  const kept = last && isCurrent(p, last) ? p : add(p, "saved", `Before going back to version ${v.n}`, stamp);
  const revision = p.revision + 1;
  const { brief, revision: was, ...saved } = v.saved;
  const back: Project = {
    ...kept,
    ...saved,
    // The brief still fits if it fitted then. A version without one leaves today's brief in place, marked as out of date.
    brief: brief ? { ...brief, revision: brief.revision === was ? revision : brief.revision } : p.brief,
    plan: waitingFor(p) ? p.plan : null,
    revision,
  };
  // An approval of the later state does not cover the earlier one.
  return add(track(log(withAgent(back, { readiness: null }), "you", `Went back to version ${v.n}: ${v.reason}`, stamp)), "restored", `Went back to version ${v.n}`, stamp);
}
