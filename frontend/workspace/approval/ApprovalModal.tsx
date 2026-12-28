import { useState, type FormEvent } from 'react';
import {
  X,
  Download,
  Copy,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import {
  buildBriefModel,
  formatRequirementSourceLabel,
} from '@/shared/engine/brief';
import {
  CATEGORY_LABELS,
  type ApprovalRole,
  type BriefSynthesis,
  type Project,
} from '@/shared/types';
import {
  EXAMPLE_TITLE_MARKER,
  isExampleProject,
} from '@/frontend/lib/exampleProject';
import { Button } from '@/frontend/workspace/ui/Button';
import { Dialog } from '@/frontend/workspace/ui/Dialog';

interface ApprovalModalProps {
  open: boolean;
  project: Project;
  synthesis: BriefSynthesis | null;
  synthesisLoading: boolean;
  onClose: () => void;
  onApprove: (approvedBy: string, role: ApprovalRole) => void;
  onDownloadPdf: () => void;
  onCopyBrief: () => void;
  onCopyOpenQuestions: () => void;
}

export function ApprovalModal({
  open,
  project,
  synthesis,
  synthesisLoading,
  onClose,
  onApprove,
  onDownloadPdf,
  onCopyBrief,
  onCopyOpenQuestions,
}: ApprovalModalProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<ApprovalRole>('client');
  const [ackOpenItems, setAckOpenItems] = useState(false);

  const model = buildBriefModel(project, synthesis);
  const {
    openConflicts,
    confirmedByCategory,
    added,
    unclear,
    toBeConfirmed,
    openItemsForApproval,
    latestApproval,
    deliverables,
    acceptance,
  } = model;
  const changedAfterApproval =
    project.approvals.length > 0 && project.phase !== 'approved';
  const example = isExampleProject(project);

  const nextVersion = project.approvals.length + 1;
  const needsAck = model.canApprove.needsOpenAcknowledgement;
  const canApprove =
    model.canApprove.allowed &&
    name.trim().length > 0 &&
    (!needsAck || ackOpenItems);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canApprove) return;
    onApprove(name.trim(), role);
    setAckOpenItems(false);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      titleId="approval-modal-title"
      maxWidthClass="max-w-4xl"
      fullScreenMobile
    >
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--page)] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--muted)]">
            <span>{model.siteTypeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Revision {project.revision}</span>
            {example && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[var(--text)]">
                  {EXAMPLE_TITLE_MARKER}
                </span>
              </>
            )}
            {project.phase === 'approved' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--confirmed)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Approved
                </span>
              </>
            )}
            {changedAfterApproval && latestApproval && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--unclear)]">
                  <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Changed after version {latestApproval.version}
                </span>
              </>
            )}
          </div>
          <h2
            id="approval-modal-title"
            className="mt-1 break-words font-display text-[22px] font-semibold leading-[1.28] tracking-[-0.015em] text-[var(--text)]"
          >
            {project.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onDownloadPdf}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={onCopyBrief}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy brief
          </Button>
          <Button variant="ghost" size="sm" onClick={onCopyOpenQuestions}>
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Copy open questions
          </Button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brief review"
            className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-[8px] text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Document body */}
      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto bg-[var(--page)] px-5 py-6 sm:px-6">
        {openConflicts.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-[8px] bg-[var(--conflict-tint)] px-4 py-3 text-[14px] text-[var(--conflict)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Approval is blocked while {openConflicts.length} open conflict
              {openConflicts.length === 1 ? ' remains' : 's remain'}. Resolve{' '}
              {openConflicts.length === 1 ? 'it' : 'them'} in the conversation, then return here to approve.
            </span>
          </div>
        )}
        {openConflicts.length === 0 && model.isEmpty && (
          <div className="flex items-start gap-2.5 rounded-[8px] bg-[var(--unclear-tint)] px-4 py-3 text-[14px] text-[var(--unclear)]">
            <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Approval is blocked because the brief is empty. Answer at least one question in the conversation first.
            </span>
          </div>
        )}

        <section>
          <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">
            Overview
          </h3>
          {synthesisLoading ? (
            <p className="mt-2 text-[15px] text-[var(--muted)]">
              Preparing brief summary from verified decisions...
            </p>
          ) : (
            <p className="mt-2 max-w-[68ch] text-[15px] leading-[1.6] text-[var(--text)]">
              {model.overview ??
                'Summary generated from the confirmed requirements listed below.'}
            </p>
          )}
        </section>

        <section className="border-t border-[var(--border)] pt-6">
          <h3 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-[var(--confirmed)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Confirmed requirements</span>
          </h3>
          {confirmedByCategory.length === 0 ? (
            <p className="mt-2 text-[14px] text-[var(--muted)]">
              No confirmed requirements recorded yet.
            </p>
          ) : (
            <div className="mt-4 space-y-5">
              {confirmedByCategory.map((group) => (
                <div key={group.category}>
                  <h4 className="text-[13px] font-medium text-[var(--muted)]">
                    {group.label}
                  </h4>
                  <ul className="mt-1.5 divide-y divide-[var(--border)]">
                    {group.items.map((item) => (
                      <li key={item.id} className="py-3">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                          <span className="break-words text-[15px] font-medium text-[var(--text)]">
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[13px] text-[var(--muted)]">
                            {formatRequirementSourceLabel(item)}
                          </span>
                        </div>
                        {item.value && (
                          <p className="mt-0.5 break-words text-[14px] leading-relaxed text-[var(--muted)]">
                            {item.value}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {added.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">
              Added after the original request
            </h3>
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {added.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="break-words text-[15px] font-medium text-[var(--text)]">
                    {item.title}
                  </div>
                  {item.value && (
                    <p className="mt-0.5 break-words text-[14px] leading-relaxed text-[var(--muted)]">
                      {item.value}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {unclear.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="flex items-center gap-1.5 font-display text-[15px] font-semibold text-[var(--unclear)]">
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Unclear</span>
            </h3>
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {unclear.map((item) => (
                <li
                  key={item.id}
                  className="break-words py-2.5 text-[14px] leading-relaxed text-[var(--muted)]"
                >
                  <span className="font-medium text-[var(--text)]">
                    {item.title}
                  </span>{' '}
                  · {item.value ?? 'Needs clarification'}
                </li>
              ))}
            </ul>
          </section>
        )}

        {toBeConfirmed.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="font-display text-[15px] font-semibold text-[var(--muted)]">
              To be confirmed
            </h3>
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {toBeConfirmed.map((item) => (
                <li
                  key={item.id}
                  className="break-words py-2.5 text-[14px] text-[var(--muted)]"
                >
                  <span className="font-medium text-[var(--text)]">
                    {item.title}
                  </span>{' '}
                  · {CATEGORY_LABELS[item.category]}
                </li>
              ))}
            </ul>
          </section>
        )}

        {deliverables.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">
              Deliverables
            </h3>
            <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-[var(--text)]">
              {deliverables.map((d, idx) => (
                <li key={idx}>
                  <span>{d.text}</span>
                  {d.topics.length > 0 && (
                    <span className="ml-2 text-[13px] text-[var(--muted)]">
                      ({d.topics.join(', ')})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {acceptance.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">
              Acceptance checks
            </h3>
            <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-[var(--text)]">
              {acceptance.map((a, idx) => (
                <li key={idx}>
                  <span>{a.text}</span>
                  {a.topics.length > 0 && (
                    <span className="ml-2 text-[13px] text-[var(--muted)]">
                      ({a.topics.join(', ')})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {project.approvals.length > 0 && (
          <section className="border-t border-[var(--border)] pt-6">
            <h3 className="font-display text-[15px] font-semibold text-[var(--text)]">
              Approval history
            </h3>
            <ul className="mt-2 space-y-1.5 text-[13px] text-[var(--muted)] tabular-nums">
              {[...project.approvals].reverse().map((a) => (
                <li key={a.version}>
                  Version {a.version} · Approved by {a.approvedBy} ({a.role}) ·{' '}
                  {new Date(a.at).toLocaleString()}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Human Approval Form (R9) */}
      <form
        onSubmit={handleSubmit}
        className="br-safe-bottom shrink-0 border-t border-[var(--border)] bg-[var(--panel)] px-5 pt-4 sm:px-6"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="approver-name"
              className="block text-[13px] font-medium text-[var(--text)]"
            >
              Full name
            </label>
            <input
              id="approver-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name to approve this version"
              className="mt-1 min-h-[44px] sm:min-h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--raised)] px-3 py-2 text-[15px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>
          <div>
            <label
              htmlFor="approver-role"
              className="block text-[13px] font-medium text-[var(--text)]"
            >
              Role
            </label>
            <select
              id="approver-role"
              value={role}
              onChange={(e) => setRole(e.target.value as ApprovalRole)}
              className="mt-1 min-h-[44px] sm:min-h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--raised)] px-3 py-2 text-[15px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            >
              <option value="client">Client</option>
              <option value="freelancer">Freelancer</option>
            </select>
          </div>
        </div>

        {needsAck && (
          <div className="mt-3 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--muted)]">
            <span className="font-medium text-[var(--unclear)]">
              Still open ({openItemsForApproval.length}):{' '}
            </span>
            {openItemsForApproval.map((i) => i.title).join(', ')}
          </div>
        )}

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {needsAck ? (
            <label className="flex min-h-[44px] sm:min-h-0 cursor-pointer items-center gap-2 text-[13px] text-[var(--text)]">
              <input
                type="checkbox"
                checked={ackOpenItems}
                onChange={(e) => setAckOpenItems(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              />
              <span>I understand these items are not decided yet.</span>
            </label>
          ) : (
            <span className="text-[13px] text-[var(--muted)]">
              All brief items are decided and ready to approve.
            </span>
          )}

          <Button type="submit" variant="primary" disabled={!canApprove}>
            Approve version {nextVersion}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
