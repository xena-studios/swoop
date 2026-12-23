// Settings → Appearance: System, Dark or Light, and an accent (lib/accent.ts). Dark is the
// default. The choice sets <html data-theme> to "dark" or "light" ("System" follows the
// computer, and changes with it), which picks @swoop/tokens' colours and the `dark:` variant;
// the accent then sets --swoop-accent* for that mode.
// public/theme.js does the same before anything draws, so the app never flashes the wrong
// theme; the desktop app also colours its window to match (runtime.rs `set_theme`).
import { useSyncExternalStore } from "react";
import { type AccentId, applyAccent, saveAccent, storedAccent } from "@/lib/accent";
import { call, type ThemeChoice } from "@/lib/swoop";

/** Where the choice is kept; public/theme.js reads the same key. */
export const THEME_KEY = "swoop-theme";

const listeners = new Set<() => void>();
const media =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: light)")
    : null;

export function storedTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "system" || v === "light" ? v : "dark";
  } catch {
    return "dark";
  }
}

/** "dark" or "light": what a choice means on this computer right now. */
export function resolveTheme(choice: ThemeChoice, systemLight = media?.matches ?? false) {
  return choice === "system" ? (systemLight ? "light" : "dark") : choice;
}

// Kept here too, so a choice still applies for this session when storage is off.
let accentNow: AccentId | null = null;
const currentAccent = () => accentNow ?? storedAccent();

function apply() {
  const mode = resolveTheme(storedTheme());
  document.documentElement.dataset.theme = mode;
  applyAccent(currentAccent(), mode);
}

let started = false;
/** Follow the computer's appearance while "System" is chosen. */
export function startTheme() {
  if (started) return;
  started = true;
  apply();
  media?.addEventListener("change", () => {
    if (storedTheme() === "system") apply();
  });
}

export function setTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage off: the choice lasts until the app closes.
  }
  apply();
  for (const l of listeners) l();
  void call("set_theme", { theme: choice }).catch(() => {});
}

export function setAccent(id: AccentId) {
  accentNow = id;
  saveAccent(id);
  apply();
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribe, storedTheme, () => "dark");
}

export function useAccent(): AccentId {
  return useSyncExternalStore(subscribe, currentAccent, () => "monotone");
}
