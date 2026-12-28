import { Printer, X } from 'lucide-react';
import {
  buildBriefModel,
  formatRequirementSourceLabel,
} from '@/shared/engine/brief';
import {
  CATEGORY_LABELS,
  type BriefSynthesis,
  type Project,
} from '@/shared/types';
import { Button } from '@/frontend/workspace/ui/Button';
import { Dialog } from '@/frontend/workspace/ui/Dialog';

interface PrintBriefModalProps {
  open: boolean;
  project: Project;
  synthesis: BriefSynthesis | null;
  onClose: () => void;
}

/**
 * Safe React print-ready view used when a brief contains non-Latin scripts
 * (e.g. Tamil, Devanagari, Arabic, CJK) that built-in PDF Helvetica cannot draw.
 * Uses only standard JSX text bindings (never raw HTML injection).
 */
export function PrintBriefModal({
  open,
  project,
  synthesis,
  onClose,
}: PrintBriefModalProps) {
  const model = buildBriefModel(project, synthesis);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      titleId="print-brief-title"
      maxWidthClass="max-w-3xl"
      fullScreenMobile
    >
      <div className="br-print-hide flex shrink-0 items-center justify-between gap-3 border-b border-[var(--br-border)] bg-[var(--br-page)] px-5 py-3.5">
        <div className="min-w-0">
          <h2
            id="print-brief-title"
            className="truncate font-display text-[16px] font-semibold text-[var(--br-text)]"
          >
            Print-ready brief
          </h2>
          <p className="text-[13px] text-[var(--br-muted)]">
            Uses your browser fonts so every script renders cleanly. Choose Save as PDF in the print dialog.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save PDF
          </Button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--br-muted)] transition-colors hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="br-print-sheet min-h-0 flex-1 overflow-y-auto bg-white p-6 text-[#1B1726] sm:p-10">
        <p className="text-[12px] font-semibold text-[#5B2BD9]">
          BriefReady · Team Clarion
        </p>
        <h1 className="mt-1 font-display text-[24px] font-semibold tracking-[-0.02em] text-[#1B1726]">
          {model.title}
        </h1>
        <p className="mt-1 text-[13px] text-[#625B73]">
          {model.siteTypeLabel} · Status: {model.phaseLabel} · Revision{' '}
          {model.revision} ·{' '}
          {model.latestApproval
            ? `v${model.latestApproval.version} approved`
            : 'Unapproved draft'}
        </p>

        {model.latestApproval && (
          <p className="mt-1 text-[13px] text-[#1B1726]">
            Approved by {model.latestApproval.approvedBy} (
            {model.latestApproval.role}) on{' '}
            {new Date(model.latestApproval.at).toLocaleString()}
          </p>
        )}

        {model.overview && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
              Overview
            </h2>
            <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed">
              {model.overview}
            </p>
          </section>
        )}

        <section className="mt-6 border-t border-[#E5E1EE] pt-4">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
            Confirmed Requirements
          </h2>
          {model.confirmedByCategory.length === 0 ? (
            <p className="mt-2 text-[14px] text-[#625B73]">
              No confirmed requirements recorded yet.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {model.confirmedByCategory.map((group) => (
                <div key={group.category}>
                  <h3 className="text-[13px] font-semibold text-[#1B1726]">
                    {group.label}
                  </h3>
                  <ul className="mt-1.5 space-y-2 pl-3">
                    {group.items.map((item) => (
                      <li key={item.id} className="text-[14px]">
                        <span className="font-medium">{item.title}:</span>{' '}
                        {item.value ?? 'Confirmed'}
                        <div className="text-[12px] text-[#625B73]">
                          {formatRequirementSourceLabel(item)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {model.added.length > 0 && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
              Added After The Original Request
            </h2>
            <ul className="mt-2 space-y-2 pl-3">
              {model.added.map((item) => (
                <li key={item.id} className="text-[14px]">
                  <span className="font-medium">{item.title}:</span>{' '}
                  {item.value ?? 'Confirmed'}
                  <div className="text-[12px] text-[#625B73]">
                    {formatRequirementSourceLabel(item)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {model.unclear.length > 0 && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#8A5A00]">
              Unclear
            </h2>
            <ul className="mt-2 space-y-1.5 pl-3 text-[14px]">
              {model.unclear.map((item) => (
                <li key={item.id}>
                  <span className="font-medium">{item.title}:</span>{' '}
                  {item.value ?? 'Needs clarification'}
                </li>
              ))}
            </ul>
          </section>
        )}

        {model.openConflicts.length > 0 && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#B3261E]">
              Open Conflicts
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
              {model.openConflicts.map((c) => (
                <li key={c.id}>{c.explanation}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-6 border-t border-[#E5E1EE] pt-4">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
            To Be Confirmed
          </h2>
          {model.toBeConfirmed.length === 0 ? (
            <p className="mt-2 text-[14px] text-[#625B73]">None remaining.</p>
          ) : (
            <ul className="mt-2 space-y-1 pl-3 text-[14px]">
              {model.toBeConfirmed.map((item) => (
                <li key={item.id}>
                  {item.title} ({CATEGORY_LABELS[item.category]})
                </li>
              ))}
            </ul>
          )}
        </section>

        {model.deliverables.length > 0 && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
              Deliverables
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
              {model.deliverables.map((d, idx) => (
                <li key={idx}>
                  {d.text}
                  {d.topics.length > 0 ? ` [${d.topics.join(', ')}]` : ''}
                </li>
              ))}
            </ul>
          </section>
        )}

        {model.acceptance.length > 0 && (
          <section className="mt-6 border-t border-[#E5E1EE] pt-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#5B2BD9]">
              Acceptance Checks
            </h2>
            <ul className="mt-2 space-y-1 pl-3 text-[14px]">
              {model.acceptance.map((a, idx) => (
                <li key={idx}>[ ] {a.text}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Dialog>
  );
}
