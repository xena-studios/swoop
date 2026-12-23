// Swoop's mark and wordmark. The mark is drawn from assets/brand/swoop/swoop.svg (made by
// swoop.mjs), so the launcher and the brand kit always share one shape. One colour:
// it takes the text colour around it (currentColor).

import { cn } from "@/lib/cn";
import markSvg from "../../../../../assets/brand/swoop/swoop.svg?raw";

const viewBox = /viewBox="([^"]+)"/.exec(markSvg)?.[1] ?? "0 0 160 160";
const path = /\sd="([^"]+)"/.exec(markSvg)?.[1] ?? "";

/** The mark: a bird in the shape of an S. */
export function Mark({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox={viewBox}
      fill="currentColor"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("size-6 shrink-0", className)}
    >
      <path fillRule="evenodd" d={path} />
    </svg>
  );
}

/** The mark beside "swoop", lowercase in the display face. Sized by font size (text-*). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Swoop"
      className={cn(
        "inline-flex items-center gap-[0.28em] font-display leading-none font-extrabold tracking-[-0.055em]",
        className,
      )}
    >
      <Mark className="size-[0.92em] translate-y-[0.02em]" />
      <span aria-hidden="true" className="-translate-y-[0.04em]">
        swoop
      </span>
    </span>
  );
}
