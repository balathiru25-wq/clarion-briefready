import { useState, type FormEvent } from 'react';
import { StatusLine } from '@/frontend/brand/StatusLine';
import { EXAMPLE_REQUESTS } from '@/frontend/lib/exampleRequests';
import { Button } from '@/frontend/workspace/ui/Button';
import { MAX_MESSAGE_LENGTH } from '@/shared/types';

interface EmptyStateProps {
  initialText?: string;
  onSend: (text: string) => void;
  onOpenExample: () => void;
  disabled?: boolean;
  offline?: boolean;
}

export function EmptyState({ initialText = '', onSend, onOpenExample, disabled, offline }: EmptyStateProps) {
  const [draft, setDraft] = useState(initialText);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || disabled || offline) return;
    onSend(clean);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid min-h-full max-w-[1120px] content-center gap-x-16 gap-y-10 px-5 py-10 sm:px-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div>
          <h1 className="max-w-[16ch] text-[32px] font-[620] leading-[1.08] tracking-[-0.025em] [font-stretch:106%] sm:text-[42px]">
            What did your client ask for?
          </h1>
          <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-[var(--muted)]">
            Paste the message as it arrived. Clarion marks what is clear, then asks about the rest one decision at a time.
          </p>

          <form onSubmit={handleSubmit} className="mt-8">
            <label htmlFor="empty-composer" className="text-[14px] font-semibold">
              Client&rsquo;s message
            </label>
            <div className="mt-2 rounded-[10px] border border-[var(--border)] bg-[var(--raised)] transition-[border-color,box-shadow] duration-300 focus-within:border-[var(--link)] focus-within:shadow-[var(--shadow-card)]">
              <textarea
                id="empty-composer"
                value={draft}
                autoFocus
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
                placeholder="Need a modern website quickly, with a menu and ordering..."
                rows={6}
                maxLength={MAX_MESSAGE_LENGTH}
                className="block w-full resize-none bg-transparent px-4 pt-4 pb-2 text-[17px] leading-[1.65] placeholder:text-[var(--muted)] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3 px-3 pb-3">
                <span className="pl-1 text-[13px] text-[var(--muted)] tabular-nums">
                  {offline ? 'You are offline' : draft.length > 3200 ? `${draft.length} of ${MAX_MESSAGE_LENGTH} characters` : ''}
                </span>
                <Button type="submit" variant="primary" disabled={!draft.trim() || disabled || offline}>
                  Read this request
                </Button>
              </div>
            </div>
          </form>

          <dl className="mt-8 flex flex-wrap gap-x-7 gap-y-3 text-[14px] text-[var(--muted)]">
            {([['confirmed', 'Confirmed by the client'], ['unclear', 'Could mean two things'], ['missing', 'Not mentioned yet']] as const).map(([status, text]) => (
              <div key={status} className="flex items-center gap-2.5">
                <dt><StatusLine status={status} /></dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:pt-[7.5rem]">
          <h2 className="text-[14px] font-semibold">No message to hand? Borrow one.</h2>
          <ul className="mt-2">
            {EXAMPLE_REQUESTS.map((ex) => (
              <li key={ex.label} className="border-b border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setDraft(ex.text)}
                  className="group w-full py-3.5 text-left transition-[padding] duration-300 ease-[var(--ease)] hover:pl-3"
                >
                  <span className="block text-[15px] font-medium transition-colors group-hover:text-[var(--link)]">{ex.label}</span>
                  <span className="mt-0.5 block text-[14px] leading-snug text-[var(--muted)]">{ex.text}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onOpenExample} className="mt-5 min-h-[44px] text-left text-[15px] font-medium text-[var(--link)] underline decoration-1 underline-offset-4 hover:decoration-2">
            Open a finished sample brief
          </button>
        </div>
      </div>
    </div>
  );
}
