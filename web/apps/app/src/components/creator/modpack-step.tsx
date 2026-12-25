// The modpack step: search a site, pick a pack, then one of its versions.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Download, FileArchive, Heart, Package, Search, Upload } from "lucide-react";
import { type ReactNode, useDeferredValue, useEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { type ChosenPack, packLoader } from "@/components/creator/choices";
import { Segmented } from "@/components/segmented";
import type { PackProvider } from "@/components/start-chooser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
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
import { queries } from "@/lib/queries";
import { settingsLink } from "@/lib/settings-link";
import { call, type PackHit } from "@/lib/swoop";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Browse one site's modpacks: a switch between sites (Modrinth first), search, results, and
 *  the picked pack's versions. `?provider=` (from the start screen) picks the site. */
export function ModpackStep({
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
        "chunky press flex gap-4 p-4 text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-75",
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
        ["a", "b", "c", "d", "e", "f"].map((k) => <div key={k} className="chunky skeleton h-24" />)}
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
    if (!file)
      return void toast.error(
        "Swoop can't install that version",
        `${v.name} has no modpack file. Pick another version.`,
      );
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
