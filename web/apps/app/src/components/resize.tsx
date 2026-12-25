import { type ReactNode, useLayoutEffect, useRef } from "react";

/** Grows and shrinks to what's in it instead of jumping. Changing again on the way just turns
 *  around. */
export function Resize({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const content = inner.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    // Always a height in pixels: one can't be animated from "auto".
    const follow = () => {
      if (box.current) box.current.style.height = `${content.offsetHeight}px`;
    };
    follow();
    const watch = new ResizeObserver(follow);
    watch.observe(content);
    return () => watch.disconnect();
  }, []);
  return (
    // The margin leaves room for focus rings and button edges, which would be cut off.
    <div className="-m-2 overflow-clip p-2">
      <div ref={box} className="transition-[height] duration-300 ease-[var(--ease-out)]">
        <div ref={inner}>{children}</div>
      </div>
    </div>
  );
}
