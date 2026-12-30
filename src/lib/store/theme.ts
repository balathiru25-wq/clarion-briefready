"use client";
import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./theme-script";

export const THEMES = { light: "Light", dark: "Dark", system: "System" } as const;
export type Theme = keyof typeof THEMES;

const listeners = new Set<() => void>();
let chosen: Theme | null = null;
let watching = false;

function read(): Theme {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(THEME_KEY);
    chosen = saved === "dark" || saved === "system" ? saved : "light";
  } catch {
    chosen = "light";
  }
  return chosen;
}

function apply() {
  const theme = read();
  document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
}

export const useTheme = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      if (!watching) {
        watching = true;
        matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
      }
      return () => listeners.delete(l);
    },
    read,
    () => "light",
  );

export function setTheme(theme: Theme) {
  chosen = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The choice lasts until the page reloads.
  }
  apply();
  listeners.forEach((l) => l());
}
