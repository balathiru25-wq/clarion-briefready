// Everything a person can change by hand. None of these call the AI.
import { newId, type AgentEvent, type Line, type Project, type Question, type Requirement, type Source } from './project';

const touch = (p: Project, note?: string): Project => ({
  ...p,
  updatedAt: new Date().toISOString(),
  changedSinceApproval: p.approvals.length > 0,
  activity: note ? [...p.activity, { id: newId('act'), at: new Date().toISOString(), kind: 'you' as const, text: note.slice(0, 800) }].slice(-200) : p.activity,
});

const NOTES: Record<Source['kind'], string> = {
  request: 'Added the client’s request.', reply: 'Added a client reply.', understanding: 'Described your understanding.', answer: 'Answered the agent’s question.',
};

/** Saves what someone wrote and queues the AI step, so the words are safe even if the step fails. */
export function addSource(p: Project, kind: Source['kind'], text: string, questionId: string | null = null): Project {
  const source: Source = { id: newId('msg'), from: kind === 'request' || kind === 'reply' ? 'client' : 'freelancer', kind, text: text.trim(), at: new Date().toISOString() };
  // There is one current understanding. Saving again replaces it.
  const kept = kind === 'understanding' ? p.sources.filter((s) => s.kind !== 'understanding') : p.sources;
  const event: AgentEvent = { type: kind, sourceId: source.id, questionId };
  return touch({ ...p, sources: [...kept, source], pending: event }, NOTES[kind]);
}

export const queueReassess = (p: Project): Project => ({ ...p, pending: { type: 'reassess', sourceId: null, questionId: null } });

const patchReq = (p: Project, id: string, change: Partial<Requirement>, note?: string) =>
  touch({ ...p, requirements: p.requirements.map((r) => (r.id === id ? { ...r, ...change } : r)) }, note);

export const markCorrect = (p: Project, id: string, checked: boolean) => patchReq(p, id, { checked });
export const parkRequirement = (p: Project, id: string, parked: boolean) => {
  const title = p.requirements.find((r) => r.id === id)?.title;
  const next = patchReq(p, id, { parked }, parked ? `Left “${title}” open for now.` : `Reopened “${title}”.`);
  return parked ? { ...next, questions: next.questions.filter((q) => !(q.requirementId === id && q.status === 'open')) } : next;
};

/** Your wording is never shown as confirmed by the client. */
export function rewordRequirement(p: Project, id: string, title: string, detail: string): Project {
  const before = p.requirements.find((r) => r.id === id);
  if (!before || (before.title === title && before.detail === detail)) return p;
  return patchReq(p, id, { title, detail, status: 'suggested', editedByYou: true, checked: false }, `Reworded “${before.title}”. It needs the client’s words before it counts as confirmed.`);
}

export function addRequirement(p: Project, title: string): Project {
  const r: Requirement = { id: newId('mine'), title, detail: '', status: 'suggested', quote: null, sourceId: null, note: '', priority: 'medium', addedLater: false, editedByYou: true, checked: false, parked: false };
  return touch({ ...p, requirements: [...p.requirements, r] }, `Added “${title}” as your suggestion.`);
}

export function removeRequirement(p: Project, id: string): Project {
  const r = p.requirements.find((x) => x.id === id);
  if (!r) return p;
  const unlink = (l: Line) => ({ ...l, requirementIds: l.requirementIds.filter((x) => x !== id) });
  const alive = (l: Line) => l.by === 'you' || l.requirementIds.length > 0;
  return touch({
    ...p,
    requirements: p.requirements.filter((x) => x.id !== id),
    questions: p.questions.filter((q) => !(q.requirementId === id && q.status === 'open')),
    deliverables: p.deliverables.map(unlink).filter(alive),
    checklist: p.checklist.map(unlink).filter(alive),
    removed: [...p.removed, r.title].slice(-100),
  }, `Removed “${r.title}”.`);
}

export function askClientAbout(p: Project, text: string, requirementId: string | null): Project {
  if (requirementId && p.questions.some((q) => q.requirementId === requirementId && q.audience === 'client' && q.status === 'open')) return p;
  const q: Question = { id: newId('q'), audience: 'client', text, why: '', priority: 'medium', requirementId, status: 'open', answer: null, by: 'you' };
  return touch({ ...p, questions: [...p.questions, q] }, `Added a question for the client: “${text}”`);
}

export const editQuestion = (p: Project, id: string, change: Partial<Pick<Question, 'text' | 'why' | 'status' | 'by'>>) =>
  touch({ ...p, questions: p.questions.map((q) => (q.id === id ? { ...q, ...change } : q)) });

export const markSent = (p: Project): Project =>
  touch({ ...p, questions: p.questions.map((q) => (q.audience === 'client' && q.status === 'open' ? { ...q, status: 'sent' as const } : q)) }, 'Copied the message for the client.');

type ListName = 'deliverables' | 'checklist';
export const addLine = (p: Project, list: ListName, text: string) => touch({ ...p, [list]: [...p[list], { id: newId('line'), text, requirementIds: [], by: 'you', done: false } satisfies Line] });
export const editLine = (p: Project, list: ListName, id: string, change: Partial<Line>) =>
  touch({ ...p, [list]: p[list].map((l) => (l.id === id ? { ...l, ...change, by: change.text !== undefined && change.text !== l.text ? 'you' : l.by } : l)) });
export function removeLine(p: Project, list: ListName, id: string): Project {
  const line = p[list].find((l) => l.id === id);
  return line ? touch({ ...p, [list]: p[list].filter((l) => l.id !== id), removed: [...p.removed, line.text].slice(-100) }) : p;
}
export const addExclusion = (p: Project, text: string) => touch({ ...p, exclusions: [...p.exclusions, { id: newId('ex'), text, by: 'you', quote: null }] });
export function removeExclusion(p: Project, id: string): Project {
  const x = p.exclusions.find((e) => e.id === id);
  return x ? touch({ ...p, exclusions: p.exclusions.filter((e) => e.id !== id), removed: [...p.removed, x.text].slice(-100) }) : p;
}

export const editSummary = (p: Project, summary: string) => (summary === p.summary ? p : touch({ ...p, summary, summaryEdited: true }));
export const renameProject = (p: Project, title: string): Project => ({ ...p, title: title.slice(0, 160) });

export function approve(p: Project, by: string, text: string): Project {
  const version = (p.approvals.at(-1)?.version ?? 0) + 1;
  const next = touch(p, `${by} approved version ${version}.`);
  return { ...next, approvals: [...p.approvals, { version, by, at: new Date().toISOString(), text }].slice(-30), changedSinceApproval: false };
}
