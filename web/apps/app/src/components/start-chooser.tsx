// "What do you want to play?" (first run, on Play) and "New instance" (the creator's first
// screen) are the same chooser (docs/ux-plan.md §3, docs/instances.md). The two quick picks
// make a Swoop instance straight away and start installing it; everything else opens the
// step for that source.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, LogIn } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";
import atlauncher from "@/assets/brands/atlauncher.png";
import curseforge from "@/assets/brands/curseforge.svg";
import fabric from "@/assets/brands/fabric.png";
import forge from "@/assets/brands/forge.svg";
import ftb from "@/assets/brands/ftb.png";
import modrinth from "@/assets/brands/modrinth.svg";
import neoforge from "@/assets/brands/neoforge.png";
import quilt from "@/assets/brands/quilt.png";
import technic from "@/assets/brands/technic.png";
import { CancelInstall } from "@/components/cancel-install";
import { ImportDialog } from "@/components/import-dialog";
import { PixelArt } from "@/components/pixel";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useAdvanced } from "@/lib/advanced";
import { cn } from "@/lib/cn";
import { ExplainedError } from "@/lib/errors";
import { percent } from "@/lib/format";
import { ICONS } from "@/lib/icons";
import { useLive } from "@/lib/live";
import { installSwoop } from "@/lib/pack";
import { signInLink, usePlayer } from "@/lib/player";
import { playFailed } from "@/lib/power";
import { queries } from "@/lib/queries";
import { saveSelected } from "@/lib/selected";
import { settingsLink } from "@/lib/settings-link";
import { call, type Instance, type LoaderId, wasCancelled } from "@/lib/swoop";
import { recommendedMemory } from "@/lib/versions";

export type SourceKind = "swoop" | "modrinth" | "vanilla" | "import" | "custom";

const art = (id: string) => ICONS[id]?.art ?? { rows: [], palette: {} };

/** A name that isn't taken yet: "PvP 1.8.9", then "PvP 1.8.9 (2)". */
export function freeName(base: string, taken: Instance[]): string {
  const names = new Set(taken.map((i) => i.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const next = `${base} (${n})`;
    if (!names.has(next.toLowerCase())) return next;
  }
}

/** Make a Swoop instance for a version, select it on Play and start installing it. While
 *  nobody can play yet, it leads to signing in instead of installing something first. */
export function useQuickPlay() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const instances = useQuery(queries.instances());
  const { needsSignIn } = usePlayer();
  const mutation = useMutation({
    mutationFn: async ({ name, game, icon }: { name: string; game: string; icon: string }) => {
      const inst = await installSwoop({
        name,
        game,
        icon,
        memory_mb: recommendedMemory(game, false),
      });
      saveSelected(inst.name);
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      return inst;
    },
    onSuccess: (inst) => {
      void navigate({ to: "/" });
      // Play installs first when it needs to: the panel on Play shows the progress.
      call("play", { name: inst.name, server: null }).catch((e: Error) => playFailed(e, inst.name));
    },
    onError: (e) =>
      !wasCancelled(e) &&
      toast.error("Couldn't make that instance", <ExplainedError message={e.message} />),
  });
  return {
    ...mutation,
    needsSignIn,
    /** Start a quick pick: the name is chosen now, so its install can be followed. */
    start: (game: string, label: string, icon: string) => {
      if (needsSignIn) return void navigate(signInLink);
      mutation.mutate({ name: freeName(label, instances.data ?? []), game, icon });
    },
  };
}

interface Pick {
  id: string;
  title: string;
  body: string;
  icon: ReactNode;
  onPick: () => void;
  busy?: boolean;
  /** Shown instead of "Choose". */
  action?: string;
  /** The instance it's making, while busy: its install can be cancelled. */
  installs?: string;
  /** Shown while busy (the install's progress). */
  settingUp?: ReactNode;
  accent?: boolean;
}

/** "Setting up…" with the install's own progress while a quick pick is being made. */
export function SettingUp({ name }: { name: string }) {
  const live = useLive(name);
  const pct = percent(live.done, live.total);
  return (
    <>
      {live.stage ?? "Setting up…"}
      {pct !== null ? ` ${pct}%` : ""}
    </>
  );
}

function ChoiceCard({ pick, index }: { pick: Pick; index: number }) {
  return (
    <div style={{ "--i": index } as CSSProperties} className="relative grid">
      <button
        type="button"
        onClick={pick.onPick}
        disabled={pick.busy}
        className={cn(
          "chunky group flex flex-col items-start gap-3 p-5 text-left outline-none transition-[translate,box-shadow,background-color] duration-200 ease-[var(--ease-out)] hover:-translate-y-1 hover:shadow-[0_10px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-100 disabled:opacity-60",
          pick.accent && "ring-2 ring-brand",
        )}
      >
        <span className="grid size-16 place-items-center rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)] transition-transform duration-300 ease-[var(--ease-out)] group-hover:-rotate-3 group-hover:scale-110 motion-reduce:transition-none">
          {pick.icon}
        </span>
        <span className="display text-xl">{pick.title}</span>
        <span className="text-sm text-muted-foreground">{pick.body}</span>
        <span className="mt-auto flex items-center gap-1 text-sm font-extrabold text-brand">
          {pick.busy ? (pick.settingUp ?? "Setting up…") : (pick.action ?? "Choose")}
          <ArrowRight className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1" />
        </span>
      </button>
      {pick.busy && pick.installs && (
        <CancelInstall name={pick.installs} className="absolute top-5 right-5" />
      )}
    </div>
  );
}

/**
 * First run on Play: the quick picks, a modpack, joining, importing, any version.
 * `onJoin` focuses the Join box that sits beside it.
 */
export function FirstRunChooser({ onJoin, entering }: { onJoin: () => void; entering: boolean }) {
  const navigate = useNavigate();
  const quick = useQuickPlay();
  const versions = useQuery(queries.versions());
  const latest = versions.data?.find((v) => v.kind === "release")?.id;
  const [importing, setImporting] = useState(false);
  const signIn = quick.needsSignIn ? "Sign in to play" : undefined;
  const picks: Pick[] = [
    {
      id: "pvp",
      title: "PvP 1.8.9",
      body: "1.8.9 with Swoop's HUD, PvP settings and performance mods.",
      icon: <PixelArt art={art("sword")} className="size-11" />,
      busy: quick.isPending && quick.variables?.game === "1.8.9",
      installs: quick.variables?.name,
      settingUp: quick.variables && <SettingUp name={quick.variables.name} />,
      action: signIn,
      accent: true,
      onPick: () => quick.start("1.8.9", "PvP 1.8.9", "sword"),
    },
    {
      id: "latest",
      title: "Latest",
      body: latest
        ? `Minecraft ${latest} with Swoop and performance mods.`
        : versions.isError
          ? "Swoop couldn't load the list of versions. Check your connection and try again."
          : "The newest Minecraft with Swoop and performance mods.",
      icon: <PixelArt art={art("grass")} className="size-11" />,
      busy: latest
        ? quick.isPending && quick.variables?.game === latest
        : versions.isFetching && !quick.needsSignIn,
      installs: quick.variables?.name,
      settingUp: latest
        ? quick.variables && <SettingUp name={quick.variables.name} />
        : "Loading versions…",
      action: signIn ?? (latest ? undefined : "Try again"),
      onPick: () => {
        if (latest || quick.needsSignIn) quick.start(latest ?? "", `Minecraft ${latest}`, "grass");
        else void versions.refetch();
      },
    },
    {
      id: "modpack",
      title: "A modpack",
      body: "Any modpack from Modrinth, set up the way its author made it.",
      icon: <PixelArt art={art("potion")} className="size-11" />,
      onPick: () => void navigate({ to: "/instances/new", search: { step: "modpack" } }),
    },
    {
      id: "join",
      title: "Join a server",
      body: "Type an address. Swoop matches the server's version and mods.",
      icon: <PixelArt art={art("server")} className="size-11" />,
      onPick: onJoin,
    },
    {
      id: "import",
      title: "Import",
      body: "Bring in instances from Prism, MultiMC, CurseForge or the official launcher.",
      icon: <PixelArt art={art("gem")} className="size-11" />,
      onPick: () => setImporting(true),
    },
  ];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="display text-4xl leading-none">
          What do you want to <span className="text-muted-foreground">play</span>?
        </h2>
        <p className="mt-2 text-muted-foreground">
          Pick one and Swoop sets it up. You can change anything later.
        </p>
        {quick.needsSignIn && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-raised/90 p-4">
            <p className="min-w-60 flex-1 text-sm">
              Sign in with the Microsoft account that owns Minecraft to play. You can look around
              and set up instances first.
            </p>
            <Link {...signInLink} className={buttonVariants({})}>
              <LogIn /> Sign in
            </Link>
          </div>
        )}
      </div>
      <div
        data-enter={entering || undefined}
        className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-5"
      >
        {picks.map((p, i) => (
          <ChoiceCard key={p.id} pick={p} index={i} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => void navigate({ to: "/instances/new", search: { step: "version" } })}
        className="flex w-fit items-center gap-1 font-bold text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        Something else? Pick any version <ArrowRight className="size-4" />
      </button>
      <ImportDialog open={importing} onOpenChange={setImporting} />
    </div>
  );
}

/** Modpack sites the modpack step can browse (`?provider=`). */
export type PackProvider = "modrinth" | "curseforge" | "ftb" | "atlauncher" | "technic";

interface Option {
  id: string;
  title: string;
  body: string;
  icon: ReactNode;
  accent?: boolean;
  onPick: () => void;
}

/** A loader's or site's own mark (src/assets/brands), shown to name it. Pixel-art marks
 * stay sharp. */
function Brand({ src, pixel = false }: { src: string; pixel?: boolean }) {
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className="size-7 object-contain"
      style={pixel ? { imageRendering: "pixelated" } : undefined}
    />
  );
}

const LOADERS: { id: LoaderId; title: string; body: string; icon: ReactNode }[] = [
  {
    id: "fabric",
    title: "Fabric",
    body: "Light and fast, every version",
    icon: <Brand src={fabric} pixel />,
  },
  {
    id: "quilt",
    title: "Quilt",
    body: "A Fabric fork that runs Fabric mods",
    icon: <Brand src={quilt} />,
  },
  {
    id: "neoforge",
    title: "NeoForge",
    body: "Forge's successor, 1.20.2 and up",
    icon: <Brand src={neoforge} pixel />,
  },
  {
    id: "forge",
    title: "Forge",
    body: "The classic loader for big packs",
    icon: <Brand src={forge} />,
  },
];

const PROVIDERS: { id: PackProvider; title: string; body: string; icon: ReactNode }[] = [
  {
    id: "modrinth",
    title: "Modrinth",
    body: "Open-source modpacks",
    icon: <Brand src={modrinth} />,
  },
  {
    id: "curseforge",
    title: "CurseForge",
    body: "The largest modpack library",
    icon: <Brand src={curseforge} />,
  },
  { id: "ftb", title: "FTB", body: "Feed The Beast's packs", icon: <Brand src={ftb} /> },
  {
    id: "atlauncher",
    title: "ATLauncher",
    body: "ATLauncher's pack list",
    icon: <Brand src={atlauncher} />,
  },
  {
    id: "technic",
    title: "Technic",
    body: "Tekkit and other classics",
    icon: <Brand src={technic} />,
  },
];

export interface SourcePick {
  /** Custom: the loader picked on the start screen (Fabric means the right Fabric). */
  loader?: LoaderId;
  /** Modpacks: where to browse. */
  provider?: PackProvider;
}

interface Group {
  title: string;
  note: string;
  options: Option[];
}

/** "New instance": where it comes from. Four plain choices; with advanced options on, every
 *  modpack site, every mod loader and copying an instance too. */
export function SourceChooser({
  onPick,
  entering,
}: {
  onPick: (kind: SourceKind, pick?: SourcePick) => void;
  entering: boolean;
}) {
  const navigate = useNavigate();
  const advanced = useAdvanced();
  const quick = useQuickPlay();
  const versions = useQuery(queries.versions());
  const latest = versions.data?.find((v) => v.kind === "release")?.id;
  const [importing, setImporting] = useState(false);
  const picks: Pick[] = [
    {
      id: "swoop",
      title: "Swoop",
      body: "The Swoop modpack, for any version from 1.7.",
      icon: <PixelArt art={art("fire")} className="size-11" />,
      accent: true,
      onPick: () => onPick("swoop"),
    },
    {
      id: "modpack",
      title: "A modpack",
      body: "From Modrinth, CurseForge, FTB, ATLauncher or Technic.",
      icon: <PixelArt art={art("potion")} className="size-11" />,
      onPick: () => onPick("modrinth"),
    },
    {
      id: "vanilla",
      title: "Vanilla",
      body: "Plain Minecraft, no mods.",
      icon: <PixelArt art={art("grass")} className="size-11" />,
      onPick: () => onPick("vanilla"),
    },
    {
      id: "import",
      title: "Import",
      body: "From another launcher or a file.",
      icon: <PixelArt art={art("gem")} className="size-11" />,
      onPick: () => setImporting(true),
    },
  ];
  const pixel = (id: string) => <PixelArt art={art(id)} className="size-7" />;
  const groups: Group[] = [
    {
      title: "Start with",
      note: "The quickest way in",
      options: [
        {
          id: "swoop",
          title: "Swoop",
          body: "The Swoop modpack, any version",
          icon: pixel("fire"),
          accent: true,
          onPick: () => onPick("swoop"),
        },
        {
          id: "vanilla",
          title: "Vanilla",
          body: "Plain Minecraft, no mods",
          icon: pixel("grass"),
          onPick: () => onPick("vanilla"),
        },
        {
          id: "import",
          title: "Import",
          body: "From another launcher or a file",
          icon: pixel("gem"),
          onPick: () => setImporting(true),
        },
        {
          id: "copy",
          title: "Copy an instance",
          body: "Same setup on another version",
          icon: pixel("sword"),
          onPick: () => void navigate({ to: "/instances/copy" }),
        },
      ],
    },
    {
      title: "Modpack",
      note: "Installs as a new instance",
      options: PROVIDERS.map((p) => ({
        ...p,
        onPick: () => onPick("modrinth", { provider: p.id }),
      })),
    },
    {
      title: "Mod loader",
      note: "Pick a version, add mods later",
      options: LOADERS.map((l) => ({ ...l, onPick: () => onPick("custom", { loader: l.id }) })),
    },
  ];
  return (
    <div className="@container flex flex-col gap-7">
      <div className="flex flex-wrap items-center gap-3">
        <span className="pixel-label">{quick.needsSignIn ? "Sign in to play" : "Quick start"}</span>
        <QuickChip
          label="PvP 1.8.9"
          busy={quick.isPending && quick.variables?.game === "1.8.9"}
          onClick={() => quick.start("1.8.9", "PvP 1.8.9", "sword")}
        />
        {latest && (
          <QuickChip
            label={`Latest (${latest})`}
            busy={quick.isPending && quick.variables?.game === latest}
            onClick={() => quick.start(latest, `Minecraft ${latest}`, "grass")}
          />
        )}
        {quick.isPending && quick.variables && <CancelInstall name={quick.variables.name} />}
      </div>
      {!advanced ? (
        <>
          <div
            data-enter={entering || undefined}
            className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-5"
          >
            {picks.map((p, i) => (
              <ChoiceCard key={p.id} pick={p} index={i} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            To pick a mod loader yourself, turn on{" "}
            <Link
              {...settingsLink("show-advanced")}
              className="rounded-sm font-bold text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              Show advanced options
            </Link>
            .
          </p>
        </>
      ) : (
        <SourceGroups groups={groups} entering={entering} />
      )}
      <ImportDialog open={importing} onOpenChange={setImporting} />
    </div>
  );
}

/** The advanced start screen: every source, site and loader as a row. */
function SourceGroups({ groups, entering }: { groups: Group[]; entering: boolean }) {
  return (
    <>
      <div
        data-enter={entering || undefined}
        className="grid items-start gap-5 @2xl:grid-cols-2 @5xl:grid-cols-3"
      >
        {groups.map((g, i) => (
          <section
            key={g.title}
            aria-labelledby={`source-${i}`}
            style={{ "--i": i } as CSSProperties}
            className={cn(
              "chunky overflow-hidden bg-raised/90 backdrop-blur-md",
              // Two columns: the longer modpack list takes the right column on its own.
              g.title === "Modpack" && "@2xl:row-span-2 @5xl:row-span-1",
            )}
          >
            <header className="flex items-baseline justify-between gap-3 border-b border-rule px-5 pt-4 pb-3">
              <h2 id={`source-${i}`} className="display text-lg leading-none">
                {g.title}
              </h2>
              <span className="text-xs text-muted-foreground">{g.note}</span>
            </header>
            <ul className="flex flex-col p-2">
              {g.options.map((o) => (
                <li key={o.id}>
                  <OptionRow option={o} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Fabric, Quilt, NeoForge, Forge, Modrinth, CurseForge, FTB, ATLauncher and Technic names and
        logos belong to their owners. Swoop isn't affiliated with them.
      </p>
    </>
  );
}

/** One choice on the start screen: every option is the same row. */
function OptionRow({ option }: { option: Option }) {
  return (
    <button
      type="button"
      onClick={option.onPick}
      className="group flex h-16 w-full items-center gap-3.5 rounded-lg px-3 text-left outline-none transition-colors duration-150 hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/45 active:bg-muted"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken shadow-[0_3px_0_var(--color-edge)] transition-transform duration-200 ease-[var(--ease-out)] group-hover:-translate-y-0.5 motion-reduce:transition-none">
        {option.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 font-extrabold">
          {option.title}
          {option.accent && (
            <span className="rounded-sm bg-primary/15 px-1.5 py-0.5 text-[0.6875rem] font-bold text-brand">
              Recommended
            </span>
          )}
        </span>
        <span className="truncate text-sm text-muted-foreground">{option.body}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 -translate-x-1 text-brand opacity-0 transition-[opacity,translate] duration-150 ease-[var(--ease-out)] group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100" />
    </button>
  );
}

function QuickChip({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="flex items-center gap-2 rounded-md bg-raised px-3.5 py-2 text-sm font-extrabold shadow-[0_4px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none disabled:opacity-60"
    >
      {busy ? "Setting up…" : label} <ArrowRight className="size-4 text-brand" />
    </button>
  );
}
