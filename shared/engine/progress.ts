import {
  MAX_CONSECUTIVE_REJECTIONS,
  MAX_QUESTIONS,
  MAX_SUGGESTIONS,
  type Card,
  type Category,
  type Project,
  type ProgressStats,
  type Requirement,
} from '@/shared/types';
import { countDependents } from './impact';

export const REQUIRED_CATEGORIES: Array<
  'goal' | 'feature' | 'content' | 'timeline'
> = ['goal', 'feature', 'content', 'timeline'];

export type PriorityLevel =
  | 'open_conflict'
  | 'blocker_gap'
  | 'unclear_item'
  | 'important_gap'
  | 'suggestion'
  | 'finish';

export const PRIORITY_RANK: Record<PriorityLevel, number> = {
  open_conflict: 0,
  blocker_gap: 1,
  unclear_item: 2,
  important_gap: 3,
  suggestion: 4,
  finish: 5,
};

export interface PrioritySnapshot {
  level: PriorityLevel;
  rank: number;
  openConflictTopics: string[];
  blockerTopics: string[];
  unclearTopics: string[];
  importantTopics: string[];
  niceTopics: string[];
  topTopic: string | null;
}

export function countQuestionsAsked(cards: Card[]): number {
  return cards.filter((c) => c.kind === 'question').length;
}

export function countSuggestionsMade(cards: Card[]): number {
  return cards.filter((c) => c.kind === 'suggestion').length;
}

export function countConsecutiveRejections(cards: Card[]): number {
  const decidedSuggestions = cards.filter(
    (c) => c.kind === 'suggestion' && c.status === 'answered' && c.answer
  );
  let streak = 0;
  for (let i = decidedSuggestions.length - 1; i >= 0; i--) {
    if (decidedSuggestions[i].answer?.decision === 'reject') {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function isCategorySettled(
  requirements: Requirement[],
  category: Category
): boolean {
  return requirements.some(
    (r) =>
      r.category === category &&
      (r.status === 'confirmed' || r.status === 'deferred')
  );
}

/**
 * R5 gate: checks whether offering an optional suggestion is allowed.
 * No suggestion while any blocker is missing, any conflict is open,
 * after 3 suggestions, or after 3 consecutive rejections.
 */
export function canSuggest(project: Project): {
  allowed: boolean;
  reason: string | null;
} {
  const missingBlockers = project.requirements.filter(
    (r) => r.status === 'missing' && r.importance === 'blocker'
  ).length;
  if (missingBlockers > 0) {
    return {
      allowed: false,
      reason: `Cannot suggest while ${missingBlockers} blocker decision(s) are still missing.`,
    };
  }

  const openConflicts = project.conflicts.filter(
    (c) => c.status === 'open'
  ).length;
  if (openConflicts > 0) {
    return {
      allowed: false,
      reason: `Cannot suggest while ${openConflicts} conflict(s) remain open.`,
    };
  }

  const suggestionsMade = countSuggestionsMade(project.cards);
  if (suggestionsMade >= MAX_SUGGESTIONS) {
    return {
      allowed: false,
      reason: `Maximum of ${MAX_SUGGESTIONS} suggestions per project already reached.`,
    };
  }

  const consecutiveRejections = countConsecutiveRejections(project.cards);
  if (consecutiveRejections >= MAX_CONSECUTIVE_REJECTIONS) {
    return {
      allowed: false,
      reason: `Stopped suggesting after ${MAX_CONSECUTIVE_REJECTIONS} rejections in a row.`,
    };
  }

  return { allowed: true, reason: null };
}

/**
 * Lists specific open blocker topics, conflicts, and unsettled required categories
 * that prevent R8 `finish`.
 */
export function getFinishBlockers(project: Project): string[] {
  const questionsAsked = countQuestionsAsked(project.cards);
  if (questionsAsked >= MAX_QUESTIONS) {
    return [];
  }

  const openTopics: string[] = [];

  for (const c of project.conflicts) {
    if (c.status === 'open') {
      openTopics.push(
        c.topicB ? `conflict(${c.topicA}, ${c.topicB})` : `conflict(${c.topicA})`
      );
    }
  }

  for (const r of project.requirements) {
    if (r.status === 'missing' && r.importance === 'blocker') {
      openTopics.push(r.topic);
    }
  }

  for (const cat of REQUIRED_CATEGORIES) {
    if (!isCategorySettled(project.requirements, cat)) {
      openTopics.push(`category:${cat}`);
    }
  }

  return openTopics;
}

/**
 * R8 completion gate:
 * `finish` is allowed only when no blocker is missing, no conflict is open,
 * and goal, feature, content, and timeline each have at least one confirmed
 * or deferred item (or when MAX_QUESTIONS has been reached).
 */
export function canFinish(project: Project): boolean {
  return getFinishBlockers(project).length === 0;
}

/**
 * Sorts candidate topics so the topic that the MOST other topics depend on
 * comes first. Stable tie-break keeps original order.
 */
function sortByDependentCount(
  requirements: Requirement[],
  topics: string[]
): string[] {
  return [...topics].sort(
    (a, b) => countDependents(requirements, b) - countDependents(requirements, a)
  );
}

/**
 * Computes the strict priority hierarchy for the current project state:
 * 1. open_conflict
 * 2. blocker_gap
 * 3. unclear_item
 * 4. important_gap
 * 5. suggestion
 * 6. finish
 *
 * Within a level, prefers the topic that the most other topics depend on.
 */
export function getPrioritySnapshot(project: Project): PrioritySnapshot {
  const activeReqs = project.requirements.filter((r) => r.status !== 'rejected');

  const openConflictTopics = project.conflicts
    .filter((c) => c.status === 'open')
    .map((c) => c.topicA);

  const blockerTopics = sortByDependentCount(
    activeReqs,
    activeReqs
      .filter((r) => r.status === 'missing' && r.importance === 'blocker')
      .map((r) => r.topic)
  );

  const unclearTopics = sortByDependentCount(
    activeReqs,
    activeReqs.filter((r) => r.status === 'unclear').map((r) => r.topic)
  );

  const importantTopics = sortByDependentCount(
    activeReqs,
    activeReqs
      .filter((r) => r.status === 'missing' && r.importance === 'important')
      .map((r) => r.topic)
  );

  const niceTopics = sortByDependentCount(
    activeReqs,
    activeReqs
      .filter((r) => r.status === 'missing' && r.importance === 'nice')
      .map((r) => r.topic)
  );

  const suggestGate = canSuggest(project);

  let level: PriorityLevel = 'finish';
  let topTopic: string | null = null;

  if (openConflictTopics.length > 0) {
    level = 'open_conflict';
    topTopic = openConflictTopics[0];
  } else if (blockerTopics.length > 0) {
    level = 'blocker_gap';
    topTopic = blockerTopics[0];
  } else if (unclearTopics.length > 0) {
    level = 'unclear_item';
    topTopic = unclearTopics[0];
  } else if (importantTopics.length > 0) {
    level = 'important_gap';
    topTopic = importantTopics[0];
  } else if (suggestGate.allowed) {
    level = 'suggestion';
    topTopic = null;
  } else {
    level = 'finish';
    topTopic = null;
  }

  return {
    level,
    rank: PRIORITY_RANK[level],
    openConflictTopics,
    blockerTopics,
    unclearTopics,
    importantTopics,
    niceTopics,
    topTopic,
  };
}

export function computeProgress(project: Project): ProgressStats {
  const activeReqs = project.requirements.filter((r) => r.status !== 'rejected');
  const settled = activeReqs.filter(
    (r) => r.status === 'confirmed' || r.status === 'deferred'
  ).length;
  const deferred = activeReqs.filter((r) => r.status === 'deferred').length;
  const missingBlockers = activeReqs.filter(
    (r) => r.status === 'missing' && r.importance === 'blocker'
  ).length;
  const openConflicts = project.conflicts.filter(
    (c) => c.status === 'open'
  ).length;

  const requiredCategoriesMet = {
    goal: isCategorySettled(project.requirements, 'goal'),
    feature: isCategorySettled(project.requirements, 'feature'),
    content: isCategorySettled(project.requirements, 'content'),
    timeline: isCategorySettled(project.requirements, 'timeline'),
  };

  const questionsAsked = countQuestionsAsked(project.cards);
  const suggestionsMade = countSuggestionsMade(project.cards);
  const consecutiveRejections = countConsecutiveRejections(project.cards);

  const forcedFinish = questionsAsked >= MAX_QUESTIONS;
  const readyToFinish = canFinish(project);

  return {
    settled,
    total: activeReqs.length,
    deferred,
    missingBlockers,
    openConflicts,
    questionsAsked,
    suggestionsMade,
    consecutiveRejections,
    requiredCategoriesMet,
    readyToFinish,
    forcedFinish,
  };
}
