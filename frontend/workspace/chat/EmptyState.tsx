import { ArrowRight, FileText } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { MAX_MESSAGE_LENGTH } from '@/shared/types';
import { EXAMPLE_TITLE_MARKER } from '@/frontend/lib/exampleProject';
import { Button } from '@/frontend/workspace/ui/Button';

interface EmptyStateProps {
  onSend: (text: string) => void;
  onOpenExample: () => void;
  disabled?: boolean;
  offline?: boolean;
}

const EXAMPLE_REQUESTS = [
  {
    label: 'Bakery ordering',
    text: 'I need a modern bakery website with online ordering and pickup scheduling.',
  },
  {
    label: 'Clinic appointments',
    text: 'We want a clean clinic website where patients can view services and book appointments online.',
  },
  {
    label: 'Wedding photographer portfolio',
    text: 'I need a wedding photographer portfolio with curated galleries and an inquiry form for couples.',
  },
  {
    label: 'Gym memberships',
    text: 'Build a local gym website showing class schedules, trainers, and online memberships.',
  },
];

export function EmptyState({
  onSend,
  onOpenExample,
  disabled,
  offline,
}: EmptyStateProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || disabled || offline) return;
    onSend(clean);
    setDraft('');
  };

  return (
    <div className="flex h-full flex-col items-center justify-start overflow-y-auto bg-[var(--br-page)] px-5 py-10 sm:justify-center sm:px-6">
      <div className="w-full max-w-[720px]">
        <p className="text-[13px] font-medium text-[var(--br-muted)]">
          BriefReady by Team Clarion
        </p>
        <h1 className="mt-2 font-display text-[22px] font-semibold leading-[1.28] tracking-[-0.015em] text-[var(--br-text)] sm:text-[28px]">
          Turn a vague website request into an agreed project brief.
        </h1>
        <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-[var(--br-muted)]">
          Every line in the brief stays linked to the client&rsquo;s exact words or chosen answer.
        </p>

        <form onSubmit={handleSubmit} className="mt-6">
          <label htmlFor="empty-composer" className="sr-only">
            Describe the website you need
          </label>
          <div className="overflow-hidden rounded-[10px] border border-[var(--br-border)] bg-[var(--br-raised)] focus-within:border-[var(--br-violet-fill)] focus-within:ring-1 focus-within:ring-[var(--br-violet-fill)]">
            <textarea
              id="empty-composer"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder="Describe the website you need — goal, audience, key pages, or deadline"
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[16px] leading-relaxed text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:outline-none sm:text-[15px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--br-border)] px-3.5 py-2.5">
              <span className="text-[13px] text-[var(--br-muted)] tabular-nums">
                {draft.length > 3200
                  ? `${draft.length} / ${MAX_MESSAGE_LENGTH} characters`
                  : 'Enter to send · Shift+Enter for new line'}
              </span>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!draft.trim() || disabled || offline}
              >
                Start brief
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </form>

        <div className="mt-7">
          <p className="text-[13px] font-medium text-[var(--br-muted)]">
            Start from an example request
          </p>
          <div className="mt-2 divide-y divide-[var(--br-border)] border-y border-[var(--br-border)]">
            {EXAMPLE_REQUESTS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => setDraft(ex.text)}
                className="flex min-h-[48px] w-full flex-col gap-0.5 py-3 text-left transition-colors duration-150 hover:bg-[var(--br-panel)] focus-visible:bg-[var(--br-violet-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--br-violet-fill)] sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:px-2"
              >
                <span className="shrink-0 text-[15px] font-medium text-[var(--br-text)]">
                  {ex.label}
                </span>
                <span className="min-w-0 truncate text-[14px] text-[var(--br-muted)]">
                  {ex.text}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 text-[13px] text-[var(--br-muted)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>1. Describe the website</span>
            <span aria-hidden="true">·</span>
            <span>2. Answer one decision at a time</span>
            <span aria-hidden="true">·</span>
            <span>3. Review and approve</span>
          </div>
          <button
            type="button"
            onClick={onOpenExample}
            className="inline-flex min-h-[44px] sm:min-h-0 shrink-0 items-center gap-1.5 text-left font-medium text-[var(--br-violet-text)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Dental Clinic ({EXAMPLE_TITLE_MARKER})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
