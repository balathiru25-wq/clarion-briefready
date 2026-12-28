// One reading of the project for the brief screen, the copied text, the file and the PDF, so they always agree.
import type { Line, Project, Requirement } from './project';

export type Label = 'Confirmed' | 'Added later' | 'Unclear' | 'Missing' | 'Suggested' | 'Edited by you';
export function labelOf(r: Requirement): Label {
  if (r.editedByYou) return 'Edited by you';
  if (r.status === 'confirmed') return r.addedLater ? 'Added later' : 'Confirmed';
  return r.status === 'unclear' ? 'Unclear' : r.status === 'missing' ? 'Missing' : 'Suggested';
}

const RANK = { high: 0, medium: 1, low: 2 };
const byPriority = (a: Requirement, b: Requirement) => RANK[a.priority] - RANK[b.priority];

export function briefView(p: Project) {
  const confirmed = p.requirements.filter((r) => r.status === 'confirmed');
  const pending = p.requirements.filter((r) => r.status === 'unclear' || r.status === 'missing').sort(byPriority);
  const settled = new Set(confirmed.map((r) => r.id));
  return {
    confirmed,
    pending,
    yours: p.requirements.filter((r) => r.status === 'suggested'),
    history: p.questions.filter((q) => q.status === 'answered'),
    openClient: p.questions.filter((q) => q.audience === 'client' && q.status === 'open'),
    sent: p.questions.filter((q) => q.audience === 'client' && q.status === 'sent'),
    openYou: p.questions.filter((q) => q.audience === 'freelancer' && q.status === 'open'),
    /** True when a line still rests on something the client has not confirmed. */
    waits: (l: Line) => l.requirementIds.some((id) => !settled.has(id)),
  };
}

export function briefText(p: Project): string {
  const v = briefView(p);
  const out = [`# ${p.title}`, ''];
  const approval = p.approvals.at(-1);
  out.push(approval ? `Version ${approval.version} approved by ${approval.by} on ${new Date(approval.at).toLocaleDateString('en-GB')}${p.changedSinceApproval ? ', changed since' : ''}` : 'Draft, not approved yet', '');
  if (p.summary) out.push(p.summary, '');
  const section = (title: string, lines: string[]) => { if (lines.length) out.push(`## ${title}`, ...lines, ''); };
  const quoted = (r: Requirement) => (r.quote ? ` (“${r.quote}”)` : '');
  section('Confirmed by the client', v.confirmed.map((r) => `- **${r.title}**${r.addedLater ? ' [added later]' : ''}: ${r.detail}${quoted(r)}`));
  section('Your suggestions, not confirmed', v.yours.map((r) => `- **${r.title}**${r.detail ? `: ${r.detail}` : ''}`));
  section('Deliverables', p.deliverables.map((l) => `- ${l.text}${v.waits(l) ? ' [waits on an open decision]' : ''}`));
  section('Checklist', p.checklist.map((l) => `- [${l.done ? 'x' : ' '}] ${l.text}`));
  section('Not included', p.exclusions.map((e) => `- ${e.text} (${e.by === 'client' ? `client: “${e.quote}”` : 'added by freelancer'})`));
  section('Still to decide', v.pending.map((r) => `- **${r.title}**: ${r.detail}${r.parked ? ' [left open on purpose]' : ''}`));
  section('Clarifications', v.history.map((q) => `- ${q.text}\n  Answer (${q.audience === 'client' ? 'client' : 'freelancer'}): “${q.answer}”`));
  return `${out.join('\n').trim()}\n`;
}

/** The message the freelancer sends. Built only from the open questions. */
export function clientMessage(p: Project): string {
  const open = briefView(p).openClient;
  if (!open.length) return '';
  const intro = open.length === 1 ? 'Before I start, I want to check one thing so I build what you have in mind.' : `Before I start, I want to check ${open.length} things so I build what you have in mind.`;
  return ['Hi,', '', intro, '', ...open.map((q, i) => `${open.length > 1 ? `${i + 1}. ` : ''}${q.text}${q.why ? `\n${q.why}` : ''}\n`), 'Short answers are fine. If you are not sure about one, just say so.', '', 'Thank you'].join('\n');
}
