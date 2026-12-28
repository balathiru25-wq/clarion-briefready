'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-[560px] px-5 py-24">
      <h1 className="text-[30px] font-[660] leading-tight">Something broke on this screen.</h1>
      <p className="mt-3 text-[17px] text-[var(--muted)]">Your projects are still saved in this browser.</p>
      <button type="button" onClick={reset} className="mt-6 min-h-[44px] rounded-[7px] bg-[var(--accent)] px-5 font-[580] text-[var(--on-accent)]">Open it again</button>
    </main>
  );
}
