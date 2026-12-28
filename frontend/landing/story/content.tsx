// The words and examples of the story, shared by the moving and the still version. All sample data.
import { StatusLine } from '@/frontend/brand/StatusLine';

export const HEADING = 'text-[clamp(2.1rem,3.9vw,3.7rem)] font-[630] leading-[1.02] tracking-[-0.03em] [font-stretch:106%]';

export function ClientMessage() {
  return (
    <figure className="max-w-[400px]">
      <blockquote className="rounded-[16px] rounded-bl-[3px] bg-[var(--raised)] px-5 py-4 text-[17px] leading-[1.6] shadow-[var(--shadow-card)]">
        Hi! Need a modern bakery website quickly, with a menu and ordering. Something like the big brands but simple. Can you start this week?
      </blockquote>
      <figcaption className="mt-3 text-[14px] text-[var(--muted)]">Sample message. It leaves eight decisions open.</figcaption>
    </figure>
  );
}

export const GROUPS = [
  { status: 'confirmed', title: 'Confirmed', quote: '“with a menu”', text: 'They said it, so it goes in the brief.' },
  { status: 'unclear', title: 'Unclear', quote: '“modern”, “quickly”', text: 'What date must it be live? Which site looks modern to you?' },
  { status: 'missing', title: 'Missing', quote: '“ordering”, but not how', text: 'Will people order by cart, WhatsApp or phone?' },
] as const;

export function Group({ status, title, quote, text }: (typeof GROUPS)[number]) {
  return (
    <div>
      <h3 className="flex items-center gap-2.5 text-[17px] font-semibold" style={{ color: status === 'missing' ? 'var(--muted)' : `var(--${status})` }}>
        <StatusLine status={status} />
        {title}
      </h3>
      <p className="mt-2 text-[16px] font-medium">{quote}</p>
      <p className="mt-1 text-[15px] leading-[1.5] text-[var(--muted)]">{text}</p>
    </div>
  );
}

const BRIEF = [
  ['Ordering', 'WhatsApp, with a pre-filled message'],
  ['Launch', 'Live within 6 weeks'],
  ['Style', 'Clean and minimal'],
];
const DELIVERABLES = ['Home page', 'Menu with prices', 'WhatsApp order button', 'Contact and opening hours'];

export function BriefPreview() {
  return (
    <div className="max-w-[440px] rounded-[10px] bg-[var(--raised)] p-6 shadow-[var(--shadow-card)]">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[19px] font-[620] tracking-[-0.01em]">Bakery website</h3>
        <span className="text-[13px] text-[var(--muted)]">Sample brief</span>
      </div>
      <dl className="mt-4 space-y-2 text-[15px]">
        {BRIEF.map(([term, value]) => (
          <div key={term} className="grid grid-cols-[88px_1fr] gap-3">
            <dt className="text-[var(--muted)]">{term}</dt>
            <dd className="mark mark-confirmed w-fit">{value}</dd>
          </div>
        ))}
      </dl>
      <h4 className="mt-5 text-[14px] font-semibold">Deliverables</h4>
      <ul className="mt-2 space-y-1.5 text-[15px]">
        {DELIVERABLES.map((item) => (
          <li key={item} className="flex items-center gap-2.5">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="shrink-0 text-[var(--confirmed)]"><rect x="1" y="1" width="14" height="14" rx="3" fill="currentColor" /><path d="M4.500 8.200 7 10.700l4.700-5.200" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
