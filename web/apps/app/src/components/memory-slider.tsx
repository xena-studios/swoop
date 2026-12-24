import { memory } from "@/lib/format";

/** The amounts offered, in MB. */
export const MEMORY_STEPS = [1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384];

/** Memory in steps, with Swoop's suggestion marked on the track. */
export function MemorySlider({
  steps,
  step,
  onStep,
  recommended,
  reason,
  maxSafe,
}: {
  steps: number[];
  step: number;
  onStep: (step: number) => void;
  recommended: number;
  /** One line on why Swoop suggests that much. */
  reason?: string;
  /** The most Swoop suggests on this computer: above it, a warning. */
  maxSafe?: number;
}) {
  const mb = steps[step] ?? 2048;
  const recIndex = Math.max(0, steps.indexOf(recommended));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <label htmlFor="memory" className="font-bold">
          Memory
        </label>
        <span className="display text-xl tabular-nums">{memory(mb)}</span>
      </div>
      <div className="relative">
        <input
          id="memory"
          type="range"
          min={0}
          max={steps.length - 1}
          step={1}
          value={step}
          onChange={(e) => onStep(Number(e.target.value))}
          aria-valuetext={memory(mb)}
          className="w-full accent-[var(--swoop-accent)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-4 -translate-x-1/2 font-pixel text-[0.6875rem] text-brand"
          style={{
            left: `calc(${(recIndex / (steps.length - 1)) * 100}% + ${8 - (recIndex / (steps.length - 1)) * 16}px)`,
          }}
        >
          ▲
        </span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Swoop suggests {memory(recommended)}.{reason ? ` ${reason}` : ""}{" "}
        {mb !== recommended && (
          <button
            type="button"
            className="font-semibold text-brand hover:underline"
            onClick={() => onStep(recIndex)}
          >
            Use that
          </button>
        )}
      </p>
      {maxSafe !== undefined && mb > maxSafe && (
        <p className="text-xs text-warn-text">
          More than {memory(maxSafe)} leaves this computer short, which makes the game slower, not
          faster.
        </p>
      )}
    </div>
  );
}
