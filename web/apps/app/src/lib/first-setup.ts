// Whether Swoop has been set up on this computer (components/onboarding.tsx). Until then the
// setup fills the window; afterwards it never comes back, not even with an empty library.
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { prefersCalm } from "@/lib/motion";

const KEY = "swoop.set-up";
const listeners = new Set<() => void>();
let over = false;
try {
  over = localStorage.getItem(KEY) !== null;
} catch {}

export function useSetupOver(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => over,
  );
}

/** Show the app. `remember: false` when it isn't known whether there's anything to set up. */
export function endSetup({ remember = true } = {}) {
  if (over) return;
  over = true;
  if (remember)
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  for (const l of listeners) l();
}

/** The setup makes way for the app: it fades while Swoop's bird goes to its place in the rail
 *  (styles.css, "Setup to app"). */
export function leaveSetup() {
  const swap = () => {
    flushSync(() => endSetup());
    // What had the focus is gone; Play is next.
    document.querySelector<HTMLElement>("main button[data-phase]")?.focus({ preventScroll: true });
  };
  if (prefersCalm() || !document.startViewTransition) return swap();
  const root = document.documentElement;
  root.dataset.leavingSetup = "";
  const clear = () => delete root.dataset.leavingSetup;
  document.startViewTransition(swap).finished.then(clear, clear);
}
