"use client";
// Who is signed in, their profile and their approved preferences.
import { useSyncExternalStore } from "react";
import type { User } from "firebase/auth";
import { accountsConfigured } from "@/lib/firebase/config";
import { inDemo } from "@/lib/demo/mode";
import { SESSION_HINT } from "@/lib/store/keys";
import { actions as projects, enterAccount, leaveAccount, setPreferences } from "@/lib/store/store";
import { toPreferences } from "./preferences";
import { EMPTY_PROFILE, MAX_MEMORIES, type Memory, type Profile } from "./profile";

export interface Account {
  /** off: Firebase is not set up. unverified: signed in, but the email is not confirmed yet. */
  status: "off" | "loading" | "guest" | "unverified" | "member";
  user: { uid: string; email: string; name: string; photo: string; hasPassword: boolean } | null;
  profile: Profile;
  profileState: "loading" | "ready" | "failed";
  memories: Memory[];
}

const signedOut: Account = { status: "guest", user: null, profile: EMPTY_PROFILE, profileState: "loading", memories: [] };
const initial: Account = { ...signedOut, status: accountsConfigured ? "loading" : "off" };
let account = initial;
const listeners = new Set<() => void>();
let started = false;

function set(patch: Partial<Account>) {
  account = { ...account, ...patch };
  setPreferences(account.status === "member" ? toPreferences(account.profile, account.memories) : null);
  listeners.forEach((l) => l());
}

const load = async () => ({ ...(await import("@/lib/firebase/client")), ...(await import("@/lib/cloud/firestore")) });

function rememberSession(uid: string | null) {
  try {
    if (uid) localStorage.setItem(SESSION_HINT, uid);
    else localStorage.removeItem(SESSION_HINT);
  } catch {
    // Without storage the app only loses a head start on the next visit.
  }
}

const SLOW_PROFILE = 12_000;
const inTime = <T,>(work: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject({ code: "auth/timeout" }), ms);
  work.then(resolve, reject).finally(() => clearTimeout(timer));
});

async function onUser(user: User | null) {
  if (!user) {
    rememberSession(null);
    leaveAccount({ forget: false });
    return set(signedOut);
  }
  const details = {
    uid: user.uid,
    email: user.email ?? "",
    name: user.displayName ?? "",
    photo: user.photoURL ?? "",
    hasPassword: user.providerData.some((p) => p.providerId === "password"),
  };
  if (!user.emailVerified) {
    leaveAccount({ forget: false });
    return set({ ...signedOut, status: "unverified", user: details });
  }
  const entering = account.status !== "member" || account.user?.uid !== user.uid;
  set({ ...(entering ? { ...signedOut } : {}), status: "member", user: details });
  if (!entering) return;
  rememberSession(user.uid);
  // A page that could not be loaded must not leave someone looking at "Opening your account" for good.
  const loaded = await load().catch(() => null);
  if (account.user?.uid !== user.uid) return;
  if (!loaded) return set({ profileState: "failed" });
  const { cloudFor } = loaded;
  // After the link in the email is opened, the saved sign-in can still say "not verified" for up to an hour, and the database would refuse everything.
  const claims = await inTime(user.getIdTokenResult(), SLOW_PROFILE).then((t) => t.claims, () => null);
  if (claims && claims.email_verified !== true) await inTime(user.getIdToken(true), SLOW_PROFILE).catch(() => undefined);
  if (account.user?.uid !== user.uid) return;
  void enterAccount(user.uid, cloudFor(user));
  await reloadProfile();
}

const RETURN_TO = "briefready.return";
const WORKSPACE = "/workspace";
/** Remembers the page someone was on when they chose to sign in. */
export function comeBackHere() {
  try {
    sessionStorage.setItem(RETURN_TO, window.location.pathname);
  } catch {
    // They land in the workspace instead.
  }
}
export function returnPath(): string {
  try {
    const path = sessionStorage.getItem(RETURN_TO) ?? WORKSPACE;
    setTimeout(() => sessionStorage.removeItem(RETURN_TO), 2_000); // used once, but React may ask twice
    return /^\/(?!\/|\\|sign-|forgot|demo)./.test(path) ? path : WORKSPACE;
  } catch {
    return WORKSPACE;
  }
}

export async function reloadProfile() {
  const uid = account.user?.uid;
  if (!uid) return;
  set({ profileState: "loading" });
  try {
    const found = await inTime(load().then(({ loadProfile }) => loadProfile(uid)), SLOW_PROFILE);
    if (account.user?.uid !== uid) return;
    set({ profile: found.profile ?? { ...EMPTY_PROFILE, name: account.user.name.slice(0, 80) }, memories: found.memories, profileState: "ready" });
  } catch {
    // Saving over a profile that could not be read would erase it, so settings stay closed until it loads.
    if (account.user?.uid === uid) set({ profileState: "failed" });
  }
}

function start() {
  started = true;
  if (inDemo()) return set(signedOut); // the example never opens an account
  if (!accountsConfigured) return leaveAccount({ forget: false });
  load()
    .then(async ({ auth }) => {
      const { onAuthStateChanged } = await import("firebase/auth");
      onAuthStateChanged(auth, (user) => void onUser(user));
    })
    .catch(() => {
      leaveAccount({ forget: false });
      set(signedOut);
      projects.notify("Sign-in could not be loaded. Check your connection and reload the page.");
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) queueMicrotask(() => !started && start());
  return () => listeners.delete(listener);
}
export const useAccount = () => useSyncExternalStore(subscribe, () => account, () => initial);

/** Client links, AI memory and portfolio belong to members. With accounts not set up, client links stay open as before. */
export const canShare = (a: Account) => a.status === "member" || a.status === "off";

/** Asks Firebase again, for example after the person opened the link in their email. */
export async function refreshUser(): Promise<boolean> {
  const { auth } = await load();
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true); // the old token still says the email is not verified
  await onUser(auth.currentUser);
  return auth.currentUser.emailVerified;
}

export async function updateProfile(patch: Partial<Profile>) {
  if (account.status !== "member" || account.profileState !== "ready") throw { code: "unavailable" };
  const uid = account.user!.uid;
  const next = { ...account.profile, ...patch };
  const { saveProfile } = await load();
  await saveProfile(uid, next);
  if (account.user?.uid === uid) set({ profile: { ...account.profile, ...patch } });
}

export async function remember(text: string, source: Memory["source"], id?: string) {
  if (account.status !== "member" || account.profileState !== "ready") throw { code: "unavailable" };
  const uid = account.user!.uid;
  const old = account.memories.find((m) => m.id === id);
  if (!old && account.memories.length >= MAX_MEMORIES) throw new Error("full");
  const memory: Memory = { id: old?.id ?? crypto.randomUUID(), text: text.trim(), source: old?.source ?? source, createdAt: old?.createdAt ?? new Date().toISOString() };
  const { saveMemory } = await load();
  await saveMemory(uid, memory);
  if (account.user?.uid === uid) set({ memories: old ? account.memories.map((m) => (m.id === memory.id ? memory : m)) : [...account.memories, memory] });
}

export async function forget(id: string) {
  const uid = account.user?.uid;
  if (!uid) return;
  const { removeMemory } = await load();
  await removeMemory(uid, id);
  if (account.user?.uid === uid) set({ memories: account.memories.filter((m) => m.id !== id) });
}

/** Returns false when some projects are not saved yet and the person has not agreed to lose them. */
export async function signOut(evenIfUnsaved = false): Promise<boolean> {
  if (!(await projects.saveNow()) && !evenIfUnsaved) return false;
  const { auth } = await load();
  leaveAccount({ forget: true }); // nothing of this account stays on the computer
  await auth.signOut();
  return true;
}

export async function deleteAccount(password: string | null) {
  const [{ removeAllData }, actions] = [await load(), await import("./auth")];
  await actions.deleteAccount(password, async (uid) => {
    await projects.pauseSaving(); // an autosave now would put a deleted project back
    try {
      await removeAllData(uid);
    } catch (err) {
      projects.resumeSaving();
      throw err;
    }
  });
  leaveAccount({ forget: true });
}
