import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Play, Square } from "lucide-react";
import { InstanceCover } from "@/components/cover";
import { InstanceIcon } from "@/components/pixel";
import { ProgressBar } from "@/components/progress";
import { StateLabel } from "@/components/state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { loaderLabel, memory, percent } from "@/lib/format";
import { useLive } from "@/lib/live";
import { playFailed, useMemoryOf } from "@/lib/power";
import { call, type Instance } from "@/lib/swoop";

/** An instance as it sits in the library. `preview` is the creator's live mock: no
 *  actions, no state. `fresh` plays the arrival animation. */
export function InstanceCard({
  inst,
  preview,
  fresh,
  className,
}: {
  inst: Instance;
  preview?: boolean;
  fresh?: boolean;
  className?: string;
}) {
  const mem = useMemoryOf(inst);
  const live = useLive(inst.name);
  const pct = percent(live.done, live.total);
  const play = useMutation({
    mutationFn: () => call("play", { name: inst.name, server: null }),
    onError: (e) => playFailed(e),
  });
  const stop = useMutation({ mutationFn: () => call("stop", { name: inst.name }) });

  const tags = [
    inst.pack,
    inst.server,
    ...(inst.features ?? []).map(
      (f) => ({ essentials: "Performance", shaders: "Shaders", hud: "HUD" })[f] ?? f,
    ),
  ].filter(Boolean) as string[];

  return (
    <article
      className={cn(
        "chunky group/card relative flex flex-col overflow-hidden",
        fresh && "animate-in fade-in zoom-in-90 slide-in-from-bottom-4 duration-500",
        className,
      )}
    >
      <div className="relative flex h-36 items-end overflow-hidden p-5">
        <InstanceCover inst={inst} className="absolute inset-0" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgb(0_0_0/0.55))]" />
        <div className="relative grid size-16 place-items-center rounded-md bg-sunken shadow-[0_4px_0_var(--color-edge)]">
          <InstanceIcon icon={inst.icon} className="size-10" />
        </div>
        {!preview && (
          <div className="absolute top-4 right-4">
            <StateLabel state={live.state} />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t p-5">
        <div className="min-w-0">
          {preview ? (
            <h2 className="truncate text-lg font-extrabold">{inst.name || "Untitled"}</h2>
          ) : (
            <Link
              to="/instances/$name"
              params={{ name: inst.name }}
              className="block truncate text-lg font-extrabold outline-none after:absolute after:inset-0 focus-visible:underline"
            >
              {inst.name}
            </Link>
          )}
          <p className="pixel-label mt-1">
            {inst.game_version} · {loaderLabel[inst.loader]} · {memory(mem)}
          </p>
        </div>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <li
                key={t}
                className="rounded-sm bg-sunken px-2 py-1 text-xs font-semibold text-muted-foreground"
              >
                {t}
              </li>
            ))}
          </ul>
        )}
        {!preview && live.state === "installing" && (
          <div className="flex flex-col gap-1.5" aria-live="polite">
            <div className="flex justify-between gap-2 text-xs">
              <span className="truncate font-semibold">{live.stage ?? "Preparing"}</span>
              {pct !== null && (
                <span className="font-mono text-muted-foreground tabular-nums">{pct}%</span>
              )}
            </div>
            <ProgressBar value={pct} />
          </div>
        )}
        {!preview && live.error && live.state === "stopped" && (
          <p role="alert" className="line-clamp-2 text-xs text-danger-text">
            {live.error}
          </p>
        )}
        {!preview && live.state !== "installing" && (
          <div className="relative z-10 mt-auto flex">
            {live.state === "running" ? (
              <Button variant="secondary" className="w-full" onClick={() => stop.mutate()}>
                <Square /> Stop
              </Button>
            ) : (
              <Button className="w-full" onClick={() => play.mutate()} disabled={play.isPending}>
                <Play /> Play
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
