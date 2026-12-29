// The project's history and its counts. Both record only what happened in this project.
import { openFacts } from "@/lib/export/text";
import { MAX_ACTIVITY, type Activity, type Tracked } from "@/lib/state/agent";
import { withAgent, type Project } from "@/lib/state/project";

export interface Stamp {
  newId: () => string;
  now: string;
}

export const log = (p: Project, by: Activity["by"], text: string, { newId, now }: Stamp): Project =>
  withAgent(p, { activity: [...p.agent.activity, { id: newId(), at: now, by, text: text.slice(0, 300) }].slice(-MAX_ACTIVITY) });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Brings the list of uncertainties up to date with the project. Safe to run after any change. */
export function track(p: Project): Project {
  if (p.revision === 0) return p;
  const open = new Set(openFacts(p).map((f) => f.topic));
  const before = p.agent.tracked;
  const settledBy = (topic: string): Tracked["settledBy"] => {
    if (open.has(topic)) return null;
    const fact = p.facts.find((f) => f.topic === topic);
    if (fact?.status === "confirmed") return p.agent.proposals.findLast((x) => x.status === "approved" && x.fact.topic === topic)?.origin === "evidence" ? "evidence" : "client";
    return p.decisions.some((d) => d.topic === topic) ? "judgement" : "merged";
  };
  const known = new Set(before?.items.map((i) => i.topic));
  const items: Tracked[] = [
    ...(before?.items ?? []).map((i) => ({ ...i, settledBy: settledBy(i.topic) })),
    ...[...open].filter((t) => !known.has(t)).map((topic) => ({ topic, initial: !before, settledBy: null })),
  ];
  return withAgent(p, { tracked: { complete: before?.complete ?? p.revision === 1, items } });
}

export function counts(p: Project) {
  const items = p.agent.tracked?.items ?? [];
  const by = (s: Tracked["settledBy"]) => items.filter((i) => i.settledBy === s).length;
  return {
    complete: p.agent.tracked?.complete ?? false,
    initial: items.filter((i) => i.initial).length,
    evidence: by("evidence"),
    judgement: by("judgement"),
    client: by("client"),
    merged: by("merged"),
    asked: p.messages.reduce((n, m) => n + (m.sent?.questions.length ?? 0), 0),
    remaining: by(null),
  };
}
