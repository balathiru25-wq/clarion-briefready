'use client';

import { useState } from 'react';
import { StatusLine } from '@/frontend/brand/StatusLine';
import { getAffectedTopics } from '@/shared/engine/impact';
import type { Category, Requirement } from '@/shared/types';
import { HEADING } from './story/content';

const decision = (topic: string, title: string, value: string, category: Category, dependsOn: string[] = []): Requirement => ({
  id: topic, topic, title, value, category, dependsOn,
  status: 'confirmed', importance: 'important', scope: 'original', turn: 1,
  source: { kind: 'client_choice', quote: value, messageId: null },
});

const DECISIONS = [
  decision('ordering', 'Ordering', 'WhatsApp message', 'feature'),
  decision('payment', 'Payment', 'Cash or UPI at the counter', 'payment', ['ordering']),
  decision('refunds', 'Refunds', 'Handled in the shop', 'operations', ['payment']),
  decision('order-pages', 'Pages', 'Home, Menu, Contact', 'pages', ['ordering']),
  decision('style', 'Style', 'Clean and minimal', 'design'),
  decision('launch', 'Launch', 'Live within 6 weeks', 'timeline'),
];
const CHOICES = ['WhatsApp message', 'Online cart'];

export function ChangeDemo() {
  const [choice, setChoice] = useState(CHOICES[0]);
  // The same function the workspace uses to find what an edit touches.
  const affected = choice === CHOICES[0] ? [] : getAffectedTopics(DECISIONS, 'ordering');

  return (
    <section className="dark bg-[var(--page)] px-5 py-24 text-[var(--text)] sm:px-10 lg:px-16 lg:py-32">
      <div className="mx-auto grid max-w-[1360px] gap-x-20 gap-y-12 lg:grid-cols-[1fr_1.25fr]">
        <div>
          <h2 className={`max-w-[12ch] ${HEADING}`}>Change one answer. See what it touches.</h2>
          <p className="mt-6 max-w-[42ch] text-[18px] leading-relaxed text-[var(--muted)]">Decisions depend on each other. When one changes, Clarion reopens the ones built on it and leaves the rest alone.</p>
          <fieldset className="mt-9">
            <legend className="text-[16px] font-[600]">How will people order?</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {CHOICES.map((c) => (
                <label key={c} className={`flex min-h-[48px] cursor-pointer items-center rounded-[8px] border px-5 text-[16px] font-medium transition-colors duration-300 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${c === choice ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]' : 'border-[var(--border)] hover:border-[var(--muted)]'}`}>
                  <input type="radio" name="ordering" value={c} checked={c === choice} onChange={() => setChoice(c)} className="sr-only" />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div>
          <ul>
            {DECISIONS.map((d) => {
              const reopened = affected.includes(d.topic);
              return (
                <li key={d.topic} className="grid grid-cols-[28px_1fr] items-center gap-x-5 border-b border-[var(--border)] py-4 sm:grid-cols-[28px_120px_1fr]">
                  <StatusLine status={reopened ? 'unclear' : 'confirmed'} />
                  <span className="text-[16px] text-[var(--muted)]">{d.title}</span>
                  <span className={`col-start-2 text-[19px] font-medium transition-colors duration-500 sm:col-start-3 ${reopened ? 'text-[var(--unclear)]' : ''}`}>
                    {d.topic === 'ordering' ? choice : reopened ? 'Ask again' : d.value}
                  </span>
                </li>
              );
            })}
          </ul>
          <p aria-live="polite" className="mt-5 text-[16px] text-[var(--muted)]">
            {affected.length ? `${affected.length} decisions reopened. Style and launch stay settled.` : 'All six decisions are settled. Sample data.'}
          </p>
        </div>
      </div>
    </section>
  );
}
