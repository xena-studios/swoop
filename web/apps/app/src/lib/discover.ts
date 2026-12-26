// Discover: one shape for every site the screen browses. Modrinth comes through its own
// content commands (lib/content.ts); CurseForge, FTB, ATLauncher and Technic through the
// desktop's discover commands (crates/swoop-desktop/src/discover.rs, swoop-core
// discover.rs). Both are mapped to the types below, so the screen and the project dialog
// never care where a project is from. In a plain browser they run on lib/fake/discover.ts.
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "@/components/ui/toast";
import {
  categoryChips,
  content,
  type Fit,
  type Item,
  type Kind,
  type Plan,
  type Project,
  type SearchHit,
  type Sort,
  type Version,
} from "./content";
import { discoverFake } from "./fake/lazy";
import { type PackProvider, PROVIDERS, type ProviderInfo } from "./modpacks";
import { call, inDesktop, type PackSource } from "./swoop";

export type Source = PackProvider;

// ---------- the desktop's discover commands (swoop-core discover.rs) ----------

/** A search result from a site other than Modrinth (swoop-core `discover::Hit`). */
export interface RawHit {
  provider: Source;
  id: string;
  kind: Kind;
  title: string;
  description: string;
  icon_url: string | null;
  author: string | null;
  downloads: number;
  /** Unix seconds. */
  updated: number | null;
  game_versions: string[];
  loaders: string[];
  categories: string[];
  url: string | null;
}

export interface RawPage {
  hits: RawHit[];
  offset: number;
  total: number;
}

export interface Link {
  label: string;
  url: string;
}

export interface Links {
  page: string | null;
  source: string | null;
  issues: string | null;
  wiki: string | null;
  discord: string | null;
  donate: Link[];
  other: Link[];
}

export interface Picture {
  url: string;
  thumb: string | null;
  title: string | null;
  description: string | null;
}

/** swoop-core `discover::Details`. */
export interface RawDetails {
  provider: Source;
  id: string;
  kind: Kind;
  title: string;
  summary: string;
  body: string;
  icon_url: string | null;
  authors: string[];
  downloads: number;
  updated: number | null;
  game_versions: string[];
  loaders: string[];
  categories: string[];
  gallery: Picture[];
  links: Links;
  changelog: string | null;
}

/** swoop-core `discover::Release`. */
export interface RawRelease {
  id: string;
  name: string;
  game_versions: string[];
  loaders: string[];
  channel: Channel;
  published: number | null;
}

export interface Category {
  id: string;
  name: string;
}

export interface RawQuery {
  query: string;
  kind: Kind;
  game: string | null;
  loader: string | null;
  category: string | null;
  sort: Sort | null;
  offset: number;
  limit: number;
}

interface Commands {
  discover_search: [{ source: Source; query: RawQuery }, RawPage];
  discover_project: [{ source: Source; id: string; kind: Kind }, RawDetails];
  discover_versions: [{ source: Source; id: string; kind: Kind }, RawRelease[]];
  discover_changelog: [{ source: Source; id: string; version: string }, string | null];
  discover_categories: [{ source: Source; kind: Kind }, Category[]];
  discover_fit: [{ source: Source; project: string }, Fit[]];
  discover_plan: [
    { source: Source; instance: string; project: string; version?: string | null },
    Plan,
  ];
  discover_install: [
    { source: Source; instance: string; project: string; version?: string | null },
    Item[],
  ];
}
export type DiscoverCommand = keyof Commands;

export async function discover<C extends DiscoverCommand>(
  command: C,
  args: Commands[C][0],
): Promise<Commands[C][1]> {
  try {
    if (!inDesktop) return (await discoverFake.call(command, args)) as Commands[C][1];
    return await invoke<Commands[C][1]>(command, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

// ---------- what the screen works with ----------

export type Channel = "release" | "beta" | "alpha";

export interface DiscoverHit {
  source: Source;
  id: string;
  kind: Kind;
  title: string;
  author: string | null;
  description: string;
  icon_url: string | null;
  downloads: number;
  /** Modrinth's follows; null where a site doesn't count them. */
  follows: number | null;
  /** Milliseconds. */
  updated: number | null;
  game_versions: string[];
  loaders: string[];
  categories: string[];
}

export interface DiscoverPage {
  hits: DiscoverHit[];
  offset: number;
  total: number;
}

export interface DiscoverProject {
  source: Source;
  id: string;
  kind: Kind;
  title: string;
  summary: string;
  /** Markdown or HTML, sanitised by components/markdown.tsx. */
  body: string;
  icon_url: string | null;
  authors: string[];
  downloads: number;
  follows: number | null;
  /** Milliseconds. */
  updated: number | null;
  game_versions: string[];
  loaders: string[];
  categories: string[];
  license: { id: string; name: string; url: string | null } | null;
  gallery: Picture[];
  links: Links;
  /** One changelog for the whole project (Technic's news). */
  changelog: string | null;
}

export interface DiscoverVersion {
  id: string;
  name: string;
  game_versions: string[];
  loaders: string[];
  channel: Channel;
  /** Milliseconds. */
  published: number | null;
  /** Modrinth sends it with the version; elsewhere it's fetched when opened (undefined). */
  changelog?: string | null;
  /** Modrinth modpacks: the .mrpack, for the creator. */
  file?: { url: string; sha1: string | null } | null;
}

export interface DiscoverQuery {
  query: string;
  kind: Kind;
  game: string | null;
  loader: string | null;
  category: string | null;
  sort: Sort | null;
}

/** What each site has and which filters it understands. */
export interface SourceInfo extends ProviderInfo {
  kinds: Kind[];
  /** Sorts it supports; empty means it has one order of its own. */
  sorts: Sort[];
  /** Kinds where the loader filter applies. */
  loaderKinds: Kind[];
  /** Whether it can filter by category. */
  categories: boolean;
  /** Short name for its badge. */
  badge: string;
}

const ALL_KINDS: Kind[] = ["modpack", "mod", "resourcepack", "shader"];

export const SOURCES: SourceInfo[] = PROVIDERS.map((p): SourceInfo => {
  switch (p.id) {
    case "modrinth":
      return {
        ...p,
        kinds: ALL_KINDS,
        sorts: ["relevance", "downloads", "follows", "newest", "updated"],
        loaderKinds: ["mod", "modpack"],
        categories: true,
        badge: "Modrinth",
      };
    case "curseforge":
      return {
        ...p,
        kinds: ALL_KINDS,
        sorts: ["relevance", "downloads", "newest", "updated"],
        loaderKinds: ["mod", "modpack"],
        categories: true,
        badge: "CurseForge",
      };
    default:
      return {
        ...p,
        kinds: ["modpack"],
        sorts: [],
        loaderKinds: [],
        categories: false,
        badge: p.label,
      };
  }
});

export function sourceInfo(id: Source): SourceInfo {
  return SOURCES.find((s) => s.id === id) ?? (SOURCES[0] as SourceInfo);
}

/** Where a project can be installed straight into an instance (not a modpack, and from a
 *  site Swoop installs single projects from). */
export function installable(source: Source, kind: Kind): boolean {
  return kind !== "modpack" && (source === "modrinth" || source === "curseforge");
}

// ---------- mapping ----------

const ms = (secs: number | null | undefined) => (secs ? secs * 1000 : null);
const isoMs = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(t) ? null : t;
};

/** Modrinth's tags mix loaders into categories: split them back out. */
const LOADER_TAGS = new Set([
  "fabric",
  "forge",
  "neoforge",
  "quilt",
  "liteloader",
  "legacy-fabric",
  "ornithe",
  "babric",
  "iris",
  "optifine",
  "minecraft",
  "canvas",
  "vanilla",
]);

export function fromModrinthHit(h: SearchHit): DiscoverHit {
  return {
    source: "modrinth",
    id: h.project_id,
    kind: h.project_type,
    title: h.title,
    author: h.author || null,
    description: h.description,
    icon_url: h.icon_url,
    downloads: h.downloads,
    follows: h.follows,
    updated: isoMs(h.date_modified),
    game_versions: [...h.versions].reverse(),
    loaders: h.categories.filter((c) => LOADER_TAGS.has(c) && c !== "minecraft"),
    categories: h.display_categories.filter((c) => !LOADER_TAGS.has(c)),
  };
}

export function fromRawHit(h: RawHit): DiscoverHit {
  return {
    source: h.provider,
    id: h.id,
    kind: h.kind,
    title: h.title,
    author: h.author,
    description: h.description,
    icon_url: h.icon_url,
    downloads: h.downloads,
    follows: null,
    updated: ms(h.updated),
    game_versions: h.game_versions,
    loaders: h.loaders,
    categories: h.categories,
  };
}

export function fromModrinthProject(p: Project): DiscoverProject {
  const links: Links = {
    page: `https://modrinth.com/${p.project_type}/${p.slug}`,
    source: p.source_url,
    issues: p.issues_url,
    wiki: p.wiki_url,
    discord: p.discord_url,
    donate: (p.donation_urls ?? []).map((d) => ({ label: d.platform || "Donate", url: d.url })),
    other: [],
  };
  return {
    source: "modrinth",
    id: p.id,
    kind: p.project_type,
    title: p.title,
    summary: p.description,
    body: p.body,
    icon_url: p.icon_url,
    authors: p.authors ?? [],
    downloads: p.downloads,
    follows: p.followers,
    updated: isoMs(p.updated),
    game_versions: [...p.game_versions].reverse(),
    loaders: p.loaders.filter((l) => l !== "minecraft"),
    categories: p.categories.filter((c) => !LOADER_TAGS.has(c)),
    license: p.license,
    gallery: [...p.gallery]
      .sort((a, b) => Number(b.featured) - Number(a.featured))
      .map((g) => ({ url: g.url, thumb: null, title: g.title, description: g.description })),
    links,
    changelog: null,
  };
}

export function fromRawDetails(d: RawDetails): DiscoverProject {
  return {
    source: d.provider,
    id: d.id,
    kind: d.kind,
    title: d.title,
    summary: d.summary,
    body: d.body,
    icon_url: d.icon_url,
    authors: d.authors,
    downloads: d.downloads,
    follows: null,
    updated: ms(d.updated),
    game_versions: d.game_versions,
    loaders: d.loaders,
    categories: d.categories,
    license: null,
    gallery: d.gallery,
    links: d.links,
    changelog: d.changelog,
  };
}

const channelOf = (t: string): Channel => (t === "beta" || t === "alpha" ? t : "release");

export function fromModrinthVersion(v: Version): DiscoverVersion {
  const pack =
    v.files.find((f) => f.primary && f.filename.endsWith(".mrpack")) ??
    v.files.find((f) => f.filename.endsWith(".mrpack"));
  return {
    id: v.id,
    name: v.version_number || v.name,
    game_versions: [...v.game_versions].reverse(),
    loaders: v.loaders.filter((l) => l !== "minecraft"),
    channel: channelOf(v.version_type),
    published: isoMs(v.date_published),
    changelog: v.changelog ?? null,
    file: pack ? { url: pack.url, sha1: pack.hashes?.sha1 ?? null } : null,
  };
}

export function fromRawRelease(r: RawRelease): DiscoverVersion {
  return {
    id: r.id,
    name: r.name,
    game_versions: r.game_versions,
    loaders: r.loaders,
    channel: channelOf(r.channel),
    published: ms(r.published),
  };
}

// ---------- queries ----------

const PAGE = 20;

async function searchPage(source: Source, q: DiscoverQuery, offset: number): Promise<DiscoverPage> {
  if (source === "modrinth") {
    const page = await content("content_search", {
      query: {
        query: q.query,
        kind: q.kind,
        game: q.game,
        loader: q.loader,
        categories: q.category ? [q.category] : [],
        sort: q.sort,
        offset,
        limit: PAGE,
      },
    });
    return { hits: page.hits.map(fromModrinthHit), offset: page.offset, total: page.total_hits };
  }
  const page = await discover("discover_search", {
    source,
    query: { ...q, offset, limit: PAGE },
  });
  return { hits: page.hits.map(fromRawHit), offset: page.offset, total: page.total };
}

/** The next page's offset, or undefined when every result is loaded. */
export function nextPage(page: DiscoverPage): number | undefined {
  const next = page.offset + page.hits.length;
  return page.hits.length > 0 && next < page.total ? next : undefined;
}

export const discoverQueries = {
  search: (source: Source, q: DiscoverQuery) =>
    infiniteQueryOptions({
      queryKey: ["discover-search", source, q],
      queryFn: ({ pageParam }) => searchPage(source, q, pageParam),
      initialPageParam: 0,
      getNextPageParam: nextPage,
      staleTime: 5 * 60_000,
      retry: false,
    }),
  project: (source: Source, id: string, kind: Kind) =>
    queryOptions({
      queryKey: ["discover-project", source, id],
      queryFn: async () =>
        source === "modrinth"
          ? fromModrinthProject(await content("content_project", { project: id }))
          : fromRawDetails(await discover("discover_project", { source, id, kind })),
      staleTime: 10 * 60_000,
      retry: false,
    }),
  versions: (source: Source, id: string, kind: Kind) =>
    queryOptions({
      queryKey: ["discover-versions", source, id],
      queryFn: async (): Promise<DiscoverVersion[]> =>
        source === "modrinth"
          ? (await content("content_versions", { project: id })).map(fromModrinthVersion)
          : (await discover("discover_versions", { source, id, kind })).map(fromRawRelease),
      staleTime: 10 * 60_000,
    }),
  changelog: (source: Source, id: string, version: string) =>
    queryOptions({
      queryKey: ["discover-changelog", source, id, version],
      queryFn: () => discover("discover_changelog", { source, id, version }),
      staleTime: 30 * 60_000,
    }),
  categories: (source: Source, kind: Kind) =>
    queryOptions({
      queryKey: ["discover-categories", source, kind],
      queryFn: async (): Promise<Category[]> =>
        source === "modrinth"
          ? categoryChips[kind].map((c) => ({ id: c.id, name: c.label }))
          : source === "curseforge"
            ? discover("discover_categories", { source, kind })
            : [],
      staleTime: 60 * 60_000,
      retry: false,
    }),
  /** Which instances a project fits (Modrinth through content_fit). */
  fit: (source: Source, project: string, kind: Kind) =>
    queryOptions({
      queryKey: ["content-fit", project],
      queryFn: () =>
        source === "curseforge"
          ? discover("discover_fit", { source, project })
          : content("content_fit", { project, kind }),
      staleTime: 60_000,
    }),
};

// ---------- installing ----------

/** Plan, then install a project (and what it needs) into an instance. Fails before any
 *  download on conflicts or missing dependencies. */
export async function installProject(
  source: Source,
  instance: string,
  project: string,
  version?: string | null,
): Promise<Plan> {
  const args = { instance, project, version: version ?? null };
  const plan =
    source === "curseforge"
      ? await discover("discover_plan", { source, ...args })
      : await content("content_plan", args);
  if (plan.conflicts.length) throw new Error(plan.conflicts.join(". "));
  if (plan.missing.length) throw new Error(`Nothing available for ${plan.missing.join(", ")}`);
  if (plan.already_installed) return plan;
  if (source === "curseforge") await discover("discover_install", { source, ...args });
  else await content("content_install", args);
  return plan;
}

/** The pack source the creator installs from, for one version of a modpack. */
export function packSource(
  source: Source,
  project: { id: string; title: string },
  v: DiscoverVersion,
): PackSource | null {
  if (source === "modrinth") {
    if (!v.file) return null;
    return {
      kind: "modrinth",
      url: v.file.url,
      sha1: v.file.sha1,
      label: `${project.title} ${v.name}`,
      project: project.id,
      version: v.id,
    };
  }
  return {
    kind: "provider",
    provider: source,
    pack: project.id,
    version: v.id,
    label: `${project.title} ${v.name}`,
  };
}

/** The pack Discover hands to the creator (routes/creator.tsx reads it once). */
export interface PackHandoff {
  source: PackSource;
  title: string;
  version: string;
  game: string | null;
  loader: string | null;
  iconUrl: string | null;
}

const HANDOFF = "swoop-discover-pack";

export function handOffPack(pack: PackHandoff) {
  try {
    sessionStorage.setItem(HANDOFF, JSON.stringify(pack));
  } catch {
    // Private mode: the creator starts on the modpack step instead.
  }
}

export function readPackHandoff(): PackHandoff | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF);
    return raw ? (JSON.parse(raw) as PackHandoff) : null;
  } catch {
    return null;
  }
}

export function clearPackHandoff() {
  try {
    sessionStorage.removeItem(HANDOFF);
  } catch {
    // Nothing to clear.
  }
}

/** The version a modpack's Create button uses: the newest release, else the newest. */
export function defaultPackVersion(versions: DiscoverVersion[]): DiscoverVersion | undefined {
  return versions.find((v) => v.channel === "release") ?? versions[0];
}

// ---------- small helpers ----------

/** Open a link in the player's browser. Plain http goes over https: the app opens only
 *  https links. */
export function openLink(url: string) {
  const safe = url.replace(/^http:\/\//i, "https://");
  if (!inDesktop) {
    window.open(safe, "_blank", "noopener,noreferrer");
    return;
  }
  void call("open_url", { url: safe }).catch((e: Error) =>
    toast.error("Couldn't open that link", e.message),
  );
}

/** "3 days ago", "2 months ago", "today". */
export function ago(when: number | null, now = Date.now()): string | null {
  if (!when) return null;
  const days = Math.floor((now - when) / 86_400_000);
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  if (days < 31) return `${days} days ago`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  const years = Math.floor(days / 365.25);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

/** "1.21.4", "1.20.1 – 1.21.4", "1.8.9 and 12 more": the newest first in, a short summary. */
export function gameSummary(games: string[]): string {
  if (games.length === 0) return "";
  if (games.length <= 2) return games.join(", ");
  return `${games[0]} and ${games.length - 1} more`;
}

export const loaderName: Record<string, string> = {
  fabric: "Fabric",
  forge: "Forge",
  neoforge: "NeoForge",
  quilt: "Quilt",
  "legacy-fabric": "Legacy Fabric",
  iris: "Iris",
  optifine: "OptiFine",
  liteloader: "LiteLoader",
  ornithe: "Ornithe",
  babric: "Babric",
  canvas: "Canvas",
  vanilla: "Vanilla",
};

/** The tabs of an open project. */
export const PROJECT_TABS = ["overview", "gallery", "versions", "changelog", "links"] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

export const LOADERS = [
  "fabric",
  "forge",
  "neoforge",
  "quilt",
  "legacy-fabric",
  "ornithe",
  "babric",
  "liteloader",
] as const;

/** A version filter for one project: which builds a game version, loader and channel leave. */
export function filterVersions(
  versions: DiscoverVersion[],
  f: { game: string | null; loader: string | null; channel: Channel | null },
): DiscoverVersion[] {
  return versions.filter(
    (v) =>
      (!f.game || v.game_versions.includes(f.game)) &&
      (!f.loader || v.loaders.length === 0 || v.loaders.includes(f.loader)) &&
      (!f.channel || v.channel === f.channel),
  );
}
