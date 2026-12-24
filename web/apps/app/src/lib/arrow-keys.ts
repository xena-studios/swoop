import { useEffect, useLayoutEffect, useRef } from "react";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLInputElement ||
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLElement && el.isContentEditable);

/** Left and right arrow keys for a picture viewer: `go(-1)` and `go(1)`, or null while it's
 *  closed. They work as soon as it's open, wherever focus has got to; keys typed in a text field
 *  are left alone. */
export function useArrowKeys(go: ((step: number) => void) | null) {
  // Listening all along, not from when it opens, so a key pressed the moment it shows counts.
  const step = useRef(go);
  useLayoutEffect(() => {
    step.current = go;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!step.current || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      if (typing(e.target)) return;
      e.preventDefault();
      step.current(e.key === "ArrowRight" ? 1 : -1);
    };
    // In the capture phase: the dialogs underneath stop arrow keys on their way up.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}
