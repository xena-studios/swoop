// "New instance": a full screen, not a popup. Start (where it comes from: Swoop, Modrinth,
// Vanilla, Import, or Custom with advanced options; docs/instances.md), then a step for that
// source (a version, a modpack, a file), then one summary with "Create and play", with a live
// preview of the library card beside it. Steps live in the address (?step=), so Back and Forward
// move between them; the choices live in this screen's state, so going back keeps them.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Download,
  FileArchive,
  Gauge,
  Heart,
  LayoutDashboard,
  Package,
  Search,
  Sparkles,
  Star,
  Sun,
  Upload,
} from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Backdrop } from "@/components/backdrop";
import { Card } from "@/components/card";
import { EssentialsBlurb } from "@/components/carry-parts";
import { CoverArt, PosterCard, UpdateNotes } from "@/components/cover";
import { IconPicker } from "@/components/icon-picker";
import { InstanceCard } from "@/components/instance-card";
import { Segmented } from "@/components/segmented";
import {
  type PackProvider,
  SettingUp,
  SourceChooser,
  type SourceKind,
} from "@/components/start-chooser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useAdvanced } from "@/lib/advanced";
import { cn } from "@/lib/cn";
import { coverFor, familyOf, TRADEMARK_NOTICE, updateName } from "@/lib/covers";
import { clearPackHandoff, readPackHandoff } from "@/lib/discover";
import { ExplainedError } from "@/lib/errors";
import { loaderLabel, memory } from "@/lib/format";
import {
  curseforgeProblem,
  defaultVersion,
  loaderOf,
  modpackQueries,
  needsCurseforgeKey,
  PROVIDERS,
  type ProviderHit,
  type ProviderVersion,
  providerInfo,
  type ZipInfo,
} from "@/lib/modpacks";
import { useEntrance } from "@/lib/motion";
import { installSwoop, packQueries, setSwoopCore, swoopMissingNote } from "@/lib/pack";
import { usePlayer } from "@/lib/player";
import { playFailed, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { saveSelected } from "@/lib/selected";
import { settingsLink } from "@/lib/settings-link";
import {
  call,
  type GameVersion,
  type Instance,
  type LoaderId,
  type PackHit,
  type PackSource,
} from "@/lib/swoop";
import {
  badgeFor,
  groupEras,
  isPreRelease,
  loaderFor,
  loaderWhy,
  POPULAR,
  recommendedMemory,
} from "@/lib/versions";
import { MemorySlider } from "@/routes/instance";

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

type Kind = SourceKind;

/** The loader a Modrinth pack version runs on (its `loaders`), in Swoop's names. */
function packLoader(loaders: string[]): LoaderId | null {
  for (const l of ["neoforge", "forge", "quilt", "fabric"] as const) {
    if (loaders.includes(l)) return l;
  }
  return null;
}

interface ChosenPack {
  source: PackSource;
  title: string;
  version: string;
  game: string | null;
  /** The loader the pack runs on, when known before it's downloaded. */
  loader?: LoaderId | null;
  iconUrl?: string | null;
}

interface Choices {
  kind: Kind;
  version: string;
  vanilla: boolean;
  /** A loader the player picked (Quilt, NeoForge, Forge); null means the right Fabric. */
  loaderPick: LoaderId | null;
  /** The picked loader's version; null means its recommended build. */
  loaderVersion: string | null;
  pack: ChosenPack | null;
  name: string;
  /** The player typed a name: stop suggesting one. */
  named: boolean;
  icon: string;
  features: string[];
  memoryStep: number | null;
  /** Modrinth packs: load Swoop Core with the pack (docs/instances.md). */
  core: boolean;
}

const MEMORY_STEPS = [1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384];

/** `legacy` is Legacy Fabric (before 1.14), where the modern performance and shader mods don't exist. */
const EXTRAS: {
  id: string;
  title: string;
  body: (legacy: boolean) => string;
  /** Why the extra can't be used on this version, if it can't. */
  unavailable?: (legacy: boolean) => string | null;
  icon: ReactNode;
}[] = [
  {
    id: "essentials",
    title: "Performance mods",
    body: (legacy) =>
      legacy
        ? "Swoop's own optimisations for older versions. Coming soon: on for now, nothing to install yet."
        : "Sodium, Lithium, FerriteCore and friends: more FPS, less memory.",
    icon: <Gauge />,
  },
  {
    id: "shaders",
    title: "Shaders",
    body: () => "Iris, so you can load shader packs.",
    unavailable: (legacy) => (legacy ? "Iris needs Minecraft 1.14 or newer." : null),
    icon: <Sun />,
  },
  {
    id: "hud",
    title: "HUD mods",
    body: () => "FPS, keystrokes, CPS and armour on screen, from Swoop's own mod.",
    icon: <LayoutDashboard />,
  },
];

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

  const advanced = useAdvanced();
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
    icon: "grass",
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
  const recommended = recommendedMemory(game, Boolean(c.pack));
  // Settings → Defaults: a default memory, when set, is where the slider starts (and an
  // instance that keeps it follows the default later).
  const defaultMb = prefs.data?.default_memory_mb ?? null;
  const startMb = defaultMb !== null && MEMORY_STEPS.includes(defaultMb) ? defaultMb : recommended;
  const memoryStep = c.memoryStep ?? Math.max(0, MEMORY_STEPS.indexOf(startMb));
  const suggested = c.pack ? c.pack.title : game === "1.8.9" ? "1.8.9 PvP" : `Minecraft ${game}`;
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
    icon: c.icon,
    // Only extras this version can use: none on vanilla, no shaders before 1.14, and the
    // HUD only where Swoop's own mod exists for this version and loader.
    // Swoop instances get the Swoop pack; Modrinth packs come as their author made them;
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
      if (c.kind === "swoop")
        return installSwoop({
          name: name.trim(),
          game,
          loader: c.loaderPick,
          icon: c.icon,
          memory_mb: preview.memory_mb,
        });
      const inst = await call("create_instance", {
        spec: {
          name: name.trim(),
          game_version: game,
          vanilla: c.vanilla,
          loader: c.vanilla || c.pack ? null : c.loaderPick,
          loader_version: c.vanilla || c.pack ? null : c.loaderVersion,
          icon: c.icon,
          memory_mb: preview.memory_mb,
          features: preview.features ?? [],
          pack: c.pack?.source ?? null,
          server: null,
        },
      });
      // A modpack with Swoop Core switched off on the summary.
      if (c.kind === "modrinth" && !c.core) return setSwoopCore(inst, false);
      return inst;
    },
    onSuccess: async (inst) => {
      saveSelected(inst.name);
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      void navigate({ to: "/" });
      // Play installs first when it needs to; the panel on Play shows the progress.
      // A CurseForge zip may leave files to download by hand first (the instance shows them).
      // While nobody can play yet, Play there leads to signing in.
      if (c.pack?.source.kind !== "curseforge" && !needsSignIn)
        call("play", { name: inst.name, server: null }).catch((e: Error) =>
          playFailed(e, inst.name),
        );
    },
    onError: (e) =>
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
                loaderMode={
                  c.kind === "vanilla"
                    ? "none"
                    : c.kind === "custom"
                      ? "full"
                      : advanced
                        ? "swoop"
                        : "none"
                }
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
                advanced={advanced}
                preview={preview}
                name={name}
                suggested={suggested}
                onName={(n) => set({ name: n, named: n.trim() !== "" })}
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

// ---------- version ----------

function VersionStep({
  entering,
  versions,
  latest,
  selected,
  vanilla,
  onSelect,
  onVanilla,
  loaderPick,
  loaderVersion,
  onLoader,
  onlyLoader,
  packOnly,
  onNext,
  loaderMode,
}: {
  /** Show only the versions this loader has builds for (picked on the start screen). */
  onlyLoader: LoaderId | null;
  /** The Swoop modpack: only 1.7 and newer (older releases launch, but the pack isn't made for them). */
  packOnly: boolean;
  /** "none": Swoop picks (Swoop without advanced options, Vanilla); "swoop": Fabric family
   *  preselected with the other loaders on offer; "full": every loader and Vanilla (Custom). */
  loaderMode: LoaderMode;
  entering: boolean;
  versions: GameVersion[] | undefined;
  latest: string | undefined;
  selected: string;
  vanilla: boolean;
  onSelect: (v: string) => void;
  onVanilla: (v: boolean) => void;
  loaderPick: LoaderId | null;
  loaderVersion: string | null;
  onLoader: (loader: LoaderId | null, version: string | null) => void;
  onNext: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [snapshots, setSnapshots] = useState(false);
  const games = useQuery({
    ...queries.loaderGames(onlyLoader ?? "fabric"),
    enabled: onlyLoader !== null,
  });
  // Until the loader's list arrives, show nothing rather than versions it can't run; if it
  // can't be fetched, show every version (the loader picker still checks each one).
  const supported = useMemo(
    () => (onlyLoader && !games.isError ? new Set(games.data ?? []) : null),
    [onlyLoader, games.data, games.isError],
  );
  const shown = useMemo(() => {
    let out = supported ? (versions ?? []).filter((v) => supported.has(v.id)) : versions;
    if (packOnly) out = out?.filter((v) => !beforePack(v.id));
    return out;
  }, [versions, supported, packOnly]);
  // The pack: a version before 1.7 (the default from another path) moves to the newest release.
  useEffect(() => {
    if (!packOnly || !beforePack(selected)) return;
    const first = shown?.find((v) => v.kind === "release");
    if (first) onSelect(first.id);
  }, [packOnly, selected, shown, onSelect]);
  // Coming from the start screen with a loader: land on its newest release.
  useEffect(() => {
    if (!supported || !games.data || supported.has(selected)) return;
    const first = shown?.find((v) => v.kind === "release") ?? shown?.[0];
    if (first) onSelect(first.id);
  }, [supported, games.data, selected, shown, onSelect]);
  const families = useMemo(() => {
    const q = filter.trim();
    const releases = (shown ?? []).filter(
      (v) =>
        v.kind === "release" &&
        (!q ||
          v.id.includes(q) ||
          (updateName(v.id) ?? "").toLowerCase().includes(q.toLowerCase())),
    );
    const out = groupFamilies(releases);
    if (!snapshots) return out;
    for (const g of GROUPS) {
      const vs = (shown ?? []).filter((v) => v.kind === g.kind && (!q || v.id.includes(q)));
      if (!vs.length) continue;
      if (g.id === SNAPSHOTS) out.unshift({ id: g.id, versions: vs });
      else out.push({ id: g.id, versions: vs });
    }
    return out;
  }, [shown, filter, snapshots]);
  const selectedKind = (versions ?? []).find((v) => v.id === selected)?.kind;
  const selectedFamily = GROUPS.find((g) => g.kind === selectedKind)?.id ?? familyOf(selected);
  const family = families.find((f) => f.id === selectedFamily);
  const auto = loaderFor(selected);

  return (
    <div className="flex items-start gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Find a version"
              placeholder="Find a version or update"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-11 pl-10"
            />
          </div>
          <Segmented
            label="Which versions"
            value={snapshots ? "all" : "releases"}
            onChange={(v) => setSnapshots(v === "all")}
            options={[
              { value: "releases", label: "Releases" },
              { value: "all", label: "All versions" },
            ]}
          />
        </div>

        {!versions || (onlyLoader && !games.data && !games.isError) ? (
          <div
            role="status"
            aria-label="Loading versions"
            className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-6"
          >
            {Array.from({ length: 10 }, (_, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders
              <div key={n} aria-hidden="true" className="flex flex-col gap-2.5">
                <div className="skeleton aspect-square rounded-xl" />
                <div className="skeleton h-4 w-1/2 rounded-sm" />
              </div>
            ))}
          </div>
        ) : families.length === 0 ? (
          <p className="text-muted-foreground">No version matches "{filter}".</p>
        ) : (
          <div
            data-enter={entering || undefined}
            className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-6"
          >
            {families.map((f, i) => (
              <div key={f.id} style={{ "--i": i } as CSSProperties}>
                <FamilyPoster
                  family={f}
                  latest={latest}
                  selected={f.id === selectedFamily}
                  onSelect={() => onSelect(defaultIn(f))}
                  onPlay={() => {
                    onSelect(f.id === selectedFamily ? selected : defaultIn(f));
                    onNext();
                  }}
                />
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{TRADEMARK_NOTICE}</p>
      </div>

      <VersionDetail
        family={family}
        selected={selected}
        latest={latest}
        vanilla={vanilla}
        auto={auto}
        onSelect={onSelect}
        onVanilla={onVanilla}
        loaderPick={loaderPick}
        loaderVersion={loaderVersion}
        onLoader={onLoader}
        onNext={onNext}
        loaderMode={loaderMode}
      />
    </div>
  );
}

type LoaderMode = "none" | "swoop" | "full";

const SNAPSHOTS = "snapshots";
/** The groups that aren't a release family, by the manifest's kind; shown with "All versions". */
const GROUPS = [
  { id: SNAPSHOTS, kind: "snapshot", label: "Snapshots" },
  { id: "beta", kind: "old_beta", label: "Beta" },
  { id: "alpha", kind: "old_alpha", label: "Alpha" },
] as const;
const groupOf = (id: string) => GROUPS.find((g) => g.id === id);

/** Versions before 1.7 (1.0 to 1.6.4, Beta, Alpha): they launch, but the Swoop modpack isn't
 *  made for them. */
export function beforePack(id: string): boolean {
  if (isPreRelease(id) || /^(?:11w|12w0)/.test(id)) return true;
  const m = /^1\.(\d+)(?:\.|$)/.exec(id);
  return m !== null && Number(m[1]) < 7;
}

interface Family {
  id: string;
  versions: GameVersion[];
}

/** Releases grouped by family ("1.21" holds 1.21 to 1.21.11), newest first. */
function groupFamilies(releases: GameVersion[]): Family[] {
  const out: Family[] = [];
  for (const v of releases) {
    const id = familyOf(v.id);
    const last = out.at(-1);
    if (last && last.id === id) last.versions.push(v);
    else out.push({ id, versions: [v] });
  }
  return out;
}

/** What picking a family selects: its popular version if it has one (1.8.9), else its newest. */
function defaultIn(f: Family): string {
  return (f.versions.find((v) => POPULAR.has(v.id)) ?? f.versions[0])?.id ?? f.id;
}

function FamilyPoster({
  family,
  latest,
  selected,
  onSelect,
  onPlay,
}: {
  family: Family;
  latest: string | undefined;
  selected: boolean;
  onSelect: () => void;
  onPlay: () => void;
}) {
  const group = groupOf(family.id);
  const lead = defaultIn(family);
  const cover = group
    ? { ...coverFor(group.id === SNAPSHOTS ? "Snapshots" : lead), title: group.label }
    : coverFor(family.id);
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  const name = group ? group.label : updateName(family.id);
  const badge = family.versions.some((v) => v.id === latest)
    ? "New"
    : family.versions.some((v) => v.id === "1.8.9")
      ? "PvP classic"
      : null;
  return (
    <PosterCard
      label={group ? group.label : family.id}
      meta={
        group
          ? count(family.versions.length, "build")
          : (name ?? count(family.versions.length, "release"))
      }
      selected={selected}
      onSelect={onSelect}
      onPlay={onPlay}
      playLabel="Choose"
      cover={<CoverArt cover={cover} className="size-full" />}
      badge={
        badge ? (
          <span className="rounded-sm bg-primary px-2 py-1 font-pixel text-xs text-primary-foreground shadow-[0_3px_0_var(--color-brand-edge)]">
            {badge}
          </span>
        ) : POPULAR.has(lead) ? (
          <span className="grid size-7 place-items-center rounded-sm bg-black/70">
            <Star className="size-4 fill-brand text-brand" aria-label="Popular" />
          </span>
        ) : undefined
      }
    />
  );
}

function VersionDetail({
  family,
  selected,
  latest,
  vanilla,
  auto,
  onSelect,
  onVanilla,
  loaderPick,
  loaderVersion,
  onLoader,
  onNext,
  loaderMode,
}: {
  loaderMode: LoaderMode;
  family: Family | undefined;
  selected: string;
  latest: string | undefined;
  vanilla: boolean;
  auto: LoaderId;
  onSelect: (v: string) => void;
  onVanilla: (v: boolean) => void;
  loaderPick: LoaderId | null;
  loaderVersion: string | null;
  onLoader: (loader: LoaderId | null, version: string | null) => void;
  onNext: () => void;
}) {
  const choices = useQuery(queries.loaderChoices(selected));
  // Loaders other than Swoop's own Fabric family, when this version has them.
  const others = (choices.data ?? []).filter(
    (ch) => ch.loader !== "fabric" && ch.loader !== "legacy-fabric",
  );
  const picked = others.find((ch) => ch.loader === loaderPick);
  // A loader picked for another version that this one doesn't have: back to Fabric.
  useEffect(() => {
    if (loaderPick && choices.data && !picked) onLoader(null, null);
  }, [loaderPick, choices.data, picked, onLoader]);
  const shownLoader: LoaderId = vanilla ? "vanilla" : (picked?.loader ?? auto);
  const avail = useQuery({
    ...packQueries.availability(selected, shownLoader),
    enabled: Boolean(selected) && shownLoader !== "vanilla",
  });
  const missing = swoopMissingNote({ game_version: selected, loader: shownLoader }, avail.data);
  const group = family ? groupOf(family.id) : undefined;
  const noNotes = group !== undefined;
  const cover = coverFor(group?.id === SNAPSHOTS ? "Snapshots" : selected);
  const name = updateName(selected);
  const current = family?.versions.find((v) => v.id === selected);
  const badge = current ? badgeFor(current, latest) : null;
  return (
    <aside className="sticky top-0 flex w-72 shrink-0 flex-col gap-5 self-start max-lg:hidden">
      <CoverArt
        cover={cover}
        className="aspect-square w-full shrink-0 rounded-xl shadow-[0_6px_0_var(--color-edge)]"
      />
      <div>
        <p className="display flex items-center gap-2 text-3xl leading-none">
          {selected}
          {badge && (
            <span className="rounded-sm bg-primary px-2 py-1 font-pixel text-xs text-primary-foreground">
              {badge}
            </span>
          )}
        </p>
        {name && <p className="pixel-label mt-2">{name}</p>}
      </div>
      <UpdateNotes version={noNotes ? null : selected} />
      <label className="flex flex-col gap-1.5">
        <span className="pixel-label">Version</span>
        <select
          value={selected}
          onChange={(e) => onSelect(e.target.value)}
          className="h-11 rounded-md bg-sunken px-3 font-mono text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          {(family?.versions ?? []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.id}
            </option>
          ))}
        </select>
      </label>
      {loaderMode === "none" ? (
        <p className="text-sm text-muted-foreground">
          {vanilla
            ? "Plain Minecraft, no mods."
            : `Swoop sets up ${loaderLabel[auto]} for this version.`}
          {!vanilla && missing && ` ${missing}.`}
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="pixel-label">Loader</span>
          <Segmented<string>
            label="Mod loader"
            value={vanilla ? "vanilla" : (picked?.loader ?? "auto")}
            onChange={(v) => {
              if (v === "vanilla") onVanilla(true);
              else if (v === "auto") onLoader(null, null);
              else onLoader(v as LoaderId, null);
            }}
            options={[
              { value: "auto", label: loaderLabel[auto] },
              ...others.map((ch) => ({
                value: ch.loader as string,
                label: loaderLabel[ch.loader],
              })),
              ...(loaderMode === "full" && auto !== "vanilla"
                ? [{ value: "vanilla", label: "Vanilla" }]
                : []),
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {loaderWhy[shownLoader]}
            {missing && ` ${missing}.`}
          </p>
          {picked && (
            <label className="flex flex-col gap-1.5">
              <span className="pixel-label">{loaderLabel[picked.loader]} version</span>
              <select
                value={loaderVersion ?? picked.default_version ?? ""}
                onChange={(e) => onLoader(picked.loader, e.target.value)}
                className="h-11 rounded-md bg-sunken px-3 font-mono text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                {picked.builds.map((b) => (
                  <option key={b.version} value={b.version}>
                    {b.label}
                    {b.recommended ? " (recommended)" : b.stable ? "" : " (beta)"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <Button size="lg" onClick={onNext}>
        Next <ArrowRight />
      </Button>
    </aside>
  );
}

// ---------- modpack ----------

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Browse one site's modpacks: a switch between sites (Modrinth first), search, results, and
 *  the picked pack's versions. `?provider=` (from the start screen) picks the site. */
function ModpackStep({
  provider,
  onProvider,
  chosen,
  onChoose,
  onNext,
}: {
  provider: PackProvider;
  onProvider: (p: PackProvider) => void;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const info = providerInfo(provider);
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Modpack site"
        value={provider}
        onChange={onProvider}
        options={PROVIDERS.map((p) => ({
          value: p.id,
          label: p.label,
          icon: <img src={p.mark} alt="" draggable={false} className="size-5 object-contain" />,
        }))}
      />
      {provider === "modrinth" ? (
        <ModrinthPacks chosen={chosen} onChoose={onChoose} onNext={onNext} />
      ) : (
        <ProviderPacks
          key={provider}
          provider={provider}
          chosen={chosen}
          onChoose={onChoose}
          onNext={onNext}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {info.credit} Swoop isn't affiliated with {info.label}.
      </p>
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div className="relative max-w-xl">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 pl-12 text-base shadow-[0_4px_0_var(--color-edge)]"
        autoFocus
      />
    </div>
  );
}

/** One modpack in the results, the same card for every site. */
function PackCard({
  title,
  description,
  iconUrl,
  selected,
  onClick,
  children,
}: {
  title: string;
  description: string;
  iconUrl: string | null;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "chunky flex gap-4 p-4 text-left outline-none transition-[translate,box-shadow] duration-100 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none",
        selected && "ring-3 ring-brand",
      )}
    >
      {iconUrl ? (
        <img src={iconUrl} alt="" className="size-16 shrink-0 rounded-md bg-sunken object-cover" />
      ) : (
        <span className="grid size-16 shrink-0 place-items-center rounded-md bg-sunken">
          <Package className="size-7 text-muted-foreground" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-extrabold">{title}</span>
        <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{description}</span>
        <span className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
          {children}
        </span>
      </span>
    </button>
  );
}

function PackGrid({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-5">
      {children}
      {pending &&
        ["a", "b", "c", "d", "e", "f"].map((k) => (
          <div key={k} className="chunky h-24 animate-pulse" />
        ))}
    </div>
  );
}

function ModrinthPacks({
  chosen,
  onChoose,
  onNext,
}: {
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const results = useQuery(queries.modpacks(deferred));
  const [project, setProject] = useState<PackHit | null>(null);

  return (
    <>
      <SearchBox value={query} onChange={setQuery} label="Search Modrinth modpacks" />
      {project && (
        <PackVersions
          hit={project}
          chosen={chosen}
          onChoose={onChoose}
          onNext={onNext}
          onClose={() => setProject(null)}
        />
      )}
      {results.isError && (
        <p className="text-danger-text">Couldn't reach Modrinth: {results.error.message}</p>
      )}
      <PackGrid pending={results.isPending}>
        {results.data?.map((hit) => (
          <PackCard
            key={hit.project_id}
            title={hit.title}
            description={hit.description}
            iconUrl={hit.icon_url}
            selected={project?.project_id === hit.project_id}
            onClick={() => setProject(hit)}
          >
            <span className="flex items-center gap-1">
              <Download className="size-3.5" /> {compact.format(hit.downloads)}
            </span>
            <span className="flex items-center gap-1">
              <Heart className="size-3.5" /> {compact.format(hit.follows)}
            </span>
            <span className="truncate font-mono">{hit.versions.at(-1)}</span>
          </PackCard>
        ))}
      </PackGrid>
    </>
  );
}

function PackVersions({
  hit,
  chosen,
  onChoose,
  onNext,
  onClose,
}: {
  hit: PackHit;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const versions = useQuery(queries.packVersions(hit.project_id));
  const pick = (v: NonNullable<typeof versions.data>[number]) => {
    const file =
      v.files.find((f) => f.primary && f.filename.endsWith(".mrpack")) ??
      v.files.find((f) => f.filename.endsWith(".mrpack"));
    if (!file) return;
    onChoose({
      source: {
        kind: "modrinth",
        url: file.url,
        sha1: file.hashes.sha1 ?? null,
        label: `${hit.title} ${v.version_number}`,
        project: hit.project_id,
        version: v.id,
      },
      title: hit.title,
      version: v.version_number,
      game: v.game_versions[0] ?? null,
      loader: packLoader(v.loaders),
      iconUrl: hit.icon_url,
    });
  };
  // Pick the newest version straight away.
  const first = versions.data?.[0];
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per pack
  useEffect(() => {
    if (first && chosen?.title !== hit.title) pick(first);
  }, [first?.id]);

  return (
    <VersionsCard
      title={hit.title}
      ready={Boolean(chosen && chosen.title === hit.title)}
      pending={versions.isPending}
      empty={versions.data?.length === 0 ? "No versions of this pack Swoop can install." : null}
      onNext={onNext}
      onClose={onClose}
    >
      {versions.data?.slice(0, 30).map((v) => (
        <VersionRow
          key={v.id}
          on={chosen?.title === hit.title && chosen.version === v.version_number}
          name={v.name}
          detail={v.game_versions.slice(0, 2).join(", ")}
          onClick={() => pick(v)}
        />
      ))}
    </VersionsCard>
  );
}

function VersionsCard({
  title,
  ready,
  pending,
  empty,
  error,
  onNext,
  onClose,
  children,
}: {
  title: string;
  ready: boolean;
  pending: boolean;
  empty: string | null;
  error?: string | null;
  onNext: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      subtitle="Choose a version, then make it yours."
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onNext} disabled={!ready}>
            Next <ArrowRight />
          </Button>
        </>
      }
      bodyClassName="p-4"
    >
      {pending ? (
        <p className="p-2 text-sm text-muted-foreground">Loading versions…</p>
      ) : error ? (
        <p className="p-2 text-sm text-danger-text">{error}</p>
      ) : (
        <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
          {children}
          {empty && <p className="p-2 text-sm text-muted-foreground">{empty}</p>}
        </div>
      )}
    </Card>
  );
}

function VersionRow({
  on,
  name,
  detail,
  onClick,
}: {
  on: boolean;
  name: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
        on ? "bg-primary font-bold text-primary-foreground" : "hover:bg-muted",
      )}
    >
      <span className="truncate">{name}</span>
      <span className="shrink-0 font-mono text-xs opacity-80">{detail}</span>
    </button>
  );
}

/** CurseForge, FTB, ATLauncher and Technic, through Swoop's common modpack commands. */
function ProviderPacks({
  provider,
  chosen,
  onChoose,
  onNext,
}: {
  provider: Exclude<PackProvider, "modrinth">;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const info = providerInfo(provider);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const results = useQuery(modpackQueries.search(provider, deferred));
  const [pack, setPack] = useState<ProviderHit | null>(null);
  const noKey = provider === "curseforge" && needsCurseforgeKey(results.error);
  const problem = curseforgeProblem(results.error);

  return (
    <>
      {noKey ? (
        <Card bodyClassName="flex flex-col gap-3 p-5" className="max-w-2xl">
          <p className="font-extrabold">{problem.title}</p>
          <p className="text-sm text-muted-foreground">
            {problem.body} You can also install a CurseForge modpack you downloaded as a zip, or use
            a CurseForge API key of your own (an advanced option in Settings).
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {problem.retry && (
              <Button variant="secondary" size="sm" onClick={() => void results.refetch()}>
                Try again
              </Button>
            )}
            <Link
              {...settingsLink("curseforge-key")}
              className="w-fit rounded-sm text-sm font-bold text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              Use your own key
            </Link>
          </div>
        </Card>
      ) : (
        <SearchBox value={query} onChange={setQuery} label={`Search ${info.label} modpacks`} />
      )}
      {provider === "curseforge" && (
        <CurseforgeZip chosen={chosen} onChoose={onChoose} onNext={onNext} />
      )}
      {pack && (
        <ProviderVersions
          key={pack.id}
          hit={pack}
          chosen={chosen}
          onChoose={onChoose}
          onNext={onNext}
          onClose={() => setPack(null)}
        />
      )}
      {results.isError && !noKey && (
        <p className="text-danger-text">
          Couldn't reach {info.label}: {results.error.message}
        </p>
      )}
      {!noKey && (
        <PackGrid pending={results.isPending}>
          {results.data?.map((hit) => (
            <PackCard
              key={hit.id}
              title={hit.title}
              description={hit.description}
              iconUrl={hit.icon_url}
              selected={pack?.id === hit.id}
              onClick={() => setPack(hit)}
            >
              {hit.downloads > 0 && (
                <span className="flex items-center gap-1">
                  <Download className="size-3.5" /> {compact.format(hit.downloads)}
                </span>
              )}
              {hit.author && <span className="truncate">{hit.author}</span>}
              <span className="truncate font-mono">{hit.game_versions[0]}</span>
            </PackCard>
          ))}
          {results.data?.length === 0 && (
            <p className="text-muted-foreground">No {info.label} modpacks match that.</p>
          )}
        </PackGrid>
      )}
    </>
  );
}

function ProviderVersions({
  hit,
  chosen,
  onChoose,
  onNext,
  onClose,
}: {
  hit: ProviderHit;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const versions = useQuery(modpackQueries.versions(hit.provider, hit.id));
  const pick = (v: ProviderVersion) =>
    onChoose({
      source: {
        kind: "provider",
        provider: hit.provider,
        pack: hit.id,
        version: v.id,
        label: `${hit.title} ${v.name}`,
      },
      title: hit.title,
      version: v.name,
      game: v.game ?? hit.game_versions[0] ?? null,
      loader: loaderOf(v.loader),
      iconUrl: hit.icon_url,
    });
  const first = versions.data ? defaultVersion(versions.data) : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per pack
  useEffect(() => {
    if (first && chosen?.title !== hit.title) pick(first);
  }, [first?.id]);

  return (
    <VersionsCard
      title={hit.title}
      ready={Boolean(chosen && chosen.title === hit.title)}
      pending={versions.isPending}
      error={versions.error?.message}
      empty={versions.data?.length === 0 ? "This pack has no versions." : null}
      onNext={onNext}
      onClose={onClose}
    >
      {versions.data?.slice(0, 40).map((v) => (
        <VersionRow
          key={v.id}
          on={chosen?.title === hit.title && chosen.version === v.name}
          name={v.stable ? v.name : `${v.name} · beta`}
          detail={[v.game, v.loader].filter(Boolean).join(" ")}
          onClick={() => pick(v)}
        />
      ))}
    </VersionsCard>
  );
}

/** A CurseForge modpack zip the player downloaded: works even when CurseForge can't be reached
 *  (its mods are then listed for the player to download after it's made). */
function CurseforgeZip({
  chosen,
  onChoose,
  onNext,
}: {
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<ZipInfo | null>(null);
  const read = useMutation({
    mutationFn: async (f: File) => {
      const path = await call("stage_curseforge_zip", {
        bytes: new Uint8Array(await f.arrayBuffer()),
      });
      return { path, info: await call("read_curseforge_zip", { path }) };
    },
    onSuccess: ({ path, info }) => {
      setInfo(info);
      onChoose({
        source: { kind: "curseforge", path },
        title: info.name || "CurseForge pack",
        version: info.version,
        game: info.game,
        loader: loaderOf(info.loader),
      });
    },
    onError: (e) => toast.error("That isn't a CurseForge modpack", e.message),
  });
  const picked = chosen?.source.kind === "curseforge" ? chosen : null;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button
          variant="secondary"
          onClick={() => input.current?.click()}
          disabled={read.isPending}
        >
          <Upload /> {read.isPending ? "Reading the zip…" : "Install a CurseForge zip"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".zip"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) read.mutate(f);
            e.target.value = "";
          }}
        />
      </div>
      {picked && info && (
        <Card
          bodyClassName="flex items-center gap-4 p-5"
          className="max-w-2xl animate-in fade-in duration-300"
        >
          <span className="grid size-14 place-items-center rounded-md bg-sunken">
            <FileArchive className="size-7 text-brand" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-extrabold">{picked.title}</span>
            <span className="pixel-label">
              {picked.version} · Minecraft {picked.game ?? "?"}
            </span>
            {!info.key && info.mods > 0 && (
              <span className="mt-1 block text-sm text-muted-foreground">
                Swoop can't download from CurseForge right now, so it installs the pack's settings
                and lists its {info.mods} mods for you to download.
              </span>
            )}
          </span>
          <Button size="lg" onClick={onNext}>
            Next <ArrowRight />
          </Button>
        </Card>
      )}
    </div>
  );
}

// ---------- import ----------

function ImportStep({
  file,
  chosen,
  onChoose,
  onNext,
}: {
  file: string | undefined;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const read = useMutation({
    mutationFn: async (path: string) => ({ path, info: await call("read_mrpack", { path }) }),
    onSuccess: ({ path, info }) =>
      onChoose({
        source: { kind: "file", path },
        title: info.name,
        version: info.version,
        game: info.game,
        loader: info.loader ?? null,
      }),
  });
  const stage = useMutation({
    mutationFn: async (f: File) =>
      call("stage_mrpack", { bytes: new Uint8Array(await f.arrayBuffer()) }),
    onSuccess: (path) => read.mutate(path),
    onError: (e) => toast.error("That isn't a modpack Swoop can read", e.message),
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: read each dropped file once
  useEffect(() => {
    if (file) read.mutate(file);
  }, [file]);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="grid min-h-56 place-items-center rounded-xl border-2 border-dashed border-rule bg-raised/60 p-8 text-center outline-none transition-colors hover:border-brand focus-visible:border-brand"
      >
        <span className="flex flex-col items-center gap-3">
          <Upload className="size-9 text-brand" />
          <span className="display text-2xl">Drop a .mrpack anywhere</span>
          <span className="text-sm text-muted-foreground">or click to pick one</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".mrpack"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) stage.mutate(f);
          e.target.value = "";
        }}
      />
      {(read.isPending || stage.isPending) && (
        <p className="text-muted-foreground">Reading the pack…</p>
      )}
      {read.error && <p className="text-danger-text">{read.error.message}</p>}
      {chosen && chosen.source.kind === "file" && (
        <Card
          bodyClassName="flex items-center gap-4 p-5"
          className="animate-in fade-in duration-300"
        >
          <span className="grid size-14 place-items-center rounded-md bg-sunken">
            <FileArchive className="size-7 text-brand" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-extrabold">{chosen.title}</span>
            <span className="pixel-label">
              {chosen.version} · Minecraft {chosen.game ?? "?"}
            </span>
          </span>
          <Button size="lg" onClick={onNext}>
            Next <ArrowRight />
          </Button>
        </Card>
      )}
    </div>
  );
}

// ---------- summary ----------

/** What gets made, one button to make it and play, and everything else under "Change". */
function SummaryStep({
  kind,
  advanced,
  preview,
  name,
  suggested,
  onName,
  icon,
  onIcon,
  features,
  vanilla,
  legacy,
  game,
  loaderId,
  onFeatures,
  memoryStep,
  onMemory,
  recommended,
  core,
  onCore,
  onCreate,
  creating,
  needsSignIn,
}: {
  kind: Kind;
  advanced: boolean;
  preview: Instance;
  name: string;
  suggested: string;
  onName: (n: string) => void;
  icon: string;
  onIcon: (i: string) => void;
  features: string[];
  vanilla: boolean;
  legacy: boolean;
  game: string;
  loaderId: LoaderId;
  onFeatures: (f: string[]) => void;
  memoryStep: number;
  onMemory: (s: number) => void;
  recommended: number;
  core: boolean;
  onCore: (on: boolean) => void;
  onCreate: () => void;
  creating: boolean;
  needsSignIn: boolean;
}) {
  const [changing, setChanging] = useState(false);
  const toggle = (id: string) =>
    onFeatures(features.includes(id) ? features.filter((f) => f !== id) : [...features, id]);
  // Extras are a Custom thing; a Swoop instance is the Swoop pack as it is.
  const pickExtras = kind === "custom" && !vanilla;
  const avail = useQuery({
    ...packQueries.availability(game, loaderId),
    enabled: Boolean(game) && !vanilla,
  });
  const coreSwitch = kind === "modrinth" && Boolean(avail.data?.core);
  const mb = MEMORY_STEPS[memoryStep] ?? recommended;

  const rows: { label: string; value: ReactNode }[] = [
    {
      label: "Minecraft",
      value: (
        <>
          {game}
          {!vanilla && (
            <span className="ml-2 rounded-sm bg-sunken px-1.5 py-0.5 font-pixel text-xs text-muted-foreground">
              {loaderLabel[loaderId]}
            </span>
          )}
        </>
      ),
    },
    {
      label: kind === "modrinth" || kind === "import" ? "Modpack" : "Mods",
      value: preview.pack
        ? preview.pack
        : vanilla
          ? "None: plain Minecraft"
          : kind === "swoop"
            ? "The Swoop pack: Swoop, its resource pack and performance mods"
            : features.length
              ? features.map((f) => EXTRAS.find((x) => x.id === f)?.title ?? f).join(", ")
              : "None yet: add mods after it's made",
    },
  ];
  if (kind === "swoop" && !vanilla)
    rows.push({
      label: "Performance",
      value: <EssentialsBlurb game={game} loader={loaderId} />,
    });
  rows.push({ label: "Memory", value: `${memory(mb)}${mb === recommended ? " (suggested)" : ""}` });

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Card title="Name" bodyClassName="flex flex-col gap-2 p-6">
        <Input
          id="instance-name"
          aria-label="Name"
          value={name}
          placeholder={suggested}
          maxLength={64}
          onChange={(e) => onName(e.target.value)}
          className="h-12 text-base"
        />
      </Card>

      <Card title="What Swoop sets up" bodyClassName="p-0">
        <dl className="divide-y">
          {rows.map((r) => (
            <div key={r.label} className="flex items-baseline gap-6 px-6 py-3.5">
              <dt className="pixel-label w-28 shrink-0">{r.label}</dt>
              <dd className="min-w-0 flex-1 text-sm font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
        {coreSwitch && (
          <button
            type="button"
            role="switch"
            aria-checked={core}
            onClick={() => onCore(!core)}
            className="flex w-full items-center gap-4 border-t px-6 py-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Add Swoop Core</span>
              <span className="text-sm text-muted-foreground">
                Swoop's settings, server features and skins alongside the pack. It doesn't change
                gameplay or how the pack looks.
              </span>
            </span>
            <Switch on={core} />
          </button>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <Button size="play" onClick={onCreate} disabled={creating || !name.trim()}>
          <Sparkles />{" "}
          {creating ? (
            <SettingUp name={name.trim()} />
          ) : needsSignIn ? (
            "Create instance"
          ) : (
            "Create and play"
          )}
        </Button>
        <button
          type="button"
          aria-expanded={changing}
          onClick={() => setChanging((o) => !o)}
          className="flex items-center gap-1 rounded-sm px-1 font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          Change
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-200 ease-[var(--ease-out)]",
              changing && "rotate-180",
            )}
          />
        </button>
        {needsSignIn && (
          <p className="w-full text-sm text-muted-foreground">
            You can set it up now. To play it, sign in with the Microsoft account that owns
            Minecraft.
          </p>
        )}
      </div>

      {changing && (
        <div className="flex animate-[popover-in_200ms_var(--ease-out)_both] flex-col gap-6 motion-reduce:animate-none">
          {(pickExtras || (advanced && kind === "custom")) && (
            <div className="grid gap-4 sm:grid-cols-3">
              {EXTRAS.map((x) => {
                const unavailable =
                  x.unavailable?.(legacy) ??
                  (x.id === "hud" && avail.data && !avail.data.full
                    ? `${avail.data.note || "Swoop's HUD isn't available here yet"}.`
                    : null);
                const off = vanilla || unavailable !== null;
                const on = features.includes(x.id) && !off;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    disabled={off}
                    onClick={() => toggle(x.id)}
                    className={cn(
                      "flex flex-col items-start gap-3 rounded-xl p-5 text-left outline-none transition-[background-color,translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none disabled:opacity-45 [&_svg]:size-6",
                      on
                        ? "bg-brand-wash shadow-[0_6px_0_var(--color-brand-edge)] ring-2 ring-brand"
                        : "bg-raised shadow-[0_6px_0_var(--color-edge)]",
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span className={on ? "text-brand" : "text-muted-foreground"}>{x.icon}</span>
                      <Switch on={on} />
                    </span>
                    <span className="font-extrabold">{x.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {unavailable ??
                        (x.id === "essentials" ? (
                          <EssentialsBlurb game={game} loader={loaderId} />
                        ) : (
                          x.body(legacy)
                        ))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <Card title="Icon" bodyClassName="p-6">
            <IconPicker icon={icon} onIcon={onIcon} />
          </Card>

          <Card title="Memory" bodyClassName="p-6">
            <MemorySlider
              steps={MEMORY_STEPS}
              step={memoryStep}
              onStep={onMemory}
              recommended={recommended}
            />
          </Card>
        </div>
      )}
    </div>
  );
}

function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-sm transition-colors",
        on ? "bg-primary" : "bg-sunken",
      )}
    >
      <span
        className={cn(
          "absolute top-1 size-4 rounded-[2px] bg-foreground transition-[left] duration-150 ease-[var(--ease-out)]",
          on ? "left-6 bg-primary-foreground" : "left-1",
        )}
      />
    </span>
  );
}
