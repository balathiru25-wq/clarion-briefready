import type { Project, Requirement } from '@/shared/types';

export interface ImpactResult {
  removed: string[];
  recheck: string[];
}

/**
 * Sanitizes a topic string into a stable kebab-case identifier.
 */
export function toKebabTopic(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Returns every topic that depends directly or indirectly on `rootTopic`.
 * Handles arbitrary cycles safely via a visited set.
 */
export function getAffectedTopics(
  requirements: Requirement[],
  rootTopic: string
): string[] {
  const normalizedRoot = toKebabTopic(rootTopic);
  const dependents = new Map<string, string[]>();

  for (const req of requirements) {
    for (const dep of req.dependsOn) {
      const normalizedDep = toKebabTopic(dep);
      if (!normalizedDep) continue;
      const list = dependents.get(normalizedDep) ?? [];
      list.push(req.topic);
      dependents.set(normalizedDep, list);
    }
  }

  const visited = new Set<string>([normalizedRoot]);
  const affected: string[] = [];
  const queue: string[] = [normalizedRoot];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = dependents.get(current) ?? [];
    for (const child of children) {
      if (!visited.has(child)) {
        visited.add(child);
        affected.push(child);
        queue.push(child);
      }
    }
  }

  return affected;
}

/**
 * Computes direct and indirect impact of changing or removing `topic`.
 * - Quoted requirements (`source.kind === 'client_quote' && quote`) go to `recheck`.
 * - Non-rejected unquoted requirements go to `removed`.
 * - Rejected topics stay rejected and are excluded from both lists.
 * Handles chains, branches, and cycles safely.
 */
export function getImpact(project: Project, topic: string): ImpactResult {
  const rootTopic = toKebabTopic(topic);
  const affectedTopics = getAffectedTopics(project.requirements, rootTopic);
  const affectedSet = new Set(affectedTopics);
  const rejectedSet = new Set(project.rejectedTopics.map(toKebabTopic));

  const removed: string[] = [];
  const recheck: string[] = [];

  for (const req of project.requirements) {
    if (!affectedSet.has(req.topic)) continue;
    // Rejected topics always stay rejected
    if (req.status === 'rejected' || rejectedSet.has(toKebabTopic(req.topic))) {
      continue;
    }
    if (req.source.kind === 'client_quote' && Boolean(req.source.quote)) {
      recheck.push(req.topic);
    } else {
      removed.push(req.topic);
    }
  }

  return { removed, recheck };
}

/**
 * Counts how many other active topics depend directly or indirectly on `topic`.
 * Used to break ties within the same priority level.
 */
export function countDependents(
  requirements: Requirement[],
  topic: string
): number {
  return getAffectedTopics(
    requirements.filter((r) => r.status !== 'rejected'),
    topic
  ).length;
}

/**
 * Detects whether a requirement graph contains any dependency cycle.
 */
export function hasCycle(requirements: Requirement[]): boolean {
  const adj = new Map<string, string[]>();
  for (const req of requirements) {
    adj.set(req.topic, req.dependsOn);
  }

  const state = new Map<string, 'visiting' | 'visited'>();

  function dfs(topic: string): boolean {
    const s = state.get(topic);
    if (s === 'visiting') return true;
    if (s === 'visited') return false;
    state.set(topic, 'visiting');
    for (const dep of adj.get(topic) ?? []) {
      if (dfs(dep)) return true;
    }
    state.set(topic, 'visited');
    return false;
  }

  for (const req of requirements) {
    if (dfs(req.topic)) return true;
  }
  return false;
}

/**
 * Returns true if adding edge `topic -> candidateDep` would create a cycle
 * given the existing adjacency map `adj`.
 */
function wouldCreateCycle(
  adj: Map<string, string[]>,
  topic: string,
  candidateDep: string
): boolean {
  if (topic === candidateDep) return true;
  // Walk outgoing deps starting from candidateDep; if we reach `topic`, cycle exists.
  const visited = new Set<string>();
  const stack: string[] = [candidateDep];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === topic) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) {
        stack.push(next);
      }
    }
  }
  return false;
}

/**
 * Drops `dependsOn` entries that:
 * - name an unknown topic (not in `knownTopics`),
 * - self-reference `topic`,
 * - duplicate an earlier entry, or
 * - would introduce a dependency cycle.
 */
export function sanitizeDependsOn(
  topic: string,
  rawDeps: string[],
  knownTopics: Set<string>,
  adj: Map<string, string[]>
): { kept: string[]; dropped: string[] } {
  const normTopic = toKebabTopic(topic);
  const kept: string[] = [];
  const dropped: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawDeps) {
    const dep = toKebabTopic(raw);
    if (!dep || seen.has(dep)) continue;
    seen.add(dep);

    if (dep === normTopic || !knownTopics.has(dep)) {
      dropped.push(dep);
      continue;
    }
    if (wouldCreateCycle(adj, normTopic, dep)) {
      dropped.push(dep);
      continue;
    }
    kept.push(dep);
  }

  adj.set(normTopic, kept);
  return { kept, dropped };
}
