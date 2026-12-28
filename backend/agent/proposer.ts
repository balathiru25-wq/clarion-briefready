// The one place where an AI model plugs in.
// Write a Proposer that calls the model, then return it from getProposer().
// Whatever it returns is checked in runTurn.ts before it can reach a project.
import { runFallbackEngine } from '@/shared/engine/fallback';
import type { AgentEvent, AgentProposal, Project, ProjectMode, RuleViolation } from '@/shared/types';

export interface Proposer {
  mode: ProjectMode;
  propose(state: Project, event: AgentEvent): Promise<AgentProposal>;
  /** Optional second try, given the exact rules the first answer broke. */
  repair?(previous: AgentProposal, violations: RuleViolation[], state: Project): Promise<AgentProposal>;
}

/** Simulated AI: branching questions from built-in rules, with a short pause so the screen feels real. */
export const simulatedProposer: Proposer = {
  mode: 'basic',
  async propose(state) {
    if (process.env.NODE_ENV !== 'test') await new Promise((r) => setTimeout(r, 650));
    return runFallbackEngine(state);
  },
};

export function isAiConnected(): boolean {
  return false;
}

export function getProposer(): Proposer {
  return simulatedProposer;
}
