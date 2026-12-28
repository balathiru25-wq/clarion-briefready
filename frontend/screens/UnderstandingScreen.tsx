'use client';

import { useState } from 'react';
import { addSource, askClientAbout } from '@/shared/edits';
import { MAX_TEXT, type Alignment, type Project } from '@/shared/project';
import { Empty } from '@/frontend/parts';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';

const KINDS: { kind: Alignment['kind']; title: string; hint: string }[] = [
  { kind: 'mismatch', title: 'You mean different things', hint: '' },
  { kind: 'assumption', title: 'You are assuming this', hint: 'The client has not said it.' },
  { kind: 'unresolved', title: 'You have not covered this', hint: 'The client raised it.' },
  { kind: 'match', title: 'You agree', hint: '' },
];

export function UnderstandingScreen({ project }: { project: Project }) {
  const { busy, editAndRun } = useStore();
  const saved = project.sources.find((s) => s.kind === 'understanding')?.text ?? '';
  const [text, setText] = useState(saved);
  const locked = Boolean(busy);

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) editAndRun((p) => addSource(p, 'understanding', text)); }}>
        <label htmlFor="understanding" className="title">How you understand it</label>
        <p className="mt-1.5 text-[var(--muted)]">Write what you think they want and what you plan to build. Rough notes are fine.</p>
        <textarea id="understanding" rows={13} maxLength={MAX_TEXT} disabled={locked} value={text} onChange={(e) => setText(e.target.value)} placeholder="I’d build a small site with…" className="field mt-4 resize-y" />
        <Button type="submit" variant="primary" className="mt-3" disabled={!text.trim() || locked || (text.trim() === saved && project.alignment.length > 0)}>Compare with the client</Button>
      </form>
      <section aria-labelledby="compare" aria-live="polite">
        <h2 id="compare" className="title">Where you and the client stand</h2>
        {!project.alignment.length && <div className="mt-4"><Empty>{busy === 'understanding' ? 'Comparing both sides now.' : saved ? 'Nothing to compare yet. Compare again to refresh this.' : 'Your words and theirs appear here side by side, with the differences first. Your ideas never count as the client’s decisions.'}</Empty></div>}
        {KINDS.map(({ kind, title, hint }) => {
          const items = project.alignment.filter((a) => a.kind === kind);
          if (!items.length) return null;
          return (
            <div key={kind} className="mt-7 first-of-type:mt-4">
              <h3 className="text-[16px] font-[620]">{title} {hint && <span className="font-[450] text-[var(--muted)]">{hint}</span>}</h3>
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-[8px] bg-[var(--raised)]">
                {items.map((a) => <Row key={a.id} a={a} project={project} />)}
              </ul>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function Row({ a, project }: { a: Alignment; project: Project }) {
  const { busy, edit, notify } = useStore();
  const requirementId = a.requirementIds.find((id) => project.requirements.some((r) => r.id === id && r.status !== 'confirmed')) ?? null;
  const asked = project.questions.some((q) => q.audience === 'client' && (q.status === 'open' || q.status === 'sent') && (q.requirementId ? a.requirementIds.includes(q.requirementId) : q.text.includes(a.topic)));
  return (
    <li className="p-4 sm:p-5">
      <h4 className="font-[620]">{a.topic}</h4>
      <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <p><span className="block text-[13px] text-[var(--muted)]">Client</span>{a.clientQuote ? <q className={`hl hl-${a.kind === 'mismatch' ? 'conflict' : 'confirmed'}`}>{a.clientQuote}</q> : <span className="text-[var(--muted)]">Said nothing about this</span>}</p>
        <p><span className="block text-[13px] text-[var(--muted)]">You</span>{a.freelancerQuote ? <q className="hl hl-you">{a.freelancerQuote}</q> : <span className="text-[var(--muted)]">Not in your notes</span>}</p>
      </div>
      <p className="mt-3">{a.explanation}</p>
      {a.consequence && <p className="mt-1 text-[var(--muted)]"><span className="font-[560] text-[var(--text)]">If nobody notices:</span> {a.consequence}</p>}
      {a.kind !== 'match' && (asked ? <p className="mt-2 text-[14px] text-[var(--muted)]">Already in your questions</p>
        : <button type="button" disabled={Boolean(busy)} className="textlink mt-2 min-h-[28px] text-[14px]" onClick={() => { edit((p) => askClientAbout(p, `About ${a.topic}: ${a.freelancerQuote ? `I was planning “${a.freelancerQuote}”. Is that what you want?` : 'what do you have in mind?'}`, requirementId)); notify('Added to your message. You can reword it under Clarify.'); }}>Ask the client</button>)}
    </li>
  );
}
