"use client";
// Conversations with the assistant. They stay in this browser, one list per account.
import { useSyncExternalStore } from "react";
import type { AssistOutput } from "@/lib/assist/run";
import type { Project } from "@/lib/state/project";
import { request, RequestError } from "./store";

export interface Turn {
  id: string;
  question: string;
  selection?: string; // the text or requirement the question is about
  status: "asking" | "done" | "failed" | "stopped";
  output?: AssistOutput;
  error?: string;
  acted?: boolean; // the freelancer pressed the suggested action
}
export interface Chat {
  id: string;
  projectId: string;
  at: string;
  turns: Turn[];
}

const MAX_CHATS = 40;
const MAX_TURNS = 40;
const REMEMBERED = 5; // earlier turns sent along, so a follow-up question makes sense
const keyFor = (scope: string | null) => `briefready.chats.v1.${scope ?? "guest"}`;

let key = keyFor(null);
let chats: Chat[] = [];
const none: Chat[] = [];
const listeners = new Set<() => void>();
const controls = new Map<string, AbortController>();

function load(from: string): Chat[] {
  try {
    const saved = JSON.parse(localStorage.getItem(from) ?? "[]") as Chat[];
    if (!Array.isArray(saved)) return [];
    // A question that was running when the page closed never got its answer.
    return saved.map((c) => ({ ...c, turns: c.turns.map((t) => (t.status === "asking" ? { ...t, status: "stopped" as const } : t)) }));
  } catch {
    return [];
  }
}

const removed = new Set<string>();

function set(next: Chat[]) {
  // Conversations another tab started since are kept. A removed one does not come back.
  const known = new Set(next.map((c) => c.id));
  chats.forEach((c) => !known.has(c.id) && removed.add(c.id));
  const others = load(key).filter((c) => !known.has(c.id) && !removed.has(c.id));
  chats = [...next, ...others].slice(0, MAX_CHATS);
  try {
    localStorage.setItem(key, JSON.stringify(chats));
  } catch {
    // Storage is full or blocked. The conversation lasts until the tab closes.
  }
  listeners.forEach((l) => l());
}

export const useChats = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => chats,
    () => none,
  );

export function openChats(scope: string | null) {
  key = keyFor(scope);
  chats = load(key);
  listeners.forEach((l) => l());
}

/** Guest conversations follow their projects into the account. */
export function moveChats(uid: string) {
  const guest = load(keyFor(null));
  key = keyFor(uid);
  const mine = load(key);
  chats = mine;
  const known = new Set(mine.map((c) => c.id));
  set([...guest.filter((c) => !known.has(c.id)), ...mine]);
  try {
    localStorage.removeItem(keyFor(null));
  } catch {
    // Nothing was stored.
  }
}

export function dropChats(scope: string) {
  controls.forEach((c) => c.abort());
  localStorage.removeItem(keyFor(scope));
}

const patchTurn = (chatId: string, turnId: string, patch: Partial<Turn>) => set(chats.map((c) => (c.id === chatId ? { ...c, turns: c.turns.map((t) => (t.id === turnId ? { ...t, ...patch } : t)) } : c)));

export const chatActions = {
  /** Asks in the given conversation, or starts one. Returns the conversation's id. */
  ask(project: Project, question: string, { chatId, selection, view }: { chatId?: string; selection?: string; view?: string }): string {
    const old = chats.find((c) => c.id === chatId && c.projectId === project.id);
    if (old?.turns.some((t) => t.status === "asking")) return old.id;
    const chat: Chat = old ?? { id: crypto.randomUUID(), projectId: project.id, at: "", turns: [] };
    const turn: Turn = { id: crypto.randomUUID(), question, ...(selection ? { selection } : {}), status: "asking" };
    const history = chat.turns.filter((t) => t.output).slice(-REMEMBERED).map((t) => ({ question: t.question, answer: t.output!.answer }));
    set([{ ...chat, at: new Date().toISOString(), turns: [...chat.turns, turn].slice(-MAX_TURNS) }, ...chats.filter((c) => c.id !== chat.id)]);
    const control = new AbortController();
    controls.set(turn.id, control);
    request<{ output: AssistOutput }>("assist", project, control.signal, { question, around: { history, selection: selection ?? "", view: view ?? "" } })
      .then(({ output }) => patchTurn(chat.id, turn.id, { status: "done", output }))
      .catch((err) => patchTurn(chat.id, turn.id, control.signal.aborted ? { status: "stopped" } : { status: "failed", error: err instanceof RequestError ? err.message : "Something went wrong. Try again." }))
      .finally(() => controls.delete(turn.id));
    return chat.id;
  },
  stop: (turnId: string) => controls.get(turnId)?.abort(),
  removeTurn: (chatId: string, turnId: string) => set(chats.map((c) => (c.id === chatId ? { ...c, turns: c.turns.filter((t) => t.id !== turnId) } : c))),
  acted: (chatId: string, turnId: string) => patchTurn(chatId, turnId, { acted: true }),
  remove: (chatId: string) => set(chats.filter((c) => c.id !== chatId)),
  removeFor: (projectId: string) => set(chats.filter((c) => c.projectId !== projectId)),
};
