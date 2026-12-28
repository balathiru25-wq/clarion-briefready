// The checks between the AI and the project. Nothing the AI says reaches the brief without passing here.
import type { Analysis } from './analysis';
import { newId, type AgentEvent, type Line, type Next, type Project, type Question, type Requirement, type Source } from './project';
import { findQuote } from './quotes';

export interface CheckResult { project: Project; blocked: string[] }

const kebab = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 70);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s).trim();
const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** Share of words two sentences have in common, 0 to 1. */
export function likeness(a: string, b: string): number {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
}

function sourceOf(quote: string, sources: Source[]): Source | null {
  // Prefer the newest message, because later words replace earlier ones.
  for (let i = sources.length - 1; i >= 0; i--) if (findQuote(quote, sources[i].text)) return sources[i];
  return null;
}

/** Turns a raw AI answer into the next project state, dropping whatever people did not say. */
export function applyAnalysis(project: Project, raw: Analysis, event: AgentEvent, model: string): CheckResult {
  const blocked: string[] = [];
  const client = project.sources.filter((s) => s.from === 'client');
  const freelancer = project.sources.filter((s) => s.from === 'freelancer');
  const wasRemoved = (text: string) => project.removed.some((r) => r.toLowerCase() === text.toLowerCase());
  const old = new Map(project.requirements.map((r) => [r.id, r]));

  // 1. Requirements
  const requirements: Requirement[] = [];
  const used = new Set<string>();
  const rename = new Map<string, string>();
  for (const r of raw.requirements.slice(0, 60)) {
    const title = clip(r.title, 160);
    if (!title || wasRemoved(title)) continue;
    const id = old.has(r.id) ? r.id : kebab(r.id || title);
    if (!id || used.has(id)) continue;
    const before = old.get(id);
    const fromClient = r.quote ? sourceOf(r.quote, client) : null;
    const fromFreelancer = r.quote && !fromClient ? sourceOf(r.quote, freelancer) : null;
    let status = r.status;
    let source: Source | null = fromClient ?? fromFreelancer;

    if (status !== 'missing' && !source) {
      blocked.push(`“${title}” had no matching words from anyone, so it was marked Missing.`);
      status = 'missing';
    } else if ((status === 'confirmed' || status === 'unclear') && !fromClient) {
      blocked.push(`“${title}” came from you, not the client, so it was kept as Suggested.`);
      status = 'suggested';
    } else if (status === 'missing') {
      source = null;
    }

    used.add(id);
    rename.set(r.id, id);
    // Your own wording stays until the client says something new about it.
    if (before?.editedByYou && !(status === 'confirmed' && source?.id !== before.sourceId)) {
      requirements.push(before);
      continue;
    }
    const same = before && before.title === title && before.detail === clip(r.detail, 600) && before.status === status;
    requirements.push({
      id, title, status,
      detail: clip(r.detail, 600),
      quote: source ? clip(r.quote, 600) : null,
      sourceId: source?.id ?? null,
      note: status === 'confirmed' ? '' : clip(r.note, 600),
      priority: r.priority,
      addedLater: before?.addedLater ?? (project.requirements.length > 0 && source?.kind === 'reply'),
      editedByYou: false,
      checked: same ? before.checked : false,
      parked: status === 'confirmed' ? false : before?.parked ?? false,
    });
  }
  // Settled facts and your own edits never disappear just because the AI left them out.
  for (const r of project.requirements) {
    if (used.has(r.id) || (r.status !== 'confirmed' && !r.editedByYou)) continue;
    requirements.push(r);
    used.add(r.id);
  }

  const known = (ids: string[]) => [...new Set(ids.map((i) => rename.get(i) ?? i).filter((i) => used.has(i)))].slice(0, 20);
  const byId = new Map(requirements.map((r) => [r.id, r]));

  // 2. Comparison with your understanding
  const alignment = !freelancer.length ? [] : raw.alignment.slice(0, 30).flatMap((a) => {
    const clientQuote = a.clientQuote && sourceOf(a.clientQuote, client) ? clip(a.clientQuote, 600) : null;
    const freelancerQuote = a.freelancerQuote && sourceOf(a.freelancerQuote, freelancer) ? clip(a.freelancerQuote, 600) : null;
    let kind = a.kind;
    if ((kind === 'match' || kind === 'mismatch') && !(clientQuote && freelancerQuote)) {
      if (!clientQuote && !freelancerQuote) { blocked.push(`A comparison about “${clip(a.topic, 80)}” quoted nobody, so it was dropped.`); return []; }
      kind = freelancerQuote ? 'assumption' : 'unresolved';
    }
    if (kind === 'assumption' && !freelancerQuote) kind = 'unresolved';
    return [{ id: newId('align'), topic: clip(a.topic, 160), kind, clientQuote, freelancerQuote, explanation: clip(a.explanation, 600), consequence: kind === 'match' ? '' : clip(a.consequence, 600), requirementIds: known(a.requirementIds) }];
  });

  // 3. Contradictions need two different real quotes from the client
  const contradictions = raw.contradictions.slice(0, 10).flatMap((c) => {
    if (!sourceOf(c.earlierQuote, client) || !sourceOf(c.laterQuote, client) || c.earlierQuote === c.laterQuote) {
      blocked.push(`A contradiction about “${clip(c.topic, 80)}” could not be shown in the client’s words, so it was dropped.`);
      return [];
    }
    return [{ id: newId('clash'), topic: clip(c.topic, 160), earlierQuote: clip(c.earlierQuote, 600), laterQuote: clip(c.laterQuote, 600), explanation: clip(c.explanation, 600) }];
  });

  // 4. Questions: keep history, mark answers, never repeat
  const newest = project.sources.find((s) => s.id === event.sourceId) ?? null;
  const answers = new Map<string, string>();
  if (event.questionId && newest) answers.set(event.questionId, newest.text);
  if (newest) for (const a of raw.answered) if (findQuote(a.quote, newest.text)) answers.set(a.questionId, clip(a.quote, 600));
  const history: Question[] = project.questions
    .map((q) => (q.status !== 'answered' && q.status !== 'parked' && answers.has(q.id) ? { ...q, status: 'answered' as const, answer: answers.get(q.id)! } : q))
    .filter((q) => q.status !== 'open' || q.by === 'you');
  const fresh: Question[] = [];
  for (const q of raw.questions) {
    const text = clip(q.text, 500);
    const requirementId = known([q.requirementId])[0] ?? null;
    const about = requirementId ? byId.get(requirementId) : undefined;
    if (!text || about?.parked || (q.audience === 'client' && about?.status === 'confirmed' && !contradictions.length)) continue;
    if ([...history, ...fresh].some((h) => likeness(h.text, text) > 0.7 || (h.requirementId && h.requirementId === requirementId && (h.status === 'sent' || h.status === 'parked')))) {
      blocked.push(`Skipped a question already asked: “${clip(text, 120)}”`);
      continue;
    }
    if (fresh.filter((f) => f.audience === q.audience).length >= (q.audience === 'client' ? 5 : 2)) continue;
    fresh.push({ id: newId('q'), audience: q.audience, text, why: clip(q.why, 500), priority: q.priority, requirementId, status: 'open', answer: null, by: 'agent' });
  }
  const rank = { high: 0, medium: 1, low: 2 };
  fresh.sort((a, b) => rank[a.priority] - rank[b.priority]);
  const questions = [...history, ...fresh].slice(-120);

  // 5. Brief lines must trace back to a requirement
  const lines = (items: Analysis['deliverables'], existing: Line[], label: string): Line[] => {
    const mine = existing.filter((l) => l.by === 'you');
    const made = items.slice(0, 30).flatMap((item) => {
      const text = clip(item.text, 400);
      const requirementIds = known(item.requirementIds);
      if (!text || wasRemoved(text) || mine.some((m) => likeness(m.text, text) > 0.85)) return [];
      if (!requirementIds.length) { blocked.push(`${label} “${clip(text, 100)}” was not linked to any requirement, so it was dropped.`); return []; }
      return [{ id: newId('line'), text, requirementIds, by: 'agent' as const, done: existing.some((l) => l.done && l.text === text) }];
    });
    return [...made, ...mine];
  };
  const exclusions = [
    ...raw.exclusions.slice(0, 20).flatMap((x) => {
      const text = clip(x.text, 400);
      const by = sourceOf(x.quote, client) ? 'client' as const : sourceOf(x.quote, freelancer) ? 'freelancer' as const : null;
      if (!text || wasRemoved(text) || project.exclusions.some((e) => e.by === 'you' && likeness(e.text, text) > 0.85)) return [];
      if (!by) { blocked.push(`Exclusion “${clip(text, 100)}” was never said by anyone, so it was dropped.`); return []; }
      return [{ id: newId('ex'), text, by, quote: clip(x.quote, 600) }];
    }),
    ...project.exclusions.filter((e) => e.by === 'you'),
  ];

  // 6. The next step has to be possible
  const openFor = (audience: Question['audience']) => questions.filter((q) => q.audience === audience && q.status === 'open').length;
  const understood = project.sources.some((s) => s.kind === 'understanding');
  let action = raw.next.action;
  let headline = clip(raw.next.headline, 240);
  let reason = clip(raw.next.reason, 600);
  if (action === 'review_evidence' || (action === 'ask_client' && !openFor('client')) || (action === 'ask_freelancer' && understood && !openFor('freelancer')) || (action === 'recommend_demo' && !raw.next.demoShow)) {
    blocked.push(`The agent chose “${action.replaceAll('_', ' ')}” with nothing to act on, so the step was changed.`);
    [action, headline, reason] = openFor('freelancer')
      ? ['ask_freelancer', 'Answer one question yourself', 'Your answer may save a question to the client.']
      : openFor('client')
        ? ['ask_client', 'Send the open questions to your client', 'These decisions still need the client’s own words.']
        : ['update_brief', 'Review the brief', 'There are no new questions to ask right now.'];
  }
  const next: Next = {
    action, headline, reason, requirementIds: known(raw.next.requirementIds),
    demo: action === 'recommend_demo' ? { show: clip(raw.next.demoShow, 500), decision: clip(raw.next.demoDecision, 300) } : null,
  };
  if (action === 'leave_open') for (const rid of next.requirementIds) { const r = byId.get(rid); if (r && r.status !== 'confirmed') r.parked = true; }

  const at = new Date().toISOString();
  const activity = [
    ...project.activity,
    ...blocked.map((text) => ({ id: newId('act'), at, kind: 'blocked' as const, text: clip(text, 800) })),
    { id: newId('act'), at, kind: 'agent' as const, text: clip(`${next.headline}. ${next.reason}`, 800) },
  ].slice(-200);

  return {
    blocked,
    project: {
      ...project,
      title: project.requirements.length || project.title !== 'New project' ? project.title : clip(raw.title, 160) || project.title,
      kind: clip(raw.kind, 120),
      summary: project.summaryEdited ? project.summary : clip(raw.summary, 1200),
      requirements, alignment, contradictions, questions,
      deliverables: lines(raw.deliverables, project.deliverables, 'Deliverable'),
      checklist: lines(raw.checklist, project.checklist, 'Check'),
      exclusions, next, activity, model, pending: null,
      changedSinceApproval: project.approvals.length > 0, updatedAt: at,
    },
  };
}
