import {
  SPECIAL_OPTION_OTHER,
  SPECIAL_OPTION_UNSURE,
  type AgentEvent,
  type AgentProposal,
  type ApprovalRole,
  type BriefSynthesis,
  type Card,
  type CardAnswer,
  type Conflict,
  type LogEntry,
  type Message,
  type Project,
  type ProjectMode,
  type Requirement,
} from '@/shared/types';
import { getImpact, sanitizeDependsOn, toKebabTopic } from './impact';
import {
  buildConflictCard,
  checkProject,
  findMatchingClientMessage,
  resolveFoundImportance,
  sameMeaningValue,
} from './validate';

function finalizeProject(project: Project): Project {
  return checkProject(project).project;
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createEmptyProject(id?: string): Project {
  const now = new Date().toISOString();
  return {
    id: id ?? uid('proj'),
    schemaVersion: 1,
    title: 'Untitled Website Brief',
    siteType: 'other',
    messages: [],
    requirements: [],
    cards: [],
    conflicts: [],
    rejectedTopics: [],
    log: [],
    approvals: [],
    phase: 'gathering',
    revision: 0,
    mode: 'ai',
    pendingEvent: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Any edit to an approved project starts a new draft version while keeping
 * frozen approvals intact (Approval rule).
 */
function ensureDraftPhase(project: Project): Project {
  if (project.phase === 'approved') {
    return { ...project, phase: 'gathering' };
  }
  return project;
}

/**
 * Records a new client message locally (request.submitted or message.sent).
 * Sets pendingEvent so the server agent can be resumed if the page reloads.
 */
export function applyClientMessage(
  project: Project,
  text: string,
  eventType: 'request.submitted' | 'message.sent'
): { project: Project; event: AgentEvent } {
  const now = new Date().toISOString();
  const message: Message = {
    id: uid('msg'),
    role: 'client',
    text: text.trim(),
    cardId: null,
    at: now,
  };

  const event: AgentEvent = {
    type: eventType,
    messageId: message.id,
    detail:
      eventType === 'request.submitted' ? 'Initial request' : 'Follow-up message',
    at: now,
  };

  const base = ensureDraftPhase(project);
  const nextProject: Project = {
    ...base,
    messages: [...base.messages, message],
    pendingEvent: event,
    revision: base.revision + 1,
    updatedAt: now,
  };

  return { project: finalizeProject(nextProject), event };
}

/**
 * Local-first update when a client answers a question card (R2, R3, R6).
 */
export function applyQuestionAnswer(
  project: Project,
  cardId: string,
  payload: {
    selected: string[];
    customText: string | null;
    deferred: boolean;
  }
): { project: Project; event: AgentEvent } {
  const now = new Date().toISOString();
  const card = project.cards.find((c) => c.id === cardId);
  if (!card) {
    throw new Error('Card not found.');
  }

  const trimmedCustom = payload.customText?.trim() || null;
  const nonSpecialSelected = payload.selected.filter(
    (s) => s !== SPECIAL_OPTION_OTHER && s !== SPECIAL_OPTION_UNSURE
  );

  let value: string | null = null;
  let status: Requirement['status'] = 'confirmed';
  let sourceKind: Requirement['source']['kind'] = 'client_choice';
  let summary = '';

  if (payload.deferred) {
    value = null;
    status = 'deferred';
    sourceKind = 'client_choice';
    summary = SPECIAL_OPTION_UNSURE;
  } else if (trimmedCustom && nonSpecialSelected.length > 0) {
    value = `${nonSpecialSelected.join(', ')}; ${trimmedCustom}`;
    sourceKind = 'client_text';
    summary = value;
  } else if (trimmedCustom) {
    value = trimmedCustom;
    sourceKind = 'client_text';
    summary = trimmedCustom;
  } else {
    value = nonSpecialSelected.join(', ');
    sourceKind = 'client_choice';
    summary = value;
  }

  const answer: CardAnswer = {
    selected: payload.selected,
    customText: trimmedCustom,
    deferred: payload.deferred,
    summary,
    at: now,
  };

  const clientMsg: Message = {
    id: uid('msg'),
    role: 'client',
    text: payload.deferred
      ? `Not sure yet about ${card.title.toLowerCase()}.`
      : summary,
    cardId: card.id,
    at: now,
  };

  const existingReq = project.requirements.find((r) => r.topic === card.topic);
  const nextReq: Requirement = {
    id: existingReq?.id ?? uid('req'),
    topic: card.topic,
    title: card.title,
    value,
    category: card.category,
    status,
    importance: existingReq?.importance ?? 'important',
    source: {
      kind: sourceKind,
      quote: payload.deferred ? null : summary,
      messageId: clientMsg.id,
    },
    dependsOn: card.dependsOn,
    // R6: answers to the agent's own questions stay "original"
    scope: existingReq?.scope ?? 'original',
    turn: project.revision + 1,
  };

  const nextRequirements = existingReq
    ? project.requirements.map((r) => (r.topic === card.topic ? nextReq : r))
    : [...project.requirements, nextReq];

  const nextCards = project.cards.map((c) =>
    c.id === card.id ? { ...c, status: 'answered' as const, answer } : c
  );

  const event: AgentEvent = {
    type: 'question.answered',
    cardId: card.id,
    topic: card.topic,
    messageId: clientMsg.id,
    detail: payload.deferred ? 'Deferred' : 'Answered',
    at: now,
  };

  const base = ensureDraftPhase(project);
  return {
    project: finalizeProject({
      ...base,
      messages: [...base.messages, clientMsg],
      requirements: nextRequirements,
      cards: nextCards,
      pendingEvent: event,
      revision: base.revision + 1,
      updatedAt: now,
    }),
    event,
  };
}

/**
 * Local-first update when a client decides a suggestion card (R5, R6).
 */
export function applySuggestionDecision(
  project: Project,
  cardId: string,
  decision: 'accept' | 'change' | 'reject',
  customText?: string
): { project: Project; event: AgentEvent } {
  const now = new Date().toISOString();
  const card = project.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('Card not found.');

  const trimmed = customText?.trim() || null;
  let summary = '';
  if (decision === 'accept') {
    summary = `Added: ${card.title}`;
  } else if (decision === 'change') {
    summary = trimmed
      ? `Added with change: ${trimmed}`
      : `Modified: ${card.title}`;
  } else {
    summary = `Skipped: ${card.title}`;
  }

  const answer: CardAnswer = {
    selected: [],
    customText: trimmed,
    deferred: false,
    decision,
    summary,
    at: now,
  };

  const clientMsg: Message = {
    id: uid('msg'),
    role: 'client',
    text: summary,
    cardId: card.id,
    at: now,
  };

  let nextRequirements = [...project.requirements];
  const nextRejected = [...project.rejectedTopics];
  const existingReq = nextRequirements.find((r) => r.topic === card.topic);

  if (decision === 'accept' || decision === 'change') {
    // R6: Accepted suggestions always get scope "added"
    const updated: Requirement = {
      id: existingReq?.id ?? uid('req'),
      topic: card.topic,
      title: card.title,
      value: decision === 'change' && trimmed ? trimmed : card.prompt,
      category: card.category,
      status: 'confirmed',
      importance: existingReq?.importance ?? 'nice',
      source: {
        kind: decision === 'change' ? 'client_text' : 'ai_accepted',
        quote: decision === 'change' ? trimmed : card.title,
        messageId: clientMsg.id,
      },
      dependsOn: card.dependsOn,
      scope: 'added',
      turn: project.revision + 1,
    };
    nextRequirements = existingReq
      ? nextRequirements.map((r) => (r.topic === card.topic ? updated : r))
      : [...nextRequirements, updated];
  } else {
    if (!nextRejected.includes(card.topic)) {
      nextRejected.push(card.topic);
    }
    const rejectedReq: Requirement = {
      id: existingReq?.id ?? uid('req'),
      topic: card.topic,
      title: card.title,
      value: null,
      category: card.category,
      status: 'rejected',
      importance: 'nice',
      source: {
        kind: 'client_choice',
        quote: 'No thanks',
        messageId: clientMsg.id,
      },
      dependsOn: card.dependsOn,
      scope: existingReq?.scope ?? 'added',
      turn: project.revision + 1,
    };
    nextRequirements = existingReq
      ? nextRequirements.map((r) => (r.topic === card.topic ? rejectedReq : r))
      : [...nextRequirements, rejectedReq];
  }

  const nextCards = project.cards.map((c) =>
    c.id === card.id ? { ...c, status: 'answered' as const, answer } : c
  );

  const event: AgentEvent = {
    type: 'suggestion.decided',
    cardId: card.id,
    topic: card.topic,
    messageId: clientMsg.id,
    detail: decision,
    at: now,
  };

  const base = ensureDraftPhase(project);
  return {
    project: finalizeProject({
      ...base,
      messages: [...base.messages, clientMsg],
      requirements: nextRequirements,
      cards: nextCards,
      rejectedTopics: nextRejected,
      pendingEvent: event,
      revision: base.revision + 1,
      updatedAt: now,
    }),
    event,
  };
}

/**
 * Local-first resolution of a conflict card.
 * - Chosen side stays `confirmed`.
 * - The losing side (if a distinct topic) runs through `getImpact` so unquoted
 *   dependents are removed (and their cards superseded) and quoted dependents
 *   become `unclear`. Rejected topics stay rejected.
 * - "explain" sends the client's text to the agent as a normal `message.sent` event.
 */
export function applyConflictResolution(
  project: Project,
  cardId: string,
  resolution: 'keep_a' | 'keep_b' | 'explain',
  customText?: string
): { project: Project; event: AgentEvent } {
  const now = new Date().toISOString();
  const card = project.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('Card not found.');

  const conflictId = card.id.replace(/^card_conflict_/, '');
  const conflict = project.conflicts.find(
    (c) => c.id === conflictId || c.topicA === card.topic
  );

  const trimmed = customText?.trim() || null;
  let summary = '';
  if (resolution === 'keep_a') {
    summary = conflict
      ? `Kept "${conflict.valueA}"`
      : card.options[0]?.label ?? 'Kept first option';
  } else if (resolution === 'keep_b') {
    summary = conflict
      ? `Kept "${conflict.valueB}"`
      : card.options[1]?.label ?? 'Kept second option';
  } else {
    summary = trimmed ?? 'Resolved with custom note';
  }

  const clientMsg: Message = {
    id: uid('msg'),
    role: 'client',
    text: summary,
    cardId: card.id,
    at: now,
  };

  const nextConflicts = project.conflicts.map((c) =>
    conflict && c.id === conflict.id ? { ...c, status: 'resolved' as const } : c
  );

  let nextRequirements = [...project.requirements];
  let removedTopics = new Set<string>();
  let recheckTopics = new Set<string>();
  const nextRejected = [...project.rejectedTopics];

  if (conflict) {
    const distinctB =
      conflict.topicB && conflict.topicB !== conflict.topicA
        ? conflict.topicB
        : null;

    if (resolution === 'keep_a') {
      if (distinctB) {
        const impact = getImpact(project, distinctB);
        removedTopics = new Set(impact.removed);
        recheckTopics = new Set(impact.recheck);
        if (!nextRejected.includes(distinctB)) {
          nextRejected.push(distinctB);
        }
      }
      nextRequirements = nextRequirements
        .filter((r) => !removedTopics.has(r.topic))
        .map((r) => {
          if (r.topic === conflict.topicA) {
            return {
              ...r,
              value: conflict.valueA,
              status: 'confirmed',
              source: {
                kind: 'client_choice',
                quote: summary,
                messageId: clientMsg.id,
              },
            };
          }
          if (distinctB && r.topic === distinctB) {
            return { ...r, status: 'rejected' };
          }
          if (recheckTopics.has(r.topic)) {
            return { ...r, status: 'unclear' };
          }
          return r;
        });
    } else if (resolution === 'keep_b') {
      if (distinctB) {
        const impact = getImpact(project, conflict.topicA);
        removedTopics = new Set(impact.removed);
        recheckTopics = new Set(impact.recheck);
        if (!nextRejected.includes(conflict.topicA)) {
          nextRejected.push(conflict.topicA);
        }
        nextRequirements = nextRequirements
          .filter((r) => !removedTopics.has(r.topic))
          .map((r) => {
            if (r.topic === distinctB) {
              return {
                ...r,
                value: conflict.valueB,
                status: 'confirmed',
                source: {
                  kind: 'client_choice',
                  quote: summary,
                  messageId: clientMsg.id,
                },
              };
            }
            if (r.topic === conflict.topicA) {
              return { ...r, status: 'rejected' };
            }
            if (recheckTopics.has(r.topic)) {
              return { ...r, status: 'unclear' };
            }
            return r;
          });
      } else {
        // Single-topic conflict: keep valueB on topicA
        nextRequirements = nextRequirements.map((r) =>
          r.topic === conflict.topicA
            ? {
                ...r,
                value: conflict.valueB,
                status: 'confirmed',
                source: {
                  kind: 'client_choice',
                  quote: summary,
                  messageId: clientMsg.id,
                },
              }
            : r
        );
      }
    } else if (resolution === 'explain') {
      // "Explain" sends text to the agent as a normal message; mark involved items unclear
      // so the agent evaluates the explanation freshly without forcing the same conflict card.
      nextRequirements = nextRequirements.map((r) =>
        r.topic === conflict.topicA ||
        (distinctB && r.topic === distinctB)
          ? { ...r, status: 'unclear' }
          : r
      );
    }
  }

  const answer: CardAnswer = {
    selected: [],
    customText: trimmed,
    deferred: false,
    decision: resolution,
    summary,
    at: now,
  };

  // Close/supersede cards belonging to removed dependent topics so they can be asked again
  const nextCards = project.cards.map((c) => {
    if (c.id === card.id) {
      return { ...c, status: 'answered' as const, answer };
    }
    if (removedTopics.has(c.topic)) {
      return { ...c, status: 'superseded' as const };
    }
    return c;
  });

  // "Explain" emits a normal `message.sent` event; keep_a/keep_b emit `conflict.resolved`
  const event: AgentEvent =
    resolution === 'explain'
      ? {
          type: 'message.sent',
          messageId: clientMsg.id,
          detail: 'Conflict explanation sent as message',
          at: now,
        }
      : {
          type: 'conflict.resolved',
          cardId: card.id,
          topic: card.topic,
          messageId: clientMsg.id,
          detail: resolution,
          at: now,
        };

  const base = ensureDraftPhase(project);
  return {
    project: finalizeProject({
      ...base,
      messages: [...base.messages, clientMsg],
      requirements: nextRequirements,
      conflicts: nextConflicts,
      cards: nextCards,
      rejectedTopics: nextRejected,
      pendingEvent: event,
      revision: base.revision + 1,
      updatedAt: now,
    }),
    event,
  };
}

/**
 * R7: Editing an answer reopens the card and runs `getImpact(project, topic)`:
 * - Unquoted dependents are removed and their open/answered cards closed (`superseded`)
 *   so they are freed to be asked again if relevant.
 * - Quoted dependents become `unclear`.
 * - Rejected topics stay rejected.
 * Cycles cannot loop forever.
 */
export function applyEditAnswer(
  project: Project,
  cardId: string
): {
  project: Project;
  event: AgentEvent;
  removedTopics: string[];
  unclearTopics: string[];
} {
  const now = new Date().toISOString();
  const card = project.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('Card not found.');

  const impact = getImpact(project, card.topic);
  const removedSet = new Set(impact.removed);
  const recheckSet = new Set(impact.recheck);

  const nextRequirements: Requirement[] = [];
  for (const req of project.requirements) {
    if (req.topic === card.topic) {
      // Mark the edited topic itself as missing until re-answered
      nextRequirements.push({
        ...req,
        value: null,
        status: 'missing',
        source: { kind: 'none', quote: null, messageId: null },
      });
      continue;
    }

    if (recheckSet.has(req.topic)) {
      nextRequirements.push({ ...req, status: 'unclear' });
      continue;
    }

    if (removedSet.has(req.topic)) {
      // Removed (unquoted non-rejected dependent)
      continue;
    }

    nextRequirements.push(req);
  }

  // R3: Only one open card at a time — supersede any currently open card
  // Also close/supersede any card on removed topics so they are freed to be asked again.
  const nextCards = project.cards.map((c) => {
    if (c.id === card.id) {
      return { ...c, status: 'open' as const, answer: null };
    }
    if (c.status === 'open') {
      return { ...c, status: 'superseded' as const };
    }
    if (removedSet.has(c.topic) && c.status === 'answered') {
      return { ...c, status: 'superseded' as const };
    }
    return c;
  });

  // Only allow un-rejecting if editing that suggestion card directly;
  // other rejected topics always stay rejected.
  const nextRejected =
    card.kind === 'suggestion'
      ? project.rejectedTopics.filter((t) => t !== card.topic)
      : project.rejectedTopics;

  const event: AgentEvent = {
    type: 'answer.edited',
    cardId: card.id,
    topic: card.topic,
    detail: `Reopened ${card.topic} (${impact.removed.length} removed, ${impact.recheck.length} marked unclear)`,
    at: now,
  };

  const noteParts: string[] = [`Reopened "${card.title}" for editing.`];
  if (impact.removed.length > 0) {
    noteParts.push(`Removed ${impact.removed.length} dependent decision(s).`);
  }
  if (impact.recheck.length > 0) {
    noteParts.push(
      `Marked ${impact.recheck.length} quoted requirement(s) as unclear until confirmed again.`
    );
  }

  const sysMsg: Message = {
    id: uid('msg'),
    role: 'system',
    text: noteParts.join(' '),
    cardId: card.id,
    at: now,
  };

  const base = ensureDraftPhase(project);
  return {
    project: finalizeProject({
      ...base,
      messages: [...base.messages, sysMsg],
      requirements: nextRequirements,
      cards: nextCards,
      rejectedTopics: nextRejected,
      pendingEvent: null,
      revision: base.revision + 1,
      updatedAt: now,
    }),
    event,
    removedTopics: impact.removed,
    unclearTopics: impact.recheck,
  };
}

/**
 * "Finish with what we have" (offered from the 4th question onward):
 * Moves all open (`missing`/`unclear`) items to `deferred` ("To be confirmed"),
 * closes any open card, logs the decision, and moves the project to `review`.
 */
export function applyFinishWithWhatWeHave(project: Project): Project {
  const now = new Date().toISOString();
  const nextTurn = project.revision + 1;
  const deferredNames: string[] = [];

  const nextRequirements = project.requirements.map((r) => {
    if (r.status === 'missing' || r.status === 'unclear') {
      deferredNames.push(r.title);
      return { ...r, status: 'deferred' as const };
    }
    return r;
  });

  const nextCards = project.cards.map((c) =>
    c.status === 'open' ? { ...c, status: 'superseded' as const } : c
  );

  const logEntry: LogEntry = {
    id: uid('log'),
    turn: nextTurn,
    event: 'user.finish_early',
    observed: `${deferredNames.length} open item(s) moved to To be confirmed.`,
    decision: 'finish',
    reason:
      deferredNames.length > 0
        ? `User chose "Finish with what we have". Moved to To be confirmed: ${deferredNames.join(', ')}.`
        : 'User chose "Finish with what we have".',
    at: now,
  };

  const sysMsg: Message = {
    id: uid('msg'),
    role: 'system',
    text:
      deferredNames.length > 0
        ? `Moved ${deferredNames.length} open item(s) to To be confirmed and opened the draft brief for review.`
        : 'Opened the draft brief for review.',
    cardId: null,
    at: now,
  };

  return finalizeProject({
    ...project,
    messages: [...project.messages, sysMsg],
    requirements: nextRequirements,
    cards: nextCards,
    log: [...project.log, logEntry],
    phase: 'review',
    revision: nextTurn,
    pendingEvent: null,
    updatedAt: now,
  });
}

/**
 * Helper to identify previously missing topics that disappear when merging proposal.gaps.
 */
export function findDisappearedGaps(
  project: Project,
  proposal: AgentProposal
): string[] {
  if (proposal.move === 'finish') return [];
  const gapTopics = new Set(proposal.gaps.map((g) => toKebabTopic(g.topic)));
  const foundTopics = new Set(proposal.found.map((f) => toKebabTopic(f.topic)));
  const disappeared: string[] = [];

  for (const r of project.requirements) {
    if (r.status !== 'missing') continue;
    const topic = toKebabTopic(r.topic);
    if (!gapTopics.has(topic) && !foundTopics.has(topic)) {
      disappeared.push(topic);
    }
  }
  return disappeared;
}

/**
 * Applies a validated AgentProposal returned from the server.
 * Enforces:
 * - Same-meaning found item keeps original requirement.
 * - Confirmed topic with a different value creates a conflict (never overwrites).
 * - Importance of found items is set by code from matching gap or "important".
 * - gaps replace current missing topics (except confirmed, deferred, rejected) and log disappeared topics.
 * - conflicts accepted only when both topics exist and are confirmed/unclear; same-topic stores topicB: null.
 * - dependsOn entries naming unknown topics or creating cycles are dropped.
 * - R6 scope="added" for new features from later free messages, with neutral reply record.
 * - R3 one open card at a time.
 */
export function applyValidatedProposal(
  project: Project,
  proposal: AgentProposal,
  mode: ProjectMode,
  incomingLog: LogEntry[],
  eventType: AgentEvent['type']
): Project {
  const now = new Date().toISOString();
  const nextTurn = project.revision + 1;

  let nextRequirements = [...project.requirements];
  const nextConflicts: Conflict[] = [...project.conflicts];
  const extraLogs: LogEntry[] = [];
  const rejectedSet = new Set(project.rejectedTopics.map(toKebabTopic));

  // Track whether this event is a subsequent free message (for R6 scope="added")
  const hasPriorClientRequest =
    project.messages.filter((m) => m.role === 'client').length > 1;
  const isLaterFreeMessage =
    eventType === 'message.sent' && hasPriorClientRequest;

  const newlyAddedTitles: string[] = [];
  const acceptedFoundTopics = new Set<string>();

  // 1. Merge `found` items
  const seenFoundValuesInTurn = new Map<string, { value: string; title: string }>();

  for (const item of proposal.found) {
    const topic = toKebabTopic(item.topic);
    if (!topic || rejectedSet.has(topic)) continue;
    const matchedMsg = findMatchingClientMessage(item.quote, project.messages);
    if (!matchedMsg) continue;

    // Same-topic conflict within the same proposal/message
    const seenInTurn = seenFoundValuesInTurn.get(topic);
    if (seenInTurn && !sameMeaningValue(seenInTurn.value, item.value)) {
      const exists = nextConflicts.some(
        (c) =>
          c.status === 'open' &&
          c.topicA === topic &&
          c.topicB === null &&
          sameMeaningValue(c.valueA, seenInTurn.value) &&
          sameMeaningValue(c.valueB, item.value)
      );
      if (!exists) {
        nextConflicts.push({
          id: uid('conf'),
          topicA: topic,
          topicB: null,
          valueA: seenInTurn.value,
          valueB: item.value,
          explanation: `Two conflicting values were given for "${item.title}": "${seenInTurn.value}" and "${item.value}".`,
          status: 'open',
        });
      }
      continue;
    }
    seenFoundValuesInTurn.set(topic, { value: item.value, title: item.title });

    const existing = nextRequirements.find((r) => r.topic === topic);

    // Same meaning -> keep the original untouched
    if (existing && sameMeaningValue(existing.value, item.value)) {
      acceptedFoundTopics.add(topic);
      continue;
    }

    // Confirmed topic arriving with a different value -> DO NOT overwrite; create conflict
    if (existing && existing.status === 'confirmed') {
      const exists = nextConflicts.some(
        (c) => c.status === 'open' && c.topicA === topic && c.topicB === null
      );
      if (!exists) {
        nextConflicts.push({
          id: uid('conf'),
          topicA: topic,
          topicB: null,
          valueA: existing.value ?? existing.title,
          valueB: item.value,
          explanation: `"${existing.title}" was confirmed as "${existing.value}" and a new message states "${item.value}".`,
          status: 'open',
        });
      }
      acceptedFoundTopics.add(topic);
      continue;
    }

    const importance = resolveFoundImportance(topic, proposal.gaps, existing);
    const scope: Requirement['scope'] = existing
      ? existing.scope
      : isLaterFreeMessage
      ? 'added'
      : 'original';

    if (!existing && scope === 'added') {
      newlyAddedTitles.push(item.title);
    }

    const updated: Requirement = {
      id: existing?.id ?? uid('req'),
      topic,
      title: item.title,
      value: item.value,
      category: item.category,
      status: item.status,
      importance,
      source: {
        kind: 'client_quote',
        quote: item.quote,
        messageId: matchedMsg.id,
      },
      dependsOn: item.dependsOn,
      scope,
      turn: nextTurn,
    };

    nextRequirements = existing
      ? nextRequirements.map((r) => (r.topic === topic ? updated : r))
      : [...nextRequirements, updated];
    acceptedFoundTopics.add(topic);
  }

  // 2. Replace current list of missing topics with `proposal.gaps`
  //    (except where topic is confirmed, deferred, rejected, or newly found)
  //    and log any missing topic that disappears.
  if (proposal.move !== 'finish') {
    const gapTopicSet = new Set(proposal.gaps.map((g) => toKebabTopic(g.topic)));
    const disappearedMissing: string[] = [];

    nextRequirements = nextRequirements.filter((r) => {
      if (r.status !== 'missing') return true;
      const t = toKebabTopic(r.topic);
      if (gapTopicSet.has(t) || acceptedFoundTopics.has(t)) return true;
      disappearedMissing.push(t);
      return false;
    });

    if (disappearedMissing.length > 0) {
      extraLogs.push({
        id: uid('log'),
        turn: nextTurn,
        event: eventType,
        observed: `Gap list updated (${proposal.gaps.length} gap(s)).`,
        decision: 'blocked',
        reason: `Removed disappeared missing topic(s): ${disappearedMissing.join(', ')}.`,
        at: now,
      });
    }
  }

  for (const gap of proposal.gaps) {
    const topic = toKebabTopic(gap.topic);
    if (!topic || rejectedSet.has(topic)) continue;
    const existing = nextRequirements.find((r) => r.topic === topic);
    if (existing) {
      // Never overwrite confirmed, deferred, rejected, or unclear
      if (existing.status === 'missing') {
        nextRequirements = nextRequirements.map((r) =>
          r.topic === topic
            ? {
                ...r,
                title: gap.title || r.title,
                importance: gap.importance,
                dependsOn: gap.dependsOn,
              }
            : r
        );
      }
      continue;
    }
    nextRequirements.push({
      id: uid('req'),
      topic,
      title: gap.title,
      value: null,
      category: gap.category,
      status: 'missing',
      importance: gap.importance,
      source: { kind: 'none', quote: null, messageId: null },
      dependsOn: gap.dependsOn,
      scope: 'original',
      turn: nextTurn,
    });
  }

  // 3. Sanitize all dependsOn entries against final known topics and cycle freedom
  const knownTopics = new Set(nextRequirements.map((r) => toKebabTopic(r.topic)));
  const adj = new Map<string, string[]>();
  nextRequirements = nextRequirements.map((r) => {
    const { kept } = sanitizeDependsOn(r.topic, r.dependsOn, knownTopics, adj);
    return { ...r, dependsOn: kept };
  });

  // 4. Merge proposed conflicts (ONLY when both topics exist and are confirmed/unclear)
  for (const c of proposal.conflicts) {
    const topicA = toKebabTopic(c.topicA);
    const rawB = toKebabTopic(c.topicB);
    const storedB = rawB && rawB !== topicA ? rawB : null;

    const reqA = nextRequirements.find((r) => r.topic === topicA);
    const reqB = storedB
      ? nextRequirements.find((r) => r.topic === storedB)
      : reqA;

    const eligibleA =
      reqA && (reqA.status === 'confirmed' || reqA.status === 'unclear');
    const eligibleB =
      reqB && (reqB.status === 'confirmed' || reqB.status === 'unclear');
    if (!eligibleA || !eligibleB) continue;

    const alreadyExists = nextConflicts.some(
      (ex) =>
        ex.status === 'open' &&
        ((ex.topicA === topicA && ex.topicB === storedB) ||
          (storedB !== null &&
            ex.topicA === storedB &&
            ex.topicB === topicA))
    );
    if (alreadyExists) continue;

    nextConflicts.push({
      id: uid('conf'),
      topicA,
      topicB: storedB,
      valueA: reqA.value ?? topicA.replace(/-/g, ' '),
      valueB:
        storedB && reqB
          ? reqB.value ?? storedB.replace(/-/g, ' ')
          : c.explanation,
      explanation: c.explanation,
      status: 'open',
    });
  }

  // R3: Supersede any previously open card before opening a new one
  let nextCards = project.cards.map((c) =>
    c.status === 'open' ? { ...c, status: 'superseded' as const } : c
  );

  let newCard: Card | null = null;
  let nextPhase: Project['phase'] =
    project.phase === 'approved' ? 'gathering' : project.phase;

  if (proposal.move === 'ask') {
    const { kept: cardDeps } = sanitizeDependsOn(
      toKebabTopic(proposal.card.topic),
      proposal.card.dependsOn,
      knownTopics,
      new Map(adj)
    );
    newCard = {
      id: uid('card'),
      kind: 'question',
      topic: toKebabTopic(proposal.card.topic),
      title: proposal.card.title || proposal.card.topic.replace(/-/g, ' '),
      category: proposal.card.category,
      prompt: proposal.card.prompt,
      why: proposal.card.why,
      risk: proposal.card.risk,
      select: proposal.card.select,
      options: proposal.card.options,
      dependsOn: cardDeps,
      status: 'open',
      answer: null,
    };
    nextPhase = 'gathering';
  } else if (proposal.move === 'suggest') {
    const { kept: cardDeps } = sanitizeDependsOn(
      toKebabTopic(proposal.card.topic),
      proposal.card.dependsOn,
      knownTopics,
      new Map(adj)
    );
    newCard = {
      id: uid('card'),
      kind: 'suggestion',
      topic: toKebabTopic(proposal.card.topic),
      title: proposal.card.title || proposal.card.topic.replace(/-/g, ' '),
      category: proposal.card.category,
      prompt: proposal.card.prompt,
      why: proposal.card.why,
      risk: proposal.card.risk,
      select: 'one',
      options: [],
      dependsOn: cardDeps,
      status: 'open',
      answer: null,
    };
    nextPhase = 'gathering';
  } else if (proposal.move === 'resolve_conflict') {
    const openConflict = nextConflicts.find((c) => c.status === 'open');
    if (openConflict) {
      newCard = buildConflictCard(openConflict, nextRequirements);
    }
    nextPhase = 'gathering';
  } else if (proposal.move === 'finish') {
    // Convert any remaining missing/unclear items into deferred ("To be confirmed")
    nextRequirements = nextRequirements.map((r) =>
      r.status === 'missing' || r.status === 'unclear'
        ? { ...r, status: 'deferred' }
        : r
    );
    nextPhase = 'review';
  }

  if (newCard) {
    nextCards = [...nextCards, newCard];
  }

  // R6: Neutral scope record when a later free message adds features
  let replyText = proposal.reply;
  if (
    newlyAddedTitles.length > 0 &&
    !/added after the original request/i.test(replyText)
  ) {
    const labelList = newlyAddedTitles.join(', ');
    replyText = `${replyText} Listed under "Added after the original request": ${labelList}.`.trim();
  }

  const agentMsg: Message = {
    id: uid('msg'),
    role: 'agent',
    text: replyText,
    cardId: newCard?.id ?? null,
    at: now,
  };

  const title =
    project.title === 'Untitled Website Brief' && proposal.projectTitle.trim()
      ? proposal.projectTitle.trim()
      : proposal.projectTitle.trim() || project.title;

  return finalizeProject({
    ...project,
    title,
    siteType:
      proposal.siteType !== 'other' ? proposal.siteType : project.siteType,
    messages: [...project.messages, agentMsg],
    requirements: nextRequirements,
    cards: nextCards,
    conflicts: nextConflicts,
    log: [...project.log, ...extraLogs, ...incomingLog],
    phase: nextPhase,
    revision: nextTurn,
    mode,
    pendingEvent: null,
    updatedAt: now,
  });
}

/**
 * R9: Approval is strictly a human action. Saves a frozen version snapshot.
 * Runs checkProject before approval and blocks ONLY for open conflicts or an empty brief.
 */
export function applyHumanApproval(
  project: Project,
  approvedBy: string,
  role: ApprovalRole,
  synthesis: BriefSynthesis | null
): Project {
  const checked = checkProject(project).project;
  const openConflicts = checked.conflicts.filter((c) => c.status === 'open');
  if (openConflicts.length > 0) {
    throw new Error('Cannot approve while a conflict is still open.');
  }
  const hasBriefContent = checked.requirements.some(
    (r) => r.status === 'confirmed' || r.status === 'unclear'
  );
  if (!hasBriefContent) {
    throw new Error('Cannot approve an empty brief.');
  }
  const cleanName = approvedBy.trim();
  if (!cleanName) {
    throw new Error('Approver name is required.');
  }

  const now = new Date().toISOString();
  const nextVersion = checked.approvals.length + 1;

  const snapshot = {
    title: checked.title,
    siteType: checked.siteType,
    requirements: JSON.parse(
      JSON.stringify(checked.requirements)
    ) as Requirement[],
    conflicts: JSON.parse(JSON.stringify(checked.conflicts)) as Conflict[],
    synthesis: synthesis
      ? (JSON.parse(JSON.stringify(synthesis)) as BriefSynthesis)
      : null,
  };

  const sysMsg: Message = {
    id: uid('msg'),
    role: 'system',
    text: `Brief v${nextVersion} approved by ${cleanName} (${role}).`,
    cardId: null,
    at: now,
  };

  return finalizeProject({
    ...checked,
    phase: 'approved',
    approvals: [
      ...checked.approvals,
      {
        version: nextVersion,
        approvedBy: cleanName,
        role,
        at: now,
        snapshot,
      },
    ],
    messages: [...checked.messages, sysMsg],
    revision: checked.revision + 1,
    updatedAt: now,
  });
}
