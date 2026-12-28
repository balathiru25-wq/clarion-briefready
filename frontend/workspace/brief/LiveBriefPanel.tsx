import { useState } from 'react';
import {
  Copy,
  Download,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Link2,
} from 'lucide-react';
import { buildBriefModel } from '@/shared/engine/brief';
import { computeProgress } from '@/shared/engine/progress';
import {
  CATEGORY_LABELS,
  type Project,
  type Requirement,
} from '@/shared/types';
import {
  EXAMPLE_TITLE_MARKER,
  isExampleProject,
} from '@/frontend/lib/exampleProject';
import { ProgressLine, StatusLine } from '@/frontend/brand/StatusLine';
import { Button } from '@/frontend/workspace/ui/Button';

interface LiveBriefPanelProps {
  project: Project;
  recentlyChangedReqIds: Record<string, number>;
  newDecisionsNotice: number;
  onHighlightEvidence: (payload: {
    quote: string | null;
    messageId: string | null;
    cardId: string | null;
  }) => void;
  onOpenReview: () => void;
  onDownloadPdf: () => void;
  onCopyBrief: () => void;
  onCopyOpenQuestions: () => void;
}


function sourceCaption(req: Requirement): string {
  switch (req.source.kind) {
    case 'client_quote':
      return req.source.quote ? `“${req.source.quote}”` : 'Client quote';
    case 'client_choice':
      return 'The client chose this';
    case 'client_text':
      return 'The client wrote this';
    case 'ai_accepted':
      return 'Suggested by Clarion, accepted by the client';
    default:
      return 'Open decision';
  }
}

export function LiveBriefPanel({
  project,
  recentlyChangedReqIds,
  newDecisionsNotice,
  onHighlightEvidence,
  onOpenReview,
  onDownloadPdf,
  onCopyBrief,
  onCopyOpenQuestions,
}: LiveBriefPanelProps) {
  const [activeReqId, setActiveReqId] = useState<string | null>(null);

  const stats = computeProgress(project);
  const model = buildBriefModel(project, null);
  const {
    confirmedByCategory,
    added,
    unclear,
    toBeConfirmed,
    openConflicts,
    latestApproval,
  } = model;
  const example = isExampleProject(project);

  const cardByTopic = new Map(project.cards.map((c) => [c.topic, c]));

  const triggerHighlight = (req: Requirement) => {
    setActiveReqId(req.id);
    const linkedCard =
      req.source.kind === 'client_choice' || req.source.kind === 'ai_accepted'
        ? cardByTopic.get(req.topic)
        : undefined;

    if (linkedCard) {
      onHighlightEvidence({
        quote: null,
        messageId: null,
        cardId: linkedCard.id,
      });
    } else if (req.source.quote || req.source.messageId) {
      onHighlightEvidence({
        quote: req.source.quote,
        messageId: req.source.messageId,
        cardId: null,
      });
    }
  };

  const clearHighlight = () => {
    setActiveReqId(null);
    onHighlightEvidence({ quote: null, messageId: null, cardId: null });
  };

  const renderRequirementRow = (req: Requirement) => {
    const flashStamp = recentlyChangedReqIds[req.id];
    const hasLink = Boolean(
      req.source.quote ||
        req.source.messageId ||
        ((req.source.kind === 'client_choice' || req.source.kind === 'ai_accepted') &&
          cardByTopic.has(req.topic))
    );
    const isLinkedActive = activeReqId === req.id && hasLink;

    return (
      <li key={flashStamp ? `${req.id}-${flashStamp}` : req.id}>
        <button
          type="button"
          onMouseEnter={() => hasLink && triggerHighlight(req)}
          onMouseLeave={clearHighlight}
          onFocus={() => hasLink && triggerHighlight(req)}
          onBlur={clearHighlight}
          onClick={() => hasLink && triggerHighlight(req)}
          className={`min-h-[44px] w-full rounded-[8px] px-2.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            isLinkedActive
              ? 'bg-[var(--accent-tint)]'
              : hasLink
              ? 'hover:bg-[var(--accent-tint)]/70'
              : ''
          } ${flashStamp ? 'brief-line-flash' : ''}`}
        >
          <div className="break-words text-[14px] font-medium leading-snug text-[var(--text)]">
            {req.title}
          </div>
          {req.value && !(req.source.kind === 'client_quote' && req.value.toLowerCase() === req.source.quote?.toLowerCase()) && (
            <div className="mt-0.5 break-words text-[14px] leading-relaxed text-[var(--muted)]">
              {req.value}
            </div>
          )}
          <div
            className={`mt-1 flex items-center gap-1.5 text-[13px] transition-colors duration-150 ${
              isLinkedActive
                ? 'font-medium text-[var(--link)]'
                : 'text-[var(--muted)]'
            }`}
          >
            {hasLink && (
              <Link2
                className={`h-3.5 w-3.5 shrink-0 ${
                  isLinkedActive ? 'text-[var(--link)]' : 'opacity-70'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="truncate">{sourceCaption(req)}</span>
          </div>
        </button>
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--raised)]">
      {/* Document header */}
      <div className="shrink-0 border-b border-[var(--border)] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--muted)]">
          <span>
            {model.siteTypeLabel}
            {example ? ` · ${EXAMPLE_TITLE_MARKER}` : ''}
          </span>
          {latestApproval && project.phase === 'approved' && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--confirmed)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Version {latestApproval.version} approved
            </span>
          )}
          {latestApproval && project.phase !== 'approved' && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--unclear)]">
              <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Changed after version {latestApproval.version}
            </span>
          )}
        </div>
        <h2 className="mt-1 break-words font-display text-[24px] font-[620] leading-[1.15] tracking-[-0.02em] text-[var(--text)]">
          {project.title}
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--muted)] tabular-nums">
          {stats.total > 0 && <ProgressLine settled={stats.settled} total={stats.total} className="my-1 w-full" />}
          <span>
            {stats.settled} of {stats.total} decisions settled
          </span>
          {stats.openConflicts > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--conflict)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {stats.openConflicts} open conflict
              {stats.openConflicts === 1 ? '' : 's'}
            </span>
          )}
          {newDecisionsNotice > 0 && (
            <span
              role="status"
              aria-live="polite"
              className="font-medium text-[var(--link)]"
            >
              {newDecisionsNotice} new decision
              {newDecisionsNotice === 1 ? '' : 's'} added
            </span>
          )}
        </div>
      </div>

      {/* Document body: headings, hairline rules, lines, and sources (no nested cards, no charts) */}
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5">
        {project.requirements.length === 0 && openConflicts.length === 0 && (
          <div className="px-2 py-6">
            <p className="text-[15px] font-medium text-[var(--text)]">
              Nothing is settled yet.
            </p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">
              The brief fills in here as you answer.
            </p>
          </div>
        )}

        {openConflicts.length > 0 && (
          <section>
            <h3 className="flex items-center gap-2.5 px-2.5 text-[15px] font-semibold text-[var(--conflict)]">
              <StatusLine status="conflict" />
              <span>These contradict each other</span>
              <span className="font-normal text-[var(--muted)] tabular-nums">
                ({openConflicts.length})
              </span>
            </h3>
            <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {openConflicts.map((c) => (
                <li
                  key={c.id}
                  className="px-2.5 py-2.5 text-[14px] leading-relaxed text-[var(--text)]"
                >
                  {c.explanation}
                </li>
              ))}
            </ul>
          </section>
        )}

        {confirmedByCategory.length > 0 && (
          <section>
            <h3 className="flex items-center gap-2.5 px-2.5 text-[15px] font-semibold text-[var(--confirmed)]">
              <StatusLine status="confirmed" />
              <span>Confirmed</span>
            </h3>
            <div className="mt-3 space-y-4">
              {confirmedByCategory.map((group) => {
                return (
                  <div key={group.category}>
                    <div className="flex items-center gap-1.5 px-2.5 text-[13px] font-medium text-[var(--muted)]">
                      <span>{group.label}</span>
                    </div>
                    <ul className="mt-1 divide-y divide-[var(--border)]/70">
                      {group.items.map(renderRequirementRow)}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {added.length > 0 && (
          <section className="border-t border-[var(--border)] pt-5">
            <h3 className="px-2.5 text-[14px] font-semibold text-[var(--text)]">
              Added after the original request
            </h3>
            <ul className="mt-1.5 divide-y divide-[var(--border)]/70">
              {added.map(renderRequirementRow)}
            </ul>
          </section>
        )}

        {unclear.length > 0 && (
          <section className="border-t border-[var(--border)] pt-5">
            <h3 className="flex items-center gap-2.5 px-2.5 text-[15px] font-semibold text-[var(--unclear)]">
              <StatusLine status="unclear" />
              <span>Unclear</span>
            </h3>
            <ul className="mt-1.5 divide-y divide-[var(--border)]/70">
              {unclear.map(renderRequirementRow)}
            </ul>
          </section>
        )}

        {toBeConfirmed.length > 0 && (
          <section className="border-t border-[var(--border)] pt-5">
            <h3 className="flex items-center gap-2.5 px-2.5 text-[15px] font-semibold text-[var(--muted)]">
              <StatusLine status="missing" />
              Missing
            </h3>
            <ul className="mt-1.5 divide-y divide-[var(--border)]/70">
              {toBeConfirmed.map((req) => (
                <li
                  key={
                    recentlyChangedReqIds[req.id]
                      ? `${req.id}-${recentlyChangedReqIds[req.id]}`
                      : req.id
                  }
                  className={`rounded-[8px] px-2.5 py-2.5 text-left ${
                    recentlyChangedReqIds[req.id] ? 'brief-line-flash' : ''
                  }`}
                >
                  <div className="break-words text-[14px] font-medium text-[var(--text)]">
                    {req.title}
                  </div>
                  <div className="mt-0.5 text-[13px] text-[var(--muted)]">
                    {CATEGORY_LABELS[req.category]} ·{' '}
                    {req.status === 'deferred'
                      ? 'To be confirmed'
                      : 'Open decision'}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Footer export actions */}
      <div className="br-safe-bottom shrink-0 border-t border-[var(--border)] bg-[var(--page)] px-4 pt-3">
        <Button
          variant="primary"
          size="md"
          onClick={onOpenReview}
          className="w-full"
        >
          Review brief
        </Button>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={onDownloadPdf}
            className="flex-1"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PDF</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onCopyBrief}
            className="flex-1"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onCopyOpenQuestions}
            className="flex-1"
            title="Copy open questions"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Questions</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
