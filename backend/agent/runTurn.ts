// One agent turn: observe, propose, validate, repair once, fall back, explain.
// The proposer never writes to a project. Only validated proposals leave this file.
import { buildDeterministicBriefSynthesis } from '@/shared/engine/brief';
import { runFallbackEngine } from '@/shared/engine/fallback';
import { computeProgress, getPrioritySnapshot } from '@/shared/engine/progress';
import { validateProposal } from '@/shared/engine/validate';
import type {
  AgentEvent,
  BriefSynthesis,
  LogEntry,
  Project,
  ProjectMode,
  TurnResponse,
  ValidationResult,
} from '@/shared/types';
import { redactProjectMessages } from './context';
import { getProposer, simulatedProposer, type Proposer } from './proposer';

function describe(state: Project): string {
  const progress = computeProgress(state);
  const priority = getPrioritySnapshot(state);
  const next = priority.topTopic ? ` Next: ${priority.topTopic.replace(/-/g, ' ')}.` : '';
  return `${progress.settled} of ${progress.total} decisions settled, ${progress.missingBlockers} essential missing, ${progress.openConflicts} open conflicts, ${progress.questionsAsked} questions asked.${next}`;
}

function logEntry(turn: number, event: string, observed: string, decision: LogEntry['decision'], reason: string): LogEntry {
  return { id: `log_${crypto.randomUUID()}`, turn, event, observed, decision, reason, at: new Date().toISOString() };
}

export async function runAgentTurn(
  projectId: string,
  revision: number,
  event: AgentEvent,
  state: Project,
  options: { preferBasic?: boolean; proposer?: Proposer } = {}
): Promise<TurnResponse> {
  const proposer = options.preferBasic ? simulatedProposer : (options.proposer ?? getProposer());
  // Emails and phone numbers are removed before any model sees the text.
  const safeState = redactProjectMessages(state);
  const observed = describe(safeState);
  const blocked: string[] = [];
  let mode: ProjectMode = proposer.mode;
  let failed = false;
  let result: ValidationResult | null = null;

  try {
    const first = await proposer.propose(safeState, event);
    result = validateProposal(safeState, event, first);
    blocked.push(...result.blocked);
    if (!result.ok && proposer.repair) {
      const second = await proposer.repair(first, result.violations, safeState);
      result = validateProposal(safeState, event, second);
      blocked.push(...result.blocked);
    }
  } catch {
    result = null;
  }

  if (!result?.ok) {
    failed = proposer !== simulatedProposer;
    mode = 'basic';
    result = validateProposal(safeState, event, runFallbackEngine(safeState));
    blocked.push(...result.blocked);
  }

  const turn = revision + 1;
  const { move, moveReason } = result.clean;
  const log = [
    ...blocked.map((reason) => logEntry(turn, event.type, observed, 'blocked', reason)),
    logEntry(turn, event.type, observed, failed ? 'fallback' : move, moveReason),
  ];

  return {
    projectId,
    revision,
    mode,
    proposal: result.clean,
    blocked,
    log,
    ...(failed ? { errorCode: 'ai_unavailable' as const } : {}),
  };
}

/** Brief summary from settled decisions. A model can replace this later; filter its output with filterConfirmedBriefSynthesis. */
export async function runBriefSynthesis(state: Project): Promise<BriefSynthesis> {
  return buildDeterministicBriefSynthesis(state);
}
