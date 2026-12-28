// Clarion's one graphic idea: a wavy line is unclear, a dashed line is missing, a straight line is settled.
export type LineStatus = 'confirmed' | 'unclear' | 'missing' | 'conflict';

const paths: Record<LineStatus, string> = {
  confirmed: 'M1 6H27',
  unclear: 'M1 6C3.2 1.5 5.4 1.5 7.5 6S11.8 10.5 14 6S18.3 1.5 20.5 6S24.8 10.5 27 6',
  missing: 'M1 6H27',
  conflict: 'M1 3H27M1 9H27',
};

export function StatusLine({ status, className = '' }: { status: LineStatus; className?: string }) {
  return (
    <svg viewBox="0 0 28 12" width="28" height="12" aria-hidden="true" className={`shrink-0 ${className}`} style={{ color: status === 'missing' ? 'var(--muted)' : `var(--${status})` }}>
      <path d={paths[status]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={status === 'missing' ? '3 4.6' : undefined} />
    </svg>
  );
}

/** Progress drawn as a wave that straightens from the left as decisions settle. */
export function ProgressLine({ settled, total, width = 360, className = '' }: { settled: number; total: number; /** Drawn width in px, so the wave keeps one size everywhere. */ width?: number; className?: string }) {
  const done = total > 0 ? (settled / total) * width : 0;
  let wave = `M${done.toFixed(1)} 6`;
  for (let x = done; x < width; x += 2) {
    const calm = Math.min(1, (x - done) / 8);
    wave += `L${x.toFixed(1)} ${(6 + Math.sin((x - done) * 0.45) * 3.4 * calm).toFixed(2)}`;
  }
  return (
    <svg viewBox={`0 0 ${width} 12`} preserveAspectRatio="none" className={`h-3 ${className}`} role="img" aria-label={`${settled} of ${total} decisions settled`}>
      {done < width && <path d={wave} fill="none" stroke="var(--unclear)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      {done > 0 && <path d={`M0 6H${done.toFixed(1)}`} fill="none" stroke="var(--confirmed)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[17px] font-[650] tracking-[-0.01em] [font-stretch:108%] ${className}`}>
      <svg viewBox="0 0 34 14" width="30" height="13" aria-hidden="true">
        <path d="M1.5 7C3.5 1.5 5.5 1.5 7.5 7S11.5 12.500 13.5 7S16 4.500 18 7H32.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Clarion
    </span>
  );
}
