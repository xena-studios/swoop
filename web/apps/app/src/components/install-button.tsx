import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { type Kind, kindNoun, onContentProgress } from "@/lib/content";
import { installProject, type Source } from "@/lib/discover";
import { useTween } from "@/lib/motion";
import { power } from "@/lib/power";

type Phase = "ready" | "checking" | "installing" | "done";

/** Install progress for one project into one instance, from the app's events. */
function useProgress(instance: string, project: string, active: boolean) {
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => {
    if (!active) {
      setPct(null);
      return;
    }
    let stop: (() => void) | undefined;
    let live = true;
    void onContentProgress((p) => {
      if (p.instance !== instance || p.project !== project) return;
      if (p.done !== null && p.total) setPct(Math.min(100, (p.done / p.total) * 100));
    }).then((u) => {
      if (live) stop = u;
      else u();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [instance, project, active]);
  return pct;
}

/** Add a project (and what it needs) to an instance: Add → Checking → Installing (fills
 *  like the Play button) → Added. Same width throughout; labels cross-fade in one cell. */
export function InstallButton({
  instance,
  project,
  title,
  kind,
  installed,
  source = "modrinth",
  version,
  label = "Add",
  size = "sm",
  className,
}: {
  instance: string;
  project: string;
  title: string;
  kind: Kind;
  installed: boolean;
  /** Where the project is from: Modrinth, or CurseForge through Discover. */
  source?: Source;
  /** A particular version; the newest that fits when absent. */
  version?: string | null;
  /** The ready label ("Add", "Install"). */
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const client = useQueryClient();
  const [warn, setWarn] = useState<string[] | null>(null);
  // Same-job mods (Sodium next to Embeddium…) warn first; the player can still go ahead.
  const check = useMutation({
    mutationFn: () => power("content_known_conflicts", { instance, title }),
    onSuccess: (clash) => (clash.length ? setWarn(clash) : install.mutate()),
    onError: () => install.mutate(),
  });
  const install = useMutation({
    // Plans first: conflicts and missing dependencies fail fast, before any download.
    mutationFn: () => installProject(source, instance, project, version),
    onSuccess: (plan) => {
      void client.invalidateQueries({ queryKey: ["content", instance] });
      void client.invalidateQueries({ queryKey: ["content-fit", project] });
      void client.invalidateQueries({ queryKey: ["content-updates", instance] });
      const deps = plan.items.filter((i) => i.reason.kind === "dependency").map((i) => i.title);
      toast.success(
        `Added ${title} to ${instance}`,
        deps.length ? `Also added what it needs: ${deps.join(", ")}` : undefined,
      );
    },
    onError: (e) => toast.error(`Couldn't add this ${kindNoun[kind]}`, e.message),
  });
  const installing = install.isPending;
  const pct = useProgress(instance, project, installing);
  const shown = useTween(installing ? (pct ?? 0) : null, 300);
  // The conflict check counts as busy too: a second click while it runs would install twice.
  const phase: Phase =
    installed || install.isSuccess
      ? "done"
      : check.isPending
        ? "checking"
        : installing
          ? pct === null
            ? "checking"
            : "installing"
          : "ready";
  const fill = phase === "installing" ? (shown ?? 0) : phase === "ready" ? 100 : 0;
  const busy = phase === "checking" || phase === "installing";

  return (
    <>
      <button
        type="button"
        data-phase={phase}
        aria-disabled={phase !== "ready" || undefined}
        aria-busy={busy || undefined}
        aria-label={phase === "ready" ? `${label} ${title} to ${instance}` : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (phase === "ready" && !check.isPending && !install.isPending) check.mutate();
        }}
        className={cn(
          "group/install relative isolate grid shrink-0 place-items-center rounded-md font-bold whitespace-nowrap outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45",
          "transition-[background-color,color,box-shadow,translate] duration-200 ease-[var(--ease-out)]",
          size === "md" ? "h-10 min-w-28 px-4 text-sm" : "h-8 min-w-24 px-3 text-xs",
          phase === "ready"
            ? "press bg-primary text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)] hover:bg-brand-strong active:translate-y-[4px] active:shadow-none active:duration-75"
            : phase === "done"
              ? "bg-sunken text-ok shadow-[0_4px_0_var(--color-edge)]"
              : "cursor-progress bg-muted text-foreground shadow-[0_4px_0_var(--color-edge)]",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 -z-10 rounded-[inherit] bg-primary transition-opacity duration-300",
            phase === "installing" ? "opacity-100" : "opacity-0",
          )}
          style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
        />
        {phase === "checking" && (
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
          >
            <span className="absolute inset-y-0 left-0 w-1/3 animate-[progress-sweep_1.2s_var(--ease-in-out)_infinite] bg-primary/40" />
          </span>
        )}
        <Label on={phase === "ready"}>
          <Plus className="size-3.5" /> {label}
        </Label>
        <Label on={phase === "checking"}>Checking</Label>
        <Label on={phase === "installing"}>{`${Math.round(shown ?? 0)}%`}</Label>
        {/* The percent again in dark, clipped like the fill, so it reads on both halves. */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 grid place-items-center text-primary-foreground tabular-nums transition-opacity duration-200",
            phase === "installing" ? "opacity-100" : "opacity-0",
          )}
          style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
        >
          {`${Math.round(shown ?? 0)}%`}
        </span>
        <Label on={phase === "done"}>
          <Check className="size-3.5" /> Added
        </Label>
      </button>
      <Dialog open={warn !== null} onOpenChange={(o) => !o && setWarn(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title} might clash</DialogTitle>
            <DialogDescription>
              {instance} already has {warn?.join(" and ")}, which does the same job. Running both
              usually crashes or breaks rendering. Turn one off in the Content tab if it does.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setWarn(null)}>
              Don't add
            </Button>
            <Button
              onClick={() => {
                setWarn(null);
                install.mutate();
              }}
            >
              Add anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Label({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden={!on || undefined}
      className={cn(
        "col-start-1 row-start-1 inline-flex items-center gap-1.5 tabular-nums transition-[opacity,translate,filter] duration-200 ease-[var(--ease-out)]",
        on ? "translate-y-0 opacity-100 blur-0" : "translate-y-1.5 opacity-0 blur-[2px]",
      )}
    >
      {children}
    </span>
  );
}
