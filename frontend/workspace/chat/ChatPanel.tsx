import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { motion } from 'motion/react';
import {
  Send,
  RefreshCw,
  Play,
  ArrowDown,
  WifiOff,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { countQuestionsAsked } from '@/shared/engine/progress';
import { normalizeForMatch } from '@/shared/engine/validate';
import { MAX_MESSAGE_LENGTH, type Project } from '@/shared/types';
import type { FailedTurnState } from '@/frontend/store/projectStore';
import {
  EXAMPLE_TITLE_MARKER,
  isExampleProject,
} from '@/frontend/lib/exampleProject';
import { Button } from '@/frontend/workspace/ui/Button';
import { DecisionCard } from './DecisionCard';

interface ChatPanelProps {
  project: Project;
  isBusy: boolean;
  thinkingLabel: string | null;
  slowReply: boolean;
  offline: boolean;
  failedTurn: FailedTurnState | null;
  highlightedQuote: string | null;
  highlightedMessageId: string | null;
  highlightedCardId: string | null;
  onSendMessage: (text: string) => void;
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
  onContinuePending: () => void;
  onRetryFailed: () => void;
  onRetryAi: () => void;
  onFinishEarly: () => void;
  onOpenReview: () => void;
}

function renderHighlightedText(text: string, quote: string | null): ReactNode {
  if (!quote || quote.trim().length < 2) return text;

  const lowerText = text.toLowerCase();
  const lowerQuote = quote.trim().toLowerCase();
  const exactIdx = lowerText.indexOf(lowerQuote);

  if (exactIdx !== -1) {
    return (
      <>
        {text.slice(0, exactIdx)}
        <mark className="rounded-[4px] bg-[color-mix(in_srgb,var(--br-violet-fill)_22%,transparent)] px-0.5 text-[var(--br-text)] underline decoration-[var(--br-violet-text)] decoration-2 underline-offset-4 dark:bg-[color-mix(in_srgb,var(--br-violet-fill)_42%,transparent)]">
          {text.slice(exactIdx, exactIdx + quote.trim().length)}
        </mark>
        {text.slice(exactIdx + quote.trim().length)}
      </>
    );
  }

  if (normalizeForMatch(text).includes(normalizeForMatch(quote))) {
    return (
      <mark className="rounded-[4px] bg-[color-mix(in_srgb,var(--br-violet-fill)_18%,transparent)] px-0.5 text-[var(--br-text)] underline decoration-[var(--br-violet-text)] decoration-2 underline-offset-4 dark:bg-[color-mix(in_srgb,var(--br-violet-fill)_36%,transparent)]">
        {text}
      </mark>
    );
  }

  return text;
}

export function ChatPanel({
  project,
  isBusy,
  thinkingLabel,
  slowReply,
  offline,
  failedTurn,
  highlightedQuote,
  highlightedMessageId,
  highlightedCardId,
  onSendMessage,
  onAnswerQuestion,
  onDecideSuggestion,
  onResolveConflict,
  onContinuePending,
  onRetryFailed,
  onRetryAi,
  onFinishEarly,
  onOpenReview,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [showJumpButton, setShowJumpButton] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const prevCountRef = useRef(project.messages.length + project.cards.length);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Restore draft text when a turn fails so the user never loses what they typed
  useEffect(() => {
    if (failedTurn?.draftText && !draft) {
      setDraft(failedTurn.draftText);
    }
  }, [failedTurn]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distance < 96;
    nearBottomRef.current = isNear;
    if (isNear) {
      setShowJumpButton(false);
    }
  };

  // Follow new messages/cards ONLY when user is already near bottom
  useEffect(() => {
    const currentCount = project.messages.length + project.cards.length;
    const added = currentCount > prevCountRef.current;
    prevCountRef.current = currentCount;

    if (!added && !isBusy) return;
    if (nearBottomRef.current) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else if (added) {
      setShowJumpButton(true);
    }
  }, [project.messages.length, project.cards.length, isBusy]);

  // Reset scroll anchor on project switch
  useEffect(() => {
    prevCountRef.current = project.messages.length + project.cards.length;
    setShowJumpButton(false);
    nearBottomRef.current = true;
    endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [project.id]);

  // Scroll to highlighted evidence message or answered card
  useEffect(() => {
    if (highlightedCardId) {
      const cardNode = cardRefs.current[highlightedCardId];
      if (cardNode) {
        cardNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    if (highlightedMessageId) {
      const msgNode = messageRefs.current[highlightedMessageId];
      if (msgNode) {
        msgNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [highlightedCardId, highlightedMessageId]);

  const handleJumpToLatest = () => {
    setShowJumpButton(false);
    nearBottomRef.current = true;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isBusy || offline) return;
    onSendMessage(clean);
    setDraft('');
  };

  const cardById = new Map(project.cards.map((c) => [c.id, c]));
  const renderedCardIds = new Set<string>();
  const latestApproval = project.approvals[project.approvals.length - 1];
  const changedAfterApproval =
    project.approvals.length > 0 && project.phase !== 'approved';
  const example = isExampleProject(project);
  const questionsAsked = countQuestionsAsked(project.cards);
  const showFinishEarly =
    project.phase === 'gathering' && questionsAsked >= 4 && !isBusy;

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-[var(--br-page)]">
      {/* Example banner */}
      {example && (
        <div className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-panel)] px-4 py-2 text-[13px] text-[var(--br-muted)] sm:px-6">
          <div className="mx-auto max-w-[720px]">
            <span className="font-medium text-[var(--br-text)]">
              {EXAMPLE_TITLE_MARKER}.
            </span>{' '}
            This is a separate copy you can edit or delete freely.
          </div>
        </div>
      )}

      {/* Offline banner */}
      {offline && (
        <div
          role="alert"
          className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-unclear-tint)] px-4 py-2 text-[13px] text-[var(--br-unclear)] sm:px-6"
        >
          <div className="mx-auto flex max-w-[720px] items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              You are offline. Changes stay saved in this browser; reconnect and retry to send new updates.
            </span>
          </div>
        </div>
      )}

      {/* Basic mode banner */}
      {project.mode === 'basic' && (
        <div
          role="status"
          className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-panel)] px-4 py-2 text-[13px] text-[var(--br-muted)] sm:px-6"
        >
          <div className="mx-auto flex max-w-[720px] flex-wrap items-center justify-between gap-2">
            <span>
              Basic rules mode: these questions come from built-in rules because the service did not reply in time.
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetryAi}
              disabled={isBusy || offline}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try AI mode again
            </Button>
          </div>
        </div>
      )}

      {/* Approved / Changed after approval banner */}
      {project.phase === 'approved' && latestApproval && (
        <div className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-confirmed-tint)] px-4 py-2 text-[13px] text-[var(--br-confirmed)] sm:px-6">
          <div className="mx-auto flex max-w-[720px] items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Approved version {latestApproval.version} by {latestApproval.approvedBy} ({latestApproval.role}). Any new change starts a draft version.
            </span>
          </div>
        </div>
      )}
      {changedAfterApproval && latestApproval && (
        <div className="shrink-0 border-b border-[var(--br-border)] bg-[var(--br-unclear-tint)] px-4 py-2 text-[13px] text-[var(--br-unclear)] sm:px-6">
          <div className="mx-auto flex max-w-[720px] items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Changed after approval. Frozen version {latestApproval.version} stays saved in approval history.
            </span>
          </div>
        </div>
      )}

      {/* Conversation stream */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
      >
        <div className="mx-auto w-full max-w-[720px] space-y-6">
          {project.messages.map((msg) => {
            const linkedCard = msg.cardId ? cardById.get(msg.cardId) : undefined;
            const shouldRenderCard =
              linkedCard &&
              msg.role === 'agent' &&
              !renderedCardIds.has(linkedCard.id);
            if (shouldRenderCard && linkedCard) {
              renderedCardIds.add(linkedCard.id);
            }

            const isQuoteHighlighted =
              msg.role === 'client' &&
              !highlightedCardId &&
              ((highlightedMessageId && msg.id === highlightedMessageId) ||
                (highlightedQuote &&
                  normalizeForMatch(msg.text).includes(
                    normalizeForMatch(highlightedQuote)
                  )));

            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="text-center text-[13px] text-[var(--br-muted)]"
                >
                  {msg.text}
                </div>
              );
            }

            return (
              <motion.div
                key={msg.id}
                ref={(el) => {
                  messageRefs.current[msg.id] = el;
                }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4"
              >
                {msg.role === 'client' ? (
                  <div className="flex justify-end">
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap break-words rounded-[10px] bg-[var(--br-violet-tint)] px-4 py-3 text-[15px] leading-[1.55] text-[var(--br-text)] transition-shadow duration-150 ${
                        isQuoteHighlighted
                          ? 'ring-2 ring-[var(--br-violet-fill)]'
                          : ''
                      }`}
                    >
                      {renderHighlightedText(
                        msg.text,
                        isQuoteHighlighted ? highlightedQuote : null
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Agent text sits directly on the page with no bubble */}
                    <div className="max-w-[65ch] break-words text-[15px] leading-[1.6] text-[var(--br-text)] sm:text-[16px]">
                      <p className="mb-1 text-[13px] font-medium text-[var(--br-muted)]">
                        {project.mode === 'basic'
                          ? 'BriefReady (basic rules)'
                          : 'BriefReady'}
                      </p>
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                    {shouldRenderCard && linkedCard && (
                      <div
                        ref={(el) => {
                          cardRefs.current[linkedCard.id] = el;
                        }}
                      >
                        <DecisionCard
                          card={linkedCard}
                          requirements={project.requirements}
                          disabled={isBusy || offline}
                          isHighlighted={highlightedCardId === linkedCard.id}
                          onAnswerQuestion={onAnswerQuestion}
                          onDecideSuggestion={onDecideSuggestion}
                          onResolveConflict={onResolveConflict}
                        />
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}

          {/* Orphaned cards */}
          {project.cards
            .filter((c) => !renderedCardIds.has(c.id))
            .map((card) => (
              <div
                key={card.id}
                ref={(el) => {
                  cardRefs.current[card.id] = el;
                }}
              >
                <DecisionCard
                  card={card}
                  requirements={project.requirements}
                  disabled={isBusy || offline}
                  isHighlighted={highlightedCardId === card.id}
                  onAnswerQuestion={onAnswerQuestion}
                  onDecideSuggestion={onDecideSuggestion}
                  onResolveConflict={onResolveConflict}
                />
              </div>
            ))}

          {/* Failed turn recovery with Retry */}
          {!isBusy && failedTurn && failedTurn.projectId === project.id && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[color-mix(in_srgb,var(--br-conflict)_40%,var(--br-border))] bg-[var(--br-conflict-tint)] px-4 py-3 text-[14px] text-[var(--br-conflict)]"
            >
              <div className="flex min-w-0 items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{failedTurn.message}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetryFailed}
                disabled={offline}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            </div>
          )}

          {/* Reload recovery prompt if page reloaded mid-turn */}
          {!isBusy && !failedTurn && project.pendingEvent && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--br-border)] bg-[var(--br-panel)] px-4 py-3 text-[14px]">
              <span className="text-[var(--br-text)]">
                Your last update is saved locally. Run the next step when you are ready.
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={onContinuePending}
                disabled={offline}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Continue
              </Button>
            </div>
          )}

          {/* Review-ready inline prompt */}
          {!isBusy && project.phase === 'review' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[color-mix(in_srgb,var(--br-violet-fill)_30%,var(--br-border))] bg-[var(--br-violet-tint)] px-4 py-3 text-[14px]">
              <span className="text-[var(--br-text)]">
                Enough decisions are settled to review and approve this brief.
              </span>
              <Button variant="primary" size="sm" onClick={onOpenReview}>
                Review brief
              </Button>
            </div>
          )}

          {/* Typing indicator (only looping animation in the app) */}
          {isBusy && thinkingLabel && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2.5 text-[14px] text-[var(--br-muted)]"
            >
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--br-violet-text)]" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--br-violet-text)]" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--br-violet-text)]" />
              </span>
              <span>
                {thinkingLabel}
                {slowReply ? ' — Taking longer than usual' : ''}
              </span>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Floating "New question" scroll jump button */}
      {showJumpButton && (
        <div className="pointer-events-none absolute right-0 bottom-24 left-0 flex justify-center">
          <button
            type="button"
            onClick={handleJumpToLatest}
            className="br-overlay-shadow pointer-events-auto inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--br-border)] bg-[var(--br-raised)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--br-violet-text)] transition-colors hover:bg-[var(--br-violet-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            New question
          </button>
        </div>
      )}

      {/* Always-active composer with mobile keyboard & safe-area support */}
      <form
        onSubmit={handleSubmit}
        className="br-safe-bottom shrink-0 border-t border-[var(--br-border)] bg-[var(--br-page)] px-4 pt-3 sm:px-6"
      >
        <div className="mx-auto w-full max-w-[720px]">
          {showFinishEarly && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--br-muted)]">
              <span className="tabular-nums">
                {questionsAsked} questions asked so far.
              </span>
              <button
                type="button"
                onClick={onFinishEarly}
                className="font-medium text-[var(--br-violet-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
              >
                Finish with what we have
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-[8px] border border-[var(--br-border)] bg-[var(--br-raised)] px-3 py-2 focus-within:border-[var(--br-violet-fill)] focus-within:ring-1 focus-within:ring-[var(--br-violet-fill)]">
            <label htmlFor="chat-composer" className="sr-only">
              Add or change a requirement
            </label>
            <textarea
              id="chat-composer"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder={
                offline
                  ? 'Reconnect to send a message'
                  : 'Add a detail, change a decision, or ask a question'
              }
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              className="max-h-36 min-h-[26px] flex-1 resize-none bg-transparent text-[16px] leading-relaxed text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:outline-none sm:text-[15px]"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={!draft.trim() || isBusy || offline}
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
          {draft.length > 3200 && (
            <p className="mt-1 text-right text-[13px] text-[var(--br-muted)] tabular-nums">
              {draft.length} / {MAX_MESSAGE_LENGTH} characters
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
