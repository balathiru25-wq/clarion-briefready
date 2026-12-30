"use client";
// Text someone has typed and not submitted yet. It survives a reload, a closed tab and a change of screen.
import { useSyncExternalStore } from "react";

import { inDemo } from "@/lib/demo/mode";

const PREFIX = "briefready.draft.";
const listeners = new Set<() => void>();
const texts = new Map<string, string>(); // what is on screen, also when storage is full or blocked

function read(key: string): string {
  let text = texts.get(key);
  if (text === undefined) {
    try {
      text = inDemo() ? "" : (localStorage.getItem(PREFIX + key) ?? "");
    } catch {
      text = "";
    }
    texts.set(key, text);
  }
  return text;
}

export function saveDraft(key: string, text: string) {
  texts.set(key, text);
  try {
    if (inDemo()) texts.set(key, text);
    else if (text.trim()) localStorage.setItem(PREFIX + key, text);
    else localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage is full or blocked. The text stays on screen.
  }
  listeners.forEach((l) => l());
}

export function useDraft(key: string): [string, (text: string) => void] {
  const text = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => read(key),
    () => "",
  );
  return [text, (next) => saveDraft(key, next)];
}

/** What was typed for a project that has been deleted for good. */
export function dropDraftsOf(projectId: string) {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) && key.includes(projectId)) localStorage.removeItem(key);
  } catch {
    // Nothing was stored.
  }
  for (const key of [...texts.keys()]) if (key.includes(projectId)) texts.delete(key);
}

/** Drafts can hold a client's words, so none stay behind after signing out. */
export function dropDrafts() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) || key === "briefready.review") localStorage.removeItem(key);
  texts.clear();
  listeners.forEach((l) => l());
}
