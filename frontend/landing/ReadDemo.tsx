'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { StatusLine } from '@/frontend/brand/StatusLine';
import type { SampleRead } from '@/shared/types';
import { StartLink } from './StartLink';
import { HEADING } from './story/content';

/** Underlines the client's own words where the reader found something. */
function markWords({ text, found }: SampleRead): ReactNode[] {
  const spots = found
    .map((f) => ({ ...f, at: text.toLowerCase().indexOf(f.quote.toLowerCase()) }))
    .filter((f) => f.quote && f.at >= 0)
    .sort((a, b) => a.at - b.at);
  const parts: ReactNode[] = [];
  let from = 0;
  for (const { at, quote, status } of spots) {
    if (at < from) continue;
    parts.push(text.slice(from, at), <span key={at} className={`mark mark-${status}`}>{text.slice(at, at + quote.length)}</span>);
    from = at + quote.length;
  }
  return [...parts, text.slice(from)];
}

export function ReadDemo({ samples }: { samples: SampleRead[] }) {
  const [index, setIndex] = useState(0);
  const calm = useReducedMotion();
  const sample = samples[index];
  const decisions = [
    ...sample.found.map((f) => ({ title: f.title, status: f.status, note: `“${f.quote}”` })),
    ...sample.missing.map((title) => ({ title, status: 'missing' as const, note: 'Not settled' })),
  ];
  const open = decisions.filter((d) => d.status !== 'confirmed').length;

  return (
    <section id="read" className="scroll-mt-16 border-t border-[var(--border)] px-5 py-24 sm:px-10 lg:px-16 lg:py-36">
      <div className="mx-auto max-w-[1360px]">
        <h2 className={`max-w-[16ch] ${HEADING}`}>See what one message leaves out.</h2>
        <div role="group" aria-label="Sample requests" className="mt-9 flex flex-wrap gap-x-7 gap-y-1">
          {samples.map((s, i) => (
            <button key={s.label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)} className={`min-h-[44px] border-b-2 text-[17px] font-[560] transition-colors duration-300 ${i === index ? 'border-[var(--text)]' : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'}`}>{s.label}</button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={sample.label}
            initial={calm ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={calm ? undefined : { opacity: 0, y: -8, transition: { duration: 0.16 } }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mt-10 grid gap-x-20 gap-y-12 lg:min-h-[560px] lg:grid-cols-[1.35fr_1fr]"
          >
            <div>
              <blockquote className="text-[clamp(1.6rem,3vw,2.75rem)] font-[480] leading-[1.34] tracking-[-0.02em]">{markWords(sample)}</blockquote>
              <div className="mt-10 max-w-[54ch]">
                <p className="text-[15px] text-[var(--muted)]">Clarion asks first</p>
                <p className="mt-1 text-[20px] font-[600] leading-snug">{sample.question}</p>
                <p className="mt-2 text-[16px] leading-relaxed text-[var(--muted)]">If nobody asks: {sample.risk.charAt(0).toLowerCase() + sample.risk.slice(1)}</p>
              </div>
              <StartLink request={sample.text} className="mt-6">Try the {sample.label.toLowerCase()} request</StartLink>
            </div>
            <div>
              <p aria-live="polite" className="text-[17px] font-[600]">{open} of {decisions.length} decisions are still open</p>
              <ul className="mt-4">
                {decisions.map((d, i) => (
                  <motion.li key={d.title} initial={calm ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.04, duration: 0.4 }} className="grid grid-cols-[28px_1fr_auto] items-center gap-4 border-b border-[var(--border)] py-3 text-[16px]">
                    <StatusLine status={d.status} />
                    <span className="font-medium"><span className="sr-only">{d.status}: </span>{d.title}</span>
                    <span className="text-right text-[14px] text-[var(--muted)]">{d.note}</span>
                  </motion.li>
                ))}
              </ul>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
