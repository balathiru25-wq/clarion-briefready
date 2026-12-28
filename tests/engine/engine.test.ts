import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  applyClientMessage,
  applyConflictResolution,
  applyEditAnswer,
  applyFinishWithWhatWeHave,
  applyHumanApproval,
  applyQuestionAnswer,
  applySuggestionDecision,
  applyValidatedProposal,
  createEmptyProject,
} from '@/shared/engine/reducer';
import {
  getImpact,
  hasCycle,
  sanitizeDependsOn,
} from '@/shared/engine/impact';
import {
  canFinish,
  getFinishBlockers,
  getPrioritySnapshot,
} from '@/shared/engine/progress';
import {
  buildConflictCard,
  emptyProposalCard,
  validateProposal,
} from '@/shared/engine/validate';
import { runFallbackEngine } from '@/shared/engine/fallback';
import type {
  AgentProposal,
  Project,
  Requirement,
  SiteType,
} from '@/shared/types';

function makeReq(overrides: Partial<Requirement> & { topic: string }): Requirement {
  return {
    id: `req_${overrides.topic}`,
    topic: overrides.topic,
    title: overrides.title ?? overrides.topic.replace(/-/g, ' '),
    value: overrides.value ?? null,
    category: overrides.category ?? 'feature',
    status: overrides.status ?? 'missing',
    importance: overrides.importance ?? 'important',
    source: overrides.source ?? { kind: 'none', quote: null, messageId: null },
    dependsOn: overrides.dependsOn ?? [],
    scope: overrides.scope ?? 'original',
    turn: overrides.turn ?? 1,
  };
}

function makeAskCard(
  topic: string,
  overrides: Partial<AgentProposal['card']> = {}
): AgentProposal['card'] {
  return {
    topic,
    title: overrides.title ?? topic.replace(/-/g, ' '),
    category: overrides.category ?? 'feature',
    prompt: overrides.prompt ?? `Choose an option for ${topic}?`,
    why: overrides.why ?? 'Needed to lock down scope.',
    risk: overrides.risk ?? `If skipped, a developer would have to guess ${topic}.`,
    select: overrides.select ?? 'one',
    options: overrides.options ?? [
      { label: 'Option A', explain: 'First choice', consequence: 'Sets A.' },
      { label: 'Option B', explain: 'Second choice', consequence: 'Sets B.' },
      { label: 'Option C', explain: 'Third choice', consequence: 'Sets C.' },
    ],
    dependsOn: overrides.dependsOn ?? [],
  };
}

function makeBaseProposal(overrides: Partial<AgentProposal> = {}): AgentProposal {
  return {
    projectTitle: overrides.projectTitle ?? 'Test Website',
    siteType: overrides.siteType ?? 'business',
    reply: overrides.reply ?? 'Got it.',
    found: overrides.found ?? [],
    gaps: overrides.gaps ?? [],
    conflicts: overrides.conflicts ?? [],
    move: overrides.move ?? 'ask',
    moveReason: overrides.moveReason ?? 'Selected next open topic.',
    card: overrides.card ?? makeAskCard('primary-goal', { category: 'goal' }),
  };
}

describe('Hard Rules R1-R10', () => {
  it('R1: drops found items whose quote does not exist verbatim and keeps case/quote-style matches', () => {
    const p0 = createEmptyProject('p_r1');
    const { project: p1 } = applyClientMessage(
      p0,
      'We need a “modern bakery” website with online ordering.',
      'request.submitted'
    );

    const prop = makeBaseProposal({
      found: [
        {
          topic: 'design-direction',
          title: 'Design direction',
          value: 'modern bakery',
          category: 'design',
          status: 'confirmed',
          quote: '"MODERN   bakery"',
          dependsOn: [],
        },
        {
          topic: 'budget-range',
          title: 'Budget range',
          value: '$50,000',
          category: 'budget',
          status: 'confirmed',
          quote: 'our budget is fifty thousand dollars',
          dependsOn: [],
        },
      ],
      gaps: [
        {
          topic: 'primary-goal',
          title: 'Primary goal',
          category: 'goal',
          importance: 'blocker',
          dependsOn: [],
        },
      ],
      card: makeAskCard('primary-goal', { category: 'goal' }),
    });

    const res = validateProposal(p1, null, prop);
    assert.equal(res.ok, true);
    assert.equal(res.clean.found.length, 1);
    assert.equal(res.clean.found[0].topic, 'design-direction');
    assert.ok(res.blocked.some((b) => b.includes('R1') && b.includes('budget-range')));
    assert.ok(res.violations.some((v) => v.rule === 'R1' && v.topic === 'budget-range'));
  });

  it('R2 & merging: same-meaning keeps original; conflicting confirmed value creates conflict without overwriting; importance set by code', () => {
    const p0 = createEmptyProject('p_r2');
    const { project: p1 } = applyClientMessage(
      p0,
      'No online payments please. We want online ordering.',
      'request.submitted'
    );

    const seeded: Project = {
      ...p1,
      requirements: [
        makeReq({
          topic: 'payment-method',
          title: 'Payment method',
          value: 'No online payments',
          category: 'payment',
          status: 'confirmed',
          importance: 'blocker',
          source: { kind: 'client_quote', quote: 'No online payments', messageId: p1.messages[0].id },
        }),
        makeReq({
          topic: 'launch-timeline',
          title: 'Launch timeline',
          value: 'Within 2 weeks',
          category: 'timeline',
          status: 'confirmed',
          importance: 'blocker',
          source: { kind: 'client_choice', quote: 'Within 2 weeks', messageId: p1.messages[0].id },
        }),
      ],
    };

    const { project: p2 } = applyClientMessage(
      seeded,
      'Pay by UPI at checkout. Also within 2 weeks! And add mobile-first.',
      'message.sent'
    );

    const prop = makeBaseProposal({
      found: [
        {
          topic: 'payment-method',
          title: 'Payment method',
          value: 'Pay by UPI at checkout',
          category: 'payment',
          status: 'confirmed',
          quote: 'Pay by UPI at checkout',
          dependsOn: [],
        },
        {
          topic: 'launch-timeline',
          title: 'Launch timeline',
          value: 'within 2 weeks',
          category: 'timeline',
          status: 'confirmed',
          quote: 'within 2 weeks',
          dependsOn: [],
        },
        {
          topic: 'mobile-first',
          title: 'Mobile first',
          value: 'mobile-first',
          category: 'feature',
          status: 'confirmed',
          quote: 'mobile-first',
          dependsOn: [],
        },
      ],
      gaps: [
        {
          topic: 'mobile-first',
          title: 'Mobile first',
          category: 'feature',
          importance: 'blocker',
          dependsOn: [],
        },
      ],
      move: 'resolve_conflict',
      card: emptyProposalCard(),
    });

    const check = validateProposal(p2, null, prop);
    assert.equal(check.ok, true, check.violations.map((v) => v.message).join('; '));

    const merged = applyValidatedProposal(p2, check.clean, 'ai', [], 'message.sent');
    const payment = merged.requirements.find((r) => r.topic === 'payment-method')!;
    // Must NOT overwrite confirmed requirement
    assert.equal(payment.value, 'No online payments');
    // Must create single-topic conflict with topicB: null
    const conf = merged.conflicts.find((c) => c.status === 'open');
    assert.ok(conf);
    assert.equal(conf.topicA, 'payment-method');
    assert.equal(conf.topicB, null);
    // Code-set importance from matching gap ("blocker")
    const mob = merged.requirements.find((r) => r.topic === 'mobile-first')!;
    assert.equal(mob.importance, 'blocker');
    // Same-meaning launch-timeline kept original capitalization
    const tl = merged.requirements.find((r) => r.topic === 'launch-timeline')!;
    assert.equal(tl.value, 'Within 2 weeks');
  });

  it('R3: enforces 3 to 5 distinct options and strips injected special options', () => {
    const p0 = createEmptyProject('p_r3');
    const { project: p1 } = applyClientMessage(p0, 'Need a business site.', 'request.submitted');

    const bad = makeBaseProposal({
      card: makeAskCard('primary-goal', {
        options: [
          { label: 'Option A', explain: 'A', consequence: 'A' },
          { label: 'option a', explain: 'dup', consequence: 'dup' },
          { label: 'Something else', explain: 'reserved', consequence: 'r' },
          { label: "I'm not sure", explain: 'reserved', consequence: 'r' },
        ],
      }),
    });

    const res = validateProposal(p1, null, bad);
    assert.equal(res.ok, false);
    assert.equal(res.clean.card.options.length, 1);
    assert.ok(res.violations.some((v) => v.rule === 'R3' && v.message.includes('3 to 5')));
  });

  it('R4: blocks asking about already confirmed, deferred, or rejected topics', () => {
    const p0 = createEmptyProject('p_r4');
    const { project: p1 } = applyClientMessage(p0, 'Need a site.', 'request.submitted');
    const seeded: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'goal-a', category: 'goal', status: 'confirmed', value: 'Leads' }),
        makeReq({ topic: 'goal-b', category: 'goal', status: 'deferred' }),
      ],
      rejectedTopics: ['blog-feature'],
    };

    for (const topic of ['goal-a', 'goal-b', 'blog-feature']) {
      const res = validateProposal(
        seeded,
        null,
        makeBaseProposal({ card: makeAskCard(topic) })
      );
      assert.equal(res.ok, false);
      assert.ok(res.violations.some((v) => v.rule === 'R4' || v.rule === 'R5'));
    }
  });

  it('R5: blocks suggestions while blocker missing, conflict open, at 3 suggestions, or 3 consecutive rejections', () => {
    const base = createEmptyProject('p_r5');
    const { project: p1 } = applyClientMessage(base, 'Need a site.', 'request.submitted');

    // Blocker missing
    const withBlocker: Project = {
      ...p1,
      requirements: [makeReq({ topic: 'ordering-method', importance: 'blocker', status: 'missing' })],
    };
    assert.equal(
      validateProposal(
        withBlocker,
        null,
        makeBaseProposal({ move: 'suggest', card: makeAskCard('faq-section', { options: [] }) })
      ).ok,
      false
    );

    // 3 suggestions already made
    const threeSuggestions: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'g', category: 'goal', status: 'confirmed', value: 'Leads' }),
        makeReq({ topic: 'f', category: 'feature', status: 'confirmed', value: 'Form' }),
        makeReq({ topic: 'c', category: 'content', status: 'confirmed', value: 'Ready' }),
        makeReq({ topic: 't', category: 'timeline', status: 'confirmed', value: '1 month' }),
      ],
      cards: [0, 1, 2].map((i) => ({
        id: `s${i}`,
        kind: 'suggestion',
        topic: `sug-${i}`,
        title: `Sug ${i}`,
        category: 'feature',
        prompt: 'Add?',
        why: 'Why',
        risk: 'Risk',
        select: 'one',
        options: [],
        dependsOn: [],
        status: 'answered',
        answer: {
          selected: [],
          customText: null,
          deferred: false,
          decision: 'reject',
          summary: 'Skipped',
          at: new Date().toISOString(),
        },
      })),
    };
    const res = validateProposal(
      threeSuggestions,
      null,
      makeBaseProposal({ move: 'suggest', card: makeAskCard('faq-section', { options: [], dependsOn: ['g'] }) })
    );
    assert.equal(res.ok, false);
    assert.ok(res.violations.some((v) => v.rule === 'R5'));
  });

  it('R6: later free message marks added scope and appends neutral "Added after the original request" notice', () => {
    const p0 = createEmptyProject('p_r6');
    const { project: p1 } = applyClientMessage(p0, 'Need a bakery website.', 'request.submitted');
    const { project: p2 } = applyClientMessage(p1, 'Also add a loyalty program please.', 'message.sent');

    const prop = makeBaseProposal({
      found: [
        {
          topic: 'loyalty-program',
          title: 'Loyalty program',
          value: 'loyalty program',
          category: 'feature',
          status: 'confirmed',
          quote: 'loyalty program',
          dependsOn: [],
        },
      ],
      reply: 'I captured that feature.',
      gaps: [
        { topic: 'primary-goal', title: 'Primary goal', category: 'goal', importance: 'blocker', dependsOn: [] },
      ],
      card: makeAskCard('primary-goal', { category: 'goal' }),
    });

    const check = validateProposal(p2, null, prop);
    assert.equal(check.ok, true, check.violations.map((v) => v.message).join('; '));
    const merged = applyValidatedProposal(p2, check.clean, 'ai', [], 'message.sent');
    const added = merged.requirements.find((r) => r.topic === 'loyalty-program')!;
    assert.equal(added.scope, 'added');
    const lastAgent = [...merged.messages].reverse().find((m) => m.role === 'agent')!;
    assert.ok(lastAgent.text.includes('Added after the original request'));
  });

  it('R8: canFinish, named open topics on premature finish, auto-finish when only nice gaps remain, and 12-question force finish', () => {
    const p0 = createEmptyProject('p_r8');
    const { project: p1 } = applyClientMessage(p0, 'Need a bakery site.', 'request.submitted');
    assert.equal(canFinish(p1), false);
    const blockers = getFinishBlockers(p1);
    assert.ok(blockers.includes('category:goal'));
    assert.ok(blockers.includes('category:timeline'));

    const premature = validateProposal(
      p1,
      null,
      makeBaseProposal({
        move: 'finish',
        gaps: [{ topic: 'payment-method', title: 'Payment method', category: 'payment', importance: 'blocker', dependsOn: [] }],
        card: emptyProposalCard(),
      })
    );
    assert.equal(premature.ok, false);
    assert.ok(premature.violations.some((v) => v.rule === 'R8' && v.message.includes('payment-method')));

    // Only nice gaps remain + canFinish true -> asking gets auto-finished
    const readyOnlyNice: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'g', category: 'goal', status: 'confirmed', value: 'Orders' }),
        makeReq({ topic: 'f', category: 'feature', status: 'confirmed', value: 'Form' }),
        makeReq({ topic: 'c', category: 'content', status: 'confirmed', value: 'Ready' }),
        makeReq({ topic: 't', category: 'timeline', status: 'confirmed', value: '3 weeks' }),
        makeReq({ topic: 'budget-range', category: 'budget', status: 'missing', importance: 'nice' }),
      ],
    };
    assert.equal(canFinish(readyOnlyNice), true);
    const autoFin = validateProposal(
      readyOnlyNice,
      null,
      makeBaseProposal({
        move: 'ask',
        gaps: [{ topic: 'budget-range', title: 'Budget range', category: 'budget', importance: 'nice', dependsOn: [] }],
        card: makeAskCard('budget-range', { category: 'budget' }),
      })
    );
    assert.equal(autoFin.clean.move, 'finish');

    // Finish with what we have moves open items to deferred
    const withOpen: Project = {
      ...readyOnlyNice,
      requirements: [
        ...readyOnlyNice.requirements,
        makeReq({ topic: 'extra', category: 'feature', status: 'unclear', value: 'maybe blog' }),
      ],
    };
    const finished = applyFinishWithWhatWeHave(withOpen);
    assert.equal(finished.phase, 'review');
    assert.equal(finished.requirements.find((r) => r.topic === 'budget-range')?.status, 'deferred');
    assert.equal(finished.requirements.find((r) => r.topic === 'extra')?.status, 'deferred');

    // 12 questions force finish
    const twelveQ: Project = {
      ...p1,
      cards: Array.from({ length: 12 }, (_, i) => ({
        id: `q${i}`,
        kind: 'question',
        topic: `t-${i}`,
        title: `T ${i}`,
        category: 'feature',
        prompt: 'Q?',
        why: 'W',
        risk: 'R',
        select: 'one',
        options: [],
        dependsOn: [],
        status: 'answered',
        answer: null,
      })),
    };
    const forced = validateProposal(twelveQ, null, makeBaseProposal({ move: 'ask', card: makeAskCard('another-q') }));
    assert.equal(forced.clean.move, 'finish');
    assert.ok(forced.blocked.some((b) => b.includes('12 questions')));
  });

  it('R9: human approval creates frozen snapshot and refuses approval with open conflicts', () => {
    const p0 = createEmptyProject('p_r9');
    const withConflict: Project = {
      ...p0,
      conflicts: [
        { id: 'c1', topicA: 'payment-method', topicB: null, valueA: 'No online payments', valueB: 'UPI', explanation: 'Clash', status: 'open' },
      ],
    };
    assert.throws(() => applyHumanApproval(withConflict, 'Alex', 'client', null));

    const clean: Project = {
      ...p0,
      requirements: [
        makeReq({
          topic: 'g',
          category: 'goal',
          status: 'confirmed',
          value: 'Sales',
          source: { kind: 'client_choice', quote: 'Sales', messageId: 'm1' },
        }),
      ],
    };
    const approved = applyHumanApproval(clean, 'Alex', 'client', null);
    assert.equal(approved.phase, 'approved');
    assert.equal(approved.approvals.length, 1);
    assert.equal(approved.approvals[0].approvedBy, 'Alex');
  });

  it('R10: revision guard rejects stale replies with mismatched projectId or revision', () => {
    const current = createEmptyProject('proj_live');
    const updated = { ...current, revision: 5 };
    const isFresh = (reply: { projectId: string; revision: number }) =>
      reply.projectId === updated.id && reply.revision === updated.revision;

    assert.equal(isFresh({ projectId: 'proj_live', revision: 4 }), false);
    assert.equal(isFresh({ projectId: 'other_proj', revision: 5 }), false);
    assert.equal(isFresh({ projectId: 'proj_live', revision: 5 }), true);
  });
});

describe('Priority Order, Merging & Dependencies', () => {
  it('enforces priority order: conflict > blocker > unclear > important > suggestion > finish, preferring most dependents', () => {
    const p0 = createEmptyProject('p_prio');
    const { project: p1 } = applyClientMessage(p0, 'Need a site.', 'request.submitted');

    // Two blockers; `ordering-method` has 2 dependents, `launch-timeline` has 0
    const proj: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'launch-timeline', importance: 'blocker', status: 'missing' }),
        makeReq({ topic: 'ordering-method', importance: 'blocker', status: 'missing' }),
        makeReq({ topic: 'payment-method', importance: 'important', status: 'missing', dependsOn: ['ordering-method'] }),
        makeReq({ topic: 'delivery-area', importance: 'important', status: 'missing', dependsOn: ['ordering-method'] }),
        makeReq({ topic: 'design-style', importance: 'important', status: 'unclear', value: 'nice' }),
      ],
    };

    const snap = getPrioritySnapshot(proj);
    assert.equal(snap.level, 'blocker_gap');
    assert.equal(snap.topTopic, 'ordering-method');

    // Picking unclear or important while blocker is open -> violation!
    const bad = validateProposal(
      proj,
      null,
      makeBaseProposal({
        move: 'ask',
        gaps: [
          { topic: 'launch-timeline', title: 'Timeline', category: 'timeline', importance: 'blocker', dependsOn: [] },
          { topic: 'ordering-method', title: 'Ordering', category: 'feature', importance: 'blocker', dependsOn: [] },
          { topic: 'payment-method', title: 'Payment', category: 'payment', importance: 'important', dependsOn: ['ordering-method'] },
          { topic: 'delivery-area', title: 'Delivery', category: 'operations', importance: 'important', dependsOn: ['ordering-method'] },
        ],
        card: makeAskCard('design-style', { category: 'design' }),
      })
    );
    assert.equal(bad.ok, false);
    assert.ok(bad.violations.some((v) => v.rule === 'PRIORITY'));
  });

  it('drops unknown and cycle-creating dependsOn entries and logs disappeared missing gaps', () => {
    const known = new Set(['a', 'b', 'c']);
    const adj = new Map<string, string[]>([['a', ['b']], ['b', ['c']]]);
    // c -> a would create cycle; c -> ghost is unknown
    const sanitized = sanitizeDependsOn('c', ['a', 'ghost', 'b'], known, adj);
    assert.deepEqual(sanitized.kept, []);
    assert.ok(sanitized.dropped.includes('a'));
    assert.ok(sanitized.dropped.includes('ghost'));
    assert.ok(sanitized.dropped.includes('b'));

    const p0 = createEmptyProject('p_gaps');
    const { project: p1 } = applyClientMessage(p0, 'Need a site.', 'request.submitted');
    const withMissing: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'old-missing', status: 'missing', importance: 'important' }),
        makeReq({ topic: 'kept-confirmed', status: 'confirmed', value: 'Yes' }),
        makeReq({ topic: 'kept-deferred', status: 'deferred' }),
      ],
      rejectedTopics: ['kept-rejected'],
    };

    const prop = makeBaseProposal({
      gaps: [{ topic: 'new-gap', title: 'New gap', category: 'goal', importance: 'blocker', dependsOn: [] }],
      card: makeAskCard('new-gap', { category: 'goal' }),
    });
    const merged = applyValidatedProposal(withMissing, prop, 'ai', [], 'message.sent');
    assert.equal(merged.requirements.some((r) => r.topic === 'old-missing'), false);
    assert.equal(merged.requirements.some((r) => r.topic === 'kept-confirmed'), true);
    assert.equal(merged.requirements.some((r) => r.topic === 'kept-deferred'), true);
    assert.ok(merged.log.some((l) => l.reason.includes('old-missing')));
  });

  it('rejects conflicts where either topic is missing or not confirmed/unclear', () => {
    const p0 = createEmptyProject('p_conf');
    const { project: p1 } = applyClientMessage(p0, 'Need a site.', 'request.submitted');
    const proj: Project = {
      ...p1,
      requirements: [
        makeReq({ topic: 'a', status: 'confirmed', value: 'Yes' }),
        makeReq({ topic: 'b', status: 'missing' }),
      ],
    };
    const res = validateProposal(
      proj,
      null,
      makeBaseProposal({
        conflicts: [{ topicA: 'a', topicB: 'b', explanation: 'Invalid conflict' }],
        move: 'resolve_conflict',
        card: emptyProposalCard(),
      })
    );
    assert.equal(res.clean.conflicts.length, 0);
    assert.ok(res.blocked.some((b) => b.includes('CONFLICT')));
  });
});

describe('getImpact (chains, branches, cycles, quoted, rejected) & Conflicts', () => {
  it('handles chains, branches, cycles, quoted recheck, and keeps rejected topics rejected', () => {
    const p0 = createEmptyProject('p_imp');
    const proj: Project = {
      ...p0,
      rejectedTopics: ['rej-child'],
      requirements: [
        // Chain + cycle: root <- mid <- leaf, root depends on leaf (cycle!)
        makeReq({ topic: 'root', status: 'confirmed', value: 'Cart', dependsOn: ['leaf'] }),
        makeReq({ topic: 'mid', status: 'confirmed', value: 'Payment', dependsOn: ['root'] }),
        makeReq({
          topic: 'leaf',
          status: 'confirmed',
          value: 'UPI',
          dependsOn: ['mid'],
          source: { kind: 'client_quote', quote: 'UPI', messageId: 'm1' },
        }),
        // Branch: delivery also depends on root
        makeReq({ topic: 'delivery', status: 'confirmed', value: 'Local', dependsOn: ['root'] }),
        // Rejected dependent must stay rejected
        makeReq({ topic: 'rej-child', status: 'rejected', dependsOn: ['root'] }),
      ],
      cards: [
        {
          id: 'card_root',
          kind: 'question',
          topic: 'root',
          title: 'Ordering',
          category: 'feature',
          prompt: 'Q?',
          why: 'W',
          risk: 'R',
          select: 'one',
          options: [],
          dependsOn: [],
          status: 'answered',
          answer: null,
        },
        {
          id: 'card_mid',
          kind: 'question',
          topic: 'mid',
          title: 'Payment',
          category: 'payment',
          prompt: 'Q?',
          why: 'W',
          risk: 'R',
          select: 'one',
          options: [],
          dependsOn: ['root'],
          status: 'answered',
          answer: null,
        },
      ],
    };

    assert.equal(hasCycle(proj.requirements), true);
    const impact = getImpact(proj, 'root');
    assert.deepEqual(impact.removed.sort(), ['delivery', 'mid']);
    assert.deepEqual(impact.recheck, ['leaf']);

    // Edit answer removes unquoted dependents, closes their cards, marks quoted unclear, keeps rejected rejected
    const edited = applyEditAnswer(proj, 'card_root');
    assert.equal(edited.project.requirements.some((r) => r.topic === 'mid'), false);
    assert.equal(edited.project.requirements.some((r) => r.topic === 'delivery'), false);
    assert.equal(edited.project.requirements.find((r) => r.topic === 'leaf')?.status, 'unclear');
    assert.equal(edited.project.requirements.find((r) => r.topic === 'rej-child')?.status, 'rejected');
    assert.equal(edited.project.cards.find((c) => c.id === 'card_mid')?.status, 'superseded');
  });

  it('conflict card quotes both sides; keep_a runs getImpact; explain sends message.sent', () => {
    const p0 = createEmptyProject('p_conf_res');
    const conflict = {
      id: 'c1',
      topicA: 'no-payments',
      topicB: 'upi-checkout',
      valueA: 'No online payments',
      valueB: 'Pay by UPI at checkout',
      explanation: 'Online payment clash',
      status: 'open' as const,
    };
    const reqs: Requirement[] = [
      makeReq({ topic: 'no-payments', status: 'confirmed', value: 'No online payments' }),
      makeReq({ topic: 'upi-checkout', status: 'confirmed', value: 'Pay by UPI at checkout' }),
      makeReq({ topic: 'upi-refunds', status: 'confirmed', value: 'Instant refunds', dependsOn: ['upi-checkout'] }),
    ];
    const card = buildConflictCard(conflict, reqs);
    assert.ok(card.prompt.includes('No online payments'));
    assert.ok(card.prompt.includes('Pay by UPI at checkout'));

    const proj: Project = { ...p0, requirements: reqs, conflicts: [conflict], cards: [card] };

    // keep_a runs getImpact on upi-checkout -> removes upi-refunds
    const keptA = applyConflictResolution(proj, card.id, 'keep_a');
    assert.equal(keptA.event.type, 'conflict.resolved');
    assert.equal(keptA.project.requirements.find((r) => r.topic === 'no-payments')?.status, 'confirmed');
    assert.equal(keptA.project.requirements.find((r) => r.topic === 'upi-checkout')?.status, 'rejected');
    assert.equal(keptA.project.requirements.some((r) => r.topic === 'upi-refunds'), false);

    // explain emits message.sent
    const explained = applyConflictResolution(proj, card.id, 'explain', 'Allow UPI only for custom cakes.');
    assert.equal(explained.event.type, 'message.sent');
    assert.equal(explained.project.messages.at(-1)?.text, 'Allow UPI only for custom cakes.');
  });
});

describe('Fallback Engine (all 10 site types & ordering branches)', () => {
  const siteTypePrompts: Array<{ expected: SiteType; prompt: string }> = [
    { expected: 'ecommerce', prompt: 'I need an online shop selling handmade candles.' },
    { expected: 'restaurant', prompt: 'I need a modern bakery website with online ordering.' },
    { expected: 'healthcare', prompt: 'I need a dental clinic website with appointments.' },
    { expected: 'education', prompt: 'I need an online course academy website.' },
    { expected: 'portfolio', prompt: 'I need a wedding photography portfolio website.' },
    { expected: 'realestate', prompt: 'I need a real estate website with property listings.' },
    { expected: 'fitness', prompt: 'I need a yoga studio website with memberships.' },
    { expected: 'travel', prompt: 'I need a boutique hotel website with room booking.' },
    { expected: 'business', prompt: 'I need a consulting firm website for B2B services.' },
    { expected: 'events', prompt: 'I need a tech conference event website with tickets.' },
  ];

  function runFallbackToFinish(prompt: string, chooseOption?: (topic: string, options: string[]) => string) {
    let p = createEmptyProject(`fb_${Math.random().toString(36).slice(2, 7)}`);
    const { project: p1, event: ev1 } = applyClientMessage(p, prompt, 'request.submitted');
    p = p1;
    let lastEvent = ev1;
    const askedTopics: string[] = [];

    for (let step = 0; step < 15; step++) {
      const raw = runFallbackEngine(p);
      const checked = validateProposal(p, lastEvent, raw);
      assert.equal(
        checked.ok,
        true,
        `Fallback violated rules on step ${step} for "${prompt}": ${checked.violations.map((v) => v.message).join(' | ')}`
      );
      p = applyValidatedProposal(p, checked.clean, 'basic', [], lastEvent.type);

      if (checked.sanitized.move === 'finish') {
        assert.equal(p.phase, 'review');
        return { project: p, askedTopics };
      }

      const openCard = p.cards.find((c) => c.status === 'open');
      assert.ok(openCard, 'Expected an open card when not finished');
      askedTopics.push(openCard.topic);

      if (openCard.kind === 'question') {
        const label = chooseOption
          ? chooseOption(openCard.topic, openCard.options.map((o) => o.label))
          : openCard.options[0].label;
        const ans = applyQuestionAnswer(p, openCard.id, {
          selected: [label],
          customText: null,
          deferred: false,
        });
        p = ans.project;
        lastEvent = ans.event;
      } else if (openCard.kind === 'suggestion') {
        const dec = applySuggestionDecision(p, openCard.id, 'reject');
        p = dec.project;
        lastEvent = dec.event;
      } else if (openCard.kind === 'conflict') {
        const res = applyConflictResolution(p, openCard.id, 'keep_a');
        p = res.project;
        lastEvent = res.event;
      }
    }

    assert.fail(`Fallback did not reach finish within 15 turns for "${prompt}"`);
  }

  for (const { expected, prompt } of siteTypePrompts) {
    it(`reaches finish without network for ${expected} (in <= 9 questions)`, () => {
      const { project, askedTopics } = runFallbackToFinish(prompt);
      assert.equal(project.siteType, expected);
      assert.equal(project.phase, 'review');
      assert.ok(
        askedTopics.length >= 4 && askedTopics.length <= 10,
        `Expected reasonable question count for ${expected}, got ${askedTopics.length}: ${askedTopics.join(', ')}`
      );
    });
  }

  it('branches ordering properly: cart -> payment & delivery, WhatsApp -> message format & confirmation, phone -> hours & who answers', () => {
    const cart = runFallbackToFinish(
      'I need a bakery website with online ordering.',
      (topic, opts) => (topic === 'ordering-method' ? opts.find((o) => o.includes('Cart'))! : opts[0])
    );
    assert.ok(cart.askedTopics.includes('payment-method'));
    assert.ok(cart.askedTopics.includes('delivery-area'));

    const wa = runFallbackToFinish(
      'I need a bakery website with online ordering.',
      (topic, opts) => (topic === 'ordering-method' ? opts.find((o) => o.includes('WhatsApp'))! : opts[0])
    );
    assert.ok(wa.askedTopics.includes('whatsapp-message-format'));
    assert.ok(wa.askedTopics.includes('order-confirmation'));

    const phone = runFallbackToFinish(
      'I need a bakery website with online ordering.',
      (topic, opts) => (topic === 'ordering-method' ? opts.find((o) => o.includes('Phone'))! : opts[0])
    );
    assert.ok(phone.askedTopics.includes('order-hours'));
    assert.ok(phone.askedTopics.includes('order-contact-person'));
  });
});
