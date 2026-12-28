import { projectSchema, type Project } from '@/shared/project';

const PROJECTS = 'brief_ready_v2_projects';
const ACTIVE = 'brief_ready_v2_active';
const THEME = 'brief_ready_theme';
export type Theme = 'light' | 'dark';

const read = (key: string) => { try { return window.localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { window.localStorage.setItem(key, value); return true; } catch { return false; } };

/** Skips anything damaged and keeps a copy of it, so one bad project never blanks the app. */
export function loadProjects(): Project[] {
  const raw = read(PROJECTS);
  if (!raw) return [];
  let list: unknown;
  try { list = JSON.parse(raw); } catch { list = null; }
  const items = Array.isArray(list) ? list : [];
  const good = items.flatMap((item) => { const r = projectSchema.safeParse(item); return r.success ? [r.data] : []; });
  if (!Array.isArray(list) || good.length < items.length) write(`${PROJECTS}_damaged`, raw);
  return good;
}
export const saveProjects = (projects: Project[]) => write(PROJECTS, JSON.stringify(projects));
export const loadActive = () => read(ACTIVE);
export const saveActive = (id: string | null) => write(ACTIVE, id ?? '');
export const loadTheme = (): Theme => (read(THEME) === 'dark' ? 'dark' : 'light');
export const saveTheme = (t: Theme) => write(THEME, t);
