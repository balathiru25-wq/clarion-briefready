'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { StartLink } from '@/frontend/landing/StartLink';
import { HERO_FLOW } from './config';
import { FlowCanvas } from './FlowCanvas';

const FlowControls = dynamic(() => import('./FlowControls').then((m) => m.FlowControls), { ssr: false });

export function Hero() {
  const textRef = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState(HERO_FLOW);
  const [tuning, setTuning] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setTuning(new URLSearchParams(window.location.search).has('tune')));
    return () => window.clearTimeout(id);
  }, []);

  return (
    <section className="relative isolate flex min-h-[max(620px,100svh)] flex-col justify-end overflow-hidden px-5 pt-24 pb-12 sm:px-10 lg:px-16 lg:pb-[9vh]">
      <FlowCanvas config={config} quietRef={textRef} />
      <div ref={textRef} className="relative w-full max-w-[720px]">
        <h1 className="text-[clamp(2.6rem,6.1vw,5.6rem)] font-[640] leading-[0.98] tracking-[-0.035em] [font-stretch:108%]">
          Know what your client means before you build it.
        </h1>
        <p className="mt-6 max-w-[42ch] text-[18px] leading-relaxed text-[var(--muted)] sm:text-[20px]">
          Clarion reads a vague request, asks about what it leaves out, and writes a brief you both approve.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
          <StartLink primary>Start a brief</StartLink>
          <StartLink example>Open a sample brief</StartLink>
        </div>
      </div>
      {tuning && <FlowControls config={config} onChange={setConfig} />}
    </section>
  );
}
