'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  PanelLeft,
  Activity,
  AlertTriangle,
  HardDrive,
  X,
} from 'lucide-react';
import {
  formatBriefAsText,
  formatOpenQuestionsAsText,
} from '@/shared/engine/brief';
import type { ApprovalRole } from '@/shared/types';
import {
  ProjectStoreProvider,
  useProjectStore,
} from '@/frontend/store/projectStore';
import { copyToClipboard } from '@/frontend/lib/clipboard';
import { downloadBriefPdf } from '@/frontend/lib/pdf';
import { HistorySidebar } from './sidebar/HistorySidebar';
import { EmptyState } from './chat/EmptyState';
import { ChatPanel } from './chat/ChatPanel';
import { LiveBriefPanel } from './brief/LiveBriefPanel';
import { ActivityDrawer } from './brief/ActivityDrawer';
import { PrintBriefModal } from './brief/PrintBriefModal';
import { ApprovalModal } from './approval/ApprovalModal';
import { ThemeToggle } from './ui/ThemeToggle';
import { Toast } from './ui/Toast';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { ProgressLine, Wordmark } from '@/frontend/brand/StatusLine';
import { checkHealth } from '@/frontend/lib/api';
import { takeStartRequest } from '@/frontend/lib/startRequest';
import { computeProgress } from '@/shared/engine/progress';

type MobileTab = 'chat' | 'brief';

function WorkspaceScreen() {
  const store = useProjectStore();
  const { activeProject } = store;

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('chat');
  const [activityOpen, setActivityOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [copyFallback, setCopyFallback] = useState<{
    title: string;
    text: string;
  } | null>(null);
  const copyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [aiConnected, setAiConnected] = useState(false);
  const [startText, setStartText] = useState('');
  const startedRef = useRef(false);

  useEffect(() => {
    checkHealth()
      .then((h) => setAiConnected(h.aiConfigured))
      .catch(() => setAiConnected(false));
  }, []);

  // Pick up a request or example chosen on the landing page.
  useEffect(() => {
    if (!store.hydrated || startedRef.current) return;
    startedRef.current = true;
    const start = takeStartRequest();
    if (start?.example) store.openExampleProject();
    if (start?.text) {
      setStartText(start.text);
      if (store.activeProject && store.activeProject.messages.length > 0) store.createNewProject();
    }
  }, [store.hydrated]);

  useEffect(() => {
    if (copyFallback && copyTextareaRef.current) {
      copyTextareaRef.current.focus();
      copyTextareaRef.current.select();
    }
  }, [copyFallback]);

  // Header inline project title editing
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  // Evidence highlighting (quote or answered card)
  const [highlight, setHighlight] = useState<{
    quote: string | null;
    messageId: string | null;
    cardId: string | null;
  }>({ quote: null, messageId: null, cardId: null });

  useEffect(() => {
    if (mobileTab === 'brief') {
      store.clearUnreadBriefChanges();
    }
  }, [mobileTab]);

  useEffect(() => {
    setHighlight({ quote: null, messageId: null, cardId: null });
    setEditingTitle(false);
    setMobileTab('chat');
  }, [store.activeId]);

  const handleOpenReview = useCallback(() => {
    if (!activeProject) return;
    setReviewOpen(true);
    void store.generateBriefSummary(activeProject);
  }, [activeProject, store]);

  const handleDownloadPdf = useCallback(() => {
    if (!activeProject) return;
    const result = downloadBriefPdf(activeProject, store.currentSynthesis);
    if (result === 'print_required') {
      setPrintOpen(true);
      store.showToast({
        message: 'Opened a print-ready brief so every script renders cleanly.',
      });
    } else {
      store.showToast({ message: 'Downloaded project brief PDF.' });
    }
  }, [activeProject, store]);

  const handleCopyBrief = useCallback(async () => {
    if (!activeProject) return;
    const text = formatBriefAsText(activeProject, store.currentSynthesis);
    const ok = await copyToClipboard(text);
    if (ok) {
      store.showToast({ message: 'Brief copied to clipboard.' });
    } else {
      setCopyFallback({ title: 'Copy brief text', text });
    }
  }, [activeProject, store]);

  const handleCopyOpenQuestions = useCallback(async () => {
    if (!activeProject) return;
    const text = formatOpenQuestionsAsText(activeProject);
    const ok = await copyToClipboard(text);
    if (ok) {
      store.showToast({ message: 'Open questions copied to clipboard.' });
    } else {
      setCopyFallback({ title: 'Copy open questions', text });
    }
  }, [activeProject, store]);

  const handleApprove = useCallback(
    (approvedBy: string, role: ApprovalRole) => {
      store.approveProject(approvedBy, role, store.currentSynthesis);
    },
    [store]
  );

  const commitTitle = (e?: FormEvent) => {
    e?.preventDefault();
    if (activeProject && titleDraft.trim()) {
      store.renameProject(activeProject.id, titleDraft.trim());
    }
    setEditingTitle(false);
  };

  const handleHighlightFromBrief = useCallback(
    (payload: {
      quote: string | null;
      messageId: string | null;
      cardId: string | null;
    }) => {
      setHighlight(payload);
      // On narrow viewports, tapping a brief item jumps back to show the highlighted quote/card
      if (
        (payload.quote || payload.cardId || payload.messageId) &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024 &&
        mobileTab === 'brief'
      ) {
        setMobileTab('chat');
      }
    },
    [mobileTab]
  );

  const hasActiveConversation = Boolean(
    activeProject && activeProject.messages.length > 0
  );
  const isBusy = store.networkStatus === 'thinking';

  if (!store.hydrated) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-dvh w-full items-center justify-center bg-[var(--page)] text-[14px] text-[var(--muted)]"
      >
        Opening your workspace
      </div>
    );
  }

  const progress = activeProject ? computeProgress(activeProject) : null;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--page)] text-[var(--text)]">
      {/* Polite live region announcing new questions and turn updates */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {store.announcement}
      </div>

      <HistorySidebar
        projects={store.projects}
        activeId={store.activeId}
        onSelect={store.selectProject}
        onNew={() => {
          store.createNewProject();
          setReviewOpen(false);
        }}
        onOpenExample={() => {
          store.openExampleProject();
          setReviewOpen(false);
        }}
        onRename={store.renameProject}
        onDelete={store.deleteProjectWithUndo}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        desktopOpen={store.sidebarOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header: wordmark, editable project title, mode label, Agent activity, theme toggle, Review brief */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-[var(--border)] bg-[var(--page)] px-2 sm:gap-3 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileSidebarOpen(true);
                } else {
                  store.toggleSidebar();
                }
              }}
              aria-label="Toggle project history"
              className="inline-flex h-11 w-11 shrink-0 sm:h-8 sm:w-8 items-center justify-center rounded-[8px] text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <Link
              href="/"
              aria-label="Clarion home"
              className="shrink-0 whitespace-nowrap rounded-[8px] font-display text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Wordmark />
            </Link>

            {activeProject && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden text-[var(--border)] sm:inline"
                >
                  /
                </span>
                {editingTitle ? (
                  <form onSubmit={commitTitle} className="min-w-0 flex-1 max-w-xs">
                    <label htmlFor="header-title-input" className="sr-only">
                      Project title
                    </label>
                    <input
                      id="header-title-input"
                      type="text"
                      autoFocus
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onBlur={() => commitTitle()}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingTitle(false);
                        }
                      }}
                      className="w-full rounded-[8px] border border-[var(--accent)] bg-[var(--raised)] px-2.5 py-1 text-[14px] font-medium text-[var(--text)] focus:outline-none"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(activeProject.title);
                      setEditingTitle(true);
                    }}
                    title="Click to rename project"
                    className="hidden min-w-0 truncate rounded-[8px] px-1.5 py-1 text-left text-[14px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:inline-block"
                  >
                    {activeProject.title}
                  </button>
                )}

                {progress && progress.total > 0 && (
                  <span className="ml-2 hidden shrink-0 items-center gap-2.5 text-[13px] text-[var(--muted)] tabular-nums xl:flex">
                    <ProgressLine settled={progress.settled} total={progress.total} width={112} className="w-28" />
                    {progress.settled} of {progress.total} settled
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {activeProject && (
              <button
                type="button"
                onClick={() => setActivityOpen(true)}
                aria-label="Agent activity"
                title="Agent activity"
                className="inline-flex h-11 min-w-[44px] shrink-0 sm:h-8 sm:min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Activity</span>
              </button>
            )}
            {activeProject && !aiConnected && (
              <span className="hidden whitespace-nowrap rounded-[4px] bg-[var(--unclear-tint)] px-2 py-1 text-[12.5px] font-medium text-[var(--unclear)] lg:inline" title="No AI model is connected. Built-in rules choose the questions.">
                Simulated AI
              </span>
            )}
            <ThemeToggle theme={store.theme} onToggle={store.toggleTheme} />
            {activeProject && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenReview}
                disabled={!hasActiveConversation}
                className="px-2.5 sm:px-3 lg:hidden"
              >
                Review brief
              </Button>
            )}
          </div>
        </header>

        {/* System-level health banners */}
        {store.storageFull && (
          <div
            role="alert"
            className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--conflict-tint)] px-4 py-2 text-[13px] text-[var(--conflict)]"
          >
            <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Browser storage is full. Download your brief as PDF or delete older projects so new changes can be saved.
            </span>
          </div>
        )}

        {store.storageConflict && (
          <div
            role="alert"
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--unclear-tint)] px-4 py-2 text-[13px] text-[var(--unclear)]"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              This project changed in another tab. Auto-save is paused so newer edits are not overwritten.
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={store.reloadFromStorage}
              >
                Reload latest
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={store.forceSaveCurrentTab}
              >
                Keep this tab
              </Button>
            </div>
          </div>
        )}

        {store.recoveredCorrupt && (
          <div
            role="status"
            className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--unclear-tint)] px-4 py-2 text-[13px] text-[var(--unclear)]"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              A damaged saved project was moved aside so Clarion could open.
            </span>
            <button
              type="button"
              onClick={store.dismissRecoveredCorrupt}
              aria-label="Dismiss recovery notice"
              className="rounded-[8px] p-1 hover:bg-[var(--panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Below 1024px: Tab bar switching Chat and Live Brief */}
        {hasActiveConversation && (
          <div
            role="tablist"
            aria-label="Workspace view"
            className="flex shrink-0 border-b border-[var(--border)] bg-[var(--page)] lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'chat'}
              onClick={() => setMobileTab('chat')}
              className={`min-h-[44px] flex-1 whitespace-nowrap py-2 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                mobileTab === 'chat'
                  ? 'border-b-2 border-[var(--accent)] text-[var(--link)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'brief'}
              onClick={() => setMobileTab('brief')}
              className={`min-h-[44px] flex-1 whitespace-nowrap py-2 text-[14px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                mobileTab === 'brief'
                  ? 'border-b-2 border-[var(--accent)] text-[var(--link)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              Brief
              {store.unreadBriefChanges > 0
                ? ` (${store.unreadBriefChanges})`
                : ''}
            </button>
          </div>
        )}

        {/* Main Content */}
        {!hasActiveConversation || !activeProject ? (
          <main className="min-h-0 flex-1">
            <EmptyState
              key={startText || store.activeId || 'new'}
              initialText={startText}
              onSend={(text) => {
                setStartText('');
                void store.sendMessage(text);
              }}
              onOpenExample={store.openExampleProject}
              disabled={isBusy}
              offline={store.offline}
            />
          </main>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <main
              className={`min-h-0 min-w-0 flex-1 ${
                mobileTab === 'brief' ? 'hidden lg:block' : 'block'
              }`}
            >
              <ChatPanel
                project={activeProject}
                aiConnected={aiConnected}
                isBusy={isBusy}
                thinkingLabel={store.thinkingLabel}
                slowReply={store.slowReply}
                offline={store.offline}
                failedTurn={store.failedTurn}
                highlightedQuote={highlight.quote}
                highlightedMessageId={highlight.messageId}
                highlightedCardId={highlight.cardId}
                onSendMessage={(text) => void store.sendMessage(text)}
                onAnswerQuestion={(cardId, payload, options) =>
                  void store.answerQuestion(cardId, payload, options)
                }
                onDecideSuggestion={(cardId, decision, customText, options) =>
                  void store.decideSuggestion(cardId, decision, customText, options)
                }
                onResolveConflict={(cardId, resolution, customText, options) =>
                  void store.resolveConflict(cardId, resolution, customText, options)
                }
                onContinuePending={() => void store.continuePendingEvent()}
                onRetryFailed={() => void store.retryFailedTurn()}
                onRetryAi={() => void store.retryAiMode()}
                onFinishEarly={store.finishWithWhatWeHave}
                onOpenReview={handleOpenReview}
              />
            </main>

            <aside
              aria-label="Live project brief"
              className={`min-h-0 w-full shrink-0 border-l border-[var(--border)] lg:w-[336px] xl:w-[400px] ${
                mobileTab === 'brief' ? 'block lg:block' : 'hidden lg:block'
              }`}
            >
              <LiveBriefPanel
                project={activeProject}
                recentlyChangedReqIds={store.recentlyChangedReqIds}
                newDecisionsNotice={store.newDecisionsNotice}
                onHighlightEvidence={handleHighlightFromBrief}
                onOpenReview={handleOpenReview}
                onDownloadPdf={handleDownloadPdf}
                onCopyBrief={() => void handleCopyBrief()}
                onCopyOpenQuestions={() => void handleCopyOpenQuestions()}
              />
            </aside>
          </div>
        )}
      </div>

      {activeProject && (
        <>
          <ActivityDrawer
            open={activityOpen}
            log={activeProject.log}
            aiConnected={aiConnected}
            useBasicMode={store.useBasicMode}
            onToggleBasicMode={store.toggleBasicMode}
            onClose={() => setActivityOpen(false)}
          />
          <ApprovalModal
            open={reviewOpen}
            project={activeProject}
            synthesis={store.currentSynthesis}
            synthesisLoading={store.synthesisLoading}
            onClose={() => setReviewOpen(false)}
            onApprove={handleApprove}
            onDownloadPdf={handleDownloadPdf}
            onCopyBrief={() => void handleCopyBrief()}
            onCopyOpenQuestions={() => void handleCopyOpenQuestions()}
          />
          <PrintBriefModal
            open={printOpen}
            project={activeProject}
            synthesis={store.currentSynthesis}
            onClose={() => setPrintOpen(false)}
          />
        </>
      )}

      <Dialog
        open={Boolean(copyFallback)}
        onClose={() => setCopyFallback(null)}
        titleId="copy-fallback-title"
        maxWidthClass="max-w-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2
            id="copy-fallback-title"
            className="font-display text-[16px] font-semibold text-[var(--text)]"
          >
            {copyFallback?.title ?? 'Copy text'}
          </h2>
          <button
            type="button"
            onClick={() => setCopyFallback(null)}
            aria-label="Close copy dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--muted)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 p-5">
          <p className="text-[13px] text-[var(--muted)]">
            Automatic clipboard access is blocked in this browser. Press Ctrl+C (or Cmd+C) to copy the selected text below.
          </p>
          <textarea
            ref={copyTextareaRef}
            readOnly
            value={copyFallback?.text ?? ''}
            onFocus={(e) => e.currentTarget.select()}
            rows={10}
            aria-label="Selectable text to copy"
            className="w-full resize-y rounded-[8px] border border-[var(--border)] bg-[var(--panel)] p-3 font-sans text-[13px] leading-relaxed text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
          />
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setCopyFallback(null)}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>

      <Toast toast={store.toast} onDismiss={store.dismissToast} />
    </div>
  );
}

export default function Workspace() {
  return (
    <ProjectStoreProvider>
      <WorkspaceScreen />
    </ProjectStoreProvider>
  );
}
