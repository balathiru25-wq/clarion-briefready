import { useRef, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  AlertTriangle,
  Pencil,
} from 'lucide-react';
import { getImpact } from '@/shared/engine/impact';
import {
  CATEGORY_LABELS,
  SPECIAL_OPTION_OTHER,
  SPECIAL_OPTION_UNSURE,
  type Card,
  type Requirement,
} from '@/shared/types';
import { Button } from '@/frontend/workspace/ui/Button';
import { Dialog } from '@/frontend/workspace/ui/Dialog';

interface DecisionCardProps {
  card: Card;
  requirements: Requirement[];
  disabled?: boolean;
  isHighlighted?: boolean;
  onAnswerQuestion: (
    cardId: string,
    payload: { selected: string[]; customText: string | null; deferred: boolean },
    options?: { isEdit?: boolean }
  ) => void;
  onDecideSuggestion: (
    cardId: string,
    decision: 'accept' | 'change' | 'reject',
    customText?: string,
    options?: { isEdit?: boolean }
  ) => void;
  onResolveConflict: (
    cardId: string,
    resolution: 'keep_a' | 'keep_b' | 'explain',
    customText?: string,
    options?: { isEdit?: boolean }
  ) => void;
}

interface PendingImpactAction {
  removedNames: string[];
  secondLookNames: string[];
  execute: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/** Accessible filled control visual paired with a real sr-only radio or checkbox. */
function OptionControl({
  type,
  checked,
}: {
  type: 'radio' | 'checkbox';
  checked: boolean;
}) {
  if (type === 'radio') {
    return (
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'border-[var(--br-violet-fill)] bg-[var(--br-violet-fill)]'
            : 'border-[var(--br-muted)]/60 bg-transparent'
        }`}
      >
        {checked && <span className="h-2 w-2 rounded-full bg-white" />}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150 ${
        checked
          ? 'border-[var(--br-violet-fill)] bg-[var(--br-violet-fill)] text-white'
          : 'border-[var(--br-muted)]/60 bg-transparent'
      }`}
    >
      {checked && <Check className="h-3 w-3 stroke-[2.75]" />}
    </span>
  );
}

export function DecisionCard({
  card,
  requirements,
  disabled,
  isHighlighted,
  onAnswerQuestion,
  onDecideSuggestion,
  onResolveConflict,
}: DecisionCardProps) {
  const [editing, setEditing] = useState(false);

  // Local draft selection (choosing an option NEVER auto-submits!)
  const [selected, setSelected] = useState<string[]>([]);
  const [otherChecked, setOtherChecked] = useState(false);
  const [unsureChecked, setUnsureChecked] = useState(false);
  const [customText, setCustomText] = useState('');

  // Suggestion & conflict drafts
  const [suggestionChoice, setSuggestionChoice] = useState<
    'accept' | 'change' | 'reject' | null
  >(null);
  const [conflictChoice, setConflictChoice] = useState<
    'keep_a' | 'keep_b' | 'explain' | null
  >(null);

  // Edit impact confirmation dialog state
  const [impactPending, setImpactPending] = useState<PendingImpactAction | null>(
    null
  );

  const cardRef = useRef<HTMLDivElement>(null);

  const isMulti = card.select === 'many';
  const showInteractive = card.status === 'open' || editing;

  const beginEdit = () => {
    const prev = card.answer;
    if (card.kind === 'question') {
      if (prev) {
        const hadOther =
          prev.selected.includes(SPECIAL_OPTION_OTHER) || Boolean(prev.customText);
        const hadUnsure = prev.deferred;
        setUnsureChecked(hadUnsure);
        setOtherChecked(hadOther && !hadUnsure);
        setCustomText(prev.customText ?? '');
        setSelected(
          prev.selected.filter(
            (s) => s !== SPECIAL_OPTION_OTHER && s !== SPECIAL_OPTION_UNSURE
          )
        );
      } else {
        setSelected([]);
        setOtherChecked(false);
        setUnsureChecked(false);
        setCustomText('');
      }
    } else if (card.kind === 'suggestion') {
      setSuggestionChoice(
        prev?.decision === 'accept' ||
          prev?.decision === 'change' ||
          prev?.decision === 'reject'
          ? prev.decision
          : null
      );
      setCustomText(prev?.customText ?? '');
    } else if (card.kind === 'conflict') {
      setConflictChoice(
        prev?.decision === 'keep_a' ||
          prev?.decision === 'keep_b' ||
          prev?.decision === 'explain'
          ? prev.decision
          : null
      );
      setCustomText(prev?.customText ?? '');
    }
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setImpactPending(null);
  };

  const runWithImpactCheck = (execute: () => void) => {
    if (!editing) {
      execute();
      return;
    }

    const impact = getImpact(
      {
        id: 'tmp',
        schemaVersion: 1,
        title: '',
        siteType: 'other',
        messages: [],
        requirements,
        cards: [],
        conflicts: [],
        rejectedTopics: requirements
          .filter((r) => r.status === 'rejected')
          .map((r) => r.topic),
        log: [],
        approvals: [],
        phase: 'gathering',
        revision: 0,
        mode: 'ai',
        pendingEvent: null,
        createdAt: '',
        updatedAt: '',
      },
      card.topic
    );
    const reqByTopic = new Map(requirements.map((r) => [r.topic, r]));
    const removedNames = impact.removed
      .map((t) => reqByTopic.get(t)?.title)
      .filter((t): t is string => Boolean(t));
    const secondLookNames = impact.recheck
      .map((t) => reqByTopic.get(t)?.title)
      .filter((t): t is string => Boolean(t));

    if (removedNames.length === 0 && secondLookNames.length === 0) {
      setEditing(false);
      execute();
      return;
    }

    setImpactPending({
      removedNames,
      secondLookNames,
      execute: () => {
        setImpactPending(null);
        setEditing(false);
        execute();
      },
    });
  };

  // Collapsed answered card (220ms transition, flat — NOT raised)
  if (card.status === 'answered' && card.answer && !editing) {
    return (
      <motion.div
        initial={{ opacity: 0.4, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`flex items-center justify-between gap-3 rounded-[10px] border px-4 py-2.5 text-[14px] transition-colors duration-200 ${
          isHighlighted
            ? 'border-[var(--br-violet-fill)] bg-[var(--br-violet-tint)]'
            : 'border-[var(--br-border)] bg-[var(--br-panel)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              isHighlighted
                ? 'text-[var(--br-violet-text)]'
                : 'text-[var(--br-confirmed)]'
            }`}
            aria-hidden="true"
          />
          <span className="min-w-0 truncate text-[var(--br-muted)]">
            <span className="font-medium text-[var(--br-text)]">
              {card.title}:
            </span>{' '}
            {card.answer.summary}
          </span>
        </div>
        <button
          type="button"
          onClick={beginEdit}
          disabled={disabled}
          className="inline-flex min-h-[44px] sm:min-h-[30px] shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[13px] font-medium text-[var(--br-violet-text)] transition-colors hover:bg-[var(--br-violet-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)] disabled:opacity-50"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </button>
      </motion.div>
    );
  }

  if (card.status === 'superseded' && !editing) {
    return (
      <div className="rounded-[10px] border border-[var(--br-border)] bg-[var(--br-panel)] px-4 py-2 text-[13px] text-[var(--br-muted)]">
        <span className="break-words">Replaced — {card.title}</span>
      </div>
    );
  }

  // Conflict card (raised)
  if (card.kind === 'conflict' && showInteractive) {
    const canContinue =
      conflictChoice === 'keep_a' ||
      conflictChoice === 'keep_b' ||
      (conflictChoice === 'explain' && customText.trim().length > 0);

    const handleConflictSubmit = () => {
      if (!conflictChoice || !canContinue || disabled) return;
      const chosen = conflictChoice;
      const note = customText.trim();
      runWithImpactCheck(() =>
        onResolveConflict(
          card.id,
          chosen,
          chosen === 'explain' ? note : undefined,
          editing ? { isEdit: true } : undefined
        )
      );
    };

    const submitLabel =
      editing || conflictChoice === 'explain'
        ? 'Change and update brief'
        : 'Add to brief';

    return (
      <>
        <motion.div
          ref={cardRef}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="br-card-shadow rounded-[10px] border border-[color-mix(in_srgb,var(--br-conflict)_45%,var(--br-border))] bg-[var(--br-raised)] overflow-hidden"
        >
          <div className="px-5 pt-5 pb-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--br-conflict)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Conflict
              </span>
              <span aria-hidden="true" className="text-[var(--br-muted)]">·</span>
              <span className="text-[var(--br-muted)]">
                {CATEGORY_LABELS[card.category]}
              </span>
            </div>
            <h3 className="mt-2 font-display text-[20px] font-semibold leading-[1.3] tracking-[-0.01em] text-[var(--br-text)]">
              {card.prompt}
            </h3>
            {card.why && (
              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
                {card.why}
              </p>
            )}
            <p className="mt-3 rounded-[8px] bg-[var(--br-conflict-tint)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--br-text)]">
              <span className="font-semibold text-[var(--br-conflict)]">
                If nobody asks:{' '}
              </span>
              {card.risk}
            </p>
          </div>

          <fieldset
            className="divide-y divide-[var(--br-border)] border-y border-[var(--br-border)]"
            disabled={disabled}
          >
            <legend className="sr-only">Choose how to resolve this conflict</legend>
            {card.options.slice(0, 2).map((opt, idx) => {
              const key = idx === 0 ? 'keep_a' : 'keep_b';
              const checked = conflictChoice === key;
              return (
                <label
                  key={key}
                  className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
                    checked
                      ? 'bg-[var(--br-violet-tint)]'
                      : 'hover:bg-[var(--br-panel)]'
                  }`}
                >
                  <input
                    type="radio"
                    name={`conflict-${card.id}`}
                    checked={checked}
                    onChange={() => setConflictChoice(key)}
                    className="sr-only"
                  />
                  <OptionControl type="radio" checked={checked} />
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-[15px] font-medium leading-snug text-[var(--br-text)]">
                      {opt.label}
                    </div>
                    <div className="mt-1 text-[13px] leading-relaxed text-[var(--br-muted)]">
                      <span className="font-medium text-[var(--br-text)]">
                        This means:{' '}
                      </span>
                      {opt.consequence}
                    </div>
                  </div>
                </label>
              );
            })}

            <label
              className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
                conflictChoice === 'explain'
                  ? 'bg-[var(--br-violet-tint)]'
                  : 'hover:bg-[var(--br-panel)]'
              }`}
            >
              <input
                type="radio"
                name={`conflict-${card.id}`}
                checked={conflictChoice === 'explain'}
                onChange={() => setConflictChoice('explain')}
                className="sr-only"
              />
              <OptionControl type="radio" checked={conflictChoice === 'explain'} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-medium leading-snug text-[var(--br-text)]">
                  Explain what should win instead
                </div>
                {conflictChoice === 'explain' && (
                  <input
                    type="text"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="Explain how both requirements should work together"
                    aria-label="Custom conflict resolution"
                    className="mt-2.5 w-full rounded-[8px] border border-[var(--br-border)] bg-[var(--br-page)] px-3 py-2 text-[15px] text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:border-[var(--br-violet-fill)] focus:outline-none focus:ring-1 focus:ring-[var(--br-violet-fill)]"
                  />
                )}
              </div>
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5">
            {editing && (
              <Button variant="ghost" size="sm" onClick={cancelEdit}>
                Keep my answer
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!canContinue || disabled}
              onClick={handleConflictSubmit}
            >
              {submitLabel}
            </Button>
          </div>
        </motion.div>

        <ImpactConfirmDialog
          impact={impactPending}
          onKeep={cancelEdit}
          onConfirm={() => impactPending?.execute()}
        />
      </>
    );
  }

  // Suggestion card (raised)
  if (card.kind === 'suggestion' && showInteractive) {
    const canContinue =
      suggestionChoice === 'accept' ||
      suggestionChoice === 'reject' ||
      (suggestionChoice === 'change' && customText.trim().length > 0);

    const handleSuggestionSubmit = () => {
      if (!suggestionChoice || !canContinue || disabled) return;
      const chosen = suggestionChoice;
      const note = customText.trim();
      runWithImpactCheck(() =>
        onDecideSuggestion(
          card.id,
          chosen,
          chosen === 'change' ? note : undefined,
          editing ? { isEdit: true } : undefined
        )
      );
    };

    const submitLabel =
      suggestionChoice === 'reject'
        ? 'Skip suggestion'
        : editing || suggestionChoice === 'change'
        ? 'Change and update brief'
        : 'Add to brief';

    return (
      <>
        <motion.div
          ref={cardRef}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="br-card-shadow rounded-[10px] border border-[var(--br-border)] bg-[var(--br-raised)] overflow-hidden"
        >
          <div className="px-5 pt-5 pb-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--br-muted)]">
              <span className="font-medium text-[var(--br-violet-text)]">
                Optional suggestion
              </span>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS[card.category]}</span>
            </div>
            <h3 className="mt-2 font-display text-[20px] font-semibold leading-[1.3] tracking-[-0.01em] text-[var(--br-text)]">
              {card.title}
            </h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--br-text)]">
              {card.prompt}
            </p>
            {card.why && (
              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
                {card.why}
              </p>
            )}
            {card.risk && (
              <p className="mt-3 rounded-[8px] bg-[var(--br-panel)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--br-muted)]">
                <span className="font-medium text-[var(--br-text)]">
                  If nobody asks:{' '}
                </span>
                {card.risk}
              </p>
            )}
          </div>

          <fieldset
            className="divide-y divide-[var(--br-border)] border-y border-[var(--br-border)]"
            disabled={disabled}
          >
            <legend className="sr-only">Decide on this suggestion</legend>
            {[
              {
                key: 'accept' as const,
                label: 'Yes, add it',
                means: 'Adds this item as extra scope in your brief.',
              },
              {
                key: 'change' as const,
                label: 'Change it',
                means: 'Adds your adjusted wording as extra scope.',
              },
              {
                key: 'reject' as const,
                label: 'No thanks',
                means: 'Skips this topic and never suggests it again.',
              },
            ].map((item) => {
              const checked = suggestionChoice === item.key;
              return (
                <label
                  key={item.key}
                  className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
                    checked
                      ? 'bg-[var(--br-violet-tint)]'
                      : 'hover:bg-[var(--br-panel)]'
                  }`}
                >
                  <input
                    type="radio"
                    name={`suggestion-${card.id}`}
                    checked={checked}
                    onChange={() => setSuggestionChoice(item.key)}
                    className="sr-only"
                  />
                  <OptionControl type="radio" checked={checked} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-medium leading-snug text-[var(--br-text)]">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[13px] leading-relaxed text-[var(--br-muted)]">
                      <span className="font-medium text-[var(--br-text)]">
                        This means:{' '}
                      </span>
                      {item.means}
                    </div>
                    {item.key === 'change' && checked && (
                      <input
                        type="text"
                        value={customText}
                        onChange={(e) => setCustomText(e.target.value)}
                        placeholder="Describe how you would adjust this feature"
                        aria-label="Adjust suggestion"
                        className="mt-2.5 w-full rounded-[8px] border border-[var(--br-border)] bg-[var(--br-page)] px-3 py-2 text-[15px] text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:border-[var(--br-violet-fill)] focus:outline-none focus:ring-1 focus:ring-[var(--br-violet-fill)]"
                      />
                    )}
                  </div>
                </label>
              );
            })}
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5">
            {editing && (
              <Button variant="ghost" size="sm" onClick={cancelEdit}>
                Keep my answer
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!canContinue || disabled}
              onClick={handleSuggestionSubmit}
            >
              {submitLabel}
            </Button>
          </div>
        </motion.div>

        <ImpactConfirmDialog
          impact={impactPending}
          onKeep={cancelEdit}
          onConfirm={() => impactPending?.execute()}
        />
      </>
    );
  }

  // Question card (the raised object in the chat)
  // Order: (1) question prompt, (2) one line of "why", (3) "If nobody asks" risk line, (4) full-width option rows
  const handleToggleOption = (label: string) => {
    setUnsureChecked(false);
    if (isMulti) {
      setSelected((prev) =>
        prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
      );
    } else {
      setSelected([label]);
      setOtherChecked(false);
    }
  };

  const handleToggleOther = () => {
    setUnsureChecked(false);
    if (isMulti) {
      setOtherChecked((prev) => !prev);
    } else {
      setSelected([]);
      setOtherChecked(true);
    }
  };

  const handleToggleUnsure = () => {
    if (unsureChecked) {
      setUnsureChecked(false);
    } else {
      setUnsureChecked(true);
      setSelected([]);
      setOtherChecked(false);
    }
  };

  // Number keys 1-5 select option ONLY when focus is inside card and NOT typing
  const handleCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || isTypingTarget(e.target)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '5') {
      const idx = Number(e.key) - 1;
      const opt = card.options[idx];
      if (opt) {
        e.preventDefault();
        handleToggleOption(opt.label);
      }
    }
  };

  const hasValidOther = !otherChecked || customText.trim().length > 0;
  const selectionCount = selected.length + (otherChecked ? 1 : 0);
  const canContinue = unsureChecked || (selectionCount > 0 && hasValidOther);

  const handleContinue = () => {
    if (!canContinue || disabled) return;

    const payload = unsureChecked
      ? { selected: [SPECIAL_OPTION_UNSURE], customText: null, deferred: true }
      : {
          selected: otherChecked
            ? [...selected, SPECIAL_OPTION_OTHER]
            : selected,
          customText: otherChecked ? customText.trim() : null,
          deferred: false,
        };

    runWithImpactCheck(() =>
      onAnswerQuestion(card.id, payload, editing ? { isEdit: true } : undefined)
    );
  };

  const submitLabel = editing
    ? 'Change and update brief'
    : unsureChecked
    ? 'Mark to be confirmed'
    : 'Add to brief';

  return (
    <>
      <motion.div
        ref={cardRef}
        onKeyDown={handleCardKeyDown}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="br-card-shadow overflow-hidden rounded-[10px] border border-[var(--br-border)] bg-[var(--br-raised)]"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--br-muted)]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-medium text-[var(--br-text)]">
                {CATEGORY_LABELS[card.category]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isMulti ? 'Choose one or more' : 'Choose one'}</span>
              {editing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--br-violet-text)]">
                    Editing answer
                  </span>
                </>
              )}
            </div>
            {isMulti && selectionCount > 0 && (
              <span className="font-medium text-[var(--br-violet-text)] tabular-nums">
                {selectionCount} selected
              </span>
            )}
          </div>

          {/* 1. Question (20px semibold) */}
          <h3 className="mt-2 font-display text-[20px] font-semibold leading-[1.3] tracking-[-0.01em] text-[var(--br-text)]">
            {card.prompt}
          </h3>

          {/* 2. One line of "why" */}
          {card.why && (
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
              {card.why}
            </p>
          )}

          {/* 3. "If nobody asks" risk line */}
          {card.risk && (
            <p className="mt-3 rounded-[8px] bg-[var(--br-panel)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--br-muted)]">
              <span className="font-medium text-[var(--br-text)]">
                If nobody asks:{' '}
              </span>
              {card.risk}
            </p>
          )}
        </div>

        {/* 4. Full-width option rows separated by thin lines */}
        <fieldset
          className="divide-y divide-[var(--br-border)] border-y border-[var(--br-border)]"
          disabled={disabled}
        >
          <legend className="sr-only">{card.prompt}</legend>
          {card.options.map((opt, idx) => {
            const isPicked = !unsureChecked && selected.includes(opt.label);
            return (
              <label
                key={opt.label}
                className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
                  isPicked
                    ? 'bg-[var(--br-violet-tint)]'
                    : 'hover:bg-[var(--br-panel)]'
                }`}
              >
                <input
                  type={isMulti ? 'checkbox' : 'radio'}
                  name={`q-${card.id}`}
                  checked={isPicked}
                  onChange={() => handleToggleOption(opt.label)}
                  className="sr-only"
                />
                <OptionControl type={isMulti ? 'checkbox' : 'radio'} checked={isPicked} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words text-[15px] font-medium leading-snug text-[var(--br-text)]">
                      {opt.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden shrink-0 text-[13px] text-[var(--br-muted)] tabular-nums sm:inline"
                    >
                      {idx + 1}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-[14px] leading-relaxed text-[var(--br-muted)]">
                    {opt.explain}
                  </p>
                  <p className="mt-1 break-words text-[13px] leading-relaxed text-[var(--br-muted)]">
                    <span className="font-medium text-[var(--br-text)]">
                      This means:{' '}
                    </span>
                    {opt.consequence}
                  </p>
                </div>
              </label>
            );
          })}

          {/* Code-appended: Something else */}
          <label
            className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
              otherChecked && !unsureChecked
                ? 'bg-[var(--br-violet-tint)]'
                : 'hover:bg-[var(--br-panel)]'
            }`}
          >
            <input
              type={isMulti ? 'checkbox' : 'radio'}
              name={`q-${card.id}`}
              checked={otherChecked && !unsureChecked}
              onChange={handleToggleOther}
              className="sr-only"
            />
            <OptionControl
              type={isMulti ? 'checkbox' : 'radio'}
              checked={otherChecked && !unsureChecked}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium leading-snug text-[var(--br-text)]">
                {SPECIAL_OPTION_OTHER}
              </div>
              <div className="mt-0.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
                Write your own answer in plain language.
              </div>
              {otherChecked && !unsureChecked && (
                <input
                  type="text"
                  autoFocus
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customText.trim()) {
                      e.preventDefault();
                      handleContinue();
                    }
                  }}
                  placeholder="Describe your preference"
                  aria-label="Custom answer text"
                  className="mt-2.5 w-full rounded-[8px] border border-[var(--br-border)] bg-[var(--br-page)] px-3 py-2 text-[15px] text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:border-[var(--br-violet-fill)] focus:outline-none focus:ring-1 focus:ring-[var(--br-violet-fill)]"
                />
              )}
            </div>
          </label>

          {/* Code-appended: I'm not sure */}
          <label
            className={`flex min-h-[48px] w-full cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--br-violet-fill)] ${
              unsureChecked
                ? 'bg-[var(--br-violet-tint)]'
                : 'hover:bg-[var(--br-panel)]'
            }`}
          >
            <input
              type={isMulti ? 'checkbox' : 'radio'}
              name={`q-${card.id}`}
              checked={unsureChecked}
              onChange={handleToggleUnsure}
              className="sr-only"
            />
            <OptionControl
              type={isMulti ? 'checkbox' : 'radio'}
              checked={unsureChecked}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium leading-snug text-[var(--br-text)]">
                {SPECIAL_OPTION_UNSURE}
              </div>
              <div className="mt-0.5 text-[14px] leading-relaxed text-[var(--br-muted)]">
                Listed as To be confirmed so we can keep moving.
              </div>
            </div>
          </label>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
          <span className="hidden text-[13px] text-[var(--br-muted)] sm:inline">
            Keys 1–{Math.min(5, card.options.length)} select an option
          </span>
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            {editing && (
              <Button variant="ghost" size="sm" onClick={cancelEdit}>
                Keep my answer
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!canContinue || disabled}
              onClick={handleContinue}
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      </motion.div>

      <ImpactConfirmDialog
        impact={impactPending}
        onKeep={cancelEdit}
        onConfirm={() => impactPending?.execute()}
      />
    </>
  );
}

function ImpactConfirmDialog({
  impact,
  onKeep,
  onConfirm,
}: {
  impact: PendingImpactAction | null;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={impact !== null}
      onClose={onKeep}
      titleId="edit-impact-title"
      descriptionId="edit-impact-desc"
      maxWidthClass="max-w-md"
    >
      <div className="p-6">
        <h2
          id="edit-impact-title"
          className="font-display text-[20px] font-semibold leading-snug text-[var(--br-text)]"
        >
          Confirm answer change
        </h2>
        <div
          id="edit-impact-desc"
          className="mt-3 space-y-2 text-[15px] leading-relaxed text-[var(--br-muted)]"
        >
          {impact && impact.removedNames.length > 0 && (
            <p>
              <span className="font-medium text-[var(--br-text)]">
                Changing this removes:{' '}
              </span>
              {impact.removedNames.join(', ')}.
            </p>
          )}
          {impact && impact.secondLookNames.length > 0 && (
            <p>
              <span className="font-medium text-[var(--br-text)]">
                Needs a second look:{' '}
              </span>
              {impact.secondLookNames.join(', ')}.
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onKeep}>
            Keep my answer
          </Button>
          <Button variant="primary" size="sm" onClick={onConfirm}>
            Change and update brief
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
