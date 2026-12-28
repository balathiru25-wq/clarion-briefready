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
  aiConnected: boolean;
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

type Phrase = { quote: string; status: 'confirmed' | 'unclear' };

/** Underlines the client's own words by status, and fills in the one being pointed at. */
function renderClientText(text: string, phrases: Phrase[], active: string | null): ReactNode {
  const lower = text.toLowerCase();
  const spans = [...phrases, ...(active ? [{ quote: active, status: 'confirmed' as const }] : [])]
    .map((p) => ({ ...p, at: lower.indexOf(p.quote.trim().toLowerCase()), length: p.quote.trim().length }))
    .filter((p) => p.at !== -1 && p.length > 1)
    .sort((a, b) => a.at - b.at || b.length - a.length);
  const out: ReactNode[] = [];
  let end = 0;
  for (const span of spans) {
    if (span.at < end) continue;
    const words = text.slice(span.at, span.at + span.length);
    const isActive = active?.trim().toLowerCase() === words.toLowerCase();
    out.push(
      text.slice(end, span.at),
      <mark
        key={span.at}
        title={span.status === 'unclear' ? 'Unclear: could mean different things' : 'Confirmed by these words'}
        className={`mark mark-${span.status} rounded-[2px] transition-colors duration-300 ${isActive ? 'bg-[var(--unclear-tint)]' : ''}`}
      >
        {words}
      </mark>
    );
    end = span.at + span.length;
  }
  out.push(text.slice(end));
  return out;
}

export function ChatPanel({
  project,
  aiConnected,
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
    const openCard = project.cards.find((c) => c.status === 'open');
    const cardNode = openCard ? cardRefs.current[openCard.id] : null;
    const atCard = cardNode ? cardNode.getBoundingClientRect().top - el.getBoundingClientRect().top < el.clientHeight * 0.5 : false;
    const isNear = distance < 96 || atCard;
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
      // Show a new question from its first line, even when the card is taller than the screen.
      const openCard = isBusy ? undefined : project.cards.find((c) => c.status === 'open');
      const node = openCard ? cardRefs.current[openCard.id] : null;
      const tall = node && scrollRef.current && node.offsetHeight > scrollRef.current.clientHeight - 90;
      if (node && tall) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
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

  const phrases = project.requirements.flatMap((r): Phrase[] =>
    r.source.kind === 'client_quote' && r.source.quote && (r.status === 'confirmed' || r.status === 'unclear')
      ? [{ quote: r.source.quote, status: r.status }]
      : []
  );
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
    <div className="relative flex h-full min-h-0 flex-col bg-[var(--page)]">
      {/* Example banner */}
      {example && (
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-[13px] text-[var(--muted)] sm:px-6">
          <div className="mx-auto max-w-[720px]">
            <span className="font-medium text-[var(--text)]">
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
          className="shrink-0 border-b border-[var(--border)] bg-[var(--unclear-tint)] px-4 py-2 text-[13px] text-[var(--unclear)] sm:px-6"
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
      {aiConnected && project.mode === 'basic' && (
        <div
          role="status"
          className="shrink-0 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 text-[13px] text-[var(--muted)] sm:px-6"
        >
          <div className="mx-auto flex max-w-[720px] flex-wrap items-center justify-between gap-2">
            <span>
              The AI did not reply, so built-in rules are asking the questions for now.
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetryAi}
              disabled={isBusy || offline}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try the AI again
            </Button>
          </div>
        </div>
      )}

      {/* Approved / Changed after approval banner */}
      {project.phase === 'approved' && latestApproval && (
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--confirmed-tint)] px-4 py-2 text-[13px] text-[var(--confirmed)] sm:px-6">
          <div className="mx-auto flex max-w-[720px] items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Approved version {latestApproval.version} by {latestApproval.approvedBy} ({latestApproval.role}). Any new change starts a draft version.
            </span>
          </div>
        </div>
      )}
      {changedAfterApproval && latestApproval && (
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--unclear-tint)] px-4 py-2 text-[13px] text-[var(--unclear)] sm:px-6">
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
                  className="text-center text-[13px] text-[var(--muted)]"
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
                      className={`max-w-[88%] whitespace-pre-wrap break-words rounded-[14px] rounded-br-[3px] bg-[var(--accent-tint)] px-4 py-3 text-[15px] leading-[1.65] text-[var(--text)] transition-shadow duration-150 ${
                        isQuoteHighlighted
                          ? 'ring-2 ring-[var(--accent)]'
                          : ''
                      }`}
                    >
                      {renderClientText(
                        msg.text,
                        msg.cardId ? [] : phrases,
                        isQuoteHighlighted ? highlightedQuote : null
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Agent text sits directly on the page with no bubble */}
                    <div className="max-w-[65ch] break-words text-[15px] leading-[1.6] text-[var(--text)] sm:text-[16px]">
                      <p className="mb-1 text-[13px] font-medium text-[var(--muted)]">
                        Clarion
                      </p>
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                    {shouldRenderCard && linkedCard && (
                      <div
                        className="scroll-mt-4"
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
              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[color-mix(in_srgb,var(--conflict)_40%,var(--border))] bg-[var(--conflict-tint)] px-4 py-3 text-[14px] text-[var(--conflict)]"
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-[14px]">
              <span className="text-[var(--text)]">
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[color-mix(in_srgb,var(--accent)_30%,var(--border))] bg-[var(--accent-tint)] px-4 py-3 text-[14px]">
              <span className="text-[var(--text)]">
                The essentials are settled. Review the brief when you are ready.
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
              className="flex flex-wrap items-center gap-2.5 text-[14px] text-[var(--muted)]"
            >
              <svg viewBox="0 0 56 12" width="56" height="12" aria-hidden="true" className="text-[var(--unclear)]">
                <path className="thinking-line" d="M0 6C2.200 1.500 4.800 1.500 7 6S11.800 10.500 14 6S18.800 1.500 21 6S25.800 10.500 28 6S32.800 1.500 35 6S39.800 10.500 42 6S46.800 1.500 49 6S53.800 10.500 56 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="20 8" />
              </svg>
              <span>
                {thinkingLabel}
                {slowReply ? '. This is taking longer than usual.' : ''}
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
            className="br-overlay-shadow pointer-events-auto inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--raised)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--link)] transition-colors hover:bg-[var(--accent-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            New question
          </button>
        </div>
      )}

      {/* Always-active composer with mobile keyboard & safe-area support */}
      <form
        onSubmit={handleSubmit}
        className="br-safe-bottom shrink-0 border-t border-[var(--border)] bg-[var(--page)] px-4 pt-3 sm:px-6"
      >
        <div className="mx-auto w-full max-w-[720px]">
          {showFinishEarly && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--muted)]">
              <span className="tabular-nums">
                {questionsAsked} questions asked so far.
              </span>
              <button
                type="button"
                onClick={onFinishEarly}
                className="font-medium text-[var(--link)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Stop here and list the rest as open
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--raised)] px-3 py-2 focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)]">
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
              className="max-h-36 min-h-[26px] flex-1 resize-none bg-transparent text-[16px] leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none sm:text-[15px]"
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
            <p className="mt-1 text-right text-[13px] text-[var(--muted)] tabular-nums">
              {draft.length} / {MAX_MESSAGE_LENGTH} characters
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
