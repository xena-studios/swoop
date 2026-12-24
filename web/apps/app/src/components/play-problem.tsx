import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { explain } from "@/lib/errors";
import { useLive } from "@/lib/live";

/** Why an instance isn't running after it should be, in one place and plain words: "Couldn't
 *  start" when the game never came up, "The game stopped" when it did. The launcher's own
 *  message stays underneath when the plain one differs. `playFailed` (lib/power.ts) finds this
 *  on screen and leaves out its toast. */
export function PlayProblem({ instance, className }: { instance: string; className?: string }) {
  const live = useLive(instance);
  if (!live.error || live.state !== "stopped") return null;
  const e = explain(live.error);
  return (
    <div
      role="alert"
      data-play-problem={instance}
      className={cn("rounded-lg bg-danger-wash p-4 text-sm", className)}
    >
      <p className="font-bold text-danger-text">
        {live.ran ? "The game stopped" : "Couldn't start the game"}
      </p>
      <p className="mt-1 break-words selectable">{e.text}</p>
      {e.text !== live.error && (
        <p className="mt-1 line-clamp-3 text-xs break-words text-muted-foreground selectable">
          {live.error}
        </p>
      )}
      {e.fix && (
        <a href={`#${e.fix.to}`} className={buttonVariants({ size: "sm", className: "mt-3" })}>
          {e.fix.label}
        </a>
      )}
    </div>
  );
}
