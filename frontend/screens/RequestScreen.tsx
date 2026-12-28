'use client';

import { useState } from 'react';
import { labelOf, type Label } from '@/shared/briefView';
import { addRequirement, askClientAbout, markCorrect, parkRequirement, removeRequirement, rewordRequirement } from '@/shared/edits';
import type { Project, Requirement } from '@/shared/project';
import { AddRow, Empty, MarkedText, StatusLabel } from '@/frontend/parts';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';
import { ReplyBox } from './ReplyBox';

const GROUPS: { title: string; labels: Label[]; empty?: string }[] = [
  { title: 'Could be misread', labels: ['Unclear'] },
  { title: 'Nobody has said', labels: ['Missing'] },
  { title: 'Settled by the client', labels: ['Confirmed', 'Added later'], empty: 'Nothing is settled in the client’s own words yet.' },
  { title: 'From you, not confirmed', labels: ['Suggested', 'Edited by you'] },
];

export function RequestScreen({ project, active, setActive }: { project: Project; active: string | null; setActive: (id: string | null) => void }) {
  const { busy, edit } = useStore();
  const [adding, setAdding] = useState(false);

  const pickPoint = (id: string) => {
    setActive(id);
    document.getElementById(`point-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <section aria-labelledby="said" className="lg:sticky lg:top-[128px] lg:max-h-[calc(100dvh-250px)] lg:self-start lg:overflow-y-auto lg:pr-1">
        <h2 id="said" className="title">What was said</h2>
        <ol className="mt-4 space-y-6">
          {project.sources.map((s) => (
            <li key={s.id}>
              <p className="text-[14px] font-[560] text-[var(--muted)]">{s.from === 'client' ? 'Client' : 'You'} · {new Date(s.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
              <div className={`mt-1.5 rounded-[8px] p-4 text-[17px] leading-[1.75] ${s.from === 'client' ? 'bg-[var(--raised)]' : 'border border-[var(--border)]'}`}>
                <MarkedText source={s} project={project} active={active} onPick={pickPoint} />
              </div>
            </li>
          ))}
        </ol>
        {adding ? <div className="mt-6"><ReplyBox autoFocus onDone={() => setAdding(false)} /></div>
          : <Button className="mt-5" disabled={Boolean(busy)} onClick={() => setAdding(true)}>Add another client message</Button>}
      </section>

      <section aria-labelledby="points">
        <h2 id="points" className="title">What it means</h2>
        {!project.requirements.length && <div className="mt-4"><Empty>{busy ? 'Reading the message now.' : 'No points yet. If the message was very short, add a longer one from your client.'}</Empty></div>}
        {project.requirements.length > 0 && GROUPS.map(({ title, labels, empty }) => {
          const items = project.requirements.filter((r) => labels.includes(labelOf(r)));
          if (!items.length && !empty) return null;
          return (
            <div key={title} className="mt-6 first-of-type:mt-4">
              <h3 className="text-[15px] font-[600]">{title} <span className="font-[450] text-[var(--muted)]">{items.length || ''}</span></h3>
              {!items.length && <div className="mt-1"><Empty>{empty}</Empty></div>}
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-[8px] bg-[var(--raised)]">
                {items.map((r) => <Point key={r.id} r={r} project={project} active={active === r.id} onActivate={() => setActive(r.id)} />)}
              </ul>
            </div>
          );
        })}
        {project.requirements.length > 0 && <AddRow label="Add a point of your own" disabled={Boolean(busy)} onAdd={(t) => edit((p) => addRequirement(p, t))} />}
      </section>
    </div>
  );
}

function Point({ r, project, active, onActivate }: { r: Requirement; project: Project; active: boolean; onActivate: () => void }) {
  const { busy, changed, edit, notify } = useStore();
  const [draft, setDraft] = useState<{ title: string; detail: string } | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const asked = project.questions.find((q) => q.requirementId === r.id && q.audience === 'client' && (q.status === 'open' || q.status === 'sent'));
  const locked = Boolean(busy);
  const open = r.status === 'unclear' || r.status === 'missing';

  return (
    <li id={`point-${r.id}`} onMouseEnter={onActivate} className={`scroll-m-6 p-4 transition-colors duration-200 first:rounded-t-[8px] last:rounded-b-[8px] ${changed.has(r.id) ? 'just-changed' : ''} ${active ? 'bg-[var(--accent-tint)]/50' : ''}`}>
      {draft && !locked ? (
        <form onSubmit={(e) => { e.preventDefault(); if (draft.title.trim()) edit((p) => rewordRequirement(p, r.id, draft.title.trim(), draft.detail.trim())); setDraft(null); }}>
          <input aria-label="Point" autoFocus maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="field !py-2 font-[600]" />
          <textarea aria-label="Detail" rows={2} maxLength={600} value={draft.detail} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} className="field mt-2 !text-[15px]" />
          {r.status === 'confirmed' && <p className="mt-2 text-[14px] text-[var(--muted)]">Your wording will be labelled “Edited by you” until the client says it.</p>}
          <div className="mt-3 flex gap-2"><Button type="submit" size="sm" variant="primary">Save</Button><Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button></div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <StatusLabel r={r} />
            <h4 className="min-w-0 break-words text-[16px] font-[620]">{r.title}</h4>
            {r.checked && <span className="text-[13px] text-[var(--confirmed)]">Checked by you</span>}
            {r.parked && <span className="text-[13px] text-[var(--muted)]">Left open on purpose</span>}
          </div>
          {r.detail && <p className="mt-1 break-words">{r.detail}</p>}
          {r.note && <p className="mt-1 break-words text-[14px] text-[var(--muted)]">{r.note}</p>}
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
            {!open && <button type="button" className="textlink min-h-[28px]" disabled={locked} onClick={() => edit((p) => markCorrect(p, r.id, !r.checked))}>{r.checked ? 'Undo check' : 'Correct'}</button>}
            <button type="button" className="quiet min-h-[28px]" disabled={locked} onClick={() => setDraft({ title: r.title, detail: r.detail })}>Fix</button>
            {asked ? <span className="py-0.5 text-[var(--muted)]">{asked.status === 'sent' ? 'Waiting for the client' : 'In your questions'}</span>
              : !r.parked && <button type="button" className="textlink min-h-[28px]" disabled={locked} onClick={() => setQuestion(r.status === 'confirmed' ? `Can you confirm this: ${r.detail || r.title}` : '')}>Ask the client</button>}
            {open && <button type="button" className="quiet min-h-[28px]" disabled={locked} onClick={() => edit((p) => parkRequirement(p, r.id, !r.parked))}>{r.parked ? 'Reopen' : 'Leave open'}</button>}
            <button type="button" className="quiet min-h-[28px]" disabled={locked} onClick={() => edit((p) => removeRequirement(p, r.id))}>Remove</button>
          </div>
          {question !== null && !locked && (
            <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (question.trim()) { edit((p) => askClientAbout(p, question.trim(), r.id)); notify('Added to your message for the client.'); } setQuestion(null); }}>
              <input autoFocus aria-label="Your question for the client" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Your question for the client" className="field !py-2 !text-[15px]" />
              <div className="mt-2 flex gap-2"><Button type="submit" size="sm" variant="primary" disabled={!question.trim()}>Add question</Button><Button size="sm" variant="ghost" onClick={() => setQuestion(null)}>Cancel</Button></div>
            </form>
          )}
        </>
      )}
    </li>
  );
}
