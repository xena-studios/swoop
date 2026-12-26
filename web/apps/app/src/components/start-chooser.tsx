// "New instance", the creator's first screen (docs/ux-plan.md §3, docs/instances.md). The quick
// starts make a Swoop instance straight away and start installing it; everything else opens the
// step for that source. The first start sets up its own (components/onboarding.tsx).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";
import atlauncher from "@/assets/brands/atlauncher.png";
import curseforge from "@/assets/brands/curseforge.svg";
import ftb from "@/assets/brands/ftb.png";
import modrinth from "@/assets/brands/modrinth.svg";
import technic from "@/assets/brands/technic.png";
import { CancelInstall } from "@/components/cancel-install";
import { ImportDialog } from "@/components/import-dialog";
import { Logo, PixelArt } from "@/components/pixel";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { ExplainedError } from "@/lib/errors";
import { percent } from "@/lib/format";
import { ICONS } from "@/lib/icons";
import { useLive } from "@/lib/live";
import { LOADER_MARKS } from "@/lib/marks";
import { installSwoop } from "@/lib/pack";
import { signInLink, usePlayer } from "@/lib/player";
import { playFailed } from "@/lib/power";
import { queries } from "@/lib/queries";
import { saveSelected } from "@/lib/selected";
import { call, type Instance, type LoaderId, wasCancelled } from "@/lib/swoop";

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
    mutationFn: async ({ name, game }: { name: string; game: string }) => {
      const inst = await installSwoop({
        name,
        game,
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
    start: (game: string, label: string) => {
      if (needsSignIn) return void navigate(signInLink);
      mutation.mutate({ name: freeName(label, instances.data ?? []), game });
    },
  };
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

const loaderIcon = (id: keyof typeof LOADER_MARKS) => <Brand {...LOADER_MARKS[id]} />;

const LOADERS: { id: LoaderId; title: string; body: string; icon: ReactNode }[] = [
  {
    id: "fabric",
    title: "Fabric",
    body: "Light and fast, every version",
    icon: loaderIcon("fabric"),
  },
  {
    id: "quilt",
    title: "Quilt",
    body: "A Fabric fork that runs Fabric mods",
    icon: loaderIcon("quilt"),
  },
  {
    id: "neoforge",
    title: "NeoForge",
    body: "Forge's successor, 1.20.2 and up",
    icon: loaderIcon("neoforge"),
  },
  {
    id: "forge",
    title: "Forge",
    body: "The classic loader for big packs",
    icon: loaderIcon("forge"),
  },
  {
    id: "ornithe",
    title: "Ornithe",
    body: "Fabric for 1.14.4 and older",
    icon: loaderIcon("ornithe"),
  },
  {
    id: "babric",
    title: "Babric",
    body: "Mods for Beta 1.7.3",
    icon: loaderIcon("babric"),
  },
  {
    id: "liteloader",
    title: "LiteLoader",
    body: "Light mods, 1.8 to 1.12.2",
    icon: loaderIcon("liteloader"),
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

/** "New instance": Swoop, plain Minecraft, every modpack site and every mod loader. */
export function SourceChooser({
  onPick,
  entering,
}: {
  onPick: (kind: SourceKind, pick?: SourcePick) => void;
  entering: boolean;
}) {
  const navigate = useNavigate();
  const quick = useQuickPlay();
  const versions = useQuery(queries.versions());
  const latest = versions.data?.find((v) => v.kind === "release")?.id;
  const [importing, setImporting] = useState(false);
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
          icon: <Logo className="size-7" />,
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
          onClick={() => quick.start("1.8.9", "PvP 1.8.9")}
        />
        {latest && (
          <QuickChip
            label={`Latest (${latest})`}
            busy={quick.isPending && quick.variables?.game === latest}
            onClick={() => quick.start(latest, `Minecraft ${latest}`)}
          />
        )}
        {quick.isPending && quick.variables && <CancelInstall name={quick.variables.name} />}
      </div>
      <SourceGroups groups={groups} entering={entering} />
      <ImportDialog open={importing} onOpenChange={setImporting} />
    </div>
  );
}

/** Every source, site and loader as a row. */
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
        The names and logos of mod loaders and modpack sites belong to their owners. Swoop isn't
        affiliated with them.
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
      className="press flex items-center gap-2 rounded-md bg-raised px-3.5 py-2 text-sm font-extrabold shadow-[0_4px_0_var(--color-edge)] outline-none transition-[background-color,translate,box-shadow] duration-100 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none disabled:opacity-60"
    >
      {busy ? "Setting up…" : label} <ArrowRight className="size-4 text-brand" />
    </button>
  );
}
