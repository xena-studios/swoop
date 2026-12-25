import { cn } from "@/lib/cn";

/** A chunky bar in a sunken track. Grows by scaleX (never width); with no value it sweeps. */
export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number | null;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      className={cn("relative h-2.5 w-full overflow-hidden rounded-sm bg-sunken", className)}
    >
      {value === null ? (
        <div className="absolute inset-y-0 left-0 w-1/3 animate-[progress-sweep_1.2s_var(--ease-in-out)_infinite] bg-brand" />
      ) : (
        <div
          className="h-full origin-left bg-brand transition-transform duration-200 ease-out"
          style={{ transform: `scaleX(${value / 100})` }}
        />
      )}
    </div>
  );
}
