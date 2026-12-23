// Tooltips: the name of an icon-only button, shown after a short rest on it (or at once when
// moving between neighbours), in the menus' chunky look. Keyboard focus shows them too.
import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** How long the pointer rests before the first tooltip shows. */
export const TIP_DELAY = 500;

/** Shares one delay across the app: after one tooltip, its neighbours show at once. */
export function TipProvider({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delay={TIP_DELAY} closeDelay={0}>
      {children}
    </Tooltip.Provider>
  );
}

/** Puts a tooltip on `children` (one element that takes a ref, like a button). */
export function Tip({
  label,
  children,
  side = "top",
  shortcut,
}: {
  label: ReactNode;
  children: ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  /** A key hint shown after the label, from lib/shortcuts. */
  shortcut?: string;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={8} className="z-[60]">
          <Tooltip.Popup
            className={cn(
              "flex origin-[var(--transform-origin)] items-center gap-2 rounded-md bg-popover px-2.5 py-1.5 text-xs font-semibold text-popover-foreground shadow-[0_3px_0_var(--color-edge),0_8px_24px_rgb(0_0_0/0.3)] select-none",
              "transition-[opacity,scale] duration-150 ease-[var(--ease-out)] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-75 data-instant:transition-none motion-reduce:transition-none",
            )}
          >
            {label}
            {shortcut && (
              <kbd className="font-sans text-[0.6875rem] font-medium text-muted-foreground">
                {shortcut}
              </kbd>
            )}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
