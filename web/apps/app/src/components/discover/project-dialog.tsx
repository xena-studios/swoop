// A project from any site, in a large dialog over Discover: who made it and how it's doing,
// one main action (add it to an instance, or make an instance from a modpack), and tabs for
// the description, the gallery (with a lightbox), every version, changelogs and links. The
// screen keeps it in the address (`project`, `tab`), so it's linkable and Back closes it.
import { Tabs } from "@base-ui/react/tabs";
import { type UseQueryResult, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  BookOpen,
  Bug,
  CalendarClock,
  ChevronDown,
  Code,
  Download,
  ExternalLink,
  Globe,
  Heart,
  Images,
  Layers,
  type LucideIcon,
  MessagesSquare,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { CancelInstall } from "@/components/cancel-install";
import { InstanceCover } from "@/components/cover";
import { InstallButton } from "@/components/install-button";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  compactCount,
  contentQueries,
  type Fit,
  type Kind,
  kindNoun,
  sortFits,
} from "@/lib/content";
import {
  ago,
  type Channel,
  type DiscoverProject,
  type DiscoverVersion,
  defaultPackVersion,
  discoverQueries,
  filterVersions,
  gameSummary,
  handOffPack,
  installable,
  type Link,
  loaderName,
  openLink,
  type ProjectTab,
  packSource,
  type Source,
  sourceInfo,
} from "@/lib/discover";
import { loaderLabel } from "@/lib/format";
import { useLive } from "@/lib/live";
import { modpackQueries } from "@/lib/modpacks";
import { queries } from "@/lib/queries";
import { call, type Instance, wasCancelled } from "@/lib/swoop";
import { compareVersions } from "@/lib/versions";
import { Empty, LoaderChips, ProjectIcon, SourceBadge, Stat, selectClass } from "./bits";
import { Lightbox } from "./lightbox";

export function ProjectDialog({
  source,
  kind,
  id,
  tab,
  onTab,
  onClose,
  scope,
}: {
  source: Source;
  /** What Discover was browsing; the project's own kind wins once it's loaded. */
  kind: Kind;
  id: string;
  tab: ProjectTab | undefined;
  onTab: (tab: ProjectTab) => void;
  onClose: () => void;
  /** The instance Discover is adding to, picked first when the project fits it. */
  scope: string | null;
}) {
  const p = useQuery(discoverQueries.project(source, id, kind));
  const data = p.data;
  const realKind = data?.kind ?? kind;
  const versions = useQuery(discoverQueries.versions(source, id, realKind));
  const [shown, setShown] = useState<number | null>(null);
  const popup = useRef<HTMLDivElement>(null);

  const tabs: { value: ProjectTab; label: string; count?: number }[] = data
    ? [
        { value: "overview", label: "Overview" },
        ...(data.gallery.length > 0
          ? [{ value: "gallery" as const, label: "Gallery", count: data.gallery.length }]
          : []),
        { value: "versions", label: "Versions", count: versions.data?.length },
        ...(hasChangelog(source, data)
          ? [{ value: "changelog" as const, label: "Changelog" }]
          : []),
        ...(linksOf(data).length > 0 ? [{ value: "links" as const, label: "Links" }] : []),
      ]
    : [];
  const current: ProjectTab = tab && tabs.some((t) => t.value === tab) ? tab : "overview";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        // Focus starts on the dialog itself, not its close button; Tab goes on from there.
        initialFocus={popup}
        ref={popup}
        tabIndex={-1}
        // One scroller: the header scrolls away and the tabs stay at the top, so short
        // windows still have room to read.
        className="block h-[min(50rem,calc(100dvh-2rem))] w-[min(72rem,calc(100vw-2rem))] max-w-none gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-none"
      >
        <div className="sticky top-0 z-20 h-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-3 grid size-9 place-items-center rounded-md bg-popover text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
          >
            <X className="size-4.5" />
          </button>
        </div>
        {p.isPending ? (
          <HeaderSkeleton />
        ) : p.isError || !data ? (
          <div className="grid h-full place-items-center p-8">
            <DialogTitle className="sr-only">Project</DialogTitle>
            <Empty
              title="Couldn't load this"
              body={p.error?.message ?? "It isn't there any more."}
              action={
                <Button variant="secondary" onClick={() => void p.refetch()}>
                  Try again
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Header
              project={data}
              versions={versions.data}
              scope={scope}
              onVersions={() => onTab("versions")}
            />
            <Tabs.Root
              value={current}
              onValueChange={(v) => onTab(v as ProjectTab)}
              className="flex flex-col"
            >
              <Tabs.List
                aria-label="Project"
                className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-rule/70 bg-popover px-6 pr-16"
              >
                {tabs.map((t) => (
                  <Tabs.Tab
                    key={t.value}
                    value={t.value}
                    className="relative -mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-bold text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:rounded-md focus-visible:ring-3 focus-visible:ring-ring/45 data-active:border-foreground data-active:text-foreground"
                  >
                    {t.label}
                    {t.count !== undefined && t.count > 0 && (
                      <span className="rounded bg-sunken px-1.5 text-[0.6875rem] leading-4 tabular-nums">
                        {t.count}
                      </span>
                    )}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
              <div>
                <Tabs.Panel value="overview" className="p-6 outline-none">
                  <Overview
                    project={data}
                    onPicture={setShown}
                    onGallery={() => onTab("gallery")}
                  />
                </Tabs.Panel>
                <Tabs.Panel value="gallery" className="p-6 outline-none">
                  <Gallery project={data} onPicture={setShown} />
                </Tabs.Panel>
                <Tabs.Panel value="versions" className="p-6 outline-none">
                  <Versions project={data} versions={versions} scope={scope} />
                </Tabs.Panel>
                <Tabs.Panel value="changelog" className="p-6 outline-none">
                  <Changelog project={data} versions={versions.data} />
                </Tabs.Panel>
                <Tabs.Panel value="links" className="p-6 outline-none">
                  <LinksTab project={data} />
                </Tabs.Panel>
              </div>
            </Tabs.Root>
            <Lightbox
              images={data.gallery}
              index={shown}
              onIndex={setShown}
              onClose={() => setShown(null)}
              title={data.title}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function hasChangelog(source: Source, p: DiscoverProject): boolean {
  return (
    Boolean(p.changelog) || source === "modrinth" || source === "curseforge" || source === "ftb"
  );
}

// ---------- header ----------

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-hidden="true">
      <DialogTitle className="sr-only">Loading</DialogTitle>
      <div className="flex items-center gap-5">
        <div className="skeleton size-20 rounded-lg" />
        <div className="flex flex-1 flex-col gap-2.5">
          <div className="skeleton h-4 w-24 rounded" />
          <div className="skeleton h-8 w-2/3 rounded" />
          <div className="skeleton h-4 w-1/3 rounded" />
        </div>
      </div>
      <div className="skeleton h-10 w-96 max-w-full rounded" />
      <div className="skeleton h-64 rounded-xl" />
    </div>
  );
}

function byline(authors: string[]): string | null {
  if (authors.length === 0) return null;
  if (authors.length <= 3) return `by ${authors.join(", ")}`;
  return `by ${authors.slice(0, 3).join(", ")} and ${authors.length - 3} more`;
}

function Header({
  project,
  versions,
  scope,
  onVersions,
}: {
  project: DiscoverProject;
  versions: DiscoverVersion[] | undefined;
  scope: string | null;
  onVersions: () => void;
}) {
  const by = byline(project.authors);
  const updated = ago(project.updated);
  return (
    <header className="flex shrink-0 flex-wrap items-start gap-x-6 gap-y-4 px-6 pt-6 pb-5">
      <div className="flex min-w-0 flex-[1_1_24rem] items-start gap-5">
        <ProjectIcon src={project.icon_url} title={project.title} className="size-20 text-3xl" />
        <div className="min-w-0 flex-1 pr-10">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SourceBadge source={project.source} />
            <span className="pixel-label">{kindNoun[project.kind]}</span>
          </p>
          <DialogTitle className="mt-1.5 text-3xl leading-tight break-words">
            {project.title}
          </DialogTitle>
          {by && (
            <p
              className="mt-1 truncate text-sm text-muted-foreground"
              title={project.authors.join(", ")}
            >
              {by}
            </p>
          )}
          <DialogDescription className="sr-only">{project.summary}</DialogDescription>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {project.downloads > 0 && (
              <Stat icon={<Download />} value={compactCount(project.downloads)} label="downloads" />
            )}
            {project.follows !== null && (
              <Stat icon={<Heart />} value={compactCount(project.follows)} label="follows" />
            )}
            {updated && <Stat icon={<CalendarClock />} value={`Updated ${updated}`} label="" />}
            <LoaderChips loaders={project.loaders} max={4} />
            {project.game_versions.length > 0 && (
              <span
                className="text-xs font-semibold text-muted-foreground"
                title={project.game_versions.join(", ")}
              >
                Minecraft {gameSummary(project.game_versions)}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-stretch gap-2 max-sm:w-full sm:items-end sm:pt-8">
        {project.kind === "modpack" ? (
          <PackAction project={project} versions={versions} onVersions={onVersions} />
        ) : installable(project.source, project.kind) ? (
          <AddAction project={project} scope={scope} />
        ) : null}
      </div>
    </header>
  );
}

/** Which instance a project goes into: the one Discover adds to when it fits, else the first
 *  that does. */
function useTarget(project: DiscoverProject, scope: string | null) {
  const fits = useQuery(discoverQueries.fit(project.source, project.id, project.kind));
  const [picked, setPicked] = useState<string | null>(null);
  const ok = (fits.data ?? []).filter((f) => !f.reason);
  const target =
    (picked && fits.data?.find((f) => f.instance === picked)) ||
    ok.find((f) => f.instance === scope) ||
    ok[0] ||
    null;
  return { fits, target, setPicked };
}

function AddAction({ project, scope }: { project: DiscoverProject; scope: string | null }) {
  const navigate = useNavigate();
  const { fits, target, setPicked } = useTarget(project, scope);
  const instances = useQuery(queries.instances());
  if (fits.isPending) return <div className="skeleton h-10 w-72 rounded-md" aria-hidden="true" />;
  if (fits.isError)
    return <p className="max-w-xs text-sm text-muted-foreground">{fits.error.message}</p>;
  if ((instances.data ?? []).length === 0)
    return (
      <Button onClick={() => void navigate({ to: "/instances/new" })}>
        <Plus /> Make an instance first
      </Button>
    );
  const sorted = sortFits(fits.data ?? []);
  return (
    <>
      <div className="flex items-center gap-2 max-sm:flex-wrap">
        <InstancePicker
          fits={sorted}
          value={target?.instance ?? ""}
          onChange={setPicked}
          instances={instances.data ?? []}
        />
        {target && !target.reason ? (
          <InstallButton
            key={target.instance}
            source={project.source}
            instance={target.instance}
            project={project.id}
            title={project.title}
            kind={project.kind}
            installed={target.installed}
            size="md"
          />
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground sm:text-right">
        {target && !target.reason
          ? target.version_number
            ? `Gets ${target.version_number}, and anything it needs.`
            : "Adds anything it needs too."
          : "None of your instances can run this. Its versions say what it needs."}
      </p>
    </>
  );
}

function InstancePicker({
  fits,
  value,
  onChange,
  instances,
}: {
  fits: Fit[];
  value: string;
  onChange: (name: string) => void;
  instances: Instance[];
}) {
  const byName = new Map(instances.map((i) => [i.name, i]));
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="sr-only">Instance to add it to</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(selectClass, "h-10 max-w-64")}
      >
        {value === "" && <option value="">No instance fits</option>}
        {fits.map((f) => {
          const inst = byName.get(f.instance);
          const what = inst ? `${inst.game_version} ${loaderLabel[inst.loader]}` : "";
          return (
            <option key={f.instance} value={f.instance} disabled={Boolean(f.reason)}>
              {f.instance}
              {what ? ` (${what})` : ""}
              {f.reason ? `: ${f.reason}` : f.installed ? ": added" : ""}
            </option>
          );
        })}
      </select>
    </label>
  );
}

/** Instances this modpack manages (made from it), so the dialog can offer their updates. */
function managedBy(instances: Instance[], project: DiscoverProject): Instance[] {
  return instances.filter(
    (i) =>
      i.modpack &&
      (i.modpack.provider ?? "modrinth") === project.source &&
      i.modpack.project_id === project.id,
  );
}

function PackAction({
  project,
  versions,
  onVersions,
}: {
  project: DiscoverProject;
  versions: DiscoverVersion[] | undefined;
  onVersions: () => void;
}) {
  const create = useCreateFromPack(project);
  const instances = useQuery(queries.instances());
  const managed = managedBy(instances.data ?? [], project);
  const pick = versions ? defaultPackVersion(versions) : undefined;
  return (
    <>
      <Button
        size="lg"
        disabled={!pick || !packSource(project.source, project, pick)}
        onClick={() => pick && create(pick)}
      >
        <Layers /> Create instance
      </Button>
      <p className="text-xs text-muted-foreground sm:text-right">
        {pick ? (
          <>
            {pick.name}
            {pick.game_versions[0] ? ` for Minecraft ${pick.game_versions[0]}` : ""}.{" "}
            <button
              type="button"
              onClick={onVersions}
              className="font-semibold text-foreground underline-offset-2 hover:underline"
            >
              Other versions
            </button>
          </>
        ) : versions ? (
          "No versions to install."
        ) : (
          "Finding the newest version…"
        )}
      </p>
      {managed.map((inst) => (
        <ManagedRow key={inst.name} inst={inst} />
      ))}
    </>
  );
}

/** Opens the creator on its summary with this pack and version chosen. */
function useCreateFromPack(project: DiscoverProject) {
  const navigate = useNavigate();
  return (v: DiscoverVersion) => {
    const source = packSource(project.source, project, v);
    if (!source) return;
    handOffPack({
      source,
      title: project.title,
      version: v.name,
      game: v.game_versions[0] ?? project.game_versions[0] ?? null,
      loader: v.loaders[0] ?? project.loaders[0] ?? null,
      iconUrl: project.icon_url,
    });
    void navigate({ to: "/instances/new", search: { step: "customize", from: "discover" } });
  };
}

function ManagedRow({ inst }: { inst: Instance }) {
  const client = useQueryClient();
  const status = useQuery(modpackQueries.status(inst.name));
  const update = useMutation({
    mutationFn: () => call("modpack_update", { instance: inst.name }),
    onSuccess: async (r) => {
      await client.invalidateQueries({ queryKey: modpackQueries.status(inst.name).queryKey });
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      toast.success(
        `Updated ${inst.name}`,
        r.notes.join(" ") || "Your own mods and settings were kept.",
      );
    },
    onError: (e) => !wasCancelled(e) && toast.error(`Couldn't update ${inst.name}`, e.message),
  });
  const s = status.data;
  const installing = useLive(inst.name).state === "installing";
  return (
    <div className="flex items-center gap-2.5 rounded-md bg-sunken py-1.5 pr-1.5 pl-2 sm:max-w-80">
      <div className="size-7 shrink-0 overflow-hidden rounded">
        <InstanceCover inst={inst} className="size-full" bare />
      </div>
      <p className="min-w-0 flex-1 truncate text-xs">
        <span className="font-bold">{inst.name}</span>
        <span className="text-muted-foreground">
          {s?.update_available && s.latest
            ? ` · ${s.latest.name} is out`
            : s?.current
              ? ` · ${s.current}`
              : ""}
        </span>
      </p>
      {installing ? (
        <CancelInstall name={inst.name} />
      ) : s?.update_available ? (
        <Button size="sm" onClick={() => update.mutate()} disabled={update.isPending}>
          <RefreshCw /> {update.isPending ? "Updating" : "Update"}
        </Button>
      ) : (
        <span className="chip pr-1.5 text-xs text-muted-foreground">
          {status.isPending ? "Checking" : "Up to date"}
        </span>
      )}
    </div>
  );
}

// ---------- overview ----------

function Overview({
  project,
  onPicture,
  onGallery,
}: {
  project: DiscoverProject;
  onPicture: (i: number) => void;
  onGallery: () => void;
}) {
  const body = project.body.trim();
  return (
    <div className="flex gap-8 max-lg:flex-col">
      <div className="min-w-0 flex-1">
        {project.summary && project.summary !== body && (
          <p className="mb-4 text-base text-foreground">{project.summary}</p>
        )}
        {body ? (
          <Markdown
            source={body}
            className="max-w-[68ch] [&_img]:max-h-[28rem] [&_img]:object-contain"
          />
        ) : (
          <p className="text-sm text-muted-foreground">The author hasn't written a description.</p>
        )}
      </div>
      <aside className="flex w-64 shrink-0 flex-col gap-5 max-lg:w-full" aria-label="Details">
        {project.gallery.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              {project.gallery.slice(0, 4).map((g, i) => (
                <Thumb key={g.url} pic={g} index={i} onOpen={onPicture} small />
              ))}
            </div>
            {project.gallery.length > 4 && (
              <button
                type="button"
                onClick={onGallery}
                className="self-start text-xs font-bold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                All {project.gallery.length} pictures
              </button>
            )}
          </div>
        )}
        <Facts project={project} />
      </aside>
    </div>
  );
}

function Facts({ project }: { project: DiscoverProject }) {
  const rows: [string, ReactNode][] = [];
  if (project.categories.length)
    rows.push([
      "Categories",
      <span key="c" className="flex flex-wrap gap-1.5">
        {project.categories.map((c) => (
          <span key={c} className="rounded-[5px] bg-sunken px-1.5 py-0.5 text-xs font-semibold">
            {c.charAt(0).toUpperCase() + c.slice(1).replace(/-/g, " ")}
          </span>
        ))}
      </span>,
    ]);
  if (project.loaders.length)
    rows.push(["Loaders", project.loaders.map((l) => loaderName[l] ?? l).join(", ")]);
  if (project.game_versions.length)
    rows.push([
      "Minecraft",
      <span key="g" title={project.game_versions.join(", ")}>
        {versionRange(project.game_versions)}
      </span>,
    ]);
  if (project.updated)
    rows.push([
      "Updated",
      new Date(project.updated).toLocaleDateString(undefined, { dateStyle: "medium" }),
    ]);
  if (project.license) rows.push(["License", project.license.name || project.license.id]);
  if (project.downloads > 0) rows.push(["Downloads", project.downloads.toLocaleString()]);
  return (
    <dl className="flex flex-col gap-3">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-1">
          <dt className="pixel-label">{k}</dt>
          <dd className="text-sm">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "1.16.5 to 26.4 (24 versions)" for many, the list for a few. */
function versionRange(games: string[]): string {
  const releases = games.filter((g) => /^\d+(\.\d+)*$/.test(g));
  const list = releases.length ? releases : games;
  if (list.length <= 4) return list.join(", ");
  const sorted = [...list].sort(compareVersions);
  return `${sorted[0]} to ${sorted.at(-1)} (${list.length} versions)`;
}

// ---------- gallery ----------

function Thumb({
  pic,
  index,
  onOpen,
  small,
}: {
  pic: DiscoverProject["gallery"][number];
  index: number;
  onOpen: (i: number) => void;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      aria-label={`Open picture ${index + 1}${pic.title ? `: ${pic.title}` : ""}`}
      className="group/thumb relative block aspect-video w-full overflow-hidden rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)] outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
    >
      <img
        src={pic.thumb ?? pic.url}
        alt=""
        loading="lazy"
        decoding="async"
        className="size-full object-cover transition-transform duration-300 ease-[var(--ease-out)] group-hover/thumb:scale-[1.03]"
      />
      {!small && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center bg-black/0 text-white opacity-0 transition-[opacity,background-color] duration-200 group-hover/thumb:bg-black/25 group-hover/thumb:opacity-100">
          <Images className="size-6" />
        </span>
      )}
    </button>
  );
}

function Gallery({
  project,
  onPicture,
}: {
  project: DiscoverProject;
  onPicture: (i: number) => void;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-4 gap-y-5">
      {project.gallery.map((g, i) => (
        <li key={g.url} className="flex min-w-0 flex-col gap-2">
          <Thumb pic={g} index={i} onOpen={onPicture} />
          {(g.title || g.description) && (
            <div className="min-w-0 px-0.5">
              {g.title && <p className="truncate text-sm font-bold">{g.title}</p>}
              {g.description && (
                <p className="line-clamp-2 text-xs text-muted-foreground">{g.description}</p>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

// ---------- versions ----------

const CHANNELS: Channel[] = ["release", "beta", "alpha"];
const PAGE = 40;

function Versions({
  project,
  versions,
  scope,
}: {
  project: DiscoverProject;
  versions: UseQueryResult<DiscoverVersion[]>;
  scope: string | null;
}) {
  const add = installable(project.source, project.kind);
  const pack = project.kind === "modpack";
  const instances = useQuery(queries.instances());
  const { target } = useTarget(project, scope);
  const inst = add && target ? instances.data?.find((i) => i.name === target.instance) : undefined;
  const all = versions.data ?? [];
  const games = [...new Set(all.flatMap((v) => v.game_versions))].sort((a, b) =>
    compareVersions(b, a),
  );
  const loaders = [...new Set(all.flatMap((v) => v.loaders))];
  // The versions the instance being added to can run, when there are any; else all of them.
  const [game, setGame] = useState<string | null | undefined>(undefined);
  const effectiveGame =
    game !== undefined
      ? game
      : inst && games.includes(inst.game_version)
        ? inst.game_version
        : null;
  const [loader, setLoader] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const create = useCreateFromPack(project);
  const items = useQuery({ ...contentQueries.list(inst?.name ?? ""), enabled: Boolean(inst) });
  const installedVersion = items.data?.find((i) => i.project_id === project.id)?.version_id;

  if (versions.isPending)
    return (
      <div className="flex flex-col gap-2" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-16 rounded-lg" />
        ))}
      </div>
    );
  if (versions.isError)
    return <Empty title="Couldn't load the versions" body={versions.error.message} />;

  const list = filterVersions(all, { game: effectiveGame, loader, channel });
  const fitsTarget = (v: DiscoverVersion) =>
    inst &&
    v.game_versions.includes(inst.game_version) &&
    (project.kind !== "mod" ||
      v.loaders.includes(inst.loader) ||
      (inst.loader === "quilt" && v.loaders.includes("fabric")));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Minecraft version"
          value={effectiveGame}
          onChange={(v) => setGame(v)}
          any="Every Minecraft version"
          options={games.map((g) => ({ value: g, label: g }))}
        />
        {loaders.length > 1 && (
          <FilterSelect
            label="Loader"
            value={loader}
            onChange={setLoader}
            any="Every loader"
            options={loaders.map((l) => ({ value: l, label: loaderName[l] ?? l }))}
          />
        )}
        {new Set(all.map((v) => v.channel)).size > 1 && (
          <FilterSelect
            label="Channel"
            value={channel}
            onChange={(c) => setChannel(c as Channel | null)}
            any="Releases and betas"
            options={CHANNELS.map((c) => ({ value: c, label: channelLabel[c] }))}
          />
        )}
        <p className="pixel-label ml-auto" aria-live="polite">
          {list.length} of {all.length}
        </p>
      </div>
      {add && inst && (
        <p className="text-xs text-muted-foreground">
          Adding to {inst.name}. Versions it can't run can't be added.
        </p>
      )}
      {list.length === 0 ? (
        <Empty
          title="No versions match"
          body="Try another Minecraft version or loader."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setGame(null);
                setLoader(null);
                setChannel(null);
              }}
            >
              Show every version
            </Button>
          }
        />
      ) : (
        <ul className="chunky flex flex-col divide-y divide-rule/60">
          {list.slice(0, limit).map((v) => (
            <li key={v.id} className="flex items-center gap-4 px-5 py-3 max-sm:flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-bold">{v.name}</span>
                  {v.channel !== "release" && (
                    <span
                      className={cn(
                        "chip text-xs",
                        v.channel === "alpha" ? "text-danger-text" : "text-warn",
                      )}
                    >
                      {v.channel}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {v.game_versions.length > 0 && (
                    <span title={v.game_versions.join(", ")}>{gameSummary(v.game_versions)}</span>
                  )}
                  <LoaderChips loaders={v.loaders} />
                  {v.published && (
                    <span>
                      {new Date(v.published).toLocaleDateString(undefined, { dateStyle: "medium" })}
                    </span>
                  )}
                </p>
              </div>
              {add && inst ? (
                fitsTarget(v) ? (
                  <InstallButton
                    source={project.source}
                    instance={inst.name}
                    project={project.id}
                    title={project.title}
                    kind={project.kind}
                    version={v.id}
                    installed={installedVersion === v.id}
                    label="Install"
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">Not for {inst.name}</span>
                )
              ) : pack ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!packSource(project.source, project, v)}
                  onClick={() => create(v)}
                  aria-label={`Create an instance from ${v.name}`}
                >
                  <Layers /> Create
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && (
        <Button
          variant="secondary"
          className="self-center"
          onClick={() => setLimit((l) => l + PAGE)}
        >
          Show more ({list.length - limit} left)
        </Button>
      )}
    </div>
  );
}

const channelLabel: Record<Channel, string> = {
  release: "Releases only",
  beta: "Betas only",
  alpha: "Alphas only",
};

function FilterSelect({
  label,
  value,
  onChange,
  any,
  options,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  any: string;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex min-w-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(selectClass, "max-w-56")}
      >
        <option value="">{any}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// ---------- changelog ----------

function Changelog({
  project,
  versions,
}: {
  project: DiscoverProject;
  versions: DiscoverVersion[] | undefined;
}) {
  if (project.changelog) return <Markdown source={project.changelog} className="max-w-[68ch]" />;
  if (!versions)
    return (
      <div className="flex flex-col gap-2" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-14 rounded-lg" />
        ))}
      </div>
    );
  if (versions.length === 0)
    return <p className="text-sm text-muted-foreground">No versions yet.</p>;
  return (
    <ul className="flex max-w-[76ch] flex-col gap-2">
      {versions.slice(0, 20).map((v, i) => (
        <ChangelogEntry key={v.id} project={project} version={v} open={i === 0} />
      ))}
    </ul>
  );
}

function ChangelogEntry({
  project,
  version,
  open: startOpen,
}: {
  project: DiscoverProject;
  version: DiscoverVersion;
  open: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const inline = version.changelog !== undefined;
  const fetched = useQuery({
    ...discoverQueries.changelog(project.source, project.id, version.id),
    enabled: open && !inline,
  });
  const text = inline ? version.changelog : fetched.data;
  return (
    <li className="chunky overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-5 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-bold">{version.name}</span>
        {version.channel !== "release" && (
          <span className="chip text-xs text-warn">{version.channel}</span>
        )}
        {version.published && (
          <span className="shrink-0 text-xs text-muted-foreground">
            {new Date(version.published).toLocaleDateString(undefined, { dateStyle: "medium" })}
          </span>
        )}
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 ease-[var(--ease-out)]",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="border-t border-rule/60 px-5 py-3">
          {!inline && fetched.isPending ? (
            <div className="skeleton h-12 rounded" aria-hidden="true" />
          ) : !inline && fetched.isError ? (
            <p className="text-sm text-muted-foreground">{fetched.error.message}</p>
          ) : text ? (
            <Markdown source={text} />
          ) : (
            <p className="text-sm text-muted-foreground">No notes for this version.</p>
          )}
        </div>
      )}
    </li>
  );
}

// ---------- links ----------

function linksOf(p: DiscoverProject): (Link & { icon: LucideIcon; note?: string })[] {
  const l = p.links;
  const out: (Link & { icon: LucideIcon; note?: string })[] = [];
  if (l.page)
    out.push({ label: `On ${sourceInfo(p.source).label}`, url: l.page, icon: ExternalLink });
  if (l.source) out.push({ label: "Source code", url: l.source, icon: Code });
  if (l.issues) out.push({ label: "Report a problem", url: l.issues, icon: Bug });
  if (l.wiki) out.push({ label: "Wiki", url: l.wiki, icon: BookOpen });
  if (l.discord) out.push({ label: "Discord", url: l.discord, icon: MessagesSquare });
  for (const d of l.donate) out.push({ label: `Support on ${d.label}`, url: d.url, icon: Heart });
  for (const o of l.other) out.push({ label: o.label, url: o.url, icon: Globe });
  return out;
}

function LinksTab({ project }: { project: DiscoverProject }) {
  return (
    <ul className="grid max-w-3xl grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
      {linksOf(project).map((l) => (
        <li key={`${l.label}${l.url}`}>
          <button
            type="button"
            onClick={() => openLink(l.url)}
            className="chunky press flex w-full items-center gap-3 p-4 text-left outline-none transition-[translate,box-shadow,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_3%)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-[0_2px_0_var(--color-edge)]"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-sunken [&_svg]:size-4.5">
              <l.icon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{l.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{hostOf(l.url)}</span>
            </span>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
