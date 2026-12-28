import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  applyClientMessage,
  applyHumanApproval,
  applyValidatedProposal,
  createEmptyProject,
} from '@/shared/engine/reducer';
import { buildBriefModel, formatBriefAsText } from '@/shared/engine/brief';
import { runFallbackEngine } from '@/shared/engine/fallback';
import {
  checkProject,
  emptyProposalCard,
  validateProposal,
} from '@/shared/engine/validate';
import { REPAIR_PROMPT, buildRepairPrompt } from '@/backend/agent/prompts/repair';
import { buildCompactContext } from '@/backend/agent/context';
import type {
  AgentProposal,
  Project,
  Requirement,
} from '@/shared/types';

function req(overrides: Partial<Requirement> & { topic: string }): Requirement {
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

function askCard(
  topic: string,
  overrides: Partial<AgentProposal['card']> = {}
): AgentProposal['card'] {
  return {
    topic,
    title: overrides.title ?? topic.replace(/-/g, ' '),
    category: overrides.category ?? 'feature',
    prompt: overrides.prompt ?? `How should ${topic.replace(/-/g, ' ')} work on your site?`,
    why: overrides.why ?? 'Determines the build approach.',
    risk: overrides.risk ?? `Guessing ${topic.replace(/-/g, ' ')} could cause rework.`,
    select: overrides.select ?? 'one',
    options: overrides.options ?? [
      { label: 'Option One', explain: 'First approach', consequence: 'Builds option one.' },
      { label: 'Option Two', explain: 'Second approach', consequence: 'Builds option two.' },
      { label: 'Option Three', explain: 'Third approach', consequence: 'Builds option three.' },
    ],
    dependsOn: overrides.dependsOn ?? [],
  };
}

function baseProposal(overrides: Partial<AgentProposal> = {}): AgentProposal {
  return {
    projectTitle: overrides.projectTitle ?? 'Test Project',
    siteType: overrides.siteType ?? 'business',
    reply: overrides.reply ?? 'Got it.',
    found: overrides.found ?? [],
    gaps: overrides.gaps ?? [],
    conflicts: overrides.conflicts ?? [],
    move: overrides.move ?? 'ask',
    moveReason: overrides.moveReason ?? 'Next priority decision.',
    card: overrides.card ?? askCard('primary-goal', { category: 'goal' }),
  };
}

describe('Validation Table (15 required failure modes)', () => {
  const baseMsg = 'We want to start a bakery website. We do not want online payments.';
  const { project: baseProj, event: baseEv } = applyClientMessage(
    createEmptyProject('tbl_proj'),
    baseMsg,
    'request.submitted'
  );

  // Add an agent message to verify agent messages are NEVER accepted as evidence
  const projWithAgentMsg: Project = {
    ...baseProj,
    messages: [
      ...baseProj.messages,
      {
        id: 'msg_agent_fake',
        role: 'agent',
        text: 'Would you like an exclusive wholesale portal?',
        cardId: null,
        at: new Date().toISOString(),
      },
    ],
  };

  interface TableCase {
    name: string;
    setup?: () => Project;
    proposal: unknown;
    expectOk: boolean;
    expectRule: string;
    verify?: (res: ReturnType<typeof validateProposal>) => void;
  }

  const cases: TableCase[] = [
    {
      name: 'false quote (also blocks agent message as evidence)',
      proposal: baseProposal({
        found: [
          {
            topic: 'wholesale-portal',
            title: 'Wholesale portal',
            value: 'exclusive wholesale portal',
            category: 'feature',
            status: 'confirmed',
            quote: 'exclusive wholesale portal',
            dependsOn: [],
          },
        ],
      }),
      expectOk: true, // dropped individually; card is still usable
      expectRule: 'R1',
      verify: (res) => assert.equal(res.clean.found.length, 0),
    },
    {
      name: 'partial-word quote ("art" must not match "start")',
      proposal: baseProposal({
        found: [
          {
            topic: 'art-feature',
            title: 'Art feature',
            value: 'art',
            category: 'feature',
            status: 'confirmed',
            quote: 'art',
            dependsOn: [],
          },
        ],
      }),
      expectOk: true, // dropped individually; card is still usable
      expectRule: 'R1',
      verify: (res) => assert.equal(res.clean.found.length, 0),
    },
    {
      name: 'negated quote ("no online payments" vs found "online payments")',
      proposal: baseProposal({
        found: [
          {
            topic: 'payment-method',
            title: 'Payment method',
            value: 'online payments',
            category: 'payment',
            status: 'confirmed',
            quote: 'online payments',
            dependsOn: [],
          },
        ],
        card: askCard('payment-method', { category: 'payment' }),
      }),
      expectOk: true, // downgraded safely to unclear; card still usable
      expectRule: 'R1',
      verify: (res) => {
        assert.equal(res.clean.found.length, 1);
        assert.equal(res.clean.found[0].status, 'unclear');
      },
    },
    {
      name: 'repeated question (>= 0.7 stop-word-stripped similarity)',
      setup: () => ({
        ...projWithAgentMsg,
        cards: [
          {
            id: 'card_prev',
            kind: 'question',
            topic: 'prev-booking',
            title: 'Prev booking',
            category: 'feature',
            prompt: 'How should patients book an appointment?',
            why: 'Decides live calendar.',
            risk: 'Could build contact form.',
            select: 'one',
            options: [],
            dependsOn: [],
            status: 'answered',
            answer: null,
          },
        ],
      }),
      proposal: baseProposal({
        card: askCard('booking-method', {
          prompt: 'How do patients book the appointment?',
        }),
      }),
      expectOk: false,
      expectRule: 'R3',
    },
    {
      name: 'two options',
      proposal: baseProposal({
        card: askCard('primary-goal', {
          options: [
            { label: 'Option One', explain: 'First', consequence: 'Builds first.' },
            { label: 'Option Two', explain: 'Second', consequence: 'Builds second.' },
          ],
        }),
      }),
      expectOk: false,
      expectRule: 'R3',
    },
    {
      name: 'six options',
      proposal: baseProposal({
        card: askCard('primary-goal', {
          options: [1, 2, 3, 4, 5, 6].map((n) => ({
            label: `Option ${n}`,
            explain: `Explain ${n}`,
            consequence: `Consequence ${n}`,
          })),
        }),
      }),
      expectOk: false,
      expectRule: 'R3',
    },
    {
      name: 'duplicate labels (case/whitespace insensitive)',
      proposal: baseProposal({
        card: askCard('primary-goal', {
          options: [
            { label: 'Live calendar', explain: 'First', consequence: 'Syncs calendar.' },
            { label: '  LIVE CALENDAR ', explain: 'Dup', consequence: 'Duplicate.' },
            { label: 'Request form', explain: 'Manual', consequence: 'Manual reply.' },
            { label: 'Phone booking', explain: 'Calls', consequence: 'Staff answers.' },
          ],
        }),
      }),
      expectOk: false,
      expectRule: 'R3',
    },
    {
      name: 'early finish',
      proposal: baseProposal({
        move: 'finish',
        gaps: [
          {
            topic: 'ordering-method',
            title: 'Ordering method',
            category: 'feature',
            importance: 'blocker',
            dependsOn: [],
          },
        ],
        card: emptyProposalCard(),
      }),
      expectOk: false,
      expectRule: 'R8',
    },
    {
      name: 'suggestion before a blocker',
      setup: () => ({
        ...projWithAgentMsg,
        requirements: [
          req({
            topic: 'ordering-method',
            status: 'missing',
            importance: 'blocker',
          }),
          req({
            topic: 'goal-1',
            category: 'goal',
            status: 'confirmed',
            value: 'Orders',
            source: { kind: 'client_choice', quote: 'Orders', messageId: 'm1' },
          }),
        ],
      }),
      proposal: baseProposal({
        move: 'suggest',
        card: askCard('custom-cakes', {
          prompt: 'Should we add a custom cakes request form?',
          options: [],
          dependsOn: ['goal-1'],
        }),
      }),
      expectOk: false,
      expectRule: 'R5',
    },
    {
      name: 'rejected idea returning',
      setup: () => ({
        ...projWithAgentMsg,
        rejectedTopics: ['loyalty-program'],
      }),
      proposal: baseProposal({
        found: [
          {
            topic: 'loyalty-program',
            title: 'Loyalty program',
            value: 'start',
            category: 'feature',
            status: 'confirmed',
            quote: 'start',
            dependsOn: [],
          },
        ],
        gaps: [
          {
            topic: 'loyalty-program',
            title: 'Loyalty program',
            category: 'feature',
            importance: 'nice',
            dependsOn: [],
          },
        ],
        card: askCard('loyalty-program'),
      }),
      expectOk: false,
      expectRule: 'R5',
      verify: (res) => {
        assert.equal(res.clean.found.length, 0);
        assert.equal(res.clean.gaps.length, 0);
      },
    },
    {
      name: 'unknown dependency',
      proposal: baseProposal({
        gaps: [
          {
            topic: 'delivery-area',
            title: 'Delivery area',
            category: 'operations',
            importance: 'important',
            dependsOn: ['nonexistent-topic'],
          },
        ],
      }),
      expectOk: true, // dropped individually
      expectRule: 'DEPS',
      verify: (res) => assert.deepEqual(res.clean.gaps[0].dependsOn, []),
    },
    {
      name: 'dependency cycle',
      setup: () => ({
        ...projWithAgentMsg,
        requirements: [
          req({ topic: 'topic-a', status: 'missing', importance: 'blocker', dependsOn: ['topic-b'] }),
          req({ topic: 'topic-b', status: 'missing', importance: 'important', dependsOn: [] }),
        ],
      }),
      proposal: baseProposal({
        gaps: [
          {
            topic: 'topic-a',
            title: 'Topic A',
            category: 'feature',
            importance: 'blocker',
            dependsOn: ['topic-b'],
          },
          {
            topic: 'topic-b',
            title: 'Topic B',
            category: 'feature',
            importance: 'important',
            dependsOn: ['topic-a'],
          },
        ],
        card: askCard('topic-a'),
      }),
      expectOk: true, // cyclic edge dropped individually
      expectRule: 'DEPS',
      verify: (res) => {
        const b = res.clean.gaps.find((g) => g.topic === 'topic-b');
        assert.deepEqual(b?.dependsOn, []);
      },
    },
    {
      name: 'empty proposal',
      proposal: {},
      expectOk: false,
      expectRule: 'SCHEMA',
    },
    {
      name: 'malformed JSON',
      proposal: '{ this is not valid json :::',
      expectOk: false,
      expectRule: 'SCHEMA',
    },
    {
      name: 'proposal in another language',
      proposal: baseProposal({
        reply: 'मैं आपकी वेबसाइट के लिए प्रश्न पूछ रहा हूँ।',
        found: [
          {
            topic: 'payment-method',
            title: 'भुगतान',
            value: 'ऑनलाइन भुगतान नहीं',
            category: 'payment',
            status: 'confirmed',
            quote: 'ऑनलाइन भुगतान नहीं',
            dependsOn: [],
          },
        ],
        card: askCard('primary-goal', {
          prompt: 'आपकी वेबसाइट का मुख्य उद्देश्य क्या है?',
        }),
      }),
      expectOk: false,
      expectRule: 'LANGUAGE',
      verify: (res) => assert.equal(res.clean.found.length, 0),
    },
  ];

  for (const tc of cases) {
    it(tc.name, () => {
      const project = tc.setup ? tc.setup() : projWithAgentMsg;
      const res = validateProposal(project, baseEv, tc.proposal);
      assert.equal(res.ok, tc.expectOk, `Unexpected ok=${res.ok} for "${tc.name}": ${JSON.stringify(res.violations)}`);
      assert.ok(
        res.violations.some((v) => v.rule === tc.expectRule),
        `Expected rule "${tc.expectRule}" in ${JSON.stringify(res.violations)}`
      );
      tc.verify?.(res);
    });
  }
});

describe('Repair prompt, Contradictions, checkProject, and Unified Brief', () => {
  it('REPAIR_PROMPT matches exact required text and injects violations', () => {
    assert.equal(
      REPAIR_PROMPT,
      'Your proposal was rejected by code. Fix only the listed violations and return the complete corrected JSON. Do not add new facts. If a quote was not found, remove that item. If a topic was already settled, choose the next most important open topic. Violations: {{violations}}'
    );
    const { project, event } = applyClientMessage(createEmptyProject('rep'), 'Need a site.', 'request.submitted');
    const prompt = buildRepairPrompt(
      baseProposal(),
      [{ rule: 'R1', message: 'Quote not found.', topic: 'budget' }],
      buildCompactContext(project, event)
    );
    assert.ok(prompt.includes('[R1] (budget) Quote not found.'));
  });

  it('detects payment contradiction BEFORE any other question and marks short launch vs large scope unclear', () => {
    const prompt =
      'I need a gym site where members pay online. We do not want any online payments. Launch next week with an app, classes, shop and trainer booking.';
    const { project: p1, event: ev1 } = applyClientMessage(
      createEmptyProject('gym_conf'),
      prompt,
      'request.submitted'
    );
    const raw = runFallbackEngine(p1);
    const checked = validateProposal(p1, ev1, raw);
    assert.equal(checked.ok, true, JSON.stringify(checked.violations));
    assert.equal(checked.clean.move, 'resolve_conflict');

    const timelineFound = checked.clean.found.find((f) => f.topic === 'launch-timeline');
    assert.ok(timelineFound, 'Expected short launch timeline to be extracted');
    assert.equal(timelineFound.status, 'unclear');

    const merged = applyValidatedProposal(p1, checked.clean, 'basic', [], ev1.type);
    const openCard = merged.cards.find((c) => c.status === 'open');
    assert.ok(openCard);
    assert.equal(openCard.kind, 'conflict');
    assert.equal(openCard.topic, 'payment-method');
    assert.equal(merged.requirements.find((r) => r.topic === 'launch-timeline')?.status, 'unclear');
  });

  it('checkProject detects and safely repairs all invariants without losing client data', () => {
    const broken: Project = {
      ...createEmptyProject('inv_test'),
      rejectedTopics: ['blog'],
      requirements: [
        req({ topic: 'goal', status: 'confirmed', value: 'Online sales', source: { kind: 'none', quote: null, messageId: null } }),
        req({ topic: 'goal', status: 'unclear', value: 'Fallback value' }),
        req({ topic: 'blog', status: 'confirmed', value: 'Blog', source: { kind: 'client_choice', quote: 'Blog', messageId: 'm1' } }),
        req({ topic: 'a', status: 'missing', dependsOn: ['b', 'ghost'] }),
        req({ topic: 'b', status: 'missing', dependsOn: ['a'] }),
        req({ topic: 'extra', title: '', scope: 'added', status: 'confirmed', value: 'Added thing', source: { kind: 'client_text', quote: 'Added thing', messageId: 'm2' } }),
      ],
      cards: [
        { ...askCard('a'), id: 'c1', kind: 'question', status: 'open', answer: null },
        { ...askCard('b'), id: 'c2', kind: 'question', status: 'open', answer: null },
      ],
    };

    const result = checkProject(broken, { isDev: false, repair: true });
    assert.equal(result.ok, false);
    const rules = new Set(result.issues.map((i) => i.rule));
    assert.ok(rules.has('INV_UNIQUE_TOPIC'));
    assert.ok(rules.has('INV_CONFIRMED_SOURCE'));
    assert.ok(rules.has('INV_REJECTED_IN_BRIEF'));
    assert.ok(rules.has('INV_ADDED_LABEL'));
    assert.ok(rules.has('INV_DEP_CYCLE'));
    assert.ok(rules.has('INV_ONE_OPEN_CARD'));

    // Repaired project passes checkProject cleanly and preserves client data
    const recheck = checkProject(result.project, { isDev: false, repair: false });
    assert.equal(recheck.ok, true, JSON.stringify(recheck.issues));
    assert.equal(result.project.requirements.find((r) => r.topic === 'goal')?.value, 'Online sales');
    assert.equal(result.project.requirements.find((r) => r.topic === 'goal')?.status, 'unclear');
    assert.equal(result.project.cards.filter((c) => c.status === 'open').length, 1);
    assert.equal(result.project.log.length, 1);
  });

  it('buildBriefModel drives text/approval rules: blocks empty brief and open conflicts only', () => {
    const empty = createEmptyProject('empty_brief');
    const emptyModel = buildBriefModel(empty, null);
    assert.equal(emptyModel.canApprove.allowed, false);
    assert.throws(() => applyHumanApproval(empty, 'Alex', 'client', null), /empty brief/i);

    const withOpen: Project = {
      ...empty,
      rejectedTopics: ['nope'],
      requirements: [
        req({
          topic: 'goal',
          title: 'Primary goal',
          category: 'goal',
          status: 'confirmed',
          value: 'Book appointments',
          source: { kind: 'client_quote', quote: 'Book appointments', messageId: 'm1' },
        }),
        req({ topic: 'nope', title: 'Rejected item', status: 'rejected', value: 'Nope' }),
        req({ topic: 'budget', title: 'Budget', category: 'budget', status: 'deferred' }),
      ],
    };
    const model = buildBriefModel(withOpen, null);
    assert.equal(model.canApprove.allowed, true);
    assert.equal(model.canApprove.needsOpenAcknowledgement, true);
    const text = formatBriefAsText(withOpen, null);
    assert.ok(text.includes('Book appointments'));
    assert.ok(text.includes('Budget'));
    assert.ok(!text.includes('Rejected item'));
  });
});
