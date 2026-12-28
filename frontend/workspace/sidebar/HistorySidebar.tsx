import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Trash2, X, FileText, Search, Pencil, Check } from 'lucide-react';
import { computeProgress } from '@/shared/engine/progress';
import { SITE_TYPE_LABELS, type Project } from '@/shared/types';
import {
  EXAMPLE_TITLE_MARKER,
  isExampleProject,
} from '@/frontend/lib/exampleProject';
import { Button } from '@/frontend/workspace/ui/Button';
import { Dialog } from '@/frontend/workspace/ui/Dialog';

interface HistorySidebarProps {
  projects: Project[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onOpenExample: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopOpen: boolean;
}

function isSameCalendarDay(isoDate: string, ref: Date): boolean {
  const d = new Date(isoDate);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export function HistorySidebar({
  projects,
  activeId,
  onSelect,
  onNew,
  onOpenExample,
  onRename,
  onDelete,
  mobileOpen,
  onCloseMobile,
  desktopOpen,
}: HistorySidebarProps) {
  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        SITE_TYPE_LABELS[p.siteType].toLowerCase().includes(q)
    );
  }, [projects, query]);

  const { today, earlier } = useMemo(() => {
    const now = new Date();
    const t: Project[] = [];
    const e: Project[] = [];
    for (const p of filtered) {
      if (isSameCalendarDay(p.updatedAt, now)) t.push(p);
      else e.push(p);
    }
    return { today: t, earlier: e };
  }, [filtered]);

  const startRename = (p: Project) => {
    setRenamingId(p.id);
    setRenameDraft(p.title);
  };

  const commitRename = (e?: FormEvent) => {
    e?.preventDefault();
    if (renamingId && renameDraft.trim()) {
      onRename(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const renderGroup = (label: string, items: Project[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mt-4 first:mt-1">
        <div className="px-3 pb-1.5 text-[13px] font-medium text-[var(--br-muted)]">
          {label}
        </div>
        <ul className="space-y-0.5" role="list">
          {items.map((project) => {
            const isActive = project.id === activeId;
            const stats = computeProgress(project);
            const example = isExampleProject(project);
            const isRenaming = renamingId === project.id;

            const phaseText =
              project.phase === 'approved'
                ? 'Approved'
                : project.approvals.length > 0
                ? 'Changed'
                : project.phase === 'review'
                ? 'In review'
                : 'Draft';

            return (
              <li key={project.id} className="group relative">
                {isRenaming ? (
                  <form
                    onSubmit={commitRename}
                    className="flex items-center gap-1 rounded-[8px] border border-[var(--br-violet-fill)] bg-[var(--br-raised)] px-2.5 py-1.5"
                  >
                    <label htmlFor={`rename-${project.id}`} className="sr-only">
                      Rename project
                    </label>
                    <input
                      id={`rename-${project.id}`}
                      type="text"
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setRenamingId(null);
                        }
                      }}
                      className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--br-text)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save project name"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--br-violet-text)] hover:bg-[var(--br-violet-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancel rename"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--br-muted)] hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <div
                    className={`rounded-[8px] transition-colors duration-150 ${
                      isActive
                        ? 'bg-[var(--br-violet-tint)] text-[var(--br-text)]'
                        : 'text-[var(--br-text)] hover:bg-[var(--br-raised)]/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(project.id);
                        onCloseMobile();
                      }}
                      className="min-h-[48px] w-full rounded-[8px] px-3 py-2.5 pr-16 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
                    >
                      <div className="truncate text-[14px] font-medium leading-snug">
                        {project.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-[var(--br-muted)] tabular-nums">
                        <span>{example ? 'Example' : phaseText}</span>
                        <span aria-hidden="true">·</span>
                        <span>{SITE_TYPE_LABELS[project.siteType]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {stats.settled}/{stats.total}
                        </span>
                      </div>
                    </button>

                    <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startRename(project);
                        }}
                        aria-label={`Rename ${project.title}`}
                        title="Rename"
                        className="inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[8px] text-[var(--br-muted)] hover:bg-[var(--br-page)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDelete(project);
                        }}
                        aria-label={`Delete ${project.title}`}
                        title="Delete"
                        className="inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[8px] text-[var(--br-muted)] hover:bg-[var(--br-conflict-tint)] hover:text-[var(--br-conflict)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[var(--br-panel)]">
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--br-border)] px-3 py-3">
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            onNew();
            onCloseMobile();
          }}
          className="flex-1 justify-center"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New project
        </Button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close history drawer"
          className="ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[var(--br-muted)] hover:bg-[var(--br-page)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search projects */}
      <div className="shrink-0 border-b border-[var(--br-border)] px-3 py-2.5">
        <div className="flex items-center gap-2 rounded-[8px] border border-[var(--br-border)] bg-[var(--br-raised)] px-2.5 py-1.5 focus-within:border-[var(--br-violet-fill)] focus-within:ring-1 focus-within:ring-[var(--br-violet-fill)]">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--br-muted)]"
            aria-hidden="true"
          />
          <label htmlFor="sidebar-search" className="sr-only">
            Search projects
          </label>
          <input
            id="sidebar-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects"
            className="w-full bg-transparent text-[14px] text-[var(--br-text)] placeholder:text-[var(--br-muted)] focus:outline-none"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {projects.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-[14px] leading-relaxed text-[var(--br-muted)]">
              No projects yet. Start a website request or open the Dental Clinic example below.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-[14px] text-[var(--br-muted)]">
              No projects match &ldquo;{query.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 text-[13px] font-medium text-[var(--br-violet-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
            >
              Clear search
            </button>
          </div>
        ) : (
          <>
            {renderGroup('Today', today)}
            {renderGroup('Earlier', earlier)}
          </>
        )}
      </div>

      <div className="br-safe-bottom shrink-0 border-t border-[var(--br-border)] px-3 pt-3">
        <button
          type="button"
          onClick={() => {
            onOpenExample();
            onCloseMobile();
          }}
          className="flex min-h-[44px] w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--br-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
        >
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--br-violet-text)]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-medium text-[var(--br-text)]">
              Dental Clinic copy
            </div>
            <div className="truncate text-[13px] text-[var(--br-muted)]">
              {EXAMPLE_TITLE_MARKER}
            </div>
          </div>
        </button>
        <p className="mt-1.5 px-2.5 text-[13px] text-[var(--br-muted)]">
          Saved in this browser.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {desktopOpen && (
        <aside
          aria-label="Project history"
          className="hidden h-full w-[224px] shrink-0 border-r border-[var(--br-border)] md:block xl:w-[264px]"
        >
          {sidebarBody}
        </aside>
      )}

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-[#1B1726]/40 dark:bg-black/55"
              onClick={onCloseMobile}
              aria-hidden="true"
            />
            <motion.aside
              aria-label="Project history"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="br-overlay-shadow relative z-10 h-dvh w-[290px] max-w-[85vw] border-r border-[var(--br-border)]"
            >
              {sidebarBody}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* In-app delete confirmation dialog */}
      <Dialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        titleId="delete-dialog-title"
        descriptionId="delete-dialog-desc"
        maxWidthClass="max-w-sm"
      >
        <div className="p-6">
          <h2
            id="delete-dialog-title"
            className="font-display text-[20px] font-semibold leading-snug text-[var(--br-text)]"
          >
            Delete project?
          </h2>
          <p
            id="delete-dialog-desc"
            className="mt-2.5 text-[15px] leading-relaxed text-[var(--br-muted)]"
          >
            Remove{' '}
            <span className="font-medium text-[var(--br-text)]">
              {pendingDelete?.title}
            </span>{' '}
            from your browser history. You can undo for 6 seconds after deleting.
          </p>
          <div className="mt-6 flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (pendingDelete) {
                  onDelete(pendingDelete.id);
                }
                setPendingDelete(null);
              }}
            >
              Delete project
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
