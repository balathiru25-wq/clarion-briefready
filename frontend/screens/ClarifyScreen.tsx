'use client';

import { useState } from 'react';
import { briefView, clientMessage } from '@/shared/briefView';
import { addSource, askClientAbout, editQuestion, markSent } from '@/shared/edits';
import type { Project, Question } from '@/shared/project';
import { copyToClipboard } from '@/frontend/lib/clipboard';
import { AddRow, EditableText, Empty } from '@/frontend/parts';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';
import { ReplyBox } from './ReplyBox';

export function ClarifyScreen({ project }: { project: Project }) {
  const { busy, edit, notify } = useStore();
  const v = briefView(project);
  const message = clientMessage(project);
  const [shown, setShown] = useState<string | null>(null);
  const locked = Boolean(busy);

  const copy = async () => {
    if (await copyToClipboard(message)) { edit(markSent); notify('Message copied. Paste the reply here when it arrives.'); } else setShown(message);
  };

  return (
    <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="space-y-12">
        {project.contradictions.length > 0 && (
          <section aria-labelledby="clash">
            <h2 id="clash" className="title">The client said two different things</h2>
            <ul className="mt-3 divide-y divide-[var(--border)] rounded-[8px] bg-[var(--raised)]">
              {project.contradictions.map((c) => (
                <li key={c.id} className="p-4 sm:p-5">
                  <h3 className="font-[620]">{c.topic}</h3>
                  <p className="mt-2">Earlier: <q className="hl hl-conflict">{c.earlierQuote}</q></p>
                  <p className="mt-1.5">Later: <q className="hl hl-conflict">{c.laterQuote}</q></p>
                  <p className="mt-2 text-[var(--muted)]">{c.explanation}</p>
                  {!project.questions.some((q) => q.status !== 'answered' && q.text.includes(c.laterQuote)) && <button type="button" disabled={locked} className="textlink mt-2 min-h-[28px] text-[14px]" onClick={() => edit((p) => askClientAbout(p, `You first wrote “${c.earlierQuote}” and later “${c.laterQuote}”. Which one should I follow?`, null))}>Ask which one is right</button>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {v.openYou.length > 0 && (
          <section aria-labelledby="you">
            <h2 id="you" className="title">For you to answer</h2>
            <p className="mt-1 text-[var(--muted)]">Your answer may save a question to the client.</p>
            <ul className="mt-3 space-y-3">{v.openYou.map((q) => <YourQuestion key={q.id} q={q} />)}</ul>
          </section>
        )}

        <section aria-labelledby="client">
          <h2 id="client" className="title">For your client</h2>
          {v.openClient.length ? (
            <>
              <ol className="mt-3 divide-y divide-[var(--border)] rounded-[8px] bg-[var(--raised)]">
                {v.openClient.map((q) => (
                  <li key={q.id} className="p-4">
                    <EditableText multiline disabled={locked} label="question" value={q.text} onSave={(text) => edit((p) => editQuestion(p, q.id, { text, by: 'you' }))} className="text-[17px] font-[580]" />
                    {q.why && <p className="mt-1 text-[var(--muted)]">{q.why}</p>}
                    <button type="button" disabled={locked} className="textlink mt-2 min-h-[28px] text-[14px]" onClick={() => edit((p) => editQuestion(p, q.id, { status: 'parked' }))}>Don’t ask this</button>
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button variant="primary" disabled={locked} onClick={copy}>Copy message for client</Button>
                <button type="button" className="textlink" aria-expanded={shown !== null} onClick={() => setShown(shown === null ? message : null)}>{shown === null ? 'Read it first' : 'Hide it'}</button>
              </div>
              {shown !== null && <textarea readOnly aria-label="Message for the client" rows={Math.min(22, message.split('\n').length + 3)} value={message} onFocus={(e) => e.target.select()} className="field mt-3 !text-[15px]" />}
            </>
          ) : <div className="mt-3"><Empty>{v.sent.length ? 'Everything has been copied. Paste the reply when it arrives.' : 'No questions for the client right now.'}</Empty></div>}
          <AddRow label="Add your own question" disabled={locked} onAdd={(t) => edit((p) => askClientAbout(p, t, null))} />
        </section>
      </div>

      <div className="space-y-12">
        <section>
          <ReplyBox />
          {v.sent.length > 0 && (
            <div className="mt-6">
              <h3 className="font-[600]">Waiting for answers</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[var(--muted)]">{v.sent.map((q) => <li key={q.id}>{q.text}</li>)}</ul>
            </div>
          )}
        </section>
        {v.history.length > 0 && (
          <section aria-labelledby="done">
            <h2 id="done" className="title">Already answered</h2>
            <dl className="mt-3 space-y-4">
              {v.history.toReversed().map((q) => (
                <div key={q.id}><dt className="text-[var(--muted)]">{q.text}</dt><dd className="mt-1"><q className={`hl hl-${q.audience === 'client' ? 'confirmed' : 'you'}`}>{q.answer}</q></dd></div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}

function YourQuestion({ q }: { q: Question }) {
  const { busy, edit, editAndRun } = useStore();
  const [text, setText] = useState('');
  return (
    <li className="rounded-[8px] bg-[var(--raised)] p-4">
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) editAndRun((p) => addSource(p, 'answer', text, q.id)); }}>
        <label htmlFor={q.id} className="text-[17px] font-[580]">{q.text}</label>
        {q.why && <p className="mt-1 text-[var(--muted)]">{q.why}</p>}
        <textarea id={q.id} rows={2} maxLength={2000} disabled={Boolean(busy)} value={text} onChange={(e) => setText(e.target.value)} className="field mt-3 !text-[15px]" />
        <div className="mt-2 flex gap-2">
          <Button type="submit" size="sm" variant="primary" disabled={!text.trim() || Boolean(busy)}>Answer</Button>
          <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => edit((p) => editQuestion(p, q.id, { status: 'parked' }))}>Skip</Button>
        </div>
      </form>
    </li>
  );
}
