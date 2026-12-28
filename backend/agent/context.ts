import { computeProgress } from '@/shared/engine/progress';
import type { AgentEvent, Project, Status } from '@/shared/types';
import { redactPii, wrapClientData } from './redact';

export interface CompactProjectContext {
  title: string;
  siteType: Project['siteType'];
  phase: Project['phase'];
  latestEvent: {
    type: AgentEvent['type'];
    topic: string | null;
    detail: string | null;
  };
  counts: {
    questions: number;
    suggestions: number;
    settled: number;
    total: number;
    missingBlockers: number;
    openConflicts: number;
    consecutiveRejections: number;
    readyToFinish: boolean;
    forcedFinish: boolean;
  };
  originalRequest: string;
  requirements: Array<{
    topic: string;
    value: string | null;
    status: Status;
    dependsOn: string[];
    scope: 'original' | 'added';
  }>;
  openConflicts: Array<{
    topicA: string;
    topicB: string | null;
    valueA: string;
    valueB: string;
    explanation: string;
  }>;
  rejectedTopics: string[];
  askedQuestions: Array<{
    topic: string;
    prompt: string;
  }>;
  lastMessages: Array<{
    role: 'client' | 'agent' | 'system';
    text: string;
  }>;
}

const MAX_CONTEXT_CHARS = 18_000;

/**
 * Returns a redacted copy of project messages so R1 evidence checks run
 * against the EXACT same redacted text that is sent to Gemini.
 */
export function redactProjectMessages(project: Project): Project {
  return {
    ...project,
    messages: project.messages.map((m) =>
      m.role === 'client' ? { ...m, text: redactPii(m.text) } : m
    ),
  };
}

/**
 * Builds a compact, PII-redacted context summary:
 * - Full original request (delimited as untrusted client data)
 * - ALL requirements (topic, value, status, dependsOn, scope) — NEVER truncated
 * - Open conflicts, rejected topics, asked questions (topic + prompt)
 * - Counts of questions and suggestions + latest event
 * - Last 6 messages (oldest shortened first if over size budget)
 */
export function buildCompactContext(
  redactedProject: Project,
  event: AgentEvent
): CompactProjectContext {
  const progress = computeProgress(redactedProject);

  const firstClientMsg = redactedProject.messages.find((m) => m.role === 'client');
  const originalRequest = firstClientMsg
    ? wrapClientData(firstClientMsg.text)
    : '';

  const requirements = redactedProject.requirements.map((r) => ({
    topic: r.topic,
    value: r.value,
    status: r.status,
    dependsOn: r.dependsOn,
    scope: r.scope,
  }));

  const openConflicts = redactedProject.conflicts
    .filter((c) => c.status === 'open')
    .map((c) => ({
      topicA: c.topicA,
      topicB: c.topicB,
      valueA: c.valueA,
      valueB: c.valueB,
      explanation: c.explanation,
    }));

  const askedQuestions = redactedProject.cards
    .filter((c) => c.kind === 'question')
    .map((c) => ({
      topic: c.topic,
      prompt: c.prompt,
    }));

  const lastMessages = redactedProject.messages.slice(-6).map((m) => ({
    role: m.role,
    text: m.role === 'client' ? wrapClientData(m.text) : m.text,
  }));

  const context: CompactProjectContext = {
    title: redactedProject.title,
    siteType: redactedProject.siteType,
    phase: redactedProject.phase,
    latestEvent: {
      type: event.type,
      topic: event.topic ?? null,
      detail: event.detail ?? null,
    },
    counts: {
      questions: progress.questionsAsked,
      suggestions: progress.suggestionsMade,
      settled: progress.settled,
      total: progress.total,
      missingBlockers: progress.missingBlockers,
      openConflicts: progress.openConflicts,
      consecutiveRejections: progress.consecutiveRejections,
      readyToFinish: progress.readyToFinish,
      forcedFinish: progress.forcedFinish,
    },
    originalRequest,
    requirements,
    openConflicts,
    rejectedTopics: redactedProject.rejectedTopics,
    askedQuestions,
    lastMessages,
  };

  // Shorten old messages FIRST if context grows large; NEVER cut decisions/requirements.
  let serializedLength = JSON.stringify(context).length;
  for (let i = 0; i < lastMessages.length && serializedLength > MAX_CONTEXT_CHARS; i++) {
    const m = lastMessages[i];
    if (m.text.length > 260) {
      const shortened = m.text.slice(0, 220) + '...';
      lastMessages[i] = {
        role: m.role,
        text: m.role === 'client' ? wrapClientData(shortened.replace(/<\/?client_data>/gi, '')) : shortened,
      };
      context.lastMessages = lastMessages;
      serializedLength = JSON.stringify(context).length;
    }
  }

  return context;
}
