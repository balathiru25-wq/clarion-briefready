import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/agent/turn/route';
import type { Proposer } from '@/backend/agent/proposer';
import { runAgentTurn } from '@/backend/agent/runTurn';
import { runFallbackEngine } from '@/shared/engine/fallback';
import { applyClientMessage, applyValidatedProposal, createEmptyProject } from '@/shared/engine/reducer';

const start = (text = 'I need a modern bakery website with online ordering.') =>
  applyClientMessage(createEmptyProject(), text, 'request.submitted');

const run = (proposer?: Proposer, text?: string) => {
  const { project, event } = start(text);
  return runAgentTurn(project.id, project.revision, event, project, { proposer });
};

describe('runAgentTurn', () => {
  it('asks one question with 3 to 5 options, and says why in the log', async () => {
    const turn = await run();
    expect(turn.mode).toBe('basic');
    expect(turn.proposal.move).toBe('ask');
    expect(turn.proposal.card.options.length).toBeGreaterThanOrEqual(3);
    expect(turn.log.at(-1)).toMatchObject({ decision: 'ask' });
    expect(turn.log.at(-1)?.reason).toBeTruthy();
  });

  it('drops anything a model claims the client said but did not', async () => {
    const { project, event } = start();
    const lying: Proposer = {
      mode: 'ai',
      propose: async (state) => {
        const honest = runFallbackEngine(state);
        return {
          ...honest,
          found: [
            ...honest.found,
            { topic: 'loyalty', title: 'Loyalty points', value: 'Yes', category: 'feature', status: 'confirmed', quote: 'we want loyalty points', dependsOn: [] },
          ],
        };
      },
    };
    const turn = await runAgentTurn(project.id, project.revision, event, project, { proposer: lying });
    const next = applyValidatedProposal(project, turn.proposal, turn.mode, turn.log, event.type);
    expect(next.requirements.some((r) => r.topic === 'loyalty')).toBe(false);
    expect(turn.blocked.join(' ')).toMatch(/loyalty/i);
  });

  it('keeps going with built-in rules when a model fails, and says so', async () => {
    const turn = await run({ mode: 'ai', propose: async () => { throw new Error('down'); } });
    expect(turn).toMatchObject({ mode: 'basic', errorCode: 'ai_unavailable' });
    expect(turn.log.at(-1)?.decision).toBe('fallback');
    expect(turn.proposal.move).toBe('ask');
  });

  it('hides phone numbers and emails from a model', async () => {
    let seen = '';
    const spy: Proposer = { mode: 'ai', propose: async (state) => { seen = JSON.stringify(state.messages); return runFallbackEngine(state); } };
    await run(spy, 'Need a clinic site. Call 98765 43210 or mail asha@example.com');
    expect(seen).toContain('Need a clinic site');
    expect(seen).not.toMatch(/43210|asha@example/);
  });
});

describe('POST /api/agent/turn', () => {
  const post = (body: string) => POST(new Request('http://test', { method: 'POST', body }));
  it('returns a turn for a valid project', async () => {
    const { project, event } = start();
    const res = await post(JSON.stringify({ projectId: project.id, revision: project.revision, event, state: project }));
    expect(res.status).toBe(200);
    expect((await res.json()).proposal.move).toBe('ask');
  });
  it.each(['nope', '{}'])('refuses bad input: %s', async (body) => {
    expect((await post(body)).status).toBe(400);
  });
});

it('reads the bakery request: menu confirmed, vague words unclear, the rest missing', async () => {
  const { project, event } = start('Need a modern bakery website quickly, with a menu and ordering.');
  const turn = await runAgentTurn(project.id, project.revision, event, project);
  const next = applyValidatedProposal(project, turn.proposal, turn.mode, turn.log, event.type);
  const quotes = (status: string) => next.requirements.filter((r) => r.status === status).map((r) => r.source.quote);
  expect(next.title).toBe('Modern bakery website');
  expect(quotes('confirmed')).toEqual(['menu']);
  expect(quotes('unclear').sort()).toEqual(['modern', 'quickly']);
  expect(next.requirements.some((r) => r.topic === 'ordering-method' && r.status === 'missing')).toBe(true);
});
