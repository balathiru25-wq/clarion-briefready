import { projectSchema, storedProjectsEnvelopeSchema } from '@/shared/schemas';
import type { Project } from '@/shared/types';

export const PROJECTS_KEY = 'briefready_v1_projects';
const ACTIVE_KEY = 'briefready_v1_active_id';
const THEME_KEY = 'briefready_v1_theme';
const SIDEBAR_KEY = 'briefready_v1_sidebar_open';

export type ThemeMode = 'light' | 'dark';

export interface LoadProjectsResult {
  projects: Project[];
  raw: string | null;
  recoveredCorrupt: boolean;
  quarantineKey: string | null;
  storageUnavailable: boolean;
}

export interface SaveProjectsResult {
  ok: boolean;
  quotaExceeded: boolean;
  conflict: boolean;
  raw: string | null;
}

/**
 * Pure check used by both browser code and tests: true when another tab
 * changed the stored JSON string after this tab last read or wrote it.
 */
export function hasStorageConflict(
  expectedRaw: string | null,
  currentRaw: string | null
): boolean {
  if (expectedRaw === null) return false;
  if (currentRaw === null) return true;
  return expectedRaw !== currentRaw;
}

/**
 * Loads and validates stored projects from localStorage.
 * Moves corrupt payloads aside under a timestamped key instead of crashing.
 */
export function loadProjects(): LoadProjectsResult {
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      return {
        projects: [],
        raw: null,
        recoveredCorrupt: false,
        quarantineKey: null,
        storageUnavailable: false,
      };
    }

    const parsedJson: unknown = JSON.parse(raw);
    const envelope = storedProjectsEnvelopeSchema.safeParse(parsedJson);
    if (envelope.success) {
      return {
        projects: envelope.data.projects,
        raw,
        recoveredCorrupt: false,
        quarantineKey: null,
        storageUnavailable: false,
      };
    }

    // Attempt partial recovery if an array of projects was stored
    if (
      parsedJson &&
      typeof parsedJson === 'object' &&
      Array.isArray((parsedJson as { projects?: unknown }).projects)
    ) {
      const candidates = (parsedJson as { projects: unknown[] }).projects;
      const validProjects: Project[] = [];
      let hadBadEntry = false;
      for (const item of candidates) {
        const res = projectSchema.safeParse(item);
        if (res.success) validProjects.push(res.data);
        else hadBadEntry = true;
      }
      if (hadBadEntry) {
        const quarantineKey = `${PROJECTS_KEY}_corrupt_${Date.now()}`;
        window.localStorage.setItem(quarantineKey, raw);
        const saved = saveProjects(validProjects);
        return {
          projects: validProjects,
          raw: saved.raw,
          recoveredCorrupt: true,
          quarantineKey,
          storageUnavailable: false,
        };
      }
    }

    // Fully corrupt: quarantine and reset cleanly
    const quarantineKey = `${PROJECTS_KEY}_corrupt_${Date.now()}`;
    window.localStorage.setItem(quarantineKey, raw);
    window.localStorage.removeItem(PROJECTS_KEY);
    return {
      projects: [],
      raw: null,
      recoveredCorrupt: true,
      quarantineKey,
      storageUnavailable: false,
    };
  } catch {
    try {
      const raw = window.localStorage.getItem(PROJECTS_KEY);
      if (raw) {
        const quarantineKey = `${PROJECTS_KEY}_corrupt_${Date.now()}`;
        window.localStorage.setItem(quarantineKey, raw);
        window.localStorage.removeItem(PROJECTS_KEY);
        return {
          projects: [],
          raw: null,
          recoveredCorrupt: true,
          quarantineKey,
          storageUnavailable: false,
        };
      }
    } catch {
      return {
        projects: [],
        raw: null,
        recoveredCorrupt: false,
        quarantineKey: null,
        storageUnavailable: true,
      };
    }
    return {
      projects: [],
      raw: null,
      recoveredCorrupt: false,
      quarantineKey: null,
      storageUnavailable: false,
    };
  }
}

export function saveProjects(projects: Project[]): SaveProjectsResult {
  try {
    const payload = JSON.stringify({
      schemaVersion: 1,
      projects,
    });
    window.localStorage.setItem(PROJECTS_KEY, payload);
    return { ok: true, quotaExceeded: false, conflict: false, raw: payload };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014);
    return {
      ok: false,
      quotaExceeded: isQuota || true,
      conflict: false,
      raw: null,
    };
  }
}

export function saveProjectsIfUnchanged(
  projects: Project[],
  expectedRaw: string | null
): SaveProjectsResult {
  try {
    const currentRaw = window.localStorage.getItem(PROJECTS_KEY);
    if (hasStorageConflict(expectedRaw, currentRaw)) {
      return {
        ok: false,
        quotaExceeded: false,
        conflict: true,
        raw: currentRaw,
      };
    }
  } catch {
    // Fall through to saveProjects which handles unavailable storage cleanly
  }
  return saveProjects(projects);
}

export function loadActiveProjectId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function saveActiveProjectId(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(ACTIVE_KEY, id);
    else window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadSidebarOpen(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_KEY);
    if (stored === 'false') return false;
  } catch {
    // Ignore
  }
  return true;
}

export function saveSidebarOpen(open: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, String(open));
  } catch {
    // Ignore
  }
}
