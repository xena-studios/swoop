// What each screen's address may carry, checked. Kept apart from the screens so the router can
// read an address without loading the screen it's for (router.tsx loads those on demand).
import type { Kind, Sort } from "@/lib/content";
import { LOADERS, PROJECT_TABS, type ProjectTab, SOURCES, type Source } from "@/lib/discover";

export type InstanceTab =
  | "playing"
  | "overview"
  | "console"
  | "content"
  | "worlds"
  | "servers"
  | "screenshots"
  | "logs"
  | "version";
export const INSTANCE_TABS: InstanceTab[] = [
  "playing",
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

export interface CarrySearch {
  from?: string;
  to?: string;
}

export const validateCarrySearch = (s: Record<string, unknown>): CarrySearch => ({
  ...(typeof s.from === "string" ? { from: s.from.slice(0, 64) } : {}),
  ...(typeof s.to === "string" && /^[\w.-]{1,32}$/.test(s.to) ? { to: s.to } : {}),
});

const KINDS: Kind[] = ["modpack", "mod", "resourcepack", "shader"];
const SORTS: Sort[] = ["relevance", "downloads", "follows", "newest", "updated"];

export interface ModsSearch {
  /** The site browsed; Modrinth when absent. */
  source?: Source;
  type?: Kind;
  /** The search words. */
  q?: string;
  /** Minecraft version filter (when not adding to an instance). */
  game?: string;
  loader?: string;
  /** One category id. */
  cat?: string;
  sort?: Sort;
  /** Only show what runs on this instance; "*" for every instance. */
  for?: string;
  /** The open project. */
  project?: string;
  /** The open project's tab. */
  tab?: ProjectTab;
}

const text = (v: unknown, max: number, re?: RegExp): string | undefined =>
  typeof v === "string" && v.length > 0 && v.length <= max && (!re || re.test(v)) ? v : undefined;

export function validateModsSearch(s: Record<string, unknown>): ModsSearch {
  const out: ModsSearch = {};
  if (SOURCES.some((x) => x.id === s.source)) out.source = s.source as Source;
  if (typeof s.type === "string" && KINDS.includes(s.type as Kind)) out.type = s.type as Kind;
  const q = text(s.q, 100);
  if (q) out.q = q;
  const game = text(s.game, 32, /^[\w.+-]+$/);
  if (game) out.game = game;
  if (typeof s.loader === "string" && (LOADERS as readonly string[]).includes(s.loader))
    out.loader = s.loader;
  const cat = text(s.cat, 48, /^[\w-]+$/);
  if (cat) out.cat = cat;
  if (typeof s.sort === "string" && SORTS.includes(s.sort as Sort)) out.sort = s.sort as Sort;
  const f = text(s.for, 64);
  if (f) out.for = f;
  // Ids: Modrinth's, CurseForge's and FTB's numbers, Technic's slugs.
  const project = text(s.project, 128, /^[A-Za-z0-9_.+-]+$/);
  if (project) out.project = project;
  if (typeof s.tab === "string" && (PROJECT_TABS as readonly string[]).includes(s.tab))
    out.tab = s.tab as ProjectTab;
  return out;
}

export interface StoreSearch {
  /** `?tab=locker`: the old Locker tab, now the Wardrobe's Cosmetics (router.tsx redirects). */
  tab?: "locker";
  category?: string;
  partner?: string;
}

export function validateStoreSearch(s: Record<string, unknown>): StoreSearch {
  const id = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{1,64}$/.test(v) ? v : undefined);
  const out: StoreSearch = {};
  if (s.tab === "locker") out.tab = "locker";
  const category = id(s.category);
  if (category) out.category = category;
  const partner = id(s.partner);
  if (partner) out.partner = partner;
  return out;
}

export const WARDROBE_TABS = ["skins", "community", "capes", "cosmetics"] as const;
export type WardrobeTab = (typeof WARDROBE_TABS)[number];
export interface WardrobeSearch {
  tab?: WardrobeTab;
  /** On the Cosmetics tab: the item to show (the Store's "Show in Wardrobe"). */
  item?: string;
}
export function validateWardrobeSearch(s: Record<string, unknown>): WardrobeSearch {
  const out: WardrobeSearch = {};
  if (typeof s.tab === "string" && (WARDROBE_TABS as readonly string[]).includes(s.tab))
    out.tab = s.tab as WardrobeTab;
  if (typeof s.item === "string" && /^[a-z0-9-]{1,64}$/.test(s.item)) out.item = s.item;
  return out;
}
