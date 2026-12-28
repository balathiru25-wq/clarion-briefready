'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { labelOf } from '@/shared/briefView';
import type { Project, Requirement, Source } from '@/shared/project';
import { findQuote } from '@/shared/quotes';

const TONE: Record<string, string> = { Confirmed: 'confirmed', 'Added later': 'confirmed', Unclear: 'unclear', Suggested: 'you', 'Edited by you': 'you' };

/** Who said it and how sure it is, written with the matching highlighter. */
export function StatusLabel({ r }: { r: Requirement }) {
  const label = labelOf(r);
  if (label === 'Missing') return <span className="text-[13px] font-[600] text-[var(--muted)] underline decoration-dashed decoration-1 underline-offset-4">Missing</span>;
  return <span className={`hl hl-${TONE[label]} text-[13px] font-[600]`}>{label}</span>;
}

/** A message with the words behind each point highlighted. */
export function MarkedText({ source, project, active, onPick }: { source: Source; project: Project; active: string | null; onPick: (id: string) => void }) {
  const spans = project.requirements
    .filter((r) => r.sourceId === source.id && r.quote)
    .flatMap((r) => { const s = findQuote(r.quote, source.text); return s ? [{ ...s, r }] : []; })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const clash = project.contradictions.flatMap((c) => [c.earlierQuote, c.laterQuote]).flatMap((q) => findQuote(q, source.text) ?? []);
  const out: ReactNode[] = [];
  let at = 0;
  for (const { start, end, r } of spans) {
    if (start < at) continue;
    const tone = clash.some((c) => c.start < end && c.end > start) ? 'conflict' : TONE[labelOf(r)] ?? 'unclear';
    out.push(source.text.slice(at, start), (
      <span key={r.id} role="button" tabIndex={0} onClick={() => onPick(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r.id); } }} title={`${labelOf(r)}: ${r.title}`} className={`hl hl-${tone} cursor-pointer ${active === r.id ? 'hl-on' : 'hover:shadow-[0_0_0_1px_var(--text)]'}`}>{source.text.slice(start, end)}</span>
    ));
    at = end;
  }
  out.push(source.text.slice(at));
  return <p className="whitespace-pre-wrap break-words">{out}</p>;
}

/** Text that becomes a field when you choose to edit it. */
export function EditableText({ value, onSave, label, className = '', multiline, disabled, placeholder }: { value: string; onSave: (v: string) => void; label: string; className?: string; multiline?: boolean; disabled?: boolean; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const editing = draft !== null;
  useEffect(() => { if (editing) { ref.current?.focus(); ref.current?.setSelectionRange(9999, 9999); } }, [editing]);
  const finish = (save: boolean) => {
    const clean = (draft ?? '').trim();
    setDraft(null);
    if (save && clean && clean !== value) onSave(clean);
  };
  if (!editing) {
    return (
      <button type="button" disabled={disabled} onClick={() => setDraft(value)} title={`Edit ${label}`} className={`-mx-1.5 rounded-[5px] px-1.5 text-left transition-colors duration-150 enabled:hover:bg-[var(--accent-tint)] ${className}`}>
        {value || <span className="text-[var(--muted)]">{placeholder}</span>}
      </button>
    );
  }
  const shared = {
    ref, value: draft, 'aria-label': label,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => finish(true),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
      if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); }
    },
    className: `field !p-1.5 !text-[length:inherit] ${className}`,
  };
  return multiline ? <textarea rows={Math.max(2, Math.ceil(draft.length / 60))} {...shared} /> : <input {...shared} />;
}

export function AddRow({ label, onAdd, disabled }: { label: string; onAdd: (text: string) => void; disabled?: boolean }) {
  const [text, setText] = useState('');
  return (
    <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text.trim()); setText(''); } }}>
      <input value={text} onChange={(e) => setText(e.target.value)} disabled={disabled} maxLength={400} aria-label={label} placeholder={label} className="field !py-2 !text-[15px]" />
      <button type="submit" disabled={disabled || !text.trim()} className="textlink shrink-0 px-2">Add</button>
    </form>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="max-w-[56ch] text-[var(--muted)]">{children}</p>;
