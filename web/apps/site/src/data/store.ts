// The cosmetics store's data: the catalog from assets/cosmetics/catalog.json (copied here as
// cosmetics.json by scripts/sync-cosmetics.mjs), typed, with the lookups the pages need.
// The contract is docs/cosmetics.md. Pictures are served from /store/art/.
import raw from "./cosmetics.json";

export type CategoryId = "capes" | "wings" | "pets" | "bodywear" | "hats" | "emotes" | "bundles";

export interface Category {
  id: CategoryId;
  name: string;
  blurb: string;
}
export interface Partner {
  id: string;
  name: string;
  bio: string;
  sample?: boolean;
}
export interface CoinPack {
  id: string;
  coins: number;
  bonus: number;
  priceUsd: number;
}
export interface Item {
  id: string;
  name: string;
  category: CategoryId;
  priceUsd: number;
  coins: number;
  partner: string | null;
  tags: string[];
  icon: string;
  texture?: string;
  items?: string[];
}
export interface Catalog {
  version: number;
  sample: boolean;
  categories: Category[];
  partners: Partner[];
  coinPacks: CoinPack[];
  items: Item[];
}

export const catalog = raw as Catalog;
export const { categories, partners, coinPacks, items } = catalog;

const ART = "/store/art/";
export const art = (path: string) => `${ART}${path}`;
export const COIN_ICON = art("icons/coin.png");
export const SKIN = art("textures/skin-default.png");
export const packIcon = (p: CoinPack) => art(`icons/${p.id}.png`);
export const partnerBadge = (p: Partner) => art(`icons/partner-${p.id}.png`);

export const itemPath = (i: Item) => `/store/item/${i.id}/`;
export const categoryPath = (c: Category | CategoryId) => `/store/${typeof c === "string" ? c : c.id}/`;
export const partnerPath = (p: Partner | string) => `/store/partners/${typeof p === "string" ? p : p.id}/`;

const byId = new Map(items.map((i) => [i.id, i]));
export const item = (id: string) => byId.get(id);
export const category = (id: string) => categories.find((c) => c.id === id);
export const partner = (id: string | null) => (id ? partners.find((p) => p.id === id) : undefined);

export const inCategory = (id: CategoryId) => items.filter((i) => i.category === id);
export const byPartner = (id: string) => items.filter((i) => i.partner === id);
export const withTag = (tag: string) => items.filter((i) => i.tags.includes(tag));

/** A bundle's items, in the catalog's order. */
export const bundleItems = (b: Item) => (b.items ?? []).map((id) => byId.get(id)).filter((i): i is Item => Boolean(i));
/** The bundles an item is in. */
export const bundlesWith = (i: Item) => items.filter((b) => b.items?.includes(i.id));
/** What a bundle's items cost on their own. */
export const bundleWorth = (b: Item) => Math.round(bundleItems(b).reduce((s, i) => s + i.priceUsd, 0) * 100) / 100;

/** Items to show under an item: its partner's first, then its own kind, then anything else. */
export function related(i: Item, n = 4): Item[] {
  const pool = [
    ...(i.partner ? byPartner(i.partner) : []),
    ...inCategory(i.category),
    ...(i.category === "bundles" ? [] : items.filter((x) => x.category !== i.category && x.category !== "bundles")),
  ];
  const seen = new Set([i.id]);
  const out: Item[] = [];
  for (const x of pool) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    out.push(x);
    if (out.length === n) break;
  }
  return out;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const num = new Intl.NumberFormat("en-US");
export const price = (n: number) => usd.format(n);
export const coins = (n: number) => num.format(n);
export const lowest = (list: Item[]) => Math.min(...list.map((i) => i.priceUsd));

/** Singular names for the kinds, for labels like "Cape · Fernhollow". */
export const kindName: Record<CategoryId, string> = {
  capes: "Cape",
  wings: "Wings",
  pets: "Pet",
  bodywear: "Bodywear",
  hats: "Hat",
  emotes: "Emote",
  bundles: "Bundle",
};
/** The slot each kind is worn in (docs/cosmetics.md). Bundles have none. */
export const slotName: Partial<Record<CategoryId, string>> = {
  capes: "Back (cape)",
  wings: "Back (wings)",
  pets: "Pet",
  bodywear: "Body",
  hats: "Head",
  emotes: "Played from the emote wheel",
};
export const tagLabel: Record<string, string> = {
  animated: "Animated",
  chroma: "Chroma",
  winter: "Winter",
  swoop: "Swoop",
};
/** The item whose icon stands for each kind in the store's menu. */
export const categoryIcon: Record<CategoryId, string> = {
  capes: "cape-alabaster",
  wings: "wings-feather",
  pets: "pet-pebble",
  bodywear: "body-hoodie",
  hats: "hat-beanie",
  emotes: "emote-wave",
  bundles: "bundle-quarry",
};
/** The collection the store's home page leads with: a bundle and what's in it. */
export const FEATURED = "bundle-quarry";
