"use client";
// How this person has arranged the app. Layout choices stay in this browser. What is open right now is not saved.
import { useSyncExternalStore } from "react";
import { inDemo } from "@/lib/demo/mode";
import type { NoticeKind } from "@/lib/agent/events";

const KEY = "briefready.ui.v1";
const NEW_VISIT = 30 * 60_000;
const MAX_READ = 400;

interface Saved {
  sidebar: boolean;
  opened: Record<string, { at: string; section: string }>; // when each project was last opened, and where
  view: "list" | "cards";
  sort: "recent" | "name" | "created";
  read: string[]; // notifications already seen
  muted: NoticeKind[];
  focus: boolean; // no counts and no alerts until it is switched off
  quiet: { on: boolean; from: string; to: string };
  lastSeen: string | null;
  previousVisit: string | null;
}
interface Live {
  ready: boolean; // false until the saved choices have been read
  assistant: boolean;
  palette: boolean;
  asking: string; // a question handed to the assistant from somewhere else
  selection: string; // text the freelancer picked on screen
  evidence: { messageId?: string; quote?: string } | null;
  wide: boolean; // the workspace without navigation around it
}
export type Ui = Saved & Live;

const saved: Saved = { sidebar: true, opened: {}, view: "cards", sort: "recent", read: [], muted: [], focus: false, quiet: { on: false, from: "20:00", to: "08:00" }, lastSeen: null, previousVisit: null };
const initial: Ui = { ...saved, ready: false, assistant: false, palette: false, asking: "", selection: "", evidence: null, wide: false };
let ui = initial;
let started = false;
const listeners = new Set<() => void>();

function persist() {
  if (inDemo()) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.keys(saved).map((k) => [k, ui[k as keyof Saved]]))));
  } catch {
    // The choices last until the tab closes.
  }
}

export function setUi(patch: Partial<Ui>) {
  ui = { ...ui, ...patch };
  if (Object.keys(patch).some((k) => k in saved)) persist();
  listeners.forEach((l) => l());
}

function start() {
  started = true;
  if (inDemo()) return setUi({ ready: true });
  let found: Partial<Saved> = {};
  try {
    found = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
  } catch {
    // Starts with the usual layout.
  }
  const now = Date.now();
  const last = found.lastSeen ? Date.parse(found.lastSeen) : NaN;
  const fresh = Number.isFinite(last) && now - last > NEW_VISIT;
  setUi({ ...found, ready: true, previousVisit: fresh ? found.lastSeen! : (found.previousVisit ?? null), lastSeen: new Date(now).toISOString() });
  document.addEventListener("visibilitychange", () => setUi({ lastSeen: new Date().toISOString() }));
}

export const useUi = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      if (!started) queueMicrotask(() => !started && start());
      return () => listeners.delete(l);
    },
    () => ui,
    () => initial,
  );

export const currentUi = () => ui;
export const markRead = (ids: string[]) => setUi({ read: [...new Set([...ui.read, ...ids])].slice(-MAX_READ) });
export const markOpened = (id: string, section: string) => setUi({ opened: { ...ui.opened, [id]: { at: new Date().toISOString(), section } } });

/** After signing out nothing says which projects were open, and no client words stay on the page. */
export const forgetProjects = () => ui.ready && setUi({ opened: {}, read: [], asking: "", selection: "", evidence: null });

/** True inside the hours the freelancer chose, also when they run past midnight. */
export function isQuiet({ on, from, to }: Saved["quiet"], now = new Date()): boolean {
  if (!on || from === to) return false;
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return from < to ? time >= from && time < to : time >= from || time < to;
}
