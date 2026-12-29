export function Brand() {
  return (
    <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] whitespace-nowrap">
      {/* Two loose lines that become one straight one. */}
      <svg viewBox="0 0 20 20" className="size-5 text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M2 5c4 0 4 5 8 5h8M2 15c4 0 4-5 8-5" />
      </svg>
      Brief Ready
    </span>
  );
}
