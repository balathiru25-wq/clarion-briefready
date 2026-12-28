const LINES = [
  ['The agent proposes.', 'It reads the message, finds the gaps and picks the next question.'],
  ['Code checks.', 'A quote the client never wrote is thrown out before it reaches the brief.'],
  ['A person approves.', 'Nothing counts as final until you or your client put a name on it.'],
];

export function Roles() {
  return (
    <section aria-label="Who decides what" className="px-5 py-28 sm:px-10 lg:px-16 lg:py-44">
      <div className="mx-auto max-w-[1360px] space-y-12 lg:space-y-6">
        {LINES.map(([claim, text], i) => (
          <div key={claim} className="grid items-baseline gap-x-14 gap-y-3 lg:grid-cols-[auto_1fr]" style={{ marginLeft: `calc(${i} * clamp(0px, 5vw, 88px))` }}>
            <h2 className="text-[clamp(2.4rem,6.4vw,6rem)] font-[640] leading-[1.04] tracking-[-0.035em] [font-stretch:108%]">{claim}</h2>
            <p className="max-w-[34ch] text-[17px] leading-relaxed text-[var(--muted)]">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
