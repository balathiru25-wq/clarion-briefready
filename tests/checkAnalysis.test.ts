import { describe, expect, it } from 'vitest';
import { briefText, briefView, clientMessage, labelOf } from '@/shared/briefView';
import { applyAnalysis } from '@/shared/checkAnalysis';
import { addSource, approve, markSent, parkRequirement, removeRequirement, rewordRequirement } from '@/shared/edits';
import { projectSchema } from '@/shared/project';
import { analysis, req, started } from './helpers';

const first = (change = {}) => { const p = started(); return applyAnalysis(p, analysis(change), p.pending, 'test-model'); };
const reply = (text: string, change = {}, from = first().project) => { const p = addSource(from, 'reply', text); return applyAnalysis(p, analysis(change), p.pending!, 'test-model'); };

describe('client evidence', () => {
  it('keeps quoted points and links them to the message', () => {
    const { project, blocked } = first();
    expect(blocked).toEqual([]);
    expect(project.requirements.map(labelOf)).toEqual(['Confirmed', 'Unclear', 'Missing']);
    expect(project.requirements[0].sourceId).toBe(project.sources[0].id);
    expect(projectSchema.safeParse(project).success).toBe(true);
  });
  it('never confirms something the client did not write', () => {
    const { project, blocked } = first({ requirements: [req('loyalty', 'confirmed', 'we want loyalty points')] });
    expect(project.requirements[0]).toMatchObject({ status: 'missing', quote: null });
    expect(blocked.join()).toMatch(/loyalty/);
  });
  it('does not accept a quote cut from the middle of a word', () => {
    expect(first({ requirements: [req('art', 'confirmed', 'mode')] }).project.requirements[0].status).toBe('missing');
  });
  it('keeps the freelancer’s ideas as suggestions even if the AI calls them confirmed', () => {
    const p = addSource(first().project, 'understanding', 'I will build a React Native app with push alerts.');
    const { project } = applyAnalysis(p, analysis({ requirements: [req('push', 'confirmed', 'push alerts')] }), p.pending!, 'm');
    expect(project.requirements.find((r) => r.id === 'push')?.status).toBe('suggested');
    expect(briefView(project).confirmed.map((r) => r.id)).toEqual(['class-timings']);
  });
  it('drops deliverables, exclusions and contradictions nobody can trace', () => {
    const { project, blocked } = first({
      deliverables: [{ text: 'Admin portal', requirementIds: ['ghost'] }],
      exclusions: [{ text: 'No app', quote: 'no mobile app' }],
      contradictions: [{ topic: 'Date', earlierQuote: 'before New Year', laterQuote: 'after March', explanation: '' }],
    });
    expect([project.deliverables, project.exclusions, project.contradictions]).toEqual([[], [], []]);
    expect(blocked).toHaveLength(3);
  });
});

describe('comparison', () => {
  const row = { topic: 'Joining', kind: 'match' as const, clientQuote: 'join online', freelancerQuote: '', explanation: 'x', consequence: 'y', requirementIds: [] };
  it('is empty until the freelancer has written something', () => {
    expect(first({ alignment: [row] }).project.alignment).toEqual([]);
  });
  it('is not a match or mismatch without words from both sides', () => {
    const p = addSource(first().project, 'understanding', 'A contact form is enough.');
    const { project } = applyAnalysis(p, analysis({ alignment: [row, { ...row, kind: 'mismatch', freelancerQuote: 'contact form' }, { ...row, kind: 'mismatch', clientQuote: '', freelancerQuote: 'contact form' }] }), p.pending!, 'm');
    expect(project.alignment.map((a) => a.kind)).toEqual(['unresolved', 'mismatch', 'assumption']);
  });
});

describe('replies', () => {
  it('confirms from the reply, marks the question answered and labels new points as added later', () => {
    const sent = markSent(first().project);
    const q = sent.questions[0];
    const { project } = reply('Online by UPI please. Also add a page for diet plans.', {
      requirements: [req('payment', 'confirmed', 'Online by UPI'), req('diet-plans', 'confirmed', 'page for diet plans')],
      answered: [{ questionId: q.id, quote: 'Online by UPI please' }], questions: [],
      next: { ...analysis().next, action: 'update_brief' },
    }, sent);
    expect(project.questions).toEqual([{ ...q, status: 'answered', answer: 'Online by UPI please' }]);
    expect(labelOf(project.requirements.find((r) => r.id === 'payment')!)).toBe('Confirmed');
    expect(labelOf(project.requirements.find((r) => r.id === 'diet-plans')!)).toBe('Added later');
    // Settled earlier and left out by the AI this time.
    expect(project.requirements.some((r) => r.id === 'class-timings')).toBe(true);
  });
  it('shows a contradiction when both quotes are real', () => {
    const { project } = reply('No online joining. People must come to the desk.', { contradictions: [{ topic: 'Joining', earlierQuote: 'join online', laterQuote: 'No online joining', explanation: 'Both cannot be true.' }] });
    expect(project.contradictions).toHaveLength(1);
  });
  it('does not ask the same thing twice', () => {
    const { project, blocked } = reply('Not sure yet.', {}, markSent(first().project));
    expect(project.questions).toHaveLength(1);
    expect(blocked.join()).toMatch(/already asked/);
    expect(project.next?.action).toBe('update_brief');
  });
});

describe('your changes', () => {
  it('labels your wording and keeps it until the client says something new', () => {
    const mine = rewordRequirement(first().project, 'class-timings', 'Timetable', 'Weekly timetable with trainer names');
    expect(labelOf(mine.requirements[0])).toBe('Edited by you');
    expect(briefView(mine).confirmed).toEqual([]);
    expect(reply('ok', {}, mine).project.requirements.find((r) => r.id === 'class-timings')?.detail).toBe('Weekly timetable with trainer names');
    const { project } = reply('Yes, show trainer names.', { requirements: [req('class-timings', 'confirmed', 'show trainer names')] }, mine);
    expect(labelOf(project.requirements[0])).toBe('Confirmed');
  });
  it('does not bring back removed points or ask about parked ones', () => {
    const p = parkRequirement(removeRequirement(first().project, 'look'), 'payment', true);
    const { project } = reply('ok', {}, p);
    expect(project.requirements.map((r) => r.id)).toEqual(['class-timings', 'payment']);
    expect(project.questions).toEqual([]);
  });
  it('keeps an approved version unchanged when the project moves on', () => {
    const p = approve(first().project, 'Asha', 'frozen text');
    const { project } = reply('Add diet plans.', {}, p);
    expect(project.approvals[0].text).toBe('frozen text');
    expect(project.changedSinceApproval).toBe(true);
  });
});

it('writes the same facts into the copied brief and the client message', () => {
  const { project } = first();
  expect(briefText(project)).toMatch(/Confirmed by the client[\s\S]*“see class timings”[\s\S]*Still to decide[\s\S]*payment/);
  expect(clientMessage(project)).toMatch(/one thing[\s\S]*pay on the website or at the desk/);
  expect(clientMessage(markSent(project))).toBe('');
});

describe('next step', () => {
  const next = { ...analysis().next, action: 'ask_freelancer' as const, headline: 'Describe your plan' };
  it('may ask you to describe your plan before you have, or ask you about something the client settled', () => {
    expect(first({ next }).project.next?.action).toBe('ask_freelancer');
    const { project } = first({ next, questions: [{ audience: 'freelancer', text: 'Will trainers edit the timetable themselves?', why: '', priority: 'high', requirementId: 'class-timings' }] });
    expect(project.questions.map((q) => q.audience)).toEqual(['freelancer']);
  });
  it('never points at questions that do not exist', () => {
    const { project, blocked } = first({ questions: [] });
    expect(project.next?.action).toBe('update_brief');
    expect(blocked.join()).toMatch(/nothing to act on/);
  });
});
