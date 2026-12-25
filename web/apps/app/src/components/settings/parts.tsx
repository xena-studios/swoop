// The pieces every setting is drawn with: a row (name and one line on the left, the control on
// the right), the switch, and a section's card. routes/settings.tsx puts them together from
// the registry.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** What a control gets so it can name itself after its row. */
export interface ControlProps {
  /** The id of the row's label: controls use it for aria-labelledby. */
  labelId: string;
  /** The id of the row's one-line description: for aria-describedby. */
  descId: string;
}

/** On or off. Named by its row's label. */
export function Switch({
  on,
  onChange,
  disabled,
  labelId,
  descId,
}: ControlProps & { on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelId}
      aria-describedby={descId}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-md shadow-[0_3px_0_var(--color-edge)] transition-[background-color,box-shadow] duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/45 disabled:opacity-45",
        on ? "bg-primary shadow-[0_3px_0_var(--color-brand-edge)]" : "bg-muted",
      )}
    >
      <span
        className={cn(
          "absolute top-1 left-1 size-5 rounded-[3px] transition-[translate,background-color] duration-200",
          on ? "translate-x-5 bg-primary-foreground" : "translate-x-0 bg-foreground",
        )}
      />
    </button>
  );
}

/** One setting: its name and a line on what it does, the control on the right ("row") or
 *  under it ("block"), and anything more it needs underneath. */
export function SettingRow({
  id,
  label,
  description,
  layout = "row",
  highlighted,
  children,
  extra,
}: {
  id: string;
  label: string;
  description: string;
  layout?: "row" | "block";
  highlighted?: boolean;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div
      id={`setting-${id}`}
      data-setting={id}
      data-highlighted={highlighted || undefined}
      tabIndex={-1}
      className="scroll-mt-6 flex flex-col gap-4 px-5 py-4 outline-none transition-[background-color,box-shadow] duration-500 ease-[var(--ease-out)] first:rounded-t-[inherit] last:rounded-b-[inherit] data-highlighted:bg-brand-wash data-highlighted:shadow-[inset_0_0_0_2px_var(--color-ring)] data-highlighted:duration-150"
    >
      <div
        className={cn(
          "flex gap-x-6 gap-y-3",
          layout === "row" ? "flex-wrap items-center justify-between" : "flex-col",
        )}
      >
        <div className="min-w-[min(16rem,100%)] flex-1">
          <p id={`setting-${id}-label`} className="font-bold">
            {label}
          </p>
          <p id={`setting-${id}-desc`} className="mt-0.5 text-sm text-muted-foreground">
            {description}
          </p>
        </div>
        <div className={cn(layout === "row" ? "flex max-w-full items-center gap-3" : "min-w-0")}>
          {children}
        </div>
      </div>
      {extra}
    </div>
  );
}

/** A section inside a category: a small heading over a card of rows. Hidden when none of its
 *  settings show (a build without the feature). */
export function SettingsSection({
  id,
  title,
  danger,
  children,
}: {
  id: string;
  title: string;
  danger?: boolean;
  children: ReactNode;
}) {
  const headingId = `section-${id}`;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex flex-col gap-3 [&:not(:has([data-setting]))]:hidden",
        danger && "mt-6 border-t border-rule pt-8",
      )}
    >
      <h3 id={headingId} className={cn("pixel-label", danger && "text-danger-text")}>
        {title}
      </h3>
      <div
        className={cn(
          "chunky flex flex-col divide-y divide-rule",
          danger && "shadow-[0_6px_0_var(--swoop-edge),inset_0_0_0_1.5px_var(--color-danger)]",
        )}
      >
        {children}
      </div>
    </section>
  );
}
