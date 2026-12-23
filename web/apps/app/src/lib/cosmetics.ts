// Cosmetics: the Store and the Wardrobe's Cosmetics tab (docs/cosmetics.md). Types match the catalog contract and
// crates/swoop-core cosmetics.rs; the commands are in crates/swoop-desktop/src/cosmetics.rs,
// and in a plain browser lib/cosmetics-fake.ts answers them. Nothing is for sale yet.
import { queryOptions } from "@tanstack/react-query";
import { call } from "./swoop";

export type Slot = "cape" | "wings" | "pet" | "body" | "hat" | "emote";

export interface Category {
  id: string;
  name: string;
  blurb: string;
}

export interface Partner {
  id: string;
  name: string;
  bio: string;
  /** Made up for the preview. */
  sample: boolean;
}

export interface CoinPack {
  id: string;
  coins: number;
  bonus: number;
  priceUsd: number;
}

export interface CosmeticItem {
  id: string;
  name: string;
  category: string;
  priceUsd: number;
  coins: number;
  partner: string | null;
  tags: string[];
  /** Relative to assets/cosmetics/. */
  icon: string;
  texture?: string | null;
  /** Bundles: the item ids inside. */
  items: string[];
  /** Optional, from the catalog when it has one. */
  description?: string;
}

export interface Catalog {
  version: number;
  /** Sample data: every screen says it's a preview. */
  sample: boolean;
  categories: Category[];
  partners: Partner[];
  coinPacks: CoinPack[];
  items: CosmeticItem[];
}

export interface LockerView {
  sample: boolean;
  /** "service": signed in to Swoop, owned items come from Swoop's servers. "sample": the
   *  local preview locker (offline players and accounts not signed in). */
  source: "service" | "sample";
  coins: number;
  /** Owned ids, bundles opened up, in catalog order. */
  owned: string[];
  equipped: Partial<Record<Slot, string>>;
  /** The player being dressed, and their UUID without dashes. */
  player: string;
  uuid: string;
}

export const SLOTS: { slot: Slot; name: string; plural: string }[] = [
  { slot: "cape", name: "Cape", plural: "Capes" },
  { slot: "wings", name: "Wings", plural: "Wings" },
  { slot: "hat", name: "Hat", plural: "Hats" },
  { slot: "body", name: "Bodywear", plural: "Bodywear" },
  { slot: "pet", name: "Pet", plural: "Pets" },
  { slot: "emote", name: "Emote", plural: "Emotes" },
];

const SLOT_OF: Record<string, Slot> = {
  capes: "cape",
  wings: "wings",
  pets: "pet",
  bodywear: "body",
  hats: "hat",
  emotes: "emote",
};

/** Where an item is worn; bundles have no slot. */
export const slotOf = (item: Pick<CosmeticItem, "category">): Slot | null =>
  SLOT_OF[item.category] ?? null;

export const cosmeticQueries = {
  catalog: () =>
    queryOptions({
      queryKey: ["cosmetics", "catalog"],
      queryFn: () => call("cosmetics_catalog"),
      staleTime: Number.POSITIVE_INFINITY,
    }),
  locker: () =>
    queryOptions({ queryKey: ["cosmetics", "locker"], queryFn: () => call("cosmetics_locker") }),
  texture: (item: string) =>
    queryOptions({
      queryKey: ["cosmetics", "texture", item],
      queryFn: () => call("cosmetics_texture", { item }),
      staleTime: Number.POSITIVE_INFINITY,
    }),
};

// The art (icons and textures) from assets/cosmetics, bundled at build time; empty until the
// art lands, and the screens fall back to a plain tile.
const ART_DIR = "../../../../../assets/cosmetics/";
const art = import.meta.glob("../../../../../assets/cosmetics/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** A bundled file from assets/cosmetics by its catalog path, or null. */
export function artUrl(path: string | null | undefined): string | null {
  if (!path || path.includes("..")) return null;
  return art[ART_DIR + path] ?? null;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const whole = new Intl.NumberFormat("en-US");

export const formatUsd = (n: number) => usd.format(n);
export const formatCoins = (n: number) => whole.format(n);

/** What leads the Store: items tagged "featured", else bundles and the first of each kind. */
export function featured(catalog: Catalog, count = 3): CosmeticItem[] {
  const tagged = catalog.items.filter((i) => i.tags.includes("featured"));
  if (tagged.length) return tagged.slice(0, count);
  const out: CosmeticItem[] = [];
  const seen = new Set<string>();
  for (const i of [...catalog.items.filter((i) => i.category === "bundles"), ...catalog.items]) {
    if (out.length >= count) break;
    if (seen.has(i.category) || i.partner) continue;
    seen.add(i.category);
    out.push(i);
  }
  return out;
}

/** What a bundle would cost bought piece by piece, in USD. */
export function bundleWorth(catalog: Catalog, bundle: CosmeticItem): number {
  return bundle.items.reduce(
    (sum, id) => sum + (catalog.items.find((i) => i.id === id)?.priceUsd ?? 0),
    0,
  );
}

/** Coins in a pack, bonus included. */
export const packTotal = (p: CoinPack) => p.coins + p.bonus;

/** The words on every disabled Buy button while the catalog is sample data. */
export const NOT_FOR_SALE = "Preview: nothing is for sale yet";
