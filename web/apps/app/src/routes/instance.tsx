import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  Blocks,
  ChevronDown,
  FileCog,
  FolderOpen,
  Globe,
  Images,
  LayoutList,
  PenLine,
  RotateCcw,
  ScrollText,
  Server,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/card";
import { CarrySettings } from "@/components/carry-parts";
import { Console } from "@/components/console";
import { ContentTab } from "@/components/content-tab";
import { InstanceCover } from "@/components/cover";
import { DeleteDialog, InstanceMoreButton, useInstanceMenu } from "@/components/instance-actions";
import { EditInstanceDialog } from "@/components/instance-advanced";
import { LogsTab, ScreenshotsTab, WorldsTab } from "@/components/instance-files";
import { InstanceOverview } from "@/components/instance-overview";
import { PlayButton } from "@/components/play-button";
import { PlayProblem } from "@/components/play-problem";
import { Segmented } from "@/components/segmented";
import { ServersTab } from "@/components/servers-tab";
import { StateLabel } from "@/components/state";
import { Button } from "@/components/ui/button";
import { ContextMenu, usePageShortcuts } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { VersionTab } from "@/components/version-tab";
import { useAdvanced } from "@/lib/advanced";
import { cn } from "@/lib/cn";
import { loaderLabel, memory, percent } from "@/lib/format";
import { checkJvmArgs, formatJvmArgs, parseJvmArgs } from "@/lib/jvm-args";
import { useLive } from "@/lib/live";
import { coverTransitionName } from "@/lib/motion";
import { signInLink, usePlayer } from "@/lib/player";
import { effectiveJvmArgs, effectiveMemory, playFailed, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type Instance } from "@/lib/swoop";
import { loaderVersionLabel, recommendedMemory } from "@/lib/versions";
import { NotFound } from "@/routes/not-found";

export type InstanceTab =
  | "overview"
  | "console"
  | "content"
  | "worlds"
  | "servers"
  | "screenshots"
  | "logs"
  | "version";
export const INSTANCE_TABS: InstanceTab[] = [
  "overview",
  "console",
  "content",
  "worlds",
  "servers",
  "screenshots",
  "logs",
  "version",
];
export interface InstanceSearch {
  tab?: InstanceTab;
}

export function InstanceScreen() {
  const { name } = useParams({ from: "/instances/$name" });
  const instances = useQuery(queries.instances());
  const inst = instances.data?.find((i) => i.name === name);
  if (instances.isPending) return null;
  if (!inst) return <NotFound />;
  return <InstanceView key={inst.name} inst={inst} />;
}

function InstanceView({ inst }: { inst: Instance }) {
  const live = useLive(inst.name);
  const advanced = useAdvanced();
  const prefs = useQuery(powerQueries.prefs());
  const search = useSearch({ from: "/instances/$name" });
  const [picked, setPicked] = useState<InstanceTab | null>(search.tab ?? null);
  // Sent here again for a tab (the console when the game starts): show it.
  useEffect(() => {
    if (search.tab) setPicked(search.tab);
  }, [search.tab]);
  // Console, Logs and Version are power tools: shown with "Show advanced options". The Console is also
  // there for an instance set to show it when it starts.
  const withConsole = advanced || Boolean(inst.launch?.show_console);
  const wanted = picked ?? "overview";
  const tab =
    (wanted === "console" && !withConsole) ||
    (!advanced && (wanted === "logs" || wanted === "version"))
      ? "overview"
      : wanted;
  const navigate = useNavigate();
  const setTab = (t: InstanceTab) => {
    setPicked(t);
    // Drop ?tab so coming back starts on Overview again.
    if (search.tab) void navigate({ to: ".", search: {}, replace: true });
  };
  const { needsSignIn } = usePlayer();
  const busy = live.state !== "stopped";
  const pct = percent(live.done, live.total);
  // One menu for the header's right-click, its "…" button and the page's shortcuts.
  const menu = useInstanceMenu(inst, {
    onPage: true,
    onRenamed: (name) => void navigate({ to: "/instances/$name", params: { name } }),
  });
  usePageShortcuts(menu.entries);

  const play = useMutation({
    mutationFn: (address: string | null) => call("play", { name: inst.name, server: address }),
    onError: (e) => playFailed(e, inst.name),
  });
  const stop = useMutation({
    mutationFn: () => call("stop", { name: inst.name }),
    onError: (e) => toast.error("Couldn't stop the game", e.message),
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ContextMenu
        entries={menu.entries}
        label={inst.name}
        render={
          <header
            data-tauri-drag-region="deep"
            className="flex flex-wrap items-center gap-5 px-8 pt-12 pb-6"
          />
        }
      >
        <Link
          to="/instances"
          aria-label="Library"
          className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-raised hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </Link>
        {/* The same cover as the library card: it morphs here when the card is opened. */}
        <div
          style={{ viewTransitionName: coverTransitionName(inst.name) }}
          className="size-20 shrink-0 overflow-hidden rounded-xl shadow-[0_5px_0_var(--color-edge)]"
        >
          <InstanceCover inst={inst} className="size-full" bare />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="display truncate text-4xl leading-none">{inst.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3">
            <StateLabel state={live.state} />
            <span className="pixel-label">
              {inst.game_version} · {loaderLabel[inst.loader]}
              {inst.loader_version ? ` ${loaderVersionLabel(inst)}` : ""} ·{" "}
              {memory(effectiveMemory(inst, prefs.data))}
            </span>
          </p>
          {/* Its own line, kept even when empty, so nothing below moves when an install starts. */}
          <p
            aria-live="polite"
            className={cn(
              "mt-1.5 flex h-5 items-center gap-3 text-sm transition-opacity duration-200",
              live.state === "installing" ? "opacity-100" : "opacity-0",
            )}
          >
            <span className="truncate font-semibold">{live.stage ?? "Preparing"}</span>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {live.done !== null && live.total ? `${live.done} / ${live.total}` : ""}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <InstanceMoreButton inst={inst} entries={menu.entries} />
          <PlayButton
            state={live.state}
            pct={pct}
            starting={play.isPending}
            {...(needsSignIn
              ? { playLabel: "Sign in to play", onPlay: () => void navigate(signInLink) }
              : { onPlay: () => play.mutate(null) })}
            onStop={() => stop.mutate()}
          />
        </div>
      </ContextMenu>
      {menu.dialogs}

      <div className="grid gap-6 px-8 pb-10 xl:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <PlayProblem
            instance={inst.name}
            className="rounded-xl p-5 shadow-[0_6px_0_var(--color-edge)]"
          />
          <Segmented
            label="Instance view"
            value={tab}
            onChange={setTab}
            options={[
              { value: "overview", label: "Overview", icon: <LayoutList /> },
              { value: "content", label: "Mods & packs", icon: <Blocks /> },
              { value: "worlds", label: "Worlds", icon: <Globe /> },
              { value: "servers", label: "Servers", icon: <Server /> },
              { value: "screenshots", label: "Screenshots", icon: <Images /> },
              ...(withConsole
                ? [{ value: "console" as const, label: "Console", icon: <SquareTerminal /> }]
                : []),
              ...(advanced
                ? [
                    { value: "logs" as const, label: "Logs", icon: <ScrollText /> },
                    { value: "version" as const, label: "Version", icon: <FileCog /> },
                  ]
                : []),
            ]}
          />
          {tab === "overview" ? (
            <InstanceOverview inst={inst} running={busy} onJoin={(a) => a && play.mutate(a)} />
          ) : tab === "worlds" ? (
            <WorldsTab inst={inst} running={busy} />
          ) : tab === "servers" ? (
            <ServersTab inst={inst} running={busy} />
          ) : tab === "screenshots" ? (
            <ScreenshotsTab inst={inst} />
          ) : tab === "logs" ? (
            <LogsTab inst={inst} />
          ) : tab === "version" ? (
            <VersionTab inst={inst} running={busy} />
          ) : tab === "console" ? (
            <Card
              title="Console"
              subtitle="What the game prints while it runs."
              bodyClassName="p-4"
            >
              <Console
                instance={inst.name}
                lines={live.log}
                received={live.received}
                className="h-[34rem]"
              />
            </Card>
          ) : (
            <ContentTab inst={inst} running={busy} />
          )}
        </div>
        <div className="flex flex-col gap-6">
          <SettingsCard
            inst={inst}
            running={busy}
            onRenamed={(name) => void navigate({ to: "/instances/$name", params: { name } })}
          />
        </div>
      </div>
    </div>
  );
}

const MEMORY_STEPS = [1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384];

function SettingsCard({
  inst,
  running,
  onRenamed,
}: {
  inst: Instance;
  running: boolean;
  onRenamed: (name: string) => void;
}) {
  const client = useQueryClient();
  const prefs = useQuery(powerQueries.prefs());
  // Settings → Defaults: the memory instances that use the default start with.
  const defaultMb = prefs.data?.default_memory_mb ?? null;
  const usesDefault = Boolean(inst.launch?.default_memory) && defaultMb !== null;
  const current = effectiveMemory(inst, prefs.data);
  const [step, setStep] = useState(() => Math.max(0, MEMORY_STEPS.indexOf(current)));
  useEffect(() => {
    setStep(Math.max(0, MEMORY_STEPS.indexOf(current)));
  }, [current]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const mb = MEMORY_STEPS[step] ?? 2048;
  const refresh = () => client.invalidateQueries({ queryKey: queries.instances().queryKey });

  // Moving the slider makes the memory this instance's own; "Use the default" goes back.
  const save = useMutation({
    mutationFn: (useDefault: boolean) =>
      call("update_instance", {
        instance: {
          ...inst,
          memory_mb: useDefault ? inst.memory_mb : mb,
          launch: { ...inst.launch, default_memory: useDefault },
        },
      }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error("Couldn't save", e.message),
  });
  // What Swoop suggests on this computer (swoop-core jvm.rs); the old rule of thumb until
  // it answers, or in the browser preview.
  const advice = useQuery({
    queryKey: ["memory-advice", inst.game_version, Boolean(inst.pack)],
    queryFn: () =>
      call("memory_advice", {
        gameVersion: inst.game_version,
        modpackMods: inst.pack ? 150 : null,
      }),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const fallback = recommendedMemory(inst.game_version, Boolean(inst.pack));
  const recommended = nearestStep(advice.data?.recommended ?? fallback);
  return (
    <Card
      title="Settings"
      bodyClassName="flex flex-col gap-5 p-5"
      actions={
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
          <PenLine /> Edit
        </Button>
      }
    >
      <EditInstanceDialog
        inst={inst}
        open={editing}
        onClose={() => setEditing(false)}
        onRenamed={onRenamed}
      />
      <MemorySlider
        steps={MEMORY_STEPS}
        step={step}
        onStep={setStep}
        recommended={recommended}
        reason={advice.data ? memoryReason(inst, advice.data.system) : undefined}
        maxSafe={advice.data?.max_safe}
      />
      {defaultMb !== null && (
        <DefaultLine
          usesDefault={usesDefault && mb === current}
          detail={`The default is ${memory(defaultMb)}.`}
          onReset={() => save.mutate(true)}
          disabled={save.isPending}
        />
      )}
      {mb !== current && (
        <Button onClick={() => save.mutate(false)} disabled={save.isPending}>
          Save memory{running ? " (next launch)" : ""}
        </Button>
      )}
      <JvmArgs inst={inst} running={running} onSaved={refresh} />
      <CarrySettings inst={inst} />
      <div className="flex flex-wrap gap-2 border-t pt-5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            call("open_instance_folder", { name: inst.name }).catch((e: Error) =>
              toast.error("Couldn't open the folder", e.message),
            )
          }
        >
          <FolderOpen /> Open folder
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setConfirmDelete(true)}
          disabled={running}
        >
          <Trash2 /> Delete…
        </Button>
      </div>
      <DeleteDialog open={confirmDelete} inst={inst} onClose={() => setConfirmDelete(false)} />
    </Card>
  );
}

/** The slider step closest to a suggestion in MB. */
function nearestStep(mb: number): number {
  return MEMORY_STEPS.reduce((best, s) => (Math.abs(s - mb) < Math.abs(best - mb) ? s : best));
}

/** Why Swoop suggests what it does, in a few words. */
function memoryReason(inst: Instance, systemMb: number): string {
  const kind = inst.pack ? "a modpack" : `Minecraft ${inst.game_version}`;
  return systemMb > 0
    ? `For ${kind} on a computer with ${Math.round(systemMb / 1024)} GB.`
    : `For ${kind}.`;
}

/** Advanced: extra JVM arguments, added after Swoop's own when the game starts. */
function JvmArgs({
  inst,
  running,
  onSaved,
}: {
  inst: Instance;
  running: boolean;
  onSaved: () => Promise<void>;
}) {
  const prefs = useQuery(powerQueries.prefs());
  const defaults = prefs.data?.default_jvm_args ?? [];
  const usesDefault = Boolean(inst.launch?.default_jvm_args);
  const saved = effectiveJvmArgs(inst, prefs.data);
  const [open, setOpen] = useState(saved.length > 0);
  const [text, setText] = useState(() => formatJvmArgs(saved));
  // What's saved, compared by value: switching to or from the default refills the box.
  const savedKey = saved.join("\u0000");
  useEffect(() => {
    setText(formatJvmArgs(savedKey ? savedKey.split("\u0000") : []));
  }, [savedKey]);
  const args = parseJvmArgs(text);
  const check = checkJvmArgs(args);
  const changed = args.join("\u0000") !== savedKey;
  // Editing makes the arguments this instance's own; "Use the default" goes back.
  const save = useMutation({
    mutationFn: (useDefault: boolean) =>
      call("update_instance", {
        instance: {
          ...inst,
          jvm_args: useDefault ? (inst.jvm_args ?? []) : args,
          launch: { ...inst.launch, default_jvm_args: useDefault },
        },
      }),
    onSuccess: () => onSaved(),
    onError: (e) => toast.error("Couldn't save", e.message),
  });

  return (
    <div className="flex flex-col gap-3 border-t pt-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="-mx-1 flex items-center justify-between rounded-sm px-1 text-left font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        Advanced
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-200 ease-[var(--ease-out)]",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-2">
          <label htmlFor="jvm-args" className="text-sm font-semibold">
            Java arguments
          </label>
          <textarea
            id="jvm-args"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            spellCheck={false}
            placeholder="-Xss2M -Dsome.option=true"
            className="resize-y rounded-md bg-sunken px-3 py-2 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
          />
          <p className="text-xs text-muted-foreground">
            Added after Swoop's own. Most people never need these.
          </p>
          {(defaults.length > 0 || usesDefault) && (
            <DefaultLine
              usesDefault={usesDefault && !changed}
              detail={defaults.length ? undefined : "The default is none."}
              onReset={() => save.mutate(true)}
              disabled={save.isPending}
            />
          )}
          {[...check.errors, ...check.warnings].map((m, i) => (
            <p
              key={m}
              className={cn(
                "text-xs",
                i < check.errors.length ? "text-danger-text" : "text-warn-text",
              )}
            >
              {m}
            </p>
          ))}
          {changed && (
            <Button
              onClick={() => save.mutate(false)}
              disabled={check.errors.length > 0 || save.isPending}
            >
              Save arguments{running ? " (next launch)" : ""}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Whether a setting follows Settings → Defaults, with a way back to it. */
function DefaultLine({
  usesDefault,
  detail,
  onReset,
  disabled,
}: {
  usesDefault: boolean;
  detail?: string;
  onReset: () => void;
  disabled: boolean;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="font-semibold text-foreground">
        {usesDefault ? "Using the default" : "Custom for this instance"}
      </span>
      {!usesDefault && detail && <span>{detail}</span>}
      {usesDefault ? (
        <Link to="/settings" className="font-semibold text-brand hover:underline">
          Change the default
        </Link>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={onReset}
          className="inline-flex items-center gap-1 font-semibold text-brand hover:underline disabled:opacity-50"
        >
          <RotateCcw className="size-3" /> Use the default
        </button>
      )}
    </p>
  );
}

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
