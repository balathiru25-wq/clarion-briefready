import { X } from 'lucide-react';
import type { LogEntry } from '@/shared/types';
import { Dialog } from '@/frontend/workspace/ui/Dialog';

interface ActivityDrawerProps {
  open: boolean;
  log: LogEntry[];
  useBasicMode: boolean;
  onToggleBasicMode: () => void;
  onClose: () => void;
}

const DECISION_LABELS: Record<LogEntry['decision'], string> = {
  ask: 'Asked question',
  suggest: 'Suggested addition',
  resolve_conflict: 'Asked to resolve conflict',
  finish: 'Moved to review',
  blocked: 'Blocked by rule check',
  fallback: 'Switched to basic rules',
};

export function ActivityDrawer({
  open,
  log,
  useBasicMode,
  onToggleBasicMode,
  onClose,
}: ActivityDrawerProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      titleId="activity-drawer-title"
      descriptionId="activity-drawer-desc"
      variant="drawer"
      maxWidthClass="max-w-md"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--br-border)] bg-[var(--br-page)] px-5 py-4">
        <div>
          <h2
            id="activity-drawer-title"
            className="font-display text-[20px] font-semibold leading-snug text-[var(--br-text)]"
          >
            Agent activity
          </h2>
          <p
            id="activity-drawer-desc"
            className="mt-0.5 text-[13px] text-[var(--br-muted)]"
          >
            Plain-language record of what was observed, decided, and blocked.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close activity drawer"
          className="inline-flex h-11 w-11 shrink-0 sm:h-8 sm:w-8 items-center justify-center rounded-[8px] text-[var(--br-muted)] hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-panel)] px-5 py-3.5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="use-basic-mode-toggle"
              className="block text-[14px] font-medium text-[var(--br-text)]"
            >
              Use basic rules mode
            </label>
            <p className="mt-0.5 text-[13px] text-[var(--br-muted)]">
              Use built-in rules for upcoming turns instead of the language model.
            </p>
          </div>
          <button
            id="use-basic-mode-toggle"
            type="button"
            role="switch"
            aria-checked={useBasicMode}
            onClick={onToggleBasicMode}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--br-panel)] ${
              useBasicMode
                ? 'border-[var(--br-violet-fill)] bg-[var(--br-violet-fill)]'
                : 'border-[var(--br-border)] bg-[var(--br-border)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-150 ${
                useBasicMode ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--br-page)] px-5 py-4">
        {log.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-[var(--br-muted)]">
            No decisions recorded yet for this project.
          </p>
        ) : (
          <ol className="divide-y divide-[var(--br-border)]">
            {[...log].reverse().map((entry) => (
              <li key={entry.id} className="py-4 first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums">
                  <span className="font-medium text-[var(--br-text)]">
                    {DECISION_LABELS[entry.decision]}
                  </span>
                  <span className="text-[var(--br-muted)]">
                    Turn {entry.turn} ·{' '}
                    {new Date(entry.at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
                  <span className="font-medium text-[var(--br-text)]">
                    Observed:{' '}
                  </span>
                  {entry.observed}
                </p>
                <p className="mt-1 text-[14px] leading-relaxed text-[var(--br-muted)]">
                  <span className="font-medium text-[var(--br-text)]">
                    Why:{' '}
                  </span>
                  {entry.reason}
                </p>
                <p className="mt-1 text-[13px] text-[var(--br-muted)]">
                  Event: {entry.event}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Dialog>
  );
}
