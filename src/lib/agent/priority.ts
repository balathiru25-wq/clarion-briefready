// Which open decision matters most, and which questions are really the same one. Plain code only, no AI.
import type { Project } from "@/lib/state/project";
import { IMPACTS } from "@/lib/state/agent";
import { keyWords } from "@/lib/validation/claims";

const AFFECTS: Record<(typeof IMPACTS)[number], number> = { scope: 4, cost: 4, rework: 4, security: 3, timeline: 3, effort: 2 };
const SUBJECT: Record<string, number> = { scope: 3, feature: 3, budget: 3, technical: 2, operations: 2, timeline: 2, goal: 2, audience: 2, content: 1, design: 0 };
const EFFORT = { low: 0, medium: 1, high: 2 };

/** How much a wrong guess about a topic would hurt: scope, cost, feasibility, what depends on it, and how easily it is misread. */
export function priority(p: Project, topic: string): number {
  const fact = p.facts.find((f) => f.topic === topic);
  const triage = p.agent.triage.find((t) => t.topic === topic);
  const risk = p.agent.risks[topic] ?? triage?.risk;
  const ways = p.agent.alternatives.find((a) => a.topic === topic)?.options ?? [];
  const efforts = ways.map((o) => EFFORT[o.effort]);
  const differs = p.mismatches.filter((m) => m.status === "open" && m.topic === topic);
  return (
    { blocker: 12, important: 5, nice: 0 }[fact?.importance ?? "important"] +
    (risk ? { blocking: 12, judgement: 3, deferrable: -8 }[risk] : 0) +
    (triage?.affects ?? []).reduce((n, a) => n + AFFECTS[a], 0) +
    (SUBJECT[fact?.category ?? "design"] ?? 0) +
    // Two products with very different work behind the same words are the costliest thing to get wrong.
    (ways.length ? 4 + 2 * (Math.max(...efforts) - Math.min(...efforts)) + Math.min(3, new Set(ways.flatMap((o) => o.dependencies)).size) : 0) +
    differs.reduce((n, m) => n + (m.kind === "contradiction" || m.kind === "client_conflict" ? 8 : 4), 0)
  );
}

export const byPriority = <T>(p: Project, items: T[], topic: (item: T) => string): T[] => items.toSorted((a, b) => priority(p, topic(b)) - priority(p, topic(a)));

/** Never more than three at once, however the project is set. A client who gets a list answers none of it. */
export const MAX_QUESTIONS = 3;
export const questionLimit = (p: Project) => Math.min(MAX_QUESTIONS, p.agent.questionBudget);

/** Two questions about the same thing, in other words. Sharing one word is not enough. */
export function sameQuestion(a: string, b: string): boolean {
  const [x, y] = [new Set(keyWords(a)), new Set(keyWords(b))];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared >= 2 && shared >= 0.7 * Math.min(x.size, y.size);
}

/** The client has answered this question before, and the answer was understood. */
export const alreadyAnswered = (p: Project, question: string) =>
  p.messages.some((m) => m.kind === "answer" && m.context && sameQuestion(m.context, question) && p.facts.some((f) => f.messageId === m.id && f.status === "confirmed"));
