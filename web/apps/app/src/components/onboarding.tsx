// The first start (docs/ux-plan.md §3), over the whole window: sign in, then Swoop downloads Java
// and the newest Minecraft with the Swoop modpack. Nothing to pick; it ends on Play.
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, RotateCw } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Backdrop } from "@/components/backdrop";
import { CancelInstall } from "@/components/cancel-install";
import { ImportDialog } from "@/components/import-dialog";
import { MicrosoftSignIn } from "@/components/microsoft-sign-in";
import { Logo } from "@/components/pixel";
import { ProgressBar } from "@/components/progress";
import { Resize } from "@/components/resize";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { explain } from "@/lib/errors";
import { endSetup, leaveSetup } from "@/lib/first-setup";
import { percent } from "@/lib/format";
import { useLive } from "@/lib/live";
import { useEntrance } from "@/lib/motion";
import { installSwoop, packQueries } from "@/lib/pack";
import { usePlayer } from "@/lib/player";
import { queries } from "@/lib/queries";
import { saveSelected } from "@/lib/selected";
import { wasCancelled } from "@/lib/swoop";
import { recommendedMemory } from "@/lib/versions";

const KEY = ["first-setup"];
const nameFor = (game: string) => `Minecraft ${game}`;

/** How the setup is going. */
function useProgressOfSetup(): { running: boolean; done: boolean; error: string | null } {
  const last = useMutationState({
    filters: { mutationKey: KEY },
    select: (m) => ({ status: m.state.status, error: m.state.error }),
  }).at(-1);
  const failed = last?.status === "error" && last.error && !wasCancelled(last.error);
  return {
    running: last?.status === "pending",
    done: last?.status === "success",
    error: failed && last.error ? last.error.message : null,
  };
}

function useStartSetup() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: async () => {
      const game = await client.ensureQueryData(packQueries.newest());
      try {
        const inst = await installSwoop({
          name: nameFor(game),
          game,
          memory_mb: recommendedMemory(game, false),
        });
        saveSelected(inst.name);
      } finally {
        // Also when it's cancelled or fails: what was made of it is gone again.
        await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      }
    },
  });
}

/** How long the last tick is seen before the app takes over. */
const DONE_MS = 800;

/** Decides whether there's anything to set up: not when there are instances already. */
export function FirstStart() {
  const instances = useQuery(queries.instances());
  // Instances from before this Swoop, or a list that can't be read: straight to the app.
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    if (needed || instances.isPending) return;
    if (instances.data?.length === 0) setNeeded(true);
    else endSetup({ remember: instances.isSuccess });
  }, [needed, instances.isPending, instances.isSuccess, instances.data]);
  return needed ? <Onboarding /> : null;
}

function Onboarding() {
  const entering = useEntrance();
  const accounts = useQuery(queries.accounts());
  const { player } = usePlayer();
  const newest = useQuery(packQueries.newest());
  const setup = useProgressOfSetup();
  const { done } = setup;
  const start = useStartSetup();
  const [importing, setImporting] = useState(false);
  const imported = (useQuery(queries.instances()).data?.length ?? 0) > 0;

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(leaveSetup, DONE_MS);
    return () => clearTimeout(t);
  }, [done]);
  const closeImport = (open: boolean) => {
    setImporting(open);
    if (!open && imported) leaveSetup();
  };

  if (accounts.isPending) return null;
  const signedIn = Boolean(accounts.data?.accounts.length);
  const minecraft = newest.data ? `Minecraft ${newest.data}` : "the newest Minecraft";
  const atSetup = signedIn || setup.running || setup.error !== null || done;

  return (
    <main className="relative flex-1 overflow-y-auto [view-transition-name:setup]">
      <div aria-hidden="true" className="fixed inset-0">
        <Backdrop />
        <div className="absolute inset-0 bg-background/35" />
      </div>
      <div className="relative mx-auto flex w-full max-w-xl flex-col gap-6 px-6 pt-[max(3rem,11vh)] pb-10">
        <header className={cn(entering && ENTER)}>
          {/* The splash's bird lands here, and leaves for the rail at the end. */}
          <div data-splash-target className="mb-5 w-fit">
            <Logo className="size-14 text-foreground" />
          </div>
          <h1 className="display text-4xl leading-none">Welcome to Swoop</h1>
          <p className="mt-3 text-muted-foreground">
            Sign in, then Swoop downloads Java and {minecraft} for you.
          </p>
        </header>
        <ol data-enter={entering || undefined} className="flex flex-col gap-4">
          <Step
            n={1}
            title="Your Minecraft account"
            at={signedIn ? "done" : atSetup ? "later" : "now"}
            enter={2}
          >
            {signedIn ? (
              <Line>
                {player?.kind === "microsoft"
                  ? `Signed in as ${player.name}.`
                  : `Playing offline as ${player?.name}.`}
              </Line>
            ) : atSetup ? (
              <Line>Not signed in. You can sign in when you want to play.</Line>
            ) : (
              <>
                <Line>Use the Microsoft account you bought Minecraft with.</Line>
                <MicrosoftSignIn main onSignedIn={() => start.mutate()} />
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-3 w-fit"
                  onClick={() => start.mutate()}
                >
                  Continue without signing in
                </Button>
              </>
            )}
          </Step>
          <Step
            n={2}
            title="Java and Minecraft"
            at={done ? "done" : atSetup ? "now" : "later"}
            view={done ? "done" : setup.running ? "running" : "idle"}
            enter={3}
          >
            {done ? (
              <Line>{minecraft} is ready to play.</Line>
            ) : setup.running ? (
              <Progress name={newest.data ? nameFor(newest.data) : ""} />
            ) : (
              <>
                <Line>Comes with the Swoop modpack, so it runs faster.</Line>
                {setup.error && <Problem message={setup.error} />}
                {atSetup && (
                  <Button className="w-fit" onClick={() => start.mutate()}>
                    {setup.error ? (
                      <>
                        <RotateCw /> Try again
                      </>
                    ) : (
                      <>
                        <Download /> Download
                      </>
                    )}
                  </Button>
                )}
              </>
            )}
          </Step>
        </ol>
        {!setup.running && !done && (
          <p
            style={{ "--i": 4 } as CSSProperties}
            className={cn("text-sm text-muted-foreground", entering && ENTER)}
          >
            Already have Minecraft in another launcher?{" "}
            <button type="button" onClick={() => setImporting(true)} className={LINK}>
              Import it
            </button>{" "}
            or{" "}
            <button type="button" onClick={leaveSetup} className={LINK}>
              skip setup
            </button>
            .
          </p>
        )}
        <ImportDialog open={importing} onOpenChange={closeImport} />
      </div>
    </main>
  );
}

/** The screen's one entrance (styles.css `rise`): the heading, then the steps, then the links. */
const ENTER = "enter-rise";

const LINK =
  "rounded-sm font-bold text-brand underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/45";

function Step({
  n,
  title,
  at,
  view = at,
  enter,
  children,
}: {
  n: number;
  title: string;
  at: "now" | "done" | "later";
  /** Which of its views it shows: another one fades in, while the card grows or shrinks to it. */
  view?: string;
  /** Its place in the entrance. */
  enter: number;
  children: ReactNode;
}) {
  // The first view arrives with the card.
  const first = useRef(view);
  const changed = useRef(false);
  if (view !== first.current) changed.current = true;
  return (
    <li
      style={{ "--i": enter } as CSSProperties}
      aria-current={at === "now" ? "step" : undefined}
      className="chunky flex gap-4 p-5"
    >
      <span
        aria-hidden="true"
        className={cn(
          "display grid size-9 shrink-0 place-items-center rounded-md text-lg transition-colors duration-300 ease-[var(--ease-out)]",
          at === "now"
            ? // After the step before it has ticked off.
              "bg-primary text-primary-foreground delay-120"
            : "bg-sunken text-muted-foreground",
          at === "done" && "text-brand",
        )}
      >
        {at === "done" ? (
          <Check className={cn("size-5", changed.current && "tick-pop")} strokeWidth={3} />
        ) : (
          n
        )}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="display pt-1.5 pb-3 text-xl">
          {title}
          {at === "done" && <span className="sr-only"> (done)</span>}
        </h2>
        <Resize>
          <div
            key={view}
            className={cn(
              "flex flex-col gap-3",
              changed.current && "animate-in fade-in duration-300",
            )}
          >
            {children}
          </div>
        </Resize>
      </div>
    </li>
  );
}

function Line({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function Problem({ message }: { message: string }) {
  const { text } = explain(message);
  return (
    <div role="alert" className="rounded-lg bg-danger-wash p-4 text-sm">
      <p className="font-bold text-danger-text">Setup didn't finish</p>
      <p className="mt-1">{text}</p>
      {text !== message && (
        <p className="mt-1 text-xs break-words text-muted-foreground selectable">{message}</p>
      )}
    </div>
  );
}

function Progress({ name }: { name: string }) {
  const live = useLive(name);
  const pct = percent(live.done, live.total);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p aria-live="polite" className="min-w-0 truncate font-semibold">
          <span key={live.stage} className="animate-in fade-in duration-200">
            {live.stage ?? "Getting ready"}
          </span>
        </p>
        {pct !== null && (
          <span className="font-mono text-muted-foreground tabular-nums">{pct}%</span>
        )}
      </div>
      <ProgressBar value={pct} label={name ? `Setting up ${name}` : "Setting up"} />
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Line>This can take a few minutes.</Line>
        <CancelInstall name={name} />
      </div>
    </div>
  );
}
