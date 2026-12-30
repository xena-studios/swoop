import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface Segment<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

/** Chunky segmented choice: the picked one is solid accent, the rest sit dark. A radio group
 *  underneath, so arrow keys move between them. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  labelledBy,
  size = "md",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Segment<T>[];
  label: string;
  /** The id of a visible label to name it by instead (a settings row). */
  labelledBy?: string;
  /** `sm`: a lighter row (sentence case, shorter), for a second choice under a first; `xs`: a
   *  small one that sits among icon buttons. */
  size?: "md" | "sm" | "xs";
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      className={cn("flex flex-wrap", size === "xs" ? "gap-1" : "gap-2.5", className)}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: styled radio buttons, keyboard handled below
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            // None picked (another control has the choice): Tab still reaches the first.
            tabIndex={on || (i === 0 && !options.some((x) => x.value === value)) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const step =
                e.key === "ArrowRight" || e.key === "ArrowDown"
                  ? 1
                  : e.key === "ArrowLeft" || e.key === "ArrowUp"
                    ? -1
                    : 0;
              if (!step) return;
              e.preventDefault();
              const next = options[(i + step + options.length) % options.length];
              if (next) onChange(next.value);
              const sibling = e.currentTarget.parentElement?.children[
                (i + step + options.length) % options.length
              ] as HTMLElement | undefined;
              sibling?.focus();
            }}
            className={cn(
              "inline-flex items-center gap-2 rounded-md text-sm transition-[background-color,color,translate,box-shadow] duration-100 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/45 [&_svg]:size-4.5",
              size === "md" && "h-12 px-5 font-extrabold tracking-wide uppercase",
              size === "sm" && "h-10 px-4 font-bold",
              size === "xs" && "h-9 px-2.5 text-xs font-bold",
              on
                ? "bg-primary text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)]"
                : "press bg-sunken text-foreground shadow-[0_4px_0_var(--color-edge)] hover:bg-[color-mix(in_oklab,var(--color-sunken),var(--color-foreground)_6%)] active:translate-y-[4px] active:shadow-none",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
