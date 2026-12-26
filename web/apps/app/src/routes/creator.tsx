// "New instance": a full screen, not a popup. Start (where it comes from: Swoop, Modrinth,
// Vanilla, Import, or Custom with a mod loader; docs/instances.md), then a step for that
// source (a version, a modpack, a file), then one summary with "Create and play", with a live
// preview of the library card beside it. Steps live in the address (?step=), so Back and Forward
// move between them; the choices live in this screen's state, so going back keeps them.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Backdrop } from "@/components/backdrop";
import type { Choices, Kind } from "@/components/creator/choices";
import { ImportStep } from "@/components/creator/import-step";
import { ModpackStep } from "@/components/creator/modpack-step";
import { EXTRAS, SummaryStep } from "@/components/creator/summary-step";
import { VersionStep } from "@/components/creator/version-step";
import { packIcon } from "@/components/icon-picker";
import { InstanceCard } from "@/components/instance-card";
import { MEMORY_STEPS } from "@/components/memory-slider";
import { type PackProvider, SourceChooser } from "@/components/start-chooser";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { clearPackHandoff, readPackHandoff } from "@/lib/discover";
import { ExplainedError } from "@/lib/errors";
import { loaderLabel } from "@/lib/format";
import { withInstall } from "@/lib/live";
import { loaderOf } from "@/lib/modpacks";
import { useEntrance } from "@/lib/motion";
import { installSwoop, packQueries, setSwoopCore, swoopMissingNote } from "@/lib/pack";
import { usePlayer } from "@/lib/player";
import { playFailed, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { saveSelected } from "@/lib/selected";
import { call, type Instance, type LoaderId, wasCancelled } from "@/lib/swoop";
import { groupEras, loaderFor, loaderWhy, recommendedMemory } from "@/lib/versions";

export type CreatorStep = "start" | "version" | "modpack" | "import" | "customize";
export interface CreatorSearch {
  step?: CreatorStep;
  /** The modpack site the modpack step browses. */
  provider?: PackProvider;
  /** A .mrpack dropped on the window. */
  file?: string;
  /** Discover's "Create instance": the pack it picked waits in lib/discover.ts. */
  from?: "discover";
}

export function Creator() {
  const search = useSearch({ from: "/instances/new" });
  const navigate = useNavigate();
  // A step from the URL that isn't one we know (old links, hand-typed URLs) starts over.
  const step: CreatorStep = search.step && search.step in TITLES ? search.step : "start";
  // The first screenful's cards rise in once; later steps arrive by sliding instead.
  const entering = useEntrance();
  const versions = useQuery(queries.versions());
  const prefs = useQuery(powerQueries.prefs());
  const latest = versions.data?.find((v) => v.kind === "release")?.id;

  // A modpack picked in Discover arrives chosen, on the summary.
  const [handoff] = useState(() => (search.from === "discover" ? readPackHandoff() : null));
  useEffect(() => clearPackHandoff(), []);
  const [c, setC] = useState<Choices>({
    kind:
      search.step === "modpack" || handoff
        ? "modrinth"
        : search.step === "import"
          ? "import"
          : "swoop",
    version: "1.8.9",
    vanilla: false,
    loaderPick: null,
    loaderVersion: null,
    pack: handoff
      ? {
          source: handoff.source,
          title: handoff.title,
          version: handoff.version,
          game: handoff.game,
          loader: loaderOf(handoff.loader),
          iconUrl: handoff.iconUrl,
        }
      : null,
    name: "",
    named: false,
    icon: null,
    features: ["essentials", "hud"],
    memoryStep: null,
    core: true,
  });
  const set = (patch: Partial<Choices>) => setC((prev) => ({ ...prev, ...patch }));
  const setLoader = useCallback(
    (loaderPick: LoaderId | null, loaderVersion: string | null) =>
      setC((prev) => ({ ...prev, loaderPick, loaderVersion, vanilla: false })),
    [],
  );
  const go = (to: CreatorStep) =>
    void navigate({ to: "/instances/new", search: { ...search, step: to } });

  // A file dropped on the window lands here.
  useEffect(() => {
    if (search.file) setC((prev) => ({ ...prev, kind: "import" }));
  }, [search.file]);

  // "Pick any version" (first run) lands here without a source: that's Swoop's.
  const pickedVersion = useRef(false);
  useEffect(() => {
    if (latest && step === "version" && !c.pack && c.version === "1.8.9" && !pickedVersion.current)
      setC((prev) => ({ ...prev, version: latest }));
  }, [latest, step, c.pack, c.version]);

  const game = c.pack?.game ?? c.version;
  // A modpack brings its own loader; the installer reads it from the pack.
  const loader: LoaderId = c.vanilla
    ? "vanilla"
    : c.pack
      ? (c.pack.loader ?? loaderFor(game))
      : (c.loaderPick ?? loaderFor(game));
  // What suits this version on this computer; the usual amount until it answers.
  const advice = useQuery({
    queryKey: ["memory-advice", game, Boolean(c.pack)],
    queryFn: () => call("memory_advice", { gameVersion: game, modpackMods: c.pack ? 150 : null }),
    enabled: Boolean(game),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const recommended = advice.data?.recommended ?? recommendedMemory(game, Boolean(c.pack));
  // Settings → Defaults: a default memory, when set, is where the slider starts (and an
  // instance that keeps it follows the default later).
  const defaultMb = prefs.data?.default_memory_mb ?? null;
  const startMb = defaultMb !== null && MEMORY_STEPS.includes(defaultMb) ? defaultMb : recommended;
  const memoryStep = c.memoryStep ?? Math.max(0, MEMORY_STEPS.indexOf(startMb));
  const suggested = c.pack ? c.pack.title : game === "1.8.9" ? "PvP 1.8.9" : `Minecraft ${game}`;
  const name = c.named ? c.name : suggested;

  // Whether Swoop exists for this version and loader, from the jars the launcher ships.
  const avail = useQuery({
    ...packQueries.availability(game, loader),
    enabled: Boolean(game) && loader !== "vanilla",
  });
  const missing = swoopMissingNote({ game_version: game, loader }, avail.data);

  const preview: Instance = {
    name,
    game_version: game,
    loader,
    memory_mb: MEMORY_STEPS[memoryStep] ?? recommended,
    created: 0,
    icon: c.icon ?? c.pack?.iconUrl ?? null,
    // Only extras this version can use: none on vanilla, no shaders before 1.14, and the
    // HUD only where Swoop's own mod exists for this version and loader.
    // Swoop instances get the Swoop modpack; Modrinth packs come as their author made them;
    // only Custom picks extras.
    features:
      loader === "vanilla" || c.kind === "modrinth" || c.kind === "import"
        ? []
        : (c.kind === "custom" ? c.features : ["essentials", "hud"]).filter(
            (f) =>
              !EXTRAS.find((x) => x.id === f)?.unavailable?.(loader === "legacy-fabric") &&
              (f !== "hud" || Boolean(avail.data?.full)),
          ),
    pack: c.pack ? `${c.pack.title} ${c.pack.version}` : null,
  };

  // The art follows the chosen version's era.
  const eras = useMemo(
    () => groupEras((versions.data ?? []).filter((v) => v.kind === "release")),
    [versions.data],
  );
  const eraIndex = Math.max(
    0,
    eras.findIndex((e) => e.versions.some((v) => v.id === game)),
  );

  const client = useQueryClient();
  const { needsSignIn } = usePlayer();
  const create = useMutation({
    mutationFn: async () => {
      // The Swoop modpack is installed by the time this returns; the others go on installing.
      if (c.kind === "swoop") {
        const inst = await installSwoop({
          name: name.trim(),
          game,
          loader: c.loaderPick,
          icon: c.icon,
          memory_mb: preview.memory_mb,
        });
        return { inst, over: null };
      }
      const icon = c.icon ?? (c.pack?.iconUrl ? await packIcon(c.pack.iconUrl) : null);
      const { made: inst, over } = await withInstall(name.trim(), () =>
        call("create_instance", {
          spec: {
            name: name.trim(),
            game_version: game,
            vanilla: c.vanilla,
            loader: c.vanilla || c.pack ? null : c.loaderPick,
            loader_version: c.vanilla || c.pack ? null : c.loaderVersion,
            icon,
            memory_mb: preview.memory_mb,
            features: preview.features ?? [],
            pack: c.pack?.source ?? null,
            server: null,
          },
        }),
      );
      // A modpack with Swoop Core switched off on the summary.
      if (c.kind === "modrinth" && !c.core) return { inst: await setSwoopCore(inst, false), over };
      return { inst, over };
    },
    onSuccess: async ({ inst, over }) => {
      saveSelected(inst.name);
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      void navigate({ to: "/" });
      // A CurseForge zip may leave files to download by hand first (the instance shows them).
      // While nobody can play yet, Play there leads to signing in.
      if (c.pack?.source.kind === "curseforge" || needsSignIn) return;
      // The panel on Play shows the progress. The instance can't start until its install is
      // over, and doesn't when that failed (the panel says so) or was cancelled.
      const ended = await over;
      if (ended?.error || ended?.cancelled) return;
      call("play", { name: inst.name, server: null }).catch((e: Error) => playFailed(e, inst.name));
    },
    onError: (e) =>
      !wasCancelled(e) &&
      toast.error("Couldn't make the instance", <ExplainedError message={e.message} />),
  });

  const stepAfterKind: Record<Kind, CreatorStep> = {
    swoop: "version",
    vanilla: "version",
    custom: "version",
    modrinth: "modpack",
    import: "import",
  };
  const back: Record<CreatorStep, CreatorStep | null> = {
    start: null,
    version: "start",
    modpack: "start",
    import: "start",
    customize: stepAfterKind[c.kind],
  };

  return (
    <div className="relative flex min-h-0 flex-1">
      <Backdrop pick={eraIndex} />
      <div className="relative flex min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-w-0 flex-1 flex-col gap-6 px-8 pt-12 pb-10">
          <header data-tauri-drag-region="deep" className="flex items-center gap-4">
            {back[step] ? (
              <Button
                variant="secondary"
                size="icon"
                aria-label="Back"
                onClick={() => go(back[step] as CreatorStep)}
              >
                <ArrowLeft />
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="icon"
                aria-label="Close"
                onClick={() => void navigate({ to: "/instances" })}
              >
                <ArrowLeft />
              </Button>
            )}
            <div className="min-w-0" style={{ viewTransitionName: "creator-title" }}>
              <h1 className="display text-4xl leading-none">{TITLES[step].title}</h1>
              <p className="mt-2 text-base text-muted-foreground">
                {step === "version" && c.kind === "custom"
                  ? `Versions ${loaderLabel[c.loaderPick ?? "fabric"]} runs on.`
                  : TITLES[step].sub}
              </p>
            </div>
            <Steps step={step} kind={c.kind} />
          </header>

          {/* The step body is its own view-transition group: it slides the way you're going
              (styles.css, "Creator steps") while the header and preview stay put. */}
          <div style={{ viewTransitionName: "creator-step" }}>
            {step === "start" && (
              <SourceChooser
                entering={entering}
                onPick={(kind, pick) => {
                  set({
                    kind,
                    pack: kind === "modrinth" ? c.pack : null,
                    vanilla: kind === "vanilla",
                    // Fabric is the default family: null picks Fabric or Legacy Fabric by version.
                    loaderPick: pick?.loader && pick.loader !== "fabric" ? pick.loader : null,
                    loaderVersion: null,
                    version: latest ?? c.version,
                  });
                  void navigate({
                    to: "/instances/new",
                    search: { ...search, step: stepAfterKind[kind], provider: pick?.provider },
                  });
                }}
              />
            )}
            {step === "version" && (
              <VersionStep
                entering={entering}
                versions={versions.data}
                latest={latest}
                selected={c.version}
                vanilla={c.vanilla}
                onSelect={(version) => {
                  pickedVersion.current = true;
                  set({ version, pack: null, memoryStep: null, loaderVersion: null });
                }}
                onVanilla={(vanilla) => set({ vanilla, loaderPick: null, loaderVersion: null })}
                loaderMode={c.kind === "vanilla" ? "none" : c.kind === "custom" ? "full" : "swoop"}
                loaderPick={c.loaderPick}
                loaderVersion={c.loaderVersion}
                onLoader={setLoader}
                onlyLoader={c.kind === "custom" ? c.loaderPick : null}
                packOnly={c.kind === "swoop"}
                onNext={() => go("customize")}
              />
            )}
            {step === "modpack" && (
              <ModpackStep
                provider={search.provider ?? "modrinth"}
                onProvider={(provider) =>
                  void navigate({
                    to: "/instances/new",
                    search: { ...search, provider },
                    replace: true,
                  })
                }
                chosen={c.pack}
                onChoose={(pack) => set({ pack, vanilla: false, memoryStep: null })}
                onNext={() => go("customize")}
              />
            )}
            {step === "import" && (
              <ImportStep
                file={search.file}
                chosen={c.kind === "import" ? c.pack : null}
                onChoose={(pack) => set({ pack, vanilla: false, memoryStep: null })}
                onNext={() => go("customize")}
              />
            )}
            {step === "customize" && (
              <SummaryStep
                kind={c.kind}
                preview={preview}
                name={name}
                suggested={suggested}
                onName={(n) => set({ name: n, named: n.trim() !== "" })}
                packIcon={c.pack?.iconUrl ?? null}
                icon={c.icon}
                onIcon={(icon) => set({ icon })}
                features={c.features}
                vanilla={loader === "vanilla"}
                legacy={loader === "legacy-fabric"}
                game={game}
                loaderId={loader}
                onFeatures={(features) => set({ features })}
                memoryStep={memoryStep}
                onMemory={(s) => set({ memoryStep: s })}
                recommended={recommended}
                core={c.core}
                onCore={(core) => set({ core })}
                onCreate={() => create.mutate()}
                creating={create.isPending}
                needsSignIn={needsSignIn}
              />
            )}
          </div>
        </div>

        {step !== "start" && step !== "version" && (
          <aside className="sticky top-0 flex w-72 shrink-0 flex-col gap-4 self-start px-8 pt-12 pb-10 pl-0 max-lg:hidden">
            <p className="pixel-label">Preview</p>
            <InstanceCard inst={preview} />
            <p className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{loaderLabel[loader]}</span>:{" "}
              {loaderWhy[loader]}
            </p>
            {missing && <p className="text-sm text-muted-foreground">{missing}.</p>}
          </aside>
        )}
      </div>
    </div>
  );
}

const TITLES: Record<CreatorStep, { title: string; sub: string }> = {
  start: { title: "New instance", sub: "Where should it come from?" },
  version: { title: "Pick a version", sub: "Every version of Minecraft." },
  modpack: {
    title: "Pick a modpack",
    sub: "From any of these sites, kept up to date with the pack.",
  },
  import: { title: "Import", sub: "A modpack file, or instances from another launcher." },
  customize: { title: "Ready to play", sub: "Check it over, then play." },
};

function Steps({ step, kind }: { step: CreatorStep; kind: Kind }) {
  const middle: CreatorStep =
    step === "version" || step === "modpack" || step === "import"
      ? step
      : kind === "modrinth"
        ? "modpack"
        : kind === "import"
          ? "import"
          : "version";
  const order: CreatorStep[] = ["start", middle, "customize"];
  const at = order.indexOf(step);
  return (
    <ol aria-label="Steps" className="ml-auto flex items-center gap-1.5 max-md:hidden">
      {order.map((s, i) => (
        <li
          key={s}
          aria-current={i === at ? "step" : undefined}
          className={cn(
            "h-2 rounded-[1px] transition-[width,background-color] duration-300 ease-[var(--ease-in-out)]",
            i === at ? "w-8 bg-brand" : i < at ? "w-4 bg-brand/50" : "w-4 bg-muted",
          )}
        />
      ))}
    </ol>
  );
}
