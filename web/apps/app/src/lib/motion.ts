// Small motion helpers shared by the screens. The curves and timings live in styles.css.
import { useEffect, useRef, useState } from "react";
import { booted } from "@/lib/splash";

export const prefersCalm = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A view-transition name for an instance's cover, shared by its library card and its
 *  page so the cover morphs between them. Names must be CSS identifiers and unique. */
export function coverTransitionName(instance: string): string {
  let hash = 0;
  for (const ch of instance) hash = (Math.imul(hash, 31) + (ch.codePointAt(0) ?? 0)) | 0;
  return `cover-${(hash >>> 0).toString(36)}`;
}

/** True for the first moments after mount: containers use it as [data-enter] so their one
 *  staggered entrance plays once, and not again when the list is filtered. */
export function useEntrance(ms = 900): boolean {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    // At startup the app is hidden under the splash, its animations held: start the clock
    // when it shows (lib/splash.ts), so the entrance isn't cut short.
    let t: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    void booted.then(() => {
      if (live) t = setTimeout(() => setEntering(false), ms);
    });
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ms]);
  return entering;
}

/** A number that eases towards `target` instead of jumping (install percent). Starts from
 *  wherever it is, so a new target mid-way just retargets. Reduced motion: no easing. */
export function useTween(target: number | null, ms = 400): number | null {
  const [value, setValue] = useState(target);
  const current = useRef<number | null>(target);
  useEffect(() => {
    // Nothing shown before, nothing to show now, or reduced motion: no easing.
    if (target === null || current.current === null || prefersCalm()) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      current.current = from + (target - from) * eased;
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}

/** How a navigation animates (styles.css, "Screen transitions"). */
export function transitionKind(
  from: string | undefined,
  to: string,
  fromStep?: string,
  toStep?: string,
): string[] | false {
  if (from === undefined) return false;
  const isLibrary = (p: string) => p === "/instances" || p === "/instances/";
  const isInstance = (p: string) =>
    p.startsWith("/instances/") && !isLibrary(p) && p !== "/instances/new";
  if (from === to) {
    // Only the creator's steps animate within a screen; other search changes don't.
    if (to !== "/instances/new" || fromStep === toStep) return false;
    const order = (step?: string) => STEP_ORDER[step ?? "start"] ?? 0;
    return [order(toStep) >= order(fromStep) ? "step-forward" : "step-back"];
  }
  if (isLibrary(from) && isInstance(to)) return ["drill-in"];
  if (isInstance(from) && isLibrary(to)) return ["drill-out"];
  return ["screen"];
}
const STEP_ORDER: Record<string, number> = {
  start: 0,
  version: 1,
  modpack: 1,
  join: 1,
  import: 1,
  customize: 2,
};
