'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createProject, type AgentEvent, type Project } from '@/shared/project';
import { aiReady, runAgentStep, StepError } from './lib/api';
import * as storage from './lib/storage';

export interface StepProblem { message: string; code: string; retryAt: number | null }

interface Store {
  projects: Project[];
  project: Project | null;
  busy: AgentEvent['type'] | null;
  problem: StepProblem | null;
  /** null while unknown. */
  ready: boolean | null;
  saved: boolean;
  /** Requirement ids that changed in the last AI step. */
  changed: ReadonlySet<string>;
  toast: string | null;
  notify(message: string): void;
  open(id: string | null): void;
  remove(id: string): void;
  /** A change made by hand. */
  edit(change: (p: Project) => Project): void;
  /** Saves the change first, then runs the queued AI step. */
  editAndRun(change: (p: Project) => Project): void;
  retry(): void;
  stop(): void;
}

const Context = createContext<Store | null>(null);
export function useStore(): Store {
  const store = useContext(Context);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>(storage.loadProjects);
  const [activeId, setActiveId] = useState<string | null>(storage.loadActive);
  const [running, setRunning] = useState<{ id: string; type: AgentEvent['type'] } | null>(null);
  const [problems, setProblems] = useState<Record<string, StepProblem | undefined>>({});
  const [ready, setReady] = useState<boolean | null>(null);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [saved, setSaved] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const control = useRef<AbortController | null>(null);

  const project = projects.find((p) => p.id === activeId) ?? null;

  useEffect(() => { void aiReady().then(setReady); }, []);
  useEffect(() => {
    // Wait for a pause in typing before saving.
    const id = window.setTimeout(() => setSaved(storage.saveProjects(projects)), 150);
    return () => window.clearTimeout(id);
  }, [projects]);
  useEffect(() => { storage.saveActive(activeId); }, [activeId]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    const flush = () => { storage.saveProjects(projects); };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [projects]);

  const put = useCallback((next: Project) => setProjects((all) => (all.some((p) => p.id === next.id) ? all.map((p) => (p.id === next.id ? next : p)) : [next, ...all])), []);

  const run = useCallback(async (target: Project) => {
    if (!target.pending || control.current) return;
    const abort = new AbortController();
    control.current = abort;
    setRunning({ id: target.id, type: target.pending.type });
    setProblems((all) => ({ ...all, [target.id]: undefined }));
    try {
      const next = await runAgentStep(target, target.pending, abort.signal);
      const before = new Map(target.requirements.map((r) => [r.id, `${r.status}${r.detail}`]));
      const known = new Set(target.activity.map((a) => a.id));
      setChanged(new Set(next.requirements.filter((r) => before.get(r.id) !== `${r.status}${r.detail}`).map((r) => r.id)));
      put({ ...next, approvals: target.approvals, changedSinceApproval: target.approvals.length > 0, activity: [...target.activity, ...next.activity.filter((a) => !known.has(a.id))].slice(-200) });
      setReady(true);
    } catch (err) {
      const e = err instanceof StepError ? err : null;
      if (e?.code === 'missing_key') setReady(false);
      setProblems((all) => ({ ...all, [target.id]: e
        ? { message: e.message, code: e.code, retryAt: e.retryAfter ? Date.now() + e.retryAfter * 1000 : null }
        : { message: abort.signal.aborted ? 'You stopped this step.' : 'The AI step did not finish.', code: 'stopped', retryAt: null } }));
    } finally {
      control.current = null;
      setRunning(null);
    }
  }, [put]);

  const value = useMemo<Store>(() => ({
    projects, project, ready, saved, changed, toast,
    busy: running && running.id === project?.id ? running.type : null,
    problem: project ? problems[project.id] ?? null : null,
    notify: setToast,
    open: (id) => { setActiveId(id); setChanged(new Set()); },
    remove: (id) => {
      const index = projects.findIndex((p) => p.id === id);
      if (index < 0) return;
      setProjects(projects.filter((p) => p.id !== id));
      if (activeId === id) setActiveId(null);
    },
    edit: (change) => { if (project && running?.id !== project.id) put(change(project)); },
    editAndRun: (change) => {
      if (control.current) { setToast('Wait for the current step to finish.'); return; }
      const next = change(project ?? createProject());
      put(next);
      setActiveId(next.id);
      void run(next);
    },
    retry: () => { if (project) void run(project); },
    stop: () => control.current?.abort(),
  }), [projects, project, ready, saved, changed, toast, running, problems, activeId, put, run]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
