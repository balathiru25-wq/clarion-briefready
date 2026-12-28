'use client';

import { useState, type ReactNode } from 'react';
import { briefText, briefView } from '@/shared/briefView';
import { addExclusion, addLine, approve, editLine, editSummary, removeExclusion, removeLine, rewordRequirement } from '@/shared/edits';
import type { Line, Project, Requirement } from '@/shared/project';
import { copyToClipboard } from '@/frontend/lib/clipboard';
import { downloadPdf, downloadText } from '@/frontend/lib/pdf';
import { AddRow, EditableText, Empty, StatusLabel } from '@/frontend/parts';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="border-t border-[var(--border)] pt-6 pb-8">
    <h2 className="title">{title}</h2>
    {note && <p className="mt-0.5 text-[14px] text-[var(--muted)]">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

export function BriefScreen({ project, showEvidence }: { project: Project; showEvidence: (id: string) => void }) {
  const { busy, edit, notify } = useStore();
  const [name, setName] = useState('');
  const [signing, setSigning] = useState(false);
  const v = briefView(project);
  const last = project.approvals.at(-1);
  const locked = Boolean(busy);

  const point = (r: Requirement) => (
    <li key={r.id} className="grid gap-x-5 gap-y-1 py-3 sm:grid-cols-[190px_1fr]">
      <div className="font-[600]">{r.title}</div>
      <div>
        <EditableText multiline disabled={locked} label={r.title} value={r.detail} placeholder="Add detail" onSave={(d) => edit((p) => rewordRequirement(p, r.id, r.title, d))} />
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 text-[14px]">
          {(r.addedLater || r.status !== 'confirmed') && <StatusLabel r={r} />}
          {r.quote && r.status !== 'suggested' && <button type="button" onClick={() => showEvidence(r.id)} title="Show it in the message" className="text-left text-[var(--muted)] underline-offset-4 hover:underline">“{r.quote}”</button>}
        </div>
      </div>
    </li>
  );
  const line = (list: 'deliverables' | 'checklist', l: Line) => (
    <li key={l.id} className="group flex items-start gap-3 py-2">
      {list === 'checklist' && <input type="checkbox" checked={l.done} disabled={locked} onChange={(e) => edit((p) => editLine(p, list, l.id, { done: e.target.checked }))} aria-label={l.text} className="mt-1 h-[18px] w-[18px] shrink-0 accent-[var(--accent)]" />}
      <div className="min-w-0 flex-1">
        <EditableText multiline disabled={locked} label="line" value={l.text} onSave={(text) => edit((p) => editLine(p, list, l.id, { text }))} className={l.done ? 'text-[var(--muted)] line-through' : ''} />
        {v.waits(l) && <span className="ml-0.5 text-[14px] text-[var(--unclear)]">Waits on an open decision</span>}
      </div>
      <button type="button" disabled={locked} onClick={() => edit((p) => removeLine(p, list, l.id))} aria-label={`Remove ${l.text}`} className="quiet no-print shrink-0 text-[14px]">Remove</button>
    </li>
  );

  const pdf = async () => {
    try { if (!(await downloadPdf(project))) { notify('Opening the print window. Choose “Save as PDF”.'); window.print(); } } catch { notify('The PDF could not be made. Try Copy or Download text.'); }
  };

  return (
    <article className="mx-auto max-w-[860px]">
      <div className="no-print mb-8 flex flex-wrap items-center gap-2">
        <Button onClick={async () => notify((await copyToClipboard(briefText(project))) ? 'Brief copied.' : 'Copying is blocked in this browser. Use Download text.')}>Copy brief</Button>
        <Button onClick={pdf}>Download PDF</Button>
        <Button onClick={() => downloadText(project)}>Download text</Button>
        <Button variant="primary" className="sm:ml-auto" disabled={locked || !v.confirmed.length} onClick={() => setSigning(!signing)}>{last ? 'Approve new version' : 'Approve brief'}</Button>
      </div>
      {signing && (
        <form className="no-print mb-8 rounded-[8px] bg-[var(--raised)] p-5" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; edit((p) => approve(p, name.trim(), briefText(p))); setSigning(false); notify('Approved. This version is kept as it is now.'); }}>
          <label htmlFor="approver" className="font-[600]">Who is approving this?</label>
          {v.pending.length > 0 && <p className="mt-1 text-[var(--unclear)]">{v.pending.length} {v.pending.length === 1 ? 'decision is' : 'decisions are'} still open. The approved version will say so.</p>}
          <div className="mt-3 flex flex-wrap gap-2"><input id="approver" autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="field !w-auto flex-1 !py-2" /><Button type="submit" variant="primary" disabled={!name.trim()}>Approve</Button></div>
        </form>
      )}

      <header className="pb-7">
        <p className="text-[var(--muted)]">{project.kind}{project.kind && ' · '}{last ? `Version ${last.version} approved by ${last.by}${project.changedSinceApproval ? ', changed since' : ''}` : 'Draft'}</p>
        <h1 className="mt-1 text-[clamp(1.7rem,3.4vw,2.5rem)] font-[660] leading-[1.1] tracking-[-0.025em]">{project.title}</h1>
        <div className="mt-3 text-[18px] leading-relaxed"><EditableText multiline disabled={locked} label="summary" value={project.summary} placeholder="Add a short summary" onSave={(s) => edit((p) => editSummary(p, s))} /></div>
      </header>

      <Section title="Confirmed by the client" note="Every line rests on their own words.">
        {v.confirmed.length ? <ul className="divide-y divide-[var(--border)]">{v.confirmed.map(point)}</ul> : <Empty>Nothing yet. Points appear here once the client’s words support them.</Empty>}
      </Section>
      {v.yours.length > 0 && <Section title="From you, not confirmed" note="Your ideas and wording. The client has not agreed to these."><ul className="divide-y divide-[var(--border)]">{v.yours.map(point)}</ul></Section>}
      <Section title="Deliverables">
        <ul>{project.deliverables.map((l) => line('deliverables', l))}</ul>
        <div className="no-print"><AddRow label="Add a deliverable" disabled={locked} onAdd={(t) => edit((p) => addLine(p, 'deliverables', t))} /></div>
      </Section>
      <Section title="Done when">
        <ul>{project.checklist.map((l) => line('checklist', l))}</ul>
        <div className="no-print"><AddRow label="Add a check" disabled={locked} onAdd={(t) => edit((p) => addLine(p, 'checklist', t))} /></div>
      </Section>
      <Section title="Not included">
        {!project.exclusions.length && <Empty>Nobody has ruled anything out yet.</Empty>}
        <ul>{project.exclusions.map((x) => (
          <li key={x.id} className="flex items-start gap-3 py-2"><div className="flex-1">{x.text}<span className="block text-[14px] text-[var(--muted)]">{x.by === 'client' ? `Client: “${x.quote}”` : 'Added by you'}</span></div><button type="button" disabled={locked} className="quiet no-print text-[14px]" aria-label={`Remove ${x.text}`} onClick={() => edit((p) => removeExclusion(p, x.id))}>Remove</button></li>
        ))}</ul>
        <div className="no-print"><AddRow label="Add something that is not included" disabled={locked} onAdd={(t) => edit((p) => addExclusion(p, t))} /></div>
      </Section>
      <Section title="Still to decide">
        {v.pending.length ? <ul className="divide-y divide-[var(--border)]">{v.pending.map((r) => <li key={r.id} className="py-3"><div className="flex flex-wrap items-baseline gap-x-3"><StatusLabel r={r} /><span className="font-[600]">{r.title}</span>{r.parked && <span className="text-[14px] text-[var(--muted)]">Left open on purpose</span>}</div><p className="mt-0.5">{r.detail}</p></li>)}</ul> : <Empty>No open decisions.</Empty>}
      </Section>
      {v.history.length > 0 && <Section title="How it was clarified"><dl className="space-y-4">{v.history.map((q) => <div key={q.id}><dt>{q.text}</dt><dd className="mt-0.5 text-[var(--muted)]">{q.audience === 'client' ? 'Client' : 'You'}: “{q.answer}”</dd></div>)}</dl></Section>}
      {project.approvals.length > 0 && (
        <div className="no-print"><Section title="Approved versions"><ul>{project.approvals.toReversed().map((a) => (
          <li key={a.version}><details className="py-2"><summary className="cursor-pointer font-[560]">Version {a.version}, {a.by}, {new Date(a.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</summary><pre className="mt-2 overflow-x-auto rounded-[8px] bg-[var(--raised)] p-4 font-sans text-[14px] whitespace-pre-wrap">{a.text}</pre></details></li>
        ))}</ul></Section></div>
      )}
    </article>
  );
}
