import { Menu } from "@base-ui/react/menu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  Blocks,
  Check,
  ChevronDown,
  FileCog,
  FolderOpen,
  Gamepad2,
  Globe,
  Images,
  LayoutList,
  PenLine,
  ScrollText,
  Server,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useStop } from "@/components/cancel-install";
import { Card } from "@/components/card";
import { CarrySettings } from "@/components/carry-parts";
import { Console } from "@/components/console";
import { ContentTab } from "@/components/content-tab";
import { InstanceCover } from "@/components/cover";
import { DefaultLine } from "@/components/default-line";
import { DeleteDialog, InstanceMoreButton, useInstanceMenu } from "@/components/instance-actions";
import { EditInstanceDialog } from "@/components/instance-advanced";
import { LogsTab, ScreenshotsTab, WorldsTab } from "@/components/instance-files";
import { InstanceOverview } from "@/components/instance-overview";
import { MEMORY_STEPS, MemorySlider } from "@/components/memory-slider";
import { PlayButton } from "@/components/play-button";
import { PlayProblem } from "@/components/play-problem";
import { Playing } from "@/components/playing";
import { Segmented } from "@/components/segmented";
import { ServersTab } from "@/components/servers-tab";
import { StateLabel } from "@/components/state";
import { Button } from "@/components/ui/button";
import { ContextMenu, usePageShortcuts } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { VersionTab } from "@/components/version-tab";
import { cn } from "@/lib/cn";
import { loaderLabel, memory, percent } from "@/lib/format";
import { useLive } from "@/lib/live";
import { coverTransitionName } from "@/lib/motion";
import { signInLink, usePlayer } from "@/lib/player";
import { effectiveMemory, playFailed, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type Instance } from "@/lib/swoop";
import { loaderVersionLabel, recommendedMemory } from "@/lib/versions";
import { NotFound } from "@/routes/not-found";
import type { InstanceTab } from "@/routes/search";

export function InstanceScreen() {
  const { name } = useParams({ from: "/instances/$name" });
  const instances = useQuery(queries.instances());
  const inst = instances.data?.find((i) => i.name === name);
  const { cancelled } = useLive(name);
  if (instances.isPending) return null;
  // Its install was cancelled, which moved it to the Trash.
  if (!inst && cancelled) return <Navigate to="/instances" replace />;
  if (!inst) return <NotFound />;
  return <InstanceView key={inst.name} inst={inst} />;
}

function InstanceView({ inst }: { inst: Instance }) {
  const live = useLive(inst.name);
  const prefs = useQuery(powerQueries.prefs());
  const search = useSearch({ from: "/instances/$name" });
  const [picked, setPicked] = useState<InstanceTab | null>(search.tab ?? null);
  // Sent here again for a tab (the console when the game starts): show it.
  useEffect(() => {
    if (search.tab) setPicked(search.tab);
  }, [search.tab]);
  // The Playing tab is there while the game runs, and after it closes until you leave it.
  const running = live.state === "running";
  const playing = running || (picked === "playing" && live.endedAt !== null);
  // Opened while the game runs: that's what you came to see, and it stays when the game ends.
  useEffect(() => {
    if (running) setPicked((t) => t ?? "playing");
  }, [running]);
  const tab = picked === "playing" && !playing ? "overview" : (picked ?? "overview");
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
  const stop = useStop(inst.name);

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

      {/* While playing, the console gets the width; the settings are for next time. */}
      <div className={cn("grid gap-6 px-8 pb-10", tab !== "playing" && "xl:grid-cols-[1fr_22rem]")}>
        <div className="flex min-w-0 flex-col gap-6">
          <PlayProblem
            instance={inst.name}
            className="rounded-xl p-5 shadow-[0_6px_0_var(--color-edge)]"
          />
          <div className="flex flex-wrap gap-2.5">
            <Segmented
              label="Instance view"
              className="contents"
              value={tab}
              onChange={setTab}
              options={[
                ...(playing
                  ? [{ value: "playing" as const, label: "Playing", icon: <Gamepad2 /> }]
                  : []),
                { value: "overview", label: "Overview", icon: <LayoutList /> },
                { value: "content", label: "Mods & packs", icon: <Blocks /> },
                { value: "worlds", label: "Worlds", icon: <Globe /> },
                { value: "servers", label: "Servers", icon: <Server /> },
                { value: "screenshots", label: "Screenshots", icon: <Images /> },
              ]}
            />
            <MoreTabs value={tab} onChange={setTab} />
          </div>
          {tab === "playing" ? (
            <Playing inst={inst} live={live} />
          ) : tab === "overview" ? (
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
        <div className={cn("flex flex-col gap-6", tab === "playing" && "hidden")}>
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

const MORE_TABS = [
  { value: "console", label: "Console", icon: <SquareTerminal /> },
  { value: "logs", label: "Logs", icon: <ScrollText /> },
  { value: "version", label: "Version", icon: <FileCog /> },
] as const;

/** The views fewer people need, in one menu at the end of the tabs. It takes the name of the
 *  one that's open. */
function MoreTabs({
  value,
  onChange,
}: {
  value: InstanceTab;
  onChange: (tab: InstanceTab) => void;
}) {
  const on = MORE_TABS.find((t) => t.value === value);
  return (
    <Menu.Root>
      <Menu.Trigger
        className={cn(
          "press inline-flex h-12 items-center gap-2 rounded-md px-5 text-sm font-extrabold tracking-wide uppercase transition-[background-color,color,translate,box-shadow] duration-100 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none [&_svg]:size-4.5",
          on
            ? "bg-primary text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)]"
            : "bg-sunken text-foreground shadow-[0_4px_0_var(--color-edge)] hover:bg-[color-mix(in_oklab,var(--color-sunken),var(--color-foreground)_6%)]",
        )}
      >
        {on?.icon}
        {on?.label ?? "More"}
        <ChevronDown />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} className="z-50 outline-none">
          <Menu.Popup className="min-w-44 origin-[var(--transform-origin)] rounded-lg bg-raised p-2 shadow-[0_6px_0_var(--color-edge),0_20px_50px_rgb(0_0_0/0.5)] outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <Menu.RadioGroup value={value} onValueChange={(v: InstanceTab) => onChange(v)}>
              {MORE_TABS.map((t) => (
                <Menu.RadioItem
                  key={t.value}
                  value={t.value}
                  closeOnClick
                  className="flex cursor-default items-center gap-3 rounded-md px-2.5 py-2 font-bold outline-none select-none data-highlighted:bg-muted [&_svg]:size-4.5"
                >
                  {t.icon}
                  <span className="flex-1">{t.label}</span>
                  <Menu.RadioItemIndicator>
                    <Check className="text-brand" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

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
          setting="default-memory"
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
