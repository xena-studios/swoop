import { Play, Square, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { useTween } from "@/lib/motion";
import type { GameState } from "@/lib/swoop";

type Phase = "ready" | "starting" | "installing" | "running";

/** One button for the whole life of a game: Play → Starting → Installing (the button fills
 *  as the download goes, and cancels it) → Stop. Every label sits in the same cell and cross-fades, so the
 *  button never changes width; colours and the fill are transitions, so a state that
 *  changes mid-way just turns around. */
export function PlayButton({
  state,
  pct,
  starting,
  onPlay,
  onStop,
  size = "lg",
  playLabel = "Play",
  className,
}: {
  state: GameState;
  /** Install progress 0–100, or null while it's unknown. */
  pct: number | null;
  /** The play request is on its way (before the game reports installing/running). */
  starting: boolean;
  onPlay: () => void;
  /** Stops the game, or cancels the install. */
  onStop: () => void;
  size?: "play" | "lg";
  playLabel?: string;
  className?: string;
}) {
  const phase: Phase =
    state === "running"
      ? "running"
      : state === "installing"
        ? "installing"
        : starting
          ? "starting"
          : "ready";
  const shown = useTween(phase === "installing" ? (pct ?? 0) : null);
  const fill = phase === "installing" ? (shown ?? 0) : phase === "running" ? 0 : 100;
  const inert = phase === "starting";
  const big = size === "play";
  const pctText = pct === null ? "" : ` ${Math.round(shown ?? pct)}%`;
  // The second click of a double-click on Play lands here just as the install starts: only a
  // click a moment later means cancel.
  const installingSince = useRef(0);
  useEffect(() => {
    if (phase === "installing") installingSince.current = Date.now();
  }, [phase]);
  const installing = (
    <>
      Installing{big ? "" : pctText} <X className={big ? "size-7" : "size-4"} />
    </>
  );

  return (
    <button
      type="button"
      data-phase={phase}
      aria-disabled={inert || undefined}
      aria-busy={inert || phase === "installing" || undefined}
      aria-label={
        phase === "running"
          ? "Stop"
          : phase === "installing"
            ? `Installing${pctText}, cancel`
            : undefined
      }
      title={phase === "installing" ? "Cancel" : undefined}
      onClick={() => {
        if (phase === "running") onStop();
        else if (phase === "installing" && Date.now() - installingSince.current > 500) onStop();
        else if (phase === "ready") onPlay();
      }}
      className={cn(
        "group/play relative isolate grid shrink-0 place-items-center overflow-hidden font-extrabold whitespace-nowrap outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45",
        "transition-[background-color,color,box-shadow,translate] duration-200 ease-[var(--ease-out)]",
        big
          ? "h-[4.5rem] min-w-64 rounded-lg px-10 display text-4xl"
          : "h-12 min-w-40 rounded-md px-5 text-base",
        phase === "ready" || phase === "starting"
          ? "bg-primary text-primary-foreground hover:bg-brand-strong"
          : "bg-muted text-foreground",
        big
          ? phase === "ready" || phase === "starting"
            ? "shadow-[0_6px_0_var(--color-brand-edge)]"
            : "shadow-[0_6px_0_var(--color-edge)]"
          : phase === "ready" || phase === "starting"
            ? "shadow-[0_4px_0_var(--color-brand-edge)]"
            : "shadow-[0_4px_0_var(--color-edge)]",
        !inert &&
          (big
            ? "active:translate-y-[6px] active:shadow-none active:duration-100"
            : "active:translate-y-[4px] active:shadow-none active:duration-100"),
        inert && "cursor-progress",
        className,
      )}
    >
      {/* The fill: the accent over the muted button, growing with the download. The dark copy of
          the label is clipped to the fill, so the text stays readable on both halves. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 -z-10 bg-primary transition-opacity duration-300",
          phase === "installing" ? "opacity-100" : "opacity-0",
        )}
        style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
      />
      {pct === null && phase === "installing" && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 -z-10 w-1/3 animate-[progress-sweep_1.4s_var(--ease-in-out)_infinite] bg-primary/50"
        />
      )}
      <Label on={phase === "ready"} big={big}>
        {!big && <Play className="size-4 fill-current" />}
        {playLabel}
      </Label>
      <Label on={phase === "starting"} big={big}>
        Starting
      </Label>
      <Label on={phase === "installing"} big={big}>
        {installing}
      </Label>
      {/* The same label in dark, over the whole button and clipped exactly like the fill,
          so the part of the text the fill has reached turns dark with it. */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 grid place-items-center text-primary-foreground transition-opacity duration-200",
          phase === "installing" ? "opacity-100" : "opacity-0",
        )}
        style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
      >
        <span className={cn("inline-flex items-center gap-2", big && "gap-3")}>{installing}</span>
      </span>
      <Label on={phase === "running"} big={big}>
        <span className="size-2.5 animate-[breathe_2s_ease-in-out_infinite] rounded-full bg-ok" />
        {big ? (
          "Stop"
        ) : (
          <>
            <Square className="size-4" /> Stop
          </>
        )}
      </Label>
    </button>
  );
}

/** One of the stacked labels: in place and opaque when on, else faded a few pixels down. */
function Label({ on, big, children }: { on: boolean; big: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden={!on || undefined}
      className={cn(
        "col-start-1 row-start-1 inline-flex items-center gap-2 transition-[opacity,transform,filter] duration-200 ease-[var(--ease-out)]",
        big && "gap-3",
        on ? "translate-y-0 opacity-100 blur-0" : "translate-y-2 opacity-0 blur-[2px]",
      )}
    >
      {children}
    </span>
  );
}
