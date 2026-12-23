import { cn } from "@/lib/cn";
import { stateLabel, stateTone, type Tone } from "@/lib/format";
import type { GameState } from "@/lib/swoop";

const dot: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn animate-pulse",
  idle: "bg-muted-foreground/50",
};

const text: Record<Tone, string> = {
  ok: "text-ok-text",
  warn: "text-warn-text",
  idle: "text-muted-foreground",
};

export function StateDot({ state, className }: { state: GameState; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", dot[stateTone(state)], className)}
    />
  );
}

/** The state spelled out: `[ RUNNING ]`, in its colour. */
export function StateLabel({ state }: { state: GameState }) {
  const tone = stateTone(state);
  return (
    <span className={cn("chip inline-flex items-center", text[tone])}>
      {tone === "warn" && <StateDot state={state} className="mr-1.5 size-1.5" />}
      {stateLabel[state]}
    </span>
  );
}
