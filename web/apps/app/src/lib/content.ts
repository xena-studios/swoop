// Mods, resource packs and shader packs: typed wrappers over the desktop app's content
// commands (crates/swoop-desktop/src/content.rs), their TanStack Query options, and the
// small pure helpers the Mods screen and the Content tab share. In a plain browser they
// run on lib/content-fake.ts.
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { contentFake } from "./fake-lazy";
import { inDesktop } from "./swoop";

export type Kind = "mod" | "resourcepack" | "shader" | "modpack";
export type Sort = "relevance" | "downloads" | "follows" | "newest" | "updated";

export interface SearchQuery {
  query: string;
  kind: Kind;
  game?: string | null;
  loader?: string | null;
  categories: string[];
  sort?: Sort | null;
  offset: number;
  limit?: number;
}

export interface SearchHit {
  project_id: string;
  project_type: Kind;
  slug: string;
  author: string;
  title: string;
  description: string;
  icon_url: string | null;
  downloads: number;
  follows: number;
  categories: string[];
  display_categories: string[];
  versions: string[];
  gallery: string[];
  color: number | null;
  date_modified: string | null;
}

export interface SearchPage {
  hits: SearchHit[];
  offset: number;
  limit: number;
  total_hits: number;
}

export interface Project {
  id: string;
  slug: string;
  project_type: Kind;
  title: string;
  description: string;
  /** Markdown from the author; always sanitised before it's shown (components/markdown.tsx). */
  body: string;
  icon_url: string | null;
  gallery: { url: string; featured: boolean; title: string | null; description: string | null }[];
  categories: string[];
  downloads: number;
  followers: number;
  license: { id: string; name: string; url: string | null } | null;
  source_url: string | null;
  issues_url: string | null;
  wiki_url: string | null;
  discord_url: string | null;
  game_versions: string[];
  loaders: string[];
  updated: string | null;
  published?: string | null;
  donation_urls?: { platform: string; url: string }[];
  /** The team's user names (the desktop asks Modrinth for them). */
  authors?: string[];
}

export interface Version {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
  version_type: "release" | "beta" | "alpha" | string;
  date_published: string;
  files: {
    url: string;
    filename: string;
    primary: boolean;
    size: number;
    hashes?: Record<string, string>;
  }[];
  /** Markdown, when the author wrote one. */
  changelog?: string | null;
}

/** Whether a project fits one instance, and the build it would get. */
export interface Fit {
  instance: string;
  version: string | null;
  version_number: string | null;
  reason: string | null;
  installed: boolean;
}

export type Reason = { kind: "requested" } | { kind: "dependency"; of: string };

export interface PlanItem {
  kind: Kind;
  project_id: string;
  title: string;
  icon_url: string | null;
  version: Version;
  reason: Reason;
  replaces: string | null;
}

export interface Plan {
  items: PlanItem[];
  missing: string[];
  conflicts: string[];
  already_installed: boolean;
}

/** One thing in an instance's mods, resource packs or shader packs. */
export interface Item {
  kind: Kind;
  /** File name without `.disabled`; empty for built-in content. */
  file: string;
  title: string;
  version_number: string | null;
  project_id: string | null;
  version_id: string | null;
  icon_url: string | null;
  enabled: boolean;
  builtin: boolean;
  dependency: boolean;
  size: number;
  /** Who made it (cached from Modrinth or CurseForge; null until known). */
  author?: string | null;
  /** Where it's from, when Swoop knows. */
  provider?: "modrinth" | "curseforge" | null;
  /** The CurseForge project, for files a CurseForge pack installed. */
  curseforge_id?: number | null;
  /** Its page on that site. */
  page_url?: string | null;
  /** When the file was added, Unix seconds (0 when unknown). */
  added?: number;
}

export interface Update {
  kind: Kind;
  file: string;
  title: string;
  project_id: string;
  from: string;
  to: string;
  version_id: string;
}

export interface ContentProgress {
  instance: string;
  project: string;
  stage: string | null;
  done: number | null;
  total: number | null;
}

interface Commands {
  content_search: [{ query: SearchQuery }, SearchPage];
  content_project: [{ project: string }, Project];
  content_versions: [{ project: string }, Version[]];
  content_fit: [{ project: string; kind: Kind }, Fit[]];
  content_plan: [{ instance: string; project: string; version?: string | null }, Plan];
  content_install: [{ instance: string; project: string; version?: string | null }, Item[]];
  content_list: [{ instance: string }, Item[]];
  content_identify: [{ instance: string }, number];
  content_updates: [{ instance: string }, Update[]];
  content_update: [{ instance: string; projects?: string[] | null }, Item[]];
  content_set_enabled: [{ instance: string; kind: Kind; file: string; enabled: boolean }, null];
  content_remove: [{ instance: string; kind: Kind; file: string }, null];
  content_add_file: [{ instance: string; file: string; bytes: number[] }, Kind];
  content_add_paths: [{ instance: string; paths: string[] }, number];
  content_reveal: [{ instance: string; kind: Kind; file: string }, null];
}
export type ContentCommand = keyof Commands;

export async function content<C extends ContentCommand>(
  command: C,
  args: Commands[C][0],
): Promise<Commands[C][1]> {
  try {
    if (!inDesktop) return (await contentFake.call(command, args)) as Commands[C][1];
    return await invoke<Commands[C][1]>(command, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export async function onContentProgress(
  handler: (p: ContentProgress) => void,
): Promise<UnlistenFn> {
  if (!inDesktop) return contentFake.onProgress(handler);
  return listen<ContentProgress>("content-progress", (e) => handler(e.payload));
}

// ---------- queries ----------

const PAGE = 20;

export const contentQueries = {
  search: (q: Omit<SearchQuery, "offset">) =>
    infiniteQueryOptions({
      queryKey: ["content-search", q],
      queryFn: ({ pageParam }) =>
        content("content_search", { query: { ...q, offset: pageParam, limit: PAGE } }),
      initialPageParam: 0,
      getNextPageParam: (last) => nextOffset(last),
      staleTime: 5 * 60_000,
    }),
  project: (project: string) =>
    queryOptions({
      queryKey: ["content-project", project],
      queryFn: () => content("content_project", { project }),
      staleTime: 10 * 60_000,
    }),
  versions: (project: string) =>
    queryOptions({
      queryKey: ["content-versions", project],
      queryFn: () => content("content_versions", { project }),
      staleTime: 10 * 60_000,
    }),
  fit: (project: string, kind: Kind) =>
    queryOptions({
      queryKey: ["content-fit", project],
      queryFn: () => content("content_fit", { project, kind }),
      staleTime: 60_000,
    }),
  list: (instance: string) =>
    queryOptions({
      queryKey: ["content", instance],
      queryFn: () => content("content_list", { instance }),
    }),
  updates: (instance: string) =>
    queryOptions({
      queryKey: ["content-updates", instance],
      queryFn: () => content("content_updates", { instance }),
      staleTime: 10 * 60_000,
      retry: false,
    }),
};

// ---------- helpers ----------

/** The next page's offset, or undefined when every result is loaded. */
export function nextOffset(page: SearchPage): number | undefined {
  const next = page.offset + page.hits.length;
  return page.hits.length > 0 && next < page.total_hits ? next : undefined;
}

/** 265586630 -> "266M", 1537291 -> "1.5M", 8432 -> "8.4K", 512 -> "512". */
export function compactCount(n: number): string {
  if (n >= 1_000_000_000) return `${trim(n / 1_000_000_000)}B`;
  if (n >= 1_000_000) return `${trim(n / 1_000_000)}M`;
  if (n >= 1_000) return `${trim(n / 1_000)}K`;
  return String(n);
}
const trim = (x: number) => (x >= 100 ? x.toFixed(0) : x.toFixed(1).replace(/\.0$/, ""));

export const kindLabel: Record<Kind, string> = {
  mod: "Mods",
  resourcepack: "Resource packs",
  shader: "Shaders",
  modpack: "Modpacks",
};

/** The singular, for "Install this mod". */
export const kindNoun: Record<Kind, string> = {
  mod: "mod",
  resourcepack: "resource pack",
  shader: "shader pack",
  modpack: "modpack",
};

/** Modrinth's categories worth a filter chip, per kind (the full list is long). */
export const categoryChips: Record<Kind, { id: string; label: string }[]> = {
  mod: [
    { id: "optimization", label: "Performance" },
    { id: "utility", label: "Utility" },
    { id: "decoration", label: "Decoration" },
    { id: "adventure", label: "Adventure" },
    { id: "technology", label: "Technology" },
    { id: "storage", label: "Storage" },
    { id: "worldgen", label: "World gen" },
    { id: "social", label: "Social" },
  ],
  resourcepack: [
    { id: "simplistic", label: "Simple" },
    { id: "realistic", label: "Realistic" },
    { id: "combat", label: "PvP" },
    { id: "gui", label: "GUI" },
    { id: "16x", label: "16x" },
    { id: "32x", label: "32x" },
    { id: "vanilla-like", label: "Vanilla-like" },
  ],
  shader: [
    { id: "realistic", label: "Realistic" },
    { id: "semi-realistic", label: "Semi-realistic" },
    { id: "cartoon", label: "Cartoon" },
    { id: "fantasy", label: "Fantasy" },
    { id: "potato", label: "Fast" },
    { id: "low", label: "Low-end" },
  ],
  modpack: [
    { id: "optimization", label: "Performance" },
    { id: "adventure", label: "Adventure" },
    { id: "technology", label: "Technology" },
    { id: "multiplayer", label: "Multiplayer" },
  ],
};

export const sortLabel: Record<Sort, string> = {
  relevance: "Best match",
  downloads: "Downloads",
  follows: "Follows",
  newest: "Newest",
  updated: "Updated",
};

/** Installed content grouped by kind (mods first), built-ins at the top of each group, then
 *  by name (or in the order given, with `keepOrder`). */
export function groupItems(
  items: Item[],
  opts: { keepOrder?: boolean } = {},
): { kind: Kind; items: Item[] }[] {
  const order: Kind[] = ["mod", "resourcepack", "shader"];
  return order
    .map((kind) => {
      const of = items.filter((i) => i.kind === kind);
      return {
        kind,
        items: opts.keepOrder
          ? of
          : of.sort(
              (a, b) =>
                Number(b.builtin) - Number(a.builtin) ||
                a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
            ),
      };
    })
    .filter((g) => g.items.length > 0);
}

export type ItemSort = "name" | "added" | "enabled";

export const itemSortLabel: Record<ItemSort, string> = {
  name: "Name",
  added: "Date added",
  enabled: "On first",
};

/** The installed list as the filter box and sort choice want it: matches on name, file
 *  and author (case-insensitive); built-ins stay first. */
export function filterItems(items: Item[], query: string, sort: ItemSort): Item[] {
  const q = query.trim().toLowerCase();
  const byName = (a: Item, b: Item) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  return items
    .filter((i) => !q || [i.title, i.file, i.author ?? ""].some((s) => s.toLowerCase().includes(q)))
    .sort(
      (a, b) =>
        Number(b.builtin) - Number(a.builtin) ||
        (sort === "added"
          ? (b.added ?? 0) - (a.added ?? 0)
          : sort === "enabled"
            ? Number(b.enabled) - Number(a.enabled)
            : 0) ||
        byName(a, b),
    );
}

/** "View on Modrinth" / "View on CurseForge", when Swoop knows the page. */
export function pageLabel(item: Item): string | null {
  if (!item.page_url) return null;
  return item.provider === "curseforge" ? "View on CurseForge" : "View on Modrinth";
}

/** A stable key for an installed item (built-ins have no file). */
export const itemKey = (i: Item) => `${i.kind}:${i.file || i.title}`;

/** "12.4 MB" for bytes; "" for 0 (built-ins). */
export function fileSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Instances a project can go into first, then the ones it can't, each by name. */
export function sortFits(fits: Fit[]): Fit[] {
  return [...fits].sort(
    (a, b) =>
      Number(a.reason !== null) - Number(b.reason !== null) || a.instance.localeCompare(b.instance),
  );
}

/** What the install button says for a plan, before it runs. */
export function planSummary(plan: Plan): string {
  if (plan.already_installed) return "Already installed";
  if (plan.conflicts.length) return plan.conflicts.join(". ");
  if (plan.missing.length) return `Nothing available for ${plan.missing.join(", ")}`;
  const deps = plan.items.filter((i) => i.reason.kind === "dependency").length;
  if (deps === 0) return "";
  return `Also adds ${deps} ${deps === 1 ? "thing it needs" : "things it needs"}`;
}
