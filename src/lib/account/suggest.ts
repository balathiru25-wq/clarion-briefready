"use client";
// Notices repeated choices and offers to remember them. The sentences are fixed, so nothing about a client can end up in them.
import { useSyncExternalStore } from "react";
import type { Route } from "@/lib/state/project";

export const SUGGESTIONS = {
  decide_more: "Decide more small things for the client instead of asking.",
  ask_more: "Ask the client before making choices for them.",
  show_more: "Show the client examples when something is a matter of taste.",
} as const;
export type SuggestionKey = keyof typeof SUGGESTIONS;
const NEEDED = 2;

const counts: Partial<Record<SuggestionKey, number>> = {};
let ready: SuggestionKey | null = null;
const listeners = new Set<() => void>();

export function noteRouteChange(from: Route, to: Route) {
  if (from === to) return;
  const key: SuggestionKey | null = to === "decide" ? "decide_more" : to === "show" ? "show_more" : to === "ask" && from === "decide" ? "ask_more" : null;
  if (!key) return;
  counts[key] = (counts[key] ?? 0) + 1;
  if (counts[key] >= NEEDED) ready = key;
  listeners.forEach((l) => l());
}

export function clearSuggestion() {
  if (ready) counts[ready] = 0;
  ready = null;
  listeners.forEach((l) => l());
}

export const useSuggestion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ready,
    () => null,
  );
