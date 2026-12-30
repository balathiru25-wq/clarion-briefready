"use client";
// Guests' projects live in this browser. A member's projects are kept here too, and saved to their account after each change.
import { useSyncExternalStore } from "react";
import { redactBody } from "@/lib/ai/redact";
import { firstWords, tidy } from "@/lib/agent/wording";
import { log, track } from "@/lib/agent/activity";
import { editDetail, settleDetail } from "@/lib/agent/details";
import { restoreVersion, saveVersion } from "@/lib/agent/versions";
import { applyBrief, takeTurn } from "@/lib/agent/apply";
import { layoutOf } from "@/lib/preview/adapt";
import type { Style } from "@/lib/preview/layout";
import { isForeign, readAnswers } from "@/lib/share/read";
import { refreshBrief } from "@/lib/agent/draft";
import { mayStartAlone, MODES } from "@/lib/agent/authority";
import { isApprovalLine, readApproval, recordClientApproval } from "@/lib/agent/clientApproval";
import { settleConflict, type Choice } from "@/lib/agent/conflict";
import { basis, isOutOfDate, isRepeat, proposalKey, questionKey } from "@/lib/agent/interaction";
import { approve, approveAll, briefProblem, reconsider, reject, reword, setLater } from "@/lib/agent/propose";
import { setStage } from "@/lib/agent/readiness";
import { linesOf, type Thread } from "@/lib/agent/thread";
import { noteBasis, stillRight } from "@/lib/agent/lines";
import { decide, MAX_MOVES, MOVES, runNote, type Move } from "@/lib/agent/decide";
import { MAX_QUESTIONS } from "@/lib/agent/priority";
import { applyInvestigation, toExamine, type Investigation } from "@/lib/investigate/check";
import type { CheckedPlan } from "@/lib/plan/check";
import { applyPlan, applyVague, decideAlone, leaveForLater, markSent, noReply, setRoute, undoSent, type PlannedMessage } from "@/lib/plan/flow";
import { readReply } from "@/lib/plan/reply";
import { isNotSure } from "@/lib/validation/values";
import { applyPreview } from "@/lib/preview/apply";
import type { PreviewOutput } from "@/lib/preview/contract";
import { saveProblem } from "@/lib/account/errors";
import type { Preferences } from "@/lib/account/preferences";
import type { BriefOutput, TurnOutput } from "@/lib/agent/contract";
import { inDemo } from "@/lib/demo/mode";
import { chatActions, dropChats, moveChats, openChats } from "./chat";
import { GUEST_KEY as KEY, SESSION_HINT } from "./keys";
import { forgetProjects } from "./ui";
import { dropDrafts, dropDraftsOf } from "./drafts";
import { addGuestProjects, EMPTY_COPY, guestCopyId, mergeCloud, type LocalCopy } from "@/lib/cloud/merge";
import type { Cloud } from "@/lib/cloud/types";
import type { Mode, Risk, Stage } from "@/lib/state/agent";
import { blankProject, MAX_MESSAGES, pendingProposals, Project, withAgent, type Brief, type Message, type PlanItem, type Route, type TurnEvent } from "@/lib/state/project";

const accountKey = (uid: string) => `briefready.account.v1.${uid}`;
const DAMAGED_KEY = "briefready.damaged";
const LEFT_KEY = "briefready.left"; // whose sign-in ended without signing out
const MAX_SAVED = 1_000_000; // Firestore refuses a project above 1 MiB
const NEARLY_FULL = 850_000;
const SAVE_DELAY = 1_200;
const RETRY_DELAY = 30_000;
const REFRESH_AFTER = 60_000;
const SLOW_ACCOUNT = 8_000;
const REQUEST_LIMIT = 75_000; // the server gives up after 60 seconds
const ROUTES: Record<TurnEvent, string> = { request: "extract", interpretation: "interpretation", reply: "reply" };

export type Busy = TurnEvent | "brief" | "preview" | "plan" | "investigate";
interface State {
  ready: boolean;
  projects: Project[];
  activeId: string | null;
  busy: Record<string, Busy>;
  since: Record<string, number>; // when the running job started
  errors: Record<string, { during: Busy; message: string; code?: string; at: string }>;
  dropped: Record<string, number>; // points removed from the last answer because their quote was not real
  recovered: Project[]; // projects an earlier version could not open, which open now
  unreadable: number; // saved projects this version cannot open. They stay in storage
  aiConfigured: boolean | null;
  notice: string | null;
  sync: "off" | "saving" | "saved" | "failed"; // off for guests
  syncProblem: string; // why the last save failed
}

const initial: State = { ready: false, projects: [], activeId: null, busy: {}, since: {}, errors: {}, dropped: {}, recovered: [], unreadable: 0, aiConfigured: null, notice: null, sync: "off", syncProblem: "" };
let state = initial;
const listeners = new Set<() => void>();
let started = false;
let example = false; // this page shows the example project, so nothing here is read from or kept in the browser

const newId = () => crypto.randomUUID();
const stamp = () => ({ newId, now: new Date().toISOString() });

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

// The signed-in account, if any. The three collections describe what still has to reach it.
let scope: string | null = null;
let cloud: Cloud | null = null;
let versions: LocalCopy["versions"] = {};
let dirty = new Set<string>();
let deleted = new Set<string>();
const saving = new Set<string>(); // on its way to the account, so not safe yet
const sent = new Map<string, string>(); // what was last sent, in case the answer never came back
let preferences: Preferences | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let refreshedAt = 0;
let paused: Cloud | null = null;
let unreadable: unknown[] = []; // written back untouched on every save, so work is never lost to a change in the format
const jobs = new Map<string, AbortController>();

const copy = (): LocalCopy => ({ projects: state.projects, versions, dirty: [...new Set([...dirty, ...saving])], deleted: [...deleted] });
const waitingToSave = () => new Set([...dirty, ...saving, ...deleted]);
function adopt(next: LocalCopy) {
  versions = next.versions;
  dirty = new Set(next.dirty);
  deleted = new Set(next.deleted);
  return next.projects;
}

// Several tabs share one copy in this browser. Each tab remembers the copy it last saw, so it can tell its own changes from another tab's.
const texts = new WeakMap<object, string>();
const textOf = (p: object) => texts.get(p) ?? (texts.set(p, JSON.stringify(p)), texts.get(p)!);
const bytes = (p: object) => new TextEncoder().encode(textOf(p)).length;
/** The same project always reads the same, whatever order its fields were stored in. */
const canonical = (p: Project) => JSON.stringify(Project.safeParse(JSON.parse(textOf(p))).data ?? p);
let lastRaw: string | null = null;
let base = new Map<string, { text: string; project: Project }>();
let kept = true; // false when the last change could not be written to this browser

const storageKey = () => (scope ? accountKey(scope) : KEY);
function remember(raw: string | null, parts?: Map<string, string>) {
  lastRaw = raw;
  base = new Map(state.projects.map((p) => [p.id, { project: p, text: parts?.get(p.id) ?? textOf(p) }]));
}

/** Takes in what another tab saved. A project changed in both places is kept twice, never overwritten. */
function takeIn(raw: string | null) {
  if (raw === lastRaw) return;
  const found = raw ? read(storageKey(), raw) : NOTHING;
  if (found.damaged) return; // this tab still holds the good copy
  let theirs: Partial<LocalCopy> = {};
  if (raw && scope) theirs = JSON.parse(raw) as Partial<LocalCopy>;
  const [theirDirty, theirVersions] = [new Set(theirs.dirty), theirs.versions ?? {}];
  const stored = new Map(found.projects.map((p) => [p.id, p]));
  const next = { ...versions };
  const twice: string[] = [];
  const take = (p: Project) => {
    if (theirVersions[p.id] !== undefined) next[p.id] = theirVersions[p.id];
    if (theirDirty.has(p.id)) dirty.add(p.id);
    else dirty.delete(p.id);
    return p;
  };
  const projects = state.projects.flatMap((p) => {
    const other = stored.get(p.id);
    const was = base.get(p.id);
    const untouched = was?.project === p;
    if (!other) return was && untouched && !saving.has(p.id) ? [] : [p];
    const text = found.parts.get(p.id)!;
    const newer = (theirVersions[p.id] ?? 0) > (versions[p.id] ?? 0);
    if (text === was?.text || text === textOf(p)) {
      if (newer) {
        next[p.id] = theirVersions[p.id];
        if ((untouched || text === textOf(p)) && !theirDirty.has(p.id)) dirty.delete(p.id);
      }
      return [p];
    }
    const mineIsAccounts = scope && !dirty.has(p.id) && !saving.has(p.id);
    if (mineIsAccounts && !untouched && !newer && !theirDirty.has(p.id)) return [p];
    if (untouched || mineIsAccounts) return [take(other)];
    const mine: Project = { ...p, id: newId(), title: `${p.title} (copy)`, titleEdited: true };
    if (scope) dirty.add(mine.id);
    twice.push(p.title);
    return [mine, take(other)];
  });
  const known = new Set([...projects.map((p) => p.id), ...base.keys(), ...deleted]);
  const added = found.projects.filter((p) => !known.has(p.id)).map(take);
  const all = [...added, ...projects];
  const here = new Set(all.map((p) => p.id));
  deleted = new Set([...deleted, ...(theirs.deleted ?? [])].filter((id) => !here.has(id)));
  versions = next;
  unreadable = found.lost;
  set({
    projects: all, unreadable: unreadable.length, activeId: stillThere(all, state.activeId),
    ...(twice.length ? { notice: `“${twice[0]}” was also changed in another tab. Both versions are kept, and yours is marked “(copy)”.` } : {}),
  });
  remember(raw, found.parts);
  // The copy of this tab's own version is not in storage yet.
  if (twice.length) for (const p of all) if (!stored.has(p.id)) base.delete(p.id);
}

function save() {
  if (example) return;
  try {
    const now = localStorage.getItem(storageKey());
    if (now !== null) takeIn(now);
    const list = [...state.projects, ...unreadable as object[]].map(textOf).join(",");
    const { versions: at, dirty: waiting, deleted: gone } = copy();
    const rest = { ...(scope ? { versions: at, dirty: waiting, deleted: gone } : {}), activeId: state.activeId };
    const raw = `{"projects":[${list}],${JSON.stringify(rest).slice(1)}`;
    localStorage.setItem(storageKey(), raw);
    remember(raw);
    kept = true;
  } catch {
    kept = false;
    set({ notice: scope ? "This browser's storage is full. Keep this page open until your account says “Saved”." : "This browser's storage is full, so your last change is only on this page. Export your brief, then delete an old project." });
  }
}

interface Saved {
  projects: Project[];
  activeId: string | null;
  lost: unknown[];
  parts: Map<string, string>; // each project exactly as it is stored
  raw: string | null;
  damaged?: boolean;
}
const NOTHING: Saved = { projects: [], activeId: null, lost: [], parts: new Map(), raw: null };

function read(key: string, raw = localStorage.getItem(key)): Saved {
  if (!raw) return NOTHING;
  try {
    const data = JSON.parse(raw) as { projects?: unknown[]; activeId?: string | null };
    const lost: unknown[] = [];
    const parts = new Map<string, string>();
    const projects = (data.projects ?? []).flatMap((p) => {
      const parsed = Project.safeParse(p);
      if (!parsed.success) lost.push(p);
      else parts.set(parsed.data.id, JSON.stringify(p));
      return parsed.success ? [parsed.data] : [];
    });
    return { projects, lost, parts, raw, activeId: projects.some((p) => p.id === data.activeId) ? data.activeId! : null };
  } catch {
    // An earlier damaged copy is kept too.
    const before = localStorage.getItem(DAMAGED_KEY);
    if (before !== raw) localStorage.setItem(before ? `${DAMAGED_KEY}.${Date.now()}` : DAMAGED_KEY, raw);
    return { ...NOTHING, raw, damaged: true };
  }
}

function readSafely(key: string): Saved {
  try {
    return read(key);
  } catch {
    // Storage is blocked. The app still works until the tab closes.
    return NOTHING;
  }
}

/** Reads the copy the app works on, and remembers what could not be opened. */
function open(key: string) {
  const { lost, projects, activeId, raw, parts, damaged } = readSafely(key);
  unreadable = lost;
  lastRaw = raw;
  base = new Map(projects.map((p) => [p.id, { project: p, text: parts.get(p.id)! }]));
  return { projects, activeId, unreadable: lost.length, ...(damaged ? { notice: "The projects saved in this browser could not be read. Nothing was deleted: a copy of the damaged file is kept in this browser." } : {}) };
}

/** Guest projects set aside by an earlier version, if they can be opened now. */
function findRecoverable(): Project[] {
  try {
    const data = JSON.parse(localStorage.getItem(DAMAGED_KEY) ?? "null") as { projects?: unknown[]; versions?: unknown } | null;
    if (!data?.projects || data.versions) return []; // an account's copy is recovered from the account
    return data.projects.flatMap((p) => Project.safeParse(p).data ?? []);
  } catch {
    return [];
  }
}

function readAccount(uid: string): LocalCopy & { activeId: string | null } {
  const { projects, activeId } = open(accountKey(uid));
  try {
    const { versions: v, dirty: d, deleted: x } = JSON.parse(localStorage.getItem(accountKey(uid)) ?? "{}") as Partial<LocalCopy>;
    return { projects, activeId, versions: v ?? {}, dirty: d ?? [], deleted: x ?? [] };
  } catch {
    return { ...EMPTY_COPY, projects, activeId };
  }
}

const stillThere = (projects: Project[], id: string | null) => (projects.some((p) => p.id === id) ? id : null);

function start() {
  if (started) return;
  started = true;
  if (inDemo()) return void (example = true); // the demo page puts its own project in, with showExample
  let lastMember: string | null = null;
  try {
    lastMember = localStorage.getItem(SESSION_HINT);
  } catch {
    // Treated as a guest.
  }
  if (lastMember) {
    // Shows this browser's copy straight away. The account is checked after that, and a slow connection does not block work.
    scope = lastMember;
    const cached = readAccount(lastMember);
    const projects = adopt(cached);
    openChats(lastMember);
    set({ projects, activeId: cached.activeId, ready: projects.length > 0 });
    // A slow or blocked connection must never leave the page empty for good.
    setTimeout(() => {
      if (!state.ready) set({ ready: true, sync: "failed", syncProblem: saveProblem(null).message, notice: "Your account is slow to answer, so your saved projects are not here yet. They will appear when the connection is back." });
    }, SLOW_ACCOUNT);
  } else {
    openChats(null);
    set({ ...open(KEY), ready: true });
  }
  set({ recovered: findRecoverable() });
  window.addEventListener("online", () => void flush().then(() => refresh()));
  window.addEventListener("storage", (e) => {
    if (!state.ready || e.key !== storageKey()) return;
    if (scope && e.newValue === null) return; // signed out in another tab, which is handled by the session
    takeIn(e.newValue);
    // Both versions of a project changed in two tabs have to reach storage.
    if (state.projects.some((p) => !base.has(p.id))) {
      save();
      schedule();
    }
  });
  window.addEventListener("beforeunload", (e) => {
    if (!kept && (!scope || waitingToSave().size > 0)) e.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
    else void refresh();
  });
  fetch("/api/health")
    .then((r) => r.json())
    .then((h: { aiConfigured: boolean }) => set({ aiConfigured: h.aiConfigured }))
    .catch(() => undefined);
}

/** Fills the example page. It does nothing anywhere else, so an example can never end up among real projects. */
export function showExample(project: Project) {
  start();
  if (!example) return false;
  jobs.forEach((c) => c.abort());
  set({ ...initial, projects: [project], ready: true, aiConfigured: true });
  return true;
}
/** True when this page's memory belongs to the example, after a move to the real app without a new page. */
export const holdsExample = () => example;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) queueMicrotask(start);
  return () => void listeners.delete(listener);
}
export const currentState = () => state;
export const useStore = () => useSyncExternalStore(subscribe, () => state, () => initial);

function changed(id: string) {
  if (scope) dirty.add(id);
  save();
  schedule();
}

function update(id: string, change: (p: Project) => Project) {
  if (!state.projects.some((p) => p.id === id)) return; // deleted, or signed out while the AI was working
  set({ projects: state.projects.map((p) => (p.id === id ? { ...change(p), updatedAt: new Date().toISOString() } : p)) });
  changed(id);
}

// ---- Saving to the account ----

function schedule(delay = SAVE_DELAY) {
  if (!cloud || dirty.size + deleted.size === 0) return;
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

/** The guest copy goes only once the account has the project. */
function dropGuestCopy(id: string) {
  try {
    const guest = readSafely(KEY);
    // A guest project changed after it moved travels as a copy, and stays here until that copy has arrived.
    const travelling = (p: Project) => state.projects.some((x) => x.id === guestCopyId(p)) && waitingToSave().has(guestCopyId(p));
    const projects = guest.projects.filter((p) => (p.id === id ? travelling(p) : guestCopyId(p) !== id));
    if (projects.length === guest.projects.length) return;
    if (projects.length + guest.lost.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ projects: [...projects, ...guest.lost], activeId: null }));
  } catch {
    // Storage is blocked, so there is no guest copy.
  }
}

async function saveAll(target: Cloud) {
  let failed: ReturnType<typeof saveProblem> | null = null;
  let again = false;
  const fail = (problem: ReturnType<typeof saveProblem>) => {
    // One that trying again cannot solve is the one to read about.
    if (!failed || !problem.retry) failed = problem;
    again ||= problem.retry;
  };
  set({ sync: "saving" });
  for (const id of [...deleted]) {
    try {
      await target.remove(id);
      if (cloud !== target) return;
      deleted.delete(id);
      dropGuestCopy(id);
    } catch (err) {
      if (cloud !== target) return;
      fail(saveProblem(err));
    }
  }
  for (const id of [...dirty]) {
    const project = state.projects.find((p) => p.id === id);
    dirty.delete(id); // a change made while this is saving marks it again
    if (!project) continue;
    if (bytes(project) > MAX_SAVED) {
      dirty.add(id);
      fail({ retry: false, message: `“${project.title}” is too large for your account. It is kept in this browser. Export it, or continue in a new project.` });
      continue;
    }
    saving.add(id);
    try {
      const result = await target.save(project, versions[id] ?? 0);
      if (cloud !== target) return;
      saving.delete(id);
      if (result.status === "saved") {
        versions = { ...versions, [id]: result.version };
        sent.delete(id);
      } else {
        const there = canonical(result.current.project);
        const same = there === canonical(project);
        // The account already has this from another tab, or from a save whose answer was lost. That is not a conflict.
        if (same || there === sent.get(id)) {
          versions = { ...versions, [id]: result.current.version };
          if (!same) dirty.add(id);
        } else keepBoth(id, result.current);
        sent.delete(id);
      }
      dropGuestCopy(id);
    } catch (err) {
      if (cloud !== target) return;
      saving.delete(id);
      sent.set(id, canonical(project));
      dirty.add(id);
      fail(saveProblem(err));
    }
  }
  if (cloud !== target) return;
  save();
  const problem = failed as ReturnType<typeof saveProblem> | null;
  set({ sync: problem ? "failed" : "saved", syncProblem: problem?.message ?? "" });
  // What the account refuses, it would refuse again. The next change or visit tries once more.
  if (!problem || again) schedule(problem ? RETRY_DELAY : SAVE_DELAY);
}

/** Another device saved this project first. Its version stays, and this one becomes a copy. */
function keepBoth(id: string, current: { project: Project; version: number }) {
  const mine = state.projects.find((p) => p.id === id);
  if (!mine) return;
  dirty.delete(id);
  versions = { ...versions, [id]: current.version };
  const other: Project = { ...mine, id: newId(), title: `${mine.title} (copy)`, titleEdited: true };
  dirty.add(other.id);
  set({
    projects: state.projects.flatMap((p) => (p.id === id ? [other, current.project] : [p])),
    activeId: state.activeId === id ? other.id : state.activeId,
    notice: `“${mine.title}” was also changed on another device. Both versions are kept, and yours is marked “(copy)”.`,
  });
}

/** Saves what is waiting. Resolves to true when the account has everything. */
async function flush(): Promise<boolean> {
  for (let tries = 0; tries < 4 && cloud && dirty.size + deleted.size > 0; tries++) {
    clearTimeout(timer);
    running ??= saveAll(cloud).finally(() => (running = null));
    await running;
    if (state.sync === "failed") break;
  }
  if (running) await running;
  return waitingToSave().size === 0;
}

/** Picks up changes from other devices. */
async function refresh(force = false) {
  const target = cloud;
  if (!target || running || (!force && Date.now() - refreshedAt < REFRESH_AFTER)) return;
  refreshedAt = Date.now();
  const before = versions;
  const found = await target.list().catch(saveProblem);
  if (cloud !== target) return;
  if (!Array.isArray(found)) {
    refreshedAt = 0; // the next visit to this tab looks again
    if (force) set({ sync: "failed", syncProblem: found.message });
    // Otherwise a device without its own copy stays empty after one bad moment.
    if (force && found.retry) setTimeout(() => cloud === target && void refresh(true), RETRY_DELAY);
    return;
  }
  // A save that finished meanwhile makes this list out of date.
  if (versions !== before || running) return;
  const projects = adopt(mergeCloud(copy(), found));
  const waiting = waitingToSave();
  const strange = found.filter((f) => !f.project).length;
  set({ projects, unreadable: unreadable.length + strange, activeId: stillThere(projects, state.activeId), sync: waiting.size ? state.sync : "saved" });
  for (const { project } of found) if (project && !waiting.has(project.id)) dropGuestCopy(project.id);
  save();
}

/** Called once someone with a verified email is signed in. Guest projects move with them. */
export async function enterAccount(uid: string, account: Cloud) {
  start();
  if (scope === uid && cloud) return;
  const guest = readSafely(KEY);
  try {
    // What an earlier person typed is never shown to the next one.
    const left = localStorage.getItem(LEFT_KEY);
    if (left && left !== uid) dropDrafts();
    localStorage.removeItem(LEFT_KEY);
  } catch {
    // Nothing was stored.
  }
  const cached = scope === uid ? { ...copy(), activeId: state.activeId } : readAccount(uid);
  const local = addGuestProjects(cached, guest.projects);
  const moving = local.projects.length - cached.projects.length;
  scope = uid;
  cloud = account;
  const projects = adopt(local);
  moveChats(uid);
  set({ unreadable: unreadable.length, projects, activeId: stillThere(projects, state.activeId ?? guest.activeId ?? cached.activeId), ready: cached.projects.length > 0 || moving > 0, sync: "saving", notice: null });
  save();
  await refresh(true);
  if (cloud !== account) return;
  // On a device with no copy, an empty page would look like lost work. If they already started something here, leave them on it.
  if (!state.ready && !state.activeId) {
    const latest = state.projects.reduce<Project | null>((a, b) => (a && a.updatedAt >= b.updatedAt ? a : b), null);
    if (latest) set({ activeId: latest.id });
  }
  set({ ready: true });
  save();
  const moved = guest.projects.filter((p) => dirty.has(p.id) || dirty.has(guestCopyId(p))).length;
  if ((await flush()) && cloud === account && moved > 0) set({ notice: moved === 1 ? "Your project is now saved in your account." : `Your ${moved} projects are now saved in your account.` });
}

/** `forget` removes this account's copy from the computer. Otherwise unsaved work waits for the next sign-in. */
export function leaveAccount({ forget }: { forget: boolean }) {
  start();
  if (scope) {
    try {
      if (forget) {
        dropChats(scope);
        dropDrafts();
        forgetProjects();
      } else localStorage.setItem(LEFT_KEY, scope);
      if (forget || waitingToSave().size === 0) localStorage.removeItem(accountKey(scope));
    } catch {
      // Nothing was stored.
    }
  } else if (state.ready) return;
  clearTimeout(timer);
  scope = null;
  cloud = null;
  adopt(EMPTY_COPY);
  saving.clear();
  sent.clear();
  kept = true;
  jobs.forEach((c) => c.abort());
  openChats(null);
  set({ notice: null, ...open(KEY), ready: true, sync: "off", errors: {}, dropped: {} });
}

export const setPreferences = (next: Preferences | null) => {
  preferences = next;
};

const without = <T,>(record: Record<string, T>, id: string) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => key !== id)) as Record<string, T>;

export class RequestError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

/** What a refusal means when it came without our own words, such as a page from the hosting service. */
const BY_STATUS: Record<number, [code: string, message: string]> = {
  408: ["timeout", "This took too long and was stopped. Try again."],
  413: ["too_large", "This project is too large to process."],
  429: ["rate_limited", "Too many requests. Wait a minute and try again."],
  500: ["server_error", "Something went wrong on the server. Try again."],
  504: ["timeout", "This took too long and was stopped. Try again."],
};
const UNREADABLE = "The answer arrived but could not be read. Try again.";
function problemOf(status: number, error: { code?: string; message?: string } | undefined): RequestError {
  if (error?.message) return new RequestError(error.message, error.code);
  if (status < 400) return new RequestError(UNREADABLE, "bad_output");
  const [code, message] = BY_STATUS[status] ?? (status > 500 ? ["unavailable", "The server did not answer. Wait a moment and try again."] : ["bad_request", "The server did not accept this. Try again."]);
  return new RequestError(message, code);
}

/** One request to an AI route. `signal` stops it when the freelancer cancels. */
export async function request<T>(route: string, project: Project, signal: AbortSignal, extra: Record<string, unknown> = {}): Promise<T> {
  if (example || inDemo()) {
    const { exampleAnswer } = await import("@/lib/demo/answers");
    const found = exampleAnswer(route, project);
    if (!found) throw new RequestError("The example only has prepared answers. Try your own request to have the AI read it.", "example");
    return found as T;
  }
  if (navigator.onLine === false) throw new RequestError("You are offline. Try again when the connection is back.", "offline");
  let response: Response;
  const limit = AbortSignal.timeout(REQUEST_LIMIT);
  const signedOut = () => new RequestError("Your sign-in has expired. Sign in again.", "signed_out");
  const send = async (fresh: boolean) => {
    const token = await cloud?.token(fresh).catch((err) => {
      throw String(err?.code).startsWith("auth/") && err.code !== "auth/network-request-failed" ? signedOut() : err;
    });
    return fetch(`/api/${route}`, {
      method: "POST",
      signal: AbortSignal.any([signal, limit]),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      // Saved versions are for the freelancer. The AI only needs the project as it is now.
      body: JSON.stringify(redactBody({ project: { ...project, versions: [] }, ...extra, ...(token && preferences ? { preferences } : {}) })),
    });
  };
  try {
    response = await send(false);
    // The server refuses an old sign-in before it asks the AI, so one more try with a new one repeats nothing.
    if (response.status === 401 && cloud) response = await send(true);
  } catch (err) {
    if (signal.aborted || err instanceof RequestError) throw err;
    throw new RequestError(limit.aborted ? "This took too long and was stopped. Try again." : "The server could not be reached. Check your connection and try again.", limit.aborted ? "timeout" : "offline");
  }
  const body = await response.json().catch(() => null);
  if (signal.aborted) throw new RequestError("Stopped.");
  if (limit.aborted) throw problemOf(408, undefined);
  // The answer is newer than what was found out when the page opened.
  const configured = body?.error?.code === "missing_key" ? false : response.ok ? true : state.aiConfigured;
  if (configured !== state.aiConfigured) set({ aiConfigured: configured });
  if (!response.ok || !body || typeof body !== "object" || Object.keys(body).length === 0) throw problemOf(response.status, body?.error);
  return tidy(body as T);
}

/** Two tabs on one project would pay for the same answer twice. The browser frees the lock when a tab closes. */
async function oneTabOnly(id: string, work: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return work();
  await locks.request(`briefready:${id}`, { ifAvailable: true }, (lock) => {
    if (!lock) throw new RequestError("Another tab is already working on this project. Its answer will appear here too.", "other_tab");
    return work();
  });
}

async function runJob(id: string, job: Busy, work: (project: Project, signal: AbortSignal) => Promise<void>): Promise<boolean> {
  const project = state.projects.find((p) => p.id === id);
  if (!project || state.busy[id]) return false;
  const control = new AbortController();
  jobs.set(id, control);
  set({ busy: { ...state.busy, [id]: job }, since: { ...state.since, [id]: Date.now() }, errors: without(state.errors, id) });
  try {
    await oneTabOnly(id, () => work(project, control.signal));
    return true;
  } catch (err) {
    if (control.signal.aborted) return false;
    set({ errors: { ...state.errors, [id]: { at: new Date().toISOString(), during: job, ...(err instanceof RequestError ? { message: err.message, code: err.code } : { message: UNREADABLE, code: "bad_output" }) } } });
    return false;
  } finally {
    jobs.delete(id);
    set({ busy: without(state.busy, id), since: without(state.since, id) });
  }
}

/** Reads whatever input is waiting. The input is already saved, so a failure never loses it. */
async function readInput(id: string): Promise<boolean> {
  const event = find(id)?.pending;
  if (!event) return false;
  return runJob(id, event, async (project, signal) => {
    const { output, dropped } = await request<{ output: TurnOutput; dropped: number }>(ROUTES[event], project, signal);
    // A reading given together with the request is compared in the same call.
    merge(id, project, (p) => takeTurn(p, event, output, stamp()));
    set({ dropped: { ...state.dropped, [id]: dropped } });
  });
}

/** Reads the new input, and lets the agent go on from there. If it is stopped or fails, nothing else starts by itself. */
function analyse(id: string) {
  void readInput(id).then((done) => (done ? goOn(id) : undefined));
}

const find = (id: string) => state.projects.find((p) => p.id === id);

/** Adds an AI answer, unless the project it was about has changed since, for example in another tab or on another device. */
function merge(id: string, asked: Project, change: (p: Project) => Project) {
  const now = find(id);
  if (now && basis(now) !== basis(asked)) throw new RequestError("The project changed while the AI was working, so its answer was not used. Try again.", "stale");
  update(id, change);
}

function investigate(id: string) {
  return runJob(id, "investigate", async (project, signal) => {
    const { output } = await request<{ output: Investigation }>("investigate", project, signal, { again: toExamine(project).repeated });
    merge(id, project, (p) => applyInvestigation(p, output, stamp()));
  });
}

function draftMessage(id: string) {
  return runJob(id, "plan", async (project, signal) => {
    // Asking for the same thing twice means the first answer was not good enough.
    const { output } = await request<{ output: CheckedPlan }>("plan", project, signal, { again: project.plan?.revision === project.revision });
    merge(id, project, (p) => log(applyPlan(p, output, stamp()), "agent", "Drafted a message to the client. It has not been sent.", stamp()));
  });
}

function writeBrief(id: string) {
  return runJob(id, "brief", async (project, signal) => {
    const thin = briefProblem(project);
    if (thin) return merge(id, project, (p) => refreshBrief(p, stamp(), thin));
    let output: BriefOutput;
    try {
      output = await request<BriefOutput>("brief", project, signal, { again: project.brief?.revision === project.revision && project.brief.by === "ai" });
    } catch (err) {
      if (signal.aborted) throw err;
      // The confirmed points are here already, so a failed call never leaves the freelancer without a brief.
      const why = err instanceof Error ? err.message : "The AI did not answer.";
      merge(id, project, (p) => refreshBrief(p, stamp(), why));
      return set({ notice: "The AI could not write this now, so the draft was put together from the confirmed points." });
    }
    merge(id, project, (p) => applyBrief(p, output, stamp()));
  });
}

const ACT: Partial<Record<Move, (id: string) => Promise<boolean>>> = { extract: readInput, compare: readInput, investigate, clarify: draftMessage, brief: writeBrief };

/** The agent's own work: look at the project, choose a move, make it, check that it worked, and look again. See lib/agent/decide.
 *  Each move is made once at most. It never sends, approves or changes a requirement. */
async function goOn(id: string): Promise<void> {
  // New approved points go into the draft in code. That needs no call, and keeps what the freelancer wrote.
  const now = find(id);
  if (now?.brief && now.brief.revision < now.revision && !now.pending && pendingProposals(now).length === 0 && (example || mayStartAlone(now.agent.mode, "draft_brief"))) update(id, (p) => refreshBrief(p, stamp()));
  const tried = new Set<Move>();
  let stopped = "";
  while (!stopped) {
    const p = find(id);
    if (!p || state.errors[id] || state.busy[id]) return;
    const next = decide(p, tried);
    const act = next.alone && tried.size < MAX_MOVES ? ACT[next.move] : undefined;
    if (!act) {
      stopped = next.purpose;
      break;
    }
    tried.add(next.move);
    if (!(await act(id))) return; // stopped, or the error is on screen
    const after = find(id);
    if (!after) return;
    if (!MOVES[next.move].worked(after)) stopped = `Trying to ${MOVES[next.move].does} gave nothing I could use, so I did not try again.`;
  }
  if (tried.size) update(id, (p) => log(p, "agent", runNote([...tried], stopped), stamp()));
}

function isFull(project: Project) {
  // Leaves room for the reply and the note that follows it.
  const full = project.messages.length >= MAX_MESSAGES - 1;
  if (full) set({ notice: "This project has reached its message limit. Start a new project to continue." });
  else if (bytes(project) > NEARLY_FULL) {
    set({ notice: "This project has nearly reached the size an account can hold, so nothing was added. Start a new project to continue." });
    return true;
  }
  return full;
}

const CHANGED = "This changed while it was on screen, so nothing was saved. Check it again.";
function isRepeated(project: Project, message: Pick<Message, "text" | "context">) {
  const again = isRepeat(project, message);
  if (again) set({ notice: "This reply is already recorded, so it was not added again." });
  return again;
}

/** Answers to one client's link must never be recorded in another project. */
function isElsewhere(project: Project, text: string) {
  if (!isForeign(project, text)) return false;
  const owner = state.projects.find((p) => !isForeign(p, text));
  set({ notice: owner ? `These answers belong to “${owner.title}”, so they were not added here.` : "These answers came from a link for another project, so they were not added here." });
  return true;
}

/** Returns false when nothing was recorded, so the text stays in its box. */
function addClientMessage(id: string, message: Pick<Message, "kind" | "text" | "context" | "thread">): boolean {
  const project = state.projects.find((p) => p.id === id);
  if (!project || state.busy[id] || isRepeated(project, message) || isFull(project)) return false;
  update(id, (p) =>
    log(
      {
        ...p,
        messages: [...p.messages, { ...message, id: newId(), at: new Date().toISOString() }],
        // An unread first request still has to be read as a request.
        pending: p.pending === "request" ? "request" : "reply",
      },
      "client",
      message.kind === "answer" ? `Answered “${message.context}” with “${message.text}”` : `Replied: “${message.text}”`,
      stamp(),
    ),
  );
  if (mayStartAlone(project.agent.mode, "analyse")) analyse(id);
  return true;
}

/** The first words of a request, until the AI has a better title. */
export const actions = {
  createProject(request: string, { mode = "assisted", thread, interpretation = "", notes }: { mode?: Mode; thread?: string; interpretation?: string; notes?: boolean } = {}): string {
    const now = new Date().toISOString();
    const blank = blankProject(newId(), now);
    const project: Project = {
      ...blank,
      title: firstWords(request),
      messages: [{ id: newId(), kind: "request", text: request, at: now, ...(thread ? { thread } : {}), ...(notes ? { notes } : {}) }],
      interpretation,
      agent: { ...blank.agent, mode },
      pending: "request",
    };
    set({ projects: [project, ...state.projects], activeId: project.id });
    changed(project.id);
    if (mayStartAlone(mode, "analyse")) analyse(project.id);
    return project.id;
  },
  /** The first request for a project that was started without one. */
  addRequest(id: string, text: string, { thread, notes }: { thread?: string; notes?: boolean } = {}) {
    const p = find(id);
    if (!p || p.messages.length > 0) return;
    update(id, (x) => ({ ...x, title: x.titleEdited ? x.title : firstWords(text), messages: [{ id: newId(), kind: "request", text, at: new Date().toISOString(), ...(thread ? { thread } : {}), ...(notes ? { notes } : {}) }], pending: "request" }));
    if (mayStartAlone(p.agent.mode, "analyse")) analyse(id);
  },
  /** A new project from an old one. Nothing the client said comes along unless the freelancer asks for it. */
  duplicate(id: string, withClient: boolean): string | undefined {
    const p = find(id);
    if (!p) return;
    const now = new Date().toISOString();
    const blank = blankProject(newId(), now);
    const project: Project = withClient
      ? { ...p, id: blank.id, title: `${p.title} (copy)`.slice(0, 90), titleEdited: true, shelf: blank.shelf, createdAt: now, updatedAt: now,
          // Nobody has approved the copy.
          agent: { ...p.agent, readiness: null, clientApproval: null } }
      : { ...blank, title: p.kind ? `New ${p.kind.toLowerCase()} project` : "New project", kind: p.kind, agent: { ...blank.agent, mode: p.agent.mode, questionBudget: p.agent.questionBudget } };
    set({ projects: [project, ...state.projects] });
    changed(project.id);
    return project.id;
  },
  cancel(id: string) {
    jobs.get(id)?.abort();
  },
  dismissError: (id: string) => set({ errors: without(state.errors, id) }),
  shelve(id: string, change: Partial<Project["shelf"]>) {
    // Sorting the shelf is not work on the project, so its "last changed" time stays.
    const p = find(id);
    if (!p) return;
    set({ projects: state.projects.map((x) => (x.id === id ? { ...x, shelf: { ...x.shelf, ...change } } : x)) });
    changed(id);
  },
  setKind: (id: string, kind: string) => update(id, (p) => ({ ...p, kind: kind.trim().slice(0, 40) })),
  /** `detailId` is null for a new detail. An empty value removes one. */
  editDetail: (id: string, detailId: string | null, label: string, value: string) => update(id, (p) => ({ ...p, details: editDetail(p.details, detailId, label, value, newId) })),
  settleDetail: (id: string, detailId: string, agreed: boolean) =>
    update(id, (p) => {
      const d = p.details.find((x) => x.id === detailId);
      if (!d?.offer) return p;
      return log({ ...p, details: settleDetail(p.details, detailId, agreed) }, "you", agreed ? `Changed ${d.label} to “${d.offer.value}”` : `Kept ${d.label} as it was`, stamp());
    }),
  saveVersion: (id: string, name: string) => update(id, (p) => saveVersion(p, name, stamp())),
  restoreVersion(id: string, versionId: string) {
    if (!state.busy[id]) update(id, (p) => restoreVersion(p, versionId, stamp()));
  },
  restoreRecovered() {
    const known = new Set(state.projects.map((p) => p.id));
    const back = state.recovered.filter((p) => !known.has(p.id));
    set({ projects: [...back, ...state.projects], recovered: [], notice: null });
    back.forEach((p) => changed(p.id));
    localStorage.removeItem(DAMAGED_KEY);
  },
  hideRecovered: () => set({ recovered: [] }),
  select(id: string | null) {
    set({ activeId: id });
    save();
  },
  remove(id: string) {
    set({ projects: state.projects.filter((p) => p.id !== id), activeId: state.activeId === id ? null : state.activeId });
    jobs.get(id)?.abort();
    chatActions.removeFor(id);
    dropDraftsOf(id);
    dirty.delete(id);
    if (scope) deleted.add(id);
    save();
    schedule();
  },
  rename: (id: string, title: string) => update(id, (p) => ({ ...p, title, titleEdited: true })),
  addReply(id: string, text: string): boolean {
    const project = state.projects.find((p) => p.id === id);
    if (!project || state.busy[id]) return false;
    if (isApprovalLine(text)) {
      const read = readApproval(project, text);
      if (read.ok) actions.recordClientApproval(id, text);
      set({ notice: read.ok ? "Recorded that the client approved this brief." : read.problem });
      return read.ok;
    }
    if (isElsewhere(project, text)) return false;
    // Tapped answers are matched in code, so they cost no AI call. They still wait for approval.
    const tapped = project.pending ? null : readAnswers(project, text);
    if (tapped) {
      if (isRepeated(project, { text }) || isFull(project)) return false;
      update(id, (p) => takeTurn({ ...log(p, "client", "Answered on the review page.", stamp()), messages: [...p.messages, { id: newId(), kind: "reply", text, at: new Date().toISOString() }] }, "reply", tapped, stamp()));
      if (mayStartAlone(project.agent.mode, "analyse")) void goOn(id);
      return true;
    }
    const reading = project.pending ? ({ kind: "read" } as const) : readReply(project, text);
    if (reading.kind === "answer") return addClientMessage(id, { kind: "answer", text, context: reading.context });
    if (reading.kind === "later") return actions.leaveForLater(id, reading.topic, reading.context, text);
    if (reading.kind === "read") return addClientMessage(id, { kind: "reply", text });
    if (isRepeated(project, { text }) || isFull(project)) return false;
    update(id, (p) => track(log(applyVague(p, text, reading.bare, stamp()), "client", `Replied: “${text}”. This confirms nothing by itself.`, stamp())));
    return true;
  },
  /** A pasted chat. Only the client's lines become evidence. */
  addThread(id: string, thread: Thread, client: string, original: string): boolean {
    const text = linesOf(thread, client);
    const project = find(id);
    if (!project || isElsewhere(project, text)) return false;
    return Boolean(text) && addClientMessage(id, { kind: "reply", text, thread: original });
  },
  analyse,
  investigate: (id: string) => void investigate(id),
  setMode: (id: string, mode: Mode) => update(id, (p) => (p.agent.mode === mode ? p : log(withAgent(p, { mode }), "you", `Changed the agent to ${MODES[mode].label}.`, stamp()))),
  setQuestionBudget: (id: string, questionBudget: number) => update(id, (p) => withAgent(p, { questionBudget: Math.min(MAX_QUESTIONS, Math.max(1, Math.round(questionBudget))) })),
  /** `seen` is the proposal as it was on screen, from proposalKey. */
  settleProposal(id: string, proposalId: string, agreed: boolean, seen: string) {
    const before = find(id);
    const x = before && pendingProposals(before).find((y) => y.id === proposalId);
    if (!x || state.busy[id]) return;
    if (seen !== proposalKey(before, x)) return set({ notice: CHANGED });
    if (agreed && isOutOfDate(before, x)) set({ notice: "The saved requirement has changed since this was proposed. Compare them again before you approve." });
    update(id, (p) => track(agreed ? approve(p, proposalId, stamp(), seen) : reject(p, proposalId, stamp())));
    const p = find(id);
    if (p && pendingProposals(p).length === 0) void goOn(id);
  },
  /** Approves only the points that were listed on screen. */
  approveListed(id: string, listed: { id: string; seen: string }[]) {
    const before = find(id);
    if (!before || state.busy[id]) return;
    const after = approveAll(before, listed, stamp());
    if (after === before) return set({ notice: CHANGED });
    update(id, () => track(after));
    if (pendingProposals(after).length === 0) void goOn(id);
  },
  settleConflict(id: string, mismatchId: string, choice: Choice) {
    const p = find(id);
    if (p && !state.busy[id] && !isFull(p)) update(id, (x) => track(settleConflict(x, mismatchId, choice, stamp())));
  },
  leaveForLater(id: string, topic: string, question: string, text: string): boolean {
    const p = find(id);
    if (!p || state.busy[id] || isFull(p) || isRepeated(p, { text, context: question })) return false;
    update(id, (x) => track(log(leaveForLater(x, topic, question, text, stamp()), "client", `Has not decided yet: ${question}`, stamp())));
    return true;
  },
  recordClientApproval: (id: string, words: string) => update(id, (p) => recordClientApproval(p, words, stamp())),
  reword: (id: string, proposalId: string, text: string) => update(id, (p) => reword(p, proposalId, text, stamp())),
  setLater: (id: string, proposalId: string, later: boolean) => update(id, (p) => setLater(p, proposalId, later)),
  reconsider: (id: string, proposalId: string) => {
    if (!state.busy[id]) update(id, (p) => track(reconsider(p, proposalId, stamp())));
  },
  setRisk: (id: string, topic: string, risk: Risk) =>
    update(id, (p) => {
      const point = p.facts.find((f) => f.topic === topic)?.text ?? topic;
      const words = { blocking: "must be settled first", judgement: "is your professional choice", deferrable: "can wait" };
      return log(withAgent(p, { risks: { ...p.agent.risks, [topic]: risk } }), "you", `Marked that this ${words[risk]}: ${point}`, stamp());
    }),
  decide: (id: string, topic: string, text: string) =>
    update(id, (p) => {
      const next = decideAlone(p, topic, text, stamp());
      return next === p ? p : track(log(next, "you", `Decided: ${text.trim()}`, stamp()));
    }),
  /** `seen` is the brief as it was on screen, from briefKey. */
  setStage(id: string, stage: Stage, reason: string, seen?: string) {
    const before = find(id);
    update(id, (p) => setStage(p, stage, reason, stamp(), seen));
    if (stage === "approved" && before?.agent.readiness === find(id)?.agent.readiness) set({ notice: "The brief or the project changed while it was on screen, so it was not approved. Read it again first." });
  },
  markReviewed: (id: string) => update(id, (p) => withAgent(p, { reviewedAt: new Date().toISOString() })),
  /** `seen` is the question as it was on screen, from questionKey. An answer to a question that has gone is not recorded under another one. */
  answerQuestion(id: string, questionId: string, seen: string, text: string): boolean {
    const q = find(id)?.questions.find((x) => x.id === questionId);
    if (!q || q.status !== "open" || questionKey(q) !== seen) {
      set({ notice: "This question has changed or has been answered since, so nothing was recorded. Check it again." });
      return false;
    }
    return isNotSure(text) ? actions.leaveForLater(id, q.topic, q.question, text) : addClientMessage(id, { kind: "answer", text, context: q.question });
  },
  submitInterpretation(id: string, text: string) {
    if (state.busy[id]) return;
    const before = find(id);
    // The same words were compared already, so another comparison would only cost a call.
    if (before && !before.pending && before.revision > 0 && before.interpretation.trim() === text.trim()) return set({ notice: "Your reading has not changed since it was compared, so nothing was checked again." });
    update(id, (p) => ({ ...p, interpretation: text, pending: p.pending ?? "interpretation" }));
    analyse(id);
  },
  setQuestionStatus: (id: string, questionId: string, status: "open" | "skipped") =>
    update(id, (p) => {
      const topic = p.questions.find((q) => q.id === questionId)?.topic;
      return { ...withAgent(p, { later: p.agent.later.filter((x) => status === "skipped" || x.topic !== topic) }), questions: p.questions.map((q) => (q.id === questionId ? { ...q, status } : q)) };
    }),
  setMismatchStatus: (id: string, mismatchId: string, status: "open" | "dismissed") =>
    update(id, (p) => ({ ...p, mismatches: p.mismatches.map((m) => (m.id === mismatchId ? { ...m, status } : m)) })),
  dismissSuggestion: (id: string, suggestionId: string) =>
    update(id, (p) => ({ ...p, suggestions: p.suggestions.map((s) => (s.id === suggestionId ? { ...s, status: "dismissed" } : s)) })),
  writeBrief: (id: string) => void writeBrief(id),
  createPreview(id: string) {
    void runJob(id, "preview", async (project, signal) => {
      const { output } = await request<{ output: PreviewOutput }>("preview", project, signal, { again: project.preview?.revision === project.revision });
      merge(id, project, (p) => log(applyPreview(p, output, stamp()), "agent", "Made a preview to check for misunderstandings, because you asked for it.", stamp()));
    });
  },
  createPlan(id: string) {
    void draftMessage(id);
  },
  setRoute: (id: string, topic: string, route: Route) => update(id, (p) => setRoute(p, topic, route)),
  editPlanItem: (id: string, topic: string, patch: Partial<Pick<PlanItem, "say" | "question">>) =>
    update(id, (p) => (p.plan ? { ...p, plan: { ...p.plan, items: p.plan.items.map((i) => (i.topic === topic ? { ...i, ...patch } : i)) } } : p)),
  editPlanLine: (id: string, patch: { opening?: string; nudge?: string; whichPart?: string }) => update(id, (p) => (p.plan ? { ...p, plan: { ...p.plan, ...patch } } : p)),
  markSent(id: string, message: PlannedMessage) {
    const project = state.projects.find((p) => p.id === id);
    if (project?.plan?.draft && !isFull(project)) update(id, (p) => track(log(markSent(p, message, stamp()), "you", `Sent the client a message with ${message.questions.length || "no"} ${message.questions.length === 1 ? "question" : "questions"}.`, stamp())));
  },
  /** Questions sent straight from the list, without a planned message. */
  markAsked(id: string, text: string, asked: Project["questions"]) {
    const project = find(id);
    if (!project || !text.trim() || isFull(project)) return;
    const questions = asked.map((q): PlanItem => ({ topic: q.topic, label: "", route: "ask", say: "", question: q.question, answer: q.options.length > 1 ? "choice" : "open", options: q.options.map((o) => o.label), covers: [], reason: "" }));
    update(id, (p) => track(log(markSent(p, { text: text.trim(), decisions: [], questions }, stamp()), "you", `Sent the client ${questions.length} ${questions.length === 1 ? "question" : "questions"}.`, stamp())));
  },
  undoSent: (id: string) => update(id, (p) => track(log(undoSent(p), "you", "Took back the last message, because it was never sent.", stamp()))),
  noReply: (id: string) =>
    update(id, (p) => {
      const next = noReply(p);
      return log(next, "you", next.plan?.stage === "stalled" ? "Recorded that the client has gone quiet. Silence confirmed nothing." : "Recorded that there is no reply yet.", stamp());
    }),
  /** Only how the sketch looks. It says nothing about what the client wants. */
  setPreviewStyle: (id: string, style: Style) => update(id, (p) => { const layout = layoutOf(p); return p.preview && layout ? { ...p, preview: { ...p.preview, layout: { ...layout, style } } } : p; }),
  toggleFlaw: (id: string, flawId: string) =>
    update(id, (p) => (p.preview ? { ...p, preview: { ...p.preview, flaws: p.preview.flaws.map((f) => (f.id === flawId ? { ...f, on: !f.on } : f)) } } : p)),
  editBrief: (id: string, change: (brief: Brief) => Brief) =>
    update(id, (p) => {
      if (!p.brief) return p;
      const brief = noteBasis(p, p.brief, change(p.brief));
      const words = (b: Brief) => JSON.stringify([b.overview, b.deliverables.map((i) => i.text), b.acceptance.map((i) => i.text)]);
      // An approval covers the words that were approved, so changing them opens the brief again.
      const reopen = p.agent.readiness?.stage === "approved" && words(brief) !== words(p.brief);
      return reopen ? log(withAgent({ ...p, brief }, { readiness: { ...p.agent.readiness!, stage: "development" } }), "you", "Edited the approved brief, so it needs approving again.", stamp()) : { ...p, brief };
    }),
  /** A marked line that the freelancer read again and kept. `lineId` is null for the overview. */
  keepLine: (id: string, lineId: string | null) => update(id, (p) => (p.brief ? { ...p, brief: stillRight(p, p.brief, lineId) } : p)),
  retry(id: string) {
    const during = state.errors[id]?.during;
    if (during === "brief") actions.writeBrief(id);
    else if (during === "preview") actions.createPreview(id);
    else if (during === "plan") actions.createPlan(id);
    else if (during === "investigate") actions.investigate(id);
    else analyse(id);
  },
  notify: (notice: string | null) => set({ notice }),
  saveNow: flush,
  /** Stops autosave and waits for a save already on its way. */
  async pauseSaving() {
    clearTimeout(timer);
    paused = cloud;
    cloud = null;
    await running;
  },
  resumeSaving() {
    cloud = paused;
    paused = null;
    schedule();
  },
};
