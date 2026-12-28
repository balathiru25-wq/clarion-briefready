import type { Analysis } from '@/shared/analysis';
import { addSource } from '@/shared/edits';
import { createProject, type AgentEvent, type Project } from '@/shared/project';

export const GYM = 'We run a gym with 400 members. We need something modern where people can see class timings and join online. Want it live before New Year.';

type Req = Analysis['requirements'][number];
export const req = (id: string, status: Req['status'], quote: string, extra: Partial<Req> = {}): Req => ({ id, title: id.replaceAll('-', ' '), detail: `About ${id}`, status, quote, note: status === 'confirmed' ? '' : 'It matters', priority: 'high', ...extra });

export const analysis = (change: Partial<Analysis> = {}): Analysis => ({
  title: 'Gym membership site', kind: 'Gym website', summary: 'A gym wants members to see classes and join online.',
  requirements: [req('class-timings', 'confirmed', 'see class timings'), req('look', 'unclear', 'modern'), req('payment', 'missing', '')],
  alignment: [], contradictions: [], answered: [], exclusions: [],
  questions: [{ audience: 'client', text: 'Should new members pay on the website or at the desk?', why: 'Paying online needs a payment account.', priority: 'high', requirementId: 'payment' }],
  deliverables: [{ text: 'Class timetable page', requirementIds: ['class-timings'] }],
  checklist: [{ text: 'A member can find tonight’s class on a phone', requirementIds: ['class-timings'] }],
  next: { action: 'ask_client', headline: 'Ask how people will pay', reason: 'It decides half the work.', requirementIds: ['payment'], demoShow: '', demoDecision: '' },
  ...change,
});

export const started = (text = GYM): Project & { pending: AgentEvent } => addSource(createProject(), 'request', text) as Project & { pending: AgentEvent };
