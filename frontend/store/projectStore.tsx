import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  applyClientMessage,
  applyConflictResolution,
  applyEditAnswer,
  applyFinishWithWhatWeHave,
  applyHumanApproval,
  applyQuestionAnswer,
  applySuggestionDecision,
  applyValidatedProposal,
  createEmptyProject,
} from '@/shared/engine/reducer';
import { buildDeterministicBriefSynthesis } from '@/shared/engine/brief';
import { MAX_MESSAGE_LENGTH } from '@/shared/types';
import type {
  AgentEvent,
  ApprovalRole,
  BriefSynthesis,
  Project,
} from '@/shared/types';
import { requestAgentTurn, requestBriefSynthesis } from '@/frontend/lib/api';
import { buildExampleProjectCopy } from '@/frontend/lib/exampleProject';
import {
  PROJECTS_KEY,
  loadActiveProjectId,
  loadProjects,
  loadSidebarOpen,
  loadTheme,
  saveActiveProjectId,
  saveProjects,
  saveProjectsIfUnchanged,
  saveSidebarOpen,
  saveTheme,
  type ThemeMode,
} from '@/frontend/lib/storage';

export type NetworkStatus = 'idle' | 'thinking' | 'failed';

export interface FailedTurnState {
  message: string;
  draftText: string | null;
  projectId: string;
  event: AgentEvent;
}

export interface DeletedProjectRecord {
  project: Project;
  index: number;
}

interface ProjectsState {
  projects: Project[];
  activeId: string | null;
  hydrated: boolean;
}

type ProjectAction =
  | { type: 'HYDRATE'; projects: Project[]; activeId: string | null }
  | { type: 'CREATE_PROJECT'; project: Project }
  | { type: 'OPEN_EXAMPLE'; project: Project }
  | { type: 'SELECT_PROJECT'; id: string }
  | { type: 'RENAME_PROJECT'; id: string; title: string }
  | { type: 'DELETE_PROJECT'; id: string }
  | { type: 'RESTORE_PROJECT'; record: DeletedProjectRecord }
  | { type: 'UPSERT_PROJECT'; project: Project };

function projectsReducer(state: ProjectsState, action: ProjectAction): ProjectsState {
  switch (action.type) {
    case 'HYDRATE':
      return {
        projects: action.projects,
        activeId: action.activeId,
        hydrated: true,
      };
    case 'CREATE_PROJECT':
      return {
        ...state,
        projects: [action.project, ...state.projects],
        activeId: action.project.id,
      };
    case 'OPEN_EXAMPLE':
      return {
        ...state,
        projects: [action.project, ...state.projects],
        activeId: action.project.id,
      };
    case 'SELECT_PROJECT':
      return {
        ...state,
        activeId: action.id,
      };
    case 'RENAME_PROJECT': {
      const clean = action.title.trim();
      if (!clean) return state;
      const now = new Date().toISOString();
      return {
        ...state,
        projects: state.projects.map((p) =>
          p.id === action.id ? { ...p, title: clean, updatedAt: now } : p
        ),
      };
    }
    case 'DELETE_PROJECT': {
      const remaining = state.projects.filter((p) => p.id !== action.id);
      const nextActive =
        state.activeId === action.id ? remaining[0]?.id ?? null : state.activeId;
      return {
        ...state,
        projects: remaining,
        activeId: nextActive,
      };
    }
    case 'RESTORE_PROJECT': {
      const { project, index } = action.record;
      const exists = state.projects.some((p) => p.id === project.id);
      if (exists) return state;
      const next = [...state.projects];
      const clampedIdx = Math.max(0, Math.min(index, next.length));
      next.splice(clampedIdx, 0, project);
      return {
        ...state,
        projects: next,
        activeId: project.id,
      };
    }
    case 'UPSERT_PROJECT': {
      const idx = state.projects.findIndex((p) => p.id === action.project.id);
      if (idx === -1) {
        return {
          ...state,
          projects: [action.project, ...state.projects],
        };
      }
      const next = [...state.projects];
      next[idx] = action.project;
      return {
        ...state,
        projects: next,
      };
    }
    default:
      return state;
  }
}

const THINKING_LABELS: Record<AgentEvent['type'], string> = {
  'request.submitted': 'Reading your request and checking what is still open',
  'message.sent': 'Checking your update against the brief',
  'question.answered': 'Updating the brief and picking the next decision',
  'answer.edited': 'Checking what depends on your changed answer',
  'suggestion.decided': 'Checking what is still open',
  'conflict.resolved': 'Verifying the conflict is resolved',
};

export interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ProjectStoreValue {
  hydrated: boolean;
  projects: Project[];
  activeId: string | null;
  activeProject: Project | null;

  // Separate network state
  networkStatus: NetworkStatus;
  thinkingLabel: string | null;
  slowReply: boolean;
  offline: boolean;
  failedTurn: FailedTurnState | null;
  announcement: string;

  // Storage health states
  storageFull: boolean;
  recoveredCorrupt: boolean;
  dismissRecoveredCorrupt: () => void;
  storageConflict: boolean;
  reloadFromStorage: () => void;
  forceSaveCurrentTab: () => void;

  // Brief diff / highlight feedback
  recentlyChangedReqIds: Record<string, number>;
  newDecisionsNotice: number;
  unreadBriefChanges: number;
  clearUnreadBriefChanges: () => void;

  // Theme, Sidebar & Basic mode toggle
  theme: ThemeMode;
  toggleTheme: () => void;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  useBasicMode: boolean;
  toggleBasicMode: () => void;

  // Synthesis
  currentSynthesis: BriefSynthesis | null;
  synthesisLoading: boolean;
  generateBriefSummary: (project: Project) => Promise<BriefSynthesis>;

  // Toast with optional Undo
  toast: ToastState | null;
  showToast: (toast: ToastState, durationMs?: number) => void;
  dismissToast: () => void;

  // Project actions (all routed through shared reducer)
  createNewProject: () => Project;
  selectProject: (id: string) => void;
  openExampleProject: () => Project;
  renameProject: (id: string, title: string) => void;
  deleteProjectWithUndo: (id: string) => void;

  // Turn actions
  sendMessage: (text: string) => Promise<void>;
  answerQuestion: (
    cardId: string,
    payload: { selected: string[]; customText: string | null; deferred: boolean },
    options?: { isEdit?: boolean }
  ) => Promise<void>;
  decideSuggestion: (
    cardId: string,
    decision: 'accept' | 'change' | 'reject',
    customText?: string,
    options?: { isEdit?: boolean }
  ) => Promise<void>;
  resolveConflict: (
    cardId: string,
    resolution: 'keep_a' | 'keep_b' | 'explain',
    customText?: string,
    options?: { isEdit?: boolean }
  ) => Promise<void>;
  continuePendingEvent: () => Promise<void>;
  retryFailedTurn: () => Promise<void>;
  retryAiMode: () => Promise<void>;
  finishWithWhatWeHave: () => void;
  approveProject: (
    approvedBy: string,
    role: ApprovalRole,
    synthesis: BriefSynthesis | null
  ) => void;
  clearFailedTurn: () => void;
}

const ProjectStoreContext = createContext<ProjectStoreValue | null>(null);

export function ProjectStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(projectsReducer, {
    projects: [],
    activeId: null,
    hydrated: false,
  });

  // Separate network state
  const [offline, setOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [failedTurn, setFailedTurn] = useState<FailedTurnState | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // Storage health states
  const [storageFull, setStorageFull] = useState(false);
  const [recoveredCorrupt, setRecoveredCorrupt] = useState(false);
  const [storageConflict, setStorageConflict] = useState(false);
  const lastKnownRawRef = useRef<string | null>(null);
  const skipNextSaveRef = useRef(false);

  // Brief diff / highlight state
  const [recentlyChangedReqIds, setRecentlyChangedReqIds] = useState<
    Record<string, number>
  >({});
  const [newDecisionsNotice, setNewDecisionsNotice] = useState(0);
  const [unreadBriefChanges, setUnreadBriefChanges] = useState(0);

  // Theme, Sidebar & Basic mode preference
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => loadSidebarOpen());
  const [useBasicMode, setUseBasicMode] = useState<boolean>(false);
  const useBasicModeRef = useRef(false);
  useEffect(() => {
    useBasicModeRef.current = useBasicMode;
  }, [useBasicMode]);

  // Synthesis cache
  const [synthesisMap, setSynthesisMap] = useState<Record<string, BriefSynthesis>>({});
  const [synthesisLoading, setSynthesisLoading] = useState(false);

  // Toast (supports 6s Undo)
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const slowTimersRef = useRef<Map<string, number>>(new Map());
  const newDecisionsTimerRef = useRef<number | null>(null);
  const inFlightIdsRef = useRef<Set<string>>(new Set());
  const [thinkingByProject, setThinkingByProject] = useState<Record<string, string>>({});
  const [slowByProject, setSlowByProject] = useState<Record<string, boolean>>({});

  const activeProject =
    state.projects.find((p) => p.id === state.activeId) ?? null;

  const latestProjectRef = useRef<Project | null>(activeProject);
  useEffect(() => {
    latestProjectRef.current = activeProject;
  }, [activeProject]);

  // Hydrate once on client mount (ensures clean loading state)
  useEffect(() => {
    const loaded = loadProjects();
    const storedActive = loadActiveProjectId();
    const validActive =
      storedActive && loaded.projects.some((p) => p.id === storedActive)
        ? storedActive
        : loaded.projects[0]?.id ?? null;

    if (loaded.recoveredCorrupt) {
      setRecoveredCorrupt(true);
    }
    if (loaded.storageUnavailable) {
      setStorageFull(true);
    }

    lastKnownRawRef.current = loaded.raw;
    dispatch({
      type: 'HYDRATE',
      projects: loaded.projects,
      activeId: validActive,
    });
  }, []);

  // Online / offline listeners
  useEffect(() => {
    const handleOnline = () => setOffline(false);
    const handleOffline = () => setOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cross-tab overwrite detection: pause auto-save if another tab updated storage
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== PROJECTS_KEY) return;
      if (e.newValue !== lastKnownRawRef.current) {
        setStorageConflict(true);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  // Persist projects after hydration (refusing to silently overwrite another tab)
  useEffect(() => {
    if (!state.hydrated) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    if (storageConflict) return;
    const result = saveProjectsIfUnchanged(
      state.projects,
      lastKnownRawRef.current
    );
    if (result.conflict) {
      setStorageConflict(true);
      return;
    }
    if (!result.ok && result.quotaExceeded) {
      setStorageFull(true);
    } else if (result.ok) {
      lastKnownRawRef.current = result.raw;
      setStorageFull(false);
    }
  }, [state.projects, state.hydrated, storageConflict]);

  useEffect(() => {
    if (!state.hydrated) return;
    saveActiveProjectId(state.activeId);
  }, [state.activeId, state.hydrated]);

  useEffect(() => {
    saveSidebarOpen(sidebarOpen);
  }, [sidebarOpen]);

  // Reset per-project transient UI counters on project switch
  useEffect(() => {
    setUnreadBriefChanges(0);
    setNewDecisionsNotice(0);
    setRecentlyChangedReqIds({});
    setFailedTurn(null);
  }, [state.activeId]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (next: ToastState, durationMs = 4000) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast(next);
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const trackRequirementChanges = useCallback((prev: Project, next: Project) => {
    const prevMap = new Map(prev.requirements.map((r) => [r.id, r]));
    const changedIds: Record<string, number> = {};
    const stamp = Date.now();
    let delta = 0;

    for (const r of next.requirements) {
      if (r.status === 'rejected') continue;
      const old = prevMap.get(r.id);
      if (!old) {
        changedIds[r.id] = stamp;
        delta += 1;
      } else if (old.value !== r.value || old.status !== r.status || old.title !== r.title) {
        changedIds[r.id] = stamp;
      }
    }

    if (Object.keys(changedIds).length > 0) {
      setRecentlyChangedReqIds((curr) => ({ ...curr, ...changedIds }));
      setUnreadBriefChanges((c) => c + Object.keys(changedIds).length);
      window.setTimeout(() => {
        setRecentlyChangedReqIds((curr) => {
          const copy = { ...curr };
          for (const [id, ts] of Object.entries(changedIds)) {
            if (copy[id] === ts) delete copy[id];
          }
          return copy;
        });
      }, 2100);
    }

    if (delta > 0) {
      setNewDecisionsNotice(delta);
      if (newDecisionsTimerRef.current) {
        window.clearTimeout(newDecisionsTimerRef.current);
      }
      newDecisionsTimerRef.current = window.setTimeout(() => {
        setNewDecisionsNotice(0);
      }, 5000);
    }
  }, []);

  const clearSlowTimer = useCallback((projectId: string) => {
    const timer = slowTimersRef.current.get(projectId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      slowTimersRef.current.delete(projectId);
    }
    setSlowByProject((prev) => {
      if (!prev[projectId]) return prev;
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
  }, []);

  const clearProjectThinking = useCallback(
    (projectId: string) => {
      clearSlowTimer(projectId);
      setThinkingByProject((prev) => {
        if (!(projectId in prev)) return prev;
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
      inFlightIdsRef.current.delete(projectId);
    },
    [clearSlowTimer]
  );

  const dispatchAgentCall = useCallback(
    async (
      projectSnapshot: Project,
      event: AgentEvent,
      draftTextForRetry: string | null = null
    ) => {
      const requestProjectId = projectSnapshot.id;
      const requestRevision = projectSnapshot.revision;
      if (inFlightIdsRef.current.has(requestProjectId)) return;
      inFlightIdsRef.current.add(requestProjectId);

      setFailedTurn((prev) =>
        prev && prev.projectId === requestProjectId ? null : prev
      );
      setThinkingByProject((prev) => ({
        ...prev,
        [requestProjectId]:
          THINKING_LABELS[event.type] ?? 'Checking what is still open',
      }));
      clearSlowTimer(requestProjectId);
      const timerId = window.setTimeout(() => {
        setSlowByProject((prev) => ({ ...prev, [requestProjectId]: true }));
      }, 8_000);
      slowTimersRef.current.set(requestProjectId, timerId);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        clearProjectThinking(requestProjectId);
        setFailedTurn({
          message: 'You appear to be offline. Reconnect and retry to continue.',
          draftText: draftTextForRetry,
          projectId: requestProjectId,
          event,
        });
        return;
      }

      try {
        const res = await requestAgentTurn({
          projectId: requestProjectId,
          revision: requestRevision,
          event,
          state: projectSnapshot,
          preferBasic: useBasicModeRef.current,
        });

        // R10: Discard reply if projectId or revision is out of date
        const current = latestProjectRef.current;
        if (
          !current ||
          current.id !== res.projectId ||
          current.revision !== res.revision
        ) {
          return;
        }

        const updated = applyValidatedProposal(
          current,
          res.proposal,
          res.mode,
          res.log,
          event.type
        );
        dispatch({ type: 'UPSERT_PROJECT', project: updated });
        latestProjectRef.current = updated;
        trackRequirementChanges(current, updated);

        const openCard = updated.cards.find((c) => c.status === 'open');
        if (openCard) {
          setAnnouncement(`New question: ${openCard.prompt}`);
        } else if (updated.phase === 'review') {
          setAnnouncement('Your project brief is ready for review.');
        } else {
          setAnnouncement(res.proposal.reply);
        }
      } catch (err) {
        const current = latestProjectRef.current;
        if (
          !current ||
          current.id !== requestProjectId ||
          current.revision !== requestRevision
        ) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Could not reach BriefReady. Your text is saved locally.';
        setFailedTurn({
          message,
          draftText: draftTextForRetry,
          projectId: requestProjectId,
          event,
        });
        setAnnouncement(`Turn failed: ${message}`);
      } finally {
        clearProjectThinking(requestProjectId);
      }
    },
    [clearProjectThinking, clearSlowTimer, trackRequirementChanges]
  );

  const createNewProject = useCallback((): Project => {
    const fresh = createEmptyProject();
    dispatch({ type: 'CREATE_PROJECT', project: fresh });
    latestProjectRef.current = fresh;
    return fresh;
  }, []);

  const selectProject = useCallback((id: string) => {
    dispatch({ type: 'SELECT_PROJECT', id });
  }, []);

  const openExampleProject = useCallback((): Project => {
    const copy = buildExampleProjectCopy();
    dispatch({ type: 'OPEN_EXAMPLE', project: copy });
    latestProjectRef.current = copy;
    showToast({ message: 'Opened a separate copy of the Dental Clinic example.' });
    return copy;
  }, [showToast]);

  const renameProject = useCallback((id: string, title: string) => {
    dispatch({ type: 'RENAME_PROJECT', id, title });
  }, []);

  const deleteProjectWithUndo = useCallback(
    (id: string) => {
      const idx = state.projects.findIndex((p) => p.id === id);
      if (idx === -1) return;
      const target = state.projects[idx];
      const record: DeletedProjectRecord = { project: target, index: idx };
      dispatch({ type: 'DELETE_PROJECT', id });
      showToast(
        {
          message: `Deleted "${target.title}".`,
          actionLabel: 'Undo',
          onAction: () => {
            dispatch({ type: 'RESTORE_PROJECT', record });
            dismissToast();
          },
        },
        6_000
      );
    },
    [state.projects, showToast, dismissToast]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!text) return;

      let base = latestProjectRef.current;
      if (base && inFlightIdsRef.current.has(base.id)) return;
      const isInitial = !base || base.messages.length === 0;
      if (!base) {
        base = createEmptyProject();
        dispatch({ type: 'CREATE_PROJECT', project: base });
      }

      const { project: next, event } = applyClientMessage(
        base,
        text,
        isInitial ? 'request.submitted' : 'message.sent'
      );
      dispatch({ type: 'UPSERT_PROJECT', project: next });
      latestProjectRef.current = next;
      await dispatchAgentCall(next, event, text);
    },
    [dispatchAgentCall]
  );

  const answerQuestion = useCallback(
    async (
      cardId: string,
      payload: { selected: string[]; customText: string | null; deferred: boolean },
      options?: { isEdit?: boolean }
    ) => {
      const base0 = latestProjectRef.current;
      if (!base0 || inFlightIdsRef.current.has(base0.id)) return;

      let working = base0;
      if (options?.isEdit) {
        working = applyEditAnswer(working, cardId).project;
      }

      const { project: next, event } = applyQuestionAnswer(working, cardId, payload);
      dispatch({ type: 'UPSERT_PROJECT', project: next });
      latestProjectRef.current = next;
      trackRequirementChanges(base0, next);
      await dispatchAgentCall(next, event, payload.customText);
    },
    [dispatchAgentCall, trackRequirementChanges]
  );

  const decideSuggestion = useCallback(
    async (
      cardId: string,
      decision: 'accept' | 'change' | 'reject',
      customText?: string,
      options?: { isEdit?: boolean }
    ) => {
      const base0 = latestProjectRef.current;
      if (!base0 || inFlightIdsRef.current.has(base0.id)) return;

      let working = base0;
      if (options?.isEdit) {
        working = applyEditAnswer(working, cardId).project;
      }

      const { project: next, event } = applySuggestionDecision(
        working,
        cardId,
        decision,
        customText
      );
      dispatch({ type: 'UPSERT_PROJECT', project: next });
      latestProjectRef.current = next;
      trackRequirementChanges(base0, next);
      await dispatchAgentCall(next, event, customText ?? null);
    },
    [dispatchAgentCall, trackRequirementChanges]
  );

  const resolveConflict = useCallback(
    async (
      cardId: string,
      resolution: 'keep_a' | 'keep_b' | 'explain',
      customText?: string,
      options?: { isEdit?: boolean }
    ) => {
      const base0 = latestProjectRef.current;
      if (!base0 || inFlightIdsRef.current.has(base0.id)) return;

      let working = base0;
      if (options?.isEdit) {
        working = applyEditAnswer(working, cardId).project;
      }

      const { project: next, event } = applyConflictResolution(
        working,
        cardId,
        resolution,
        customText
      );
      dispatch({ type: 'UPSERT_PROJECT', project: next });
      latestProjectRef.current = next;
      trackRequirementChanges(base0, next);
      await dispatchAgentCall(next, event, customText ?? null);
    },
    [dispatchAgentCall, trackRequirementChanges]
  );

  const continuePendingEvent = useCallback(async () => {
    const current = latestProjectRef.current;
    if (!current?.pendingEvent || inFlightIdsRef.current.has(current.id)) return;
    await dispatchAgentCall(current, current.pendingEvent, null);
  }, [dispatchAgentCall]);

  const retryFailedTurn = useCallback(async () => {
    const current = latestProjectRef.current;
    if (!current || !failedTurn || inFlightIdsRef.current.has(current.id)) return;
    await dispatchAgentCall(current, failedTurn.event, failedTurn.draftText);
  }, [failedTurn, dispatchAgentCall]);

  const retryAiMode = useCallback(async () => {
    const current = latestProjectRef.current;
    if (!current || inFlightIdsRef.current.has(current.id)) return;
    const event: AgentEvent = current.pendingEvent ?? {
      type: 'message.sent',
      detail: 'Retry AI mode',
      at: new Date().toISOString(),
    };
    await dispatchAgentCall(current, event, null);
  }, [dispatchAgentCall]);

  const generateBriefSummary = useCallback(
    async (project: Project): Promise<BriefSynthesis> => {
      const latestApproval = project.approvals[project.approvals.length - 1];
      if (project.phase === 'approved' && latestApproval?.snapshot.synthesis) {
        setSynthesisMap((prev) => ({
          ...prev,
          [project.id]: latestApproval.snapshot.synthesis!,
        }));
        return latestApproval.snapshot.synthesis;
      }

      setSynthesisLoading(true);
      try {
        const res = await requestBriefSynthesis(project, useBasicModeRef.current);
        const synthesis: BriefSynthesis = {
          overview: res.overview,
          deliverables: res.deliverables,
          acceptance: res.acceptance,
        };
        setSynthesisMap((prev) => ({ ...prev, [project.id]: synthesis }));
        return synthesis;
      } catch {
        const fallback = buildDeterministicBriefSynthesis(project);
        setSynthesisMap((prev) => ({ ...prev, [project.id]: fallback }));
        return fallback;
      } finally {
        setSynthesisLoading(false);
      }
    },
    []
  );

  const finishWithWhatWeHave = useCallback(() => {
    const current = latestProjectRef.current;
    if (!current || inFlightIdsRef.current.has(current.id)) return;
    const updated = applyFinishWithWhatWeHave(current);
    dispatch({ type: 'UPSERT_PROJECT', project: updated });
    latestProjectRef.current = updated;
    showToast({
      message: 'Open items moved to To be confirmed. Ready for review.',
    });
  }, [showToast]);

  const reloadFromStorage = useCallback(() => {
    const loaded = loadProjects();
    const validActive =
      state.activeId && loaded.projects.some((p) => p.id === state.activeId)
        ? state.activeId
        : loaded.projects[0]?.id ?? null;
    lastKnownRawRef.current = loaded.raw;
    skipNextSaveRef.current = true;
    setStorageConflict(false);
    dispatch({
      type: 'HYDRATE',
      projects: loaded.projects,
      activeId: validActive,
    });
    showToast({ message: 'Reloaded the latest saved projects.' });
  }, [state.activeId, showToast]);

  const forceSaveCurrentTab = useCallback(() => {
    const result = saveProjects(state.projects);
    if (result.ok) {
      lastKnownRawRef.current = result.raw;
      setStorageConflict(false);
      setStorageFull(false);
      showToast({ message: 'Saved this tab’s version.' });
    } else if (result.quotaExceeded) {
      setStorageFull(true);
    }
  }, [state.projects, showToast]);

  const approveProject = useCallback(
    (approvedBy: string, role: ApprovalRole, synthesis: BriefSynthesis | null) => {
      const current = latestProjectRef.current;
      if (!current) return;
      const updated = applyHumanApproval(current, approvedBy, role, synthesis);
      dispatch({ type: 'UPSERT_PROJECT', project: updated });
      latestProjectRef.current = updated;
      showToast({
        message: `Brief v${updated.approvals.length} approved by ${approvedBy.trim()}.`,
      });
    },
    [showToast]
  );

  const currentSynthesis = activeProject
    ? synthesisMap[activeProject.id] ??
      activeProject.approvals[activeProject.approvals.length - 1]?.snapshot
        .synthesis ??
      null
    : null;

  const activeThinkingLabel = state.activeId
    ? thinkingByProject[state.activeId] ?? null
    : null;
  const activeSlowReply = state.activeId
    ? Boolean(slowByProject[state.activeId])
    : false;
  const activeFailedTurn =
    failedTurn && failedTurn.projectId === state.activeId ? failedTurn : null;
  const networkStatus: NetworkStatus = activeThinkingLabel
    ? 'thinking'
    : activeFailedTurn
    ? 'failed'
    : 'idle';

  const value: ProjectStoreValue = {
    hydrated: state.hydrated,
    projects: state.projects,
    activeId: state.activeId,
    activeProject,
    networkStatus,
    thinkingLabel: activeThinkingLabel,
    slowReply: activeSlowReply,
    offline,
    failedTurn: activeFailedTurn,
    announcement,
    storageFull,
    recoveredCorrupt,
    dismissRecoveredCorrupt: () => setRecoveredCorrupt(false),
    storageConflict,
    reloadFromStorage,
    forceSaveCurrentTab,
    recentlyChangedReqIds,
    newDecisionsNotice,
    unreadBriefChanges,
    clearUnreadBriefChanges: () => setUnreadBriefChanges(0),
    theme,
    toggleTheme: () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light')),
    sidebarOpen,
    toggleSidebar: () => setSidebarOpen((prev) => !prev),
    useBasicMode,
    toggleBasicMode: () => setUseBasicMode((prev) => !prev),
    currentSynthesis,
    synthesisLoading,
    generateBriefSummary,
    toast,
    showToast,
    dismissToast,
    createNewProject,
    selectProject,
    openExampleProject,
    renameProject,
    deleteProjectWithUndo,
    sendMessage,
    answerQuestion,
    decideSuggestion,
    resolveConflict,
    continuePendingEvent,
    retryFailedTurn,
    retryAiMode,
    finishWithWhatWeHave,
    approveProject,
    clearFailedTurn: () => setFailedTurn(null),
  };

  return (
    <ProjectStoreContext.Provider value={value}>
      {children}
    </ProjectStoreContext.Provider>
  );
}

export function useProjectStore(): ProjectStoreValue {
  const ctx = useContext(ProjectStoreContext);
  if (!ctx) {
    throw new Error('useProjectStore must be used inside ProjectStoreProvider.');
  }
  return ctx;
}
