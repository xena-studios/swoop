// The Store and the Wardrobe's cosmetics on the fake backend (`?fake`, `pnpm app`): a small sample catalog, a
// sample locker with a few owned items, and capes drawn on a canvas, so the screens work
// without Rust. When assets/cosmetics/catalog.json exists it's used instead of the fixture.
import type { Catalog, CosmeticItem, LockerView, Slot } from "../cosmetics";
import { artUrl, slotOf } from "../cosmetics";

const item = (
  id: string,
  name: string,
  category: string,
  priceUsd: number,
  extra: Partial<CosmeticItem> = {},
): CosmeticItem => ({
  id,
  name,
  category,
  priceUsd,
  coins: Math.round(priceUsd * 100),
  partner: null,
  tags: [],
  icon: `icons/${id}.png`,
  items: [],
  ...extra,
});

/** The fixture: sample data with made-up partners, shaped like assets/cosmetics/catalog.json. */
export const FIXTURE_CATALOG: Catalog = {
  version: 1,
  sample: true,
  categories: [
    { id: "capes", name: "Capes", blurb: "Hang off your back and move as you run." },
    { id: "wings", name: "Wings", blurb: "Fold in while you walk, open when you fall." },
    { id: "pets", name: "Pets", blurb: "Follow you around and sit when you stop." },
    { id: "bodywear", name: "Bodywear", blurb: "Scarves, packs and other things you wear." },
    { id: "hats", name: "Hats", blurb: "On top of your skin, not instead of it." },
    { id: "emotes", name: "Emotes", blurb: "Short moves you play from a key." },
    { id: "bundles", name: "Bundles", blurb: "A few pieces that go together, for less." },
  ],
  partners: [
    {
      id: "pixel-harbor",
      name: "Pixel Harbor",
      bio: "A made-up studio for the preview. Real partners appear once there's a deal.",
      sample: true,
    },
    {
      id: "night-shift",
      name: "Night Shift",
      bio: "Another made-up partner, here to show what a collection looks like.",
      sample: true,
    },
  ],
  coinPacks: [
    { id: "coins-500", coins: 500, bonus: 0, priceUsd: 4.99 },
    { id: "coins-1000", coins: 1000, bonus: 100, priceUsd: 9.99 },
    { id: "coins-2500", coins: 2500, bonus: 400, priceUsd: 24.99 },
    { id: "coins-5000", coins: 5000, bonus: 1000, priceUsd: 49.99 },
  ],
  items: [
    item("cape-alabaster", "Alabaster", "capes", 4.99, {
      tags: ["featured"],
      texture: "textures/capes/cape-alabaster.png",
      description: "Grey stone with darker veins.",
    }),
    item("cape-slate", "Slate", "capes", 3.99, { texture: "textures/capes/cape-slate.png" }),
    item("cape-ember", "Ember", "capes", 5.99, {
      tags: ["animated"],
      texture: "textures/capes/cape-ember.png",
    }),
    item("cape-frost", "Frost", "capes", 4.99, {
      tags: ["winter"],
      texture: "textures/capes/cape-frost.png",
    }),
    item("cape-harbor", "Harbor", "capes", 5.99, {
      partner: "pixel-harbor",
      texture: "textures/capes/cape-harbor.png",
    }),
    item("wings-feather", "Feather", "wings", 7.99, {
      tags: ["featured"],
      texture: "textures/wings/wings-feather.png",
    }),
    item("wings-glass", "Glass", "wings", 9.99, {
      tags: ["chroma"],
      texture: "textures/wings/wings-glass.png",
    }),
    item("pet-fox", "Fox", "pets", 6.99),
    item("pet-slime", "Slime", "pets", 4.99, { tags: ["animated"] }),
    item("body-scarf", "Scarf", "bodywear", 2.99, { tags: ["winter"] }),
    item("body-backpack", "Backpack", "bodywear", 3.99),
    item("hat-beanie", "Beanie", "hats", 2.99),
    item("hat-crown", "Crown", "hats", 6.99, { tags: ["animated"] }),
    item("hat-nightcap", "Night Cap", "hats", 3.99, { partner: "night-shift" }),
    item("emote-wave", "Big Wave", "emotes", 1.99),
    item("emote-dance", "Little Dance", "emotes", 2.99),
    item("bundle-starter", "Starter Bundle", "bundles", 7.99, {
      tags: ["featured"],
      items: ["cape-slate", "hat-beanie", "body-scarf"],
      description: "A cape, a hat and a scarf to start with.",
    }),
    item("bundle-night", "Night Shift Set", "bundles", 9.99, {
      partner: "night-shift",
      items: ["hat-nightcap", "cape-ember"],
    }),
  ],
};

const realCatalog = Object.values(
  import.meta.glob("../../../../../assets/cosmetics/catalog.json", {
    eager: true,
    import: "default",
  }),
)[0] as Catalog | undefined;

/** The catalog as swoop-core serves it: optional fields filled in (`items` is only written for
 *  bundles in catalog.json; serde defaults it to an empty list). */
export function withDefaults(catalog: Catalog): Catalog {
  return {
    ...catalog,
    items: catalog.items.map((i) => ({
      ...i,
      partner: i.partner ?? null,
      tags: i.tags ?? [],
      items: i.items ?? [],
    })),
  };
}

/** Mirrors swoop-core `sample_owned`: the first non-partner cape (two), wings, hat and pet. */
export function sampleOwned(catalog: Catalog): string[] {
  const out: string[] = [];
  for (const category of ["capes", "wings", "hats", "pets"]) {
    const own = catalog.items.filter((i) => i.category === category && !i.partner);
    out.push(...own.slice(0, category === "capes" ? 2 : 1).map((i) => i.id));
  }
  return out;
}

/** Owned directly or through a bundle (swoop-core `Locker::owns`). */
function owns(catalog: Catalog, owned: string[], id: string): boolean {
  return owned.some(
    (o) => o === id || (catalog.items.find((i) => i.id === o)?.items.includes(id) ?? false),
  );
}

/** A fake backend over one catalog; `createCosmeticsFake(FIXTURE_CATALOG)` in tests. */
export function createCosmeticsFake(catalog: Catalog) {
  const owned = sampleOwned(catalog);
  let equipped: Partial<Record<Slot, string>> = {};
  const first = catalog.items.find((i) => i.id === owned[0]);
  if (first && slotOf(first)) equipped = { [slotOf(first) as Slot]: first.id };

  const view = (): LockerView => ({
    sample: true,
    source: "sample",
    coins: 1250,
    owned: catalog.items.filter((i) => owns(catalog, owned, i.id)).map((i) => i.id),
    equipped: { ...equipped },
    player: "Steve_Builds",
    uuid: "5627dd98e6be3c21b8a8e92344183641",
  });

  return {
    handles: (command: string) => command.startsWith("cosmetics_"),
    call(command: string, args: Record<string, unknown>): unknown {
      switch (command) {
        case "cosmetics_catalog":
          return catalog;
        case "cosmetics_locker":
          return view();
        case "cosmetics_equip": {
          const it = catalog.items.find((i) => i.id === args.item);
          if (!it) throw new Error(`There's no cosmetic called ${String(args.item)}`);
          const slot = slotOf(it);
          if (!slot) throw new Error(`${it.name} isn't something you wear`);
          if (!owns(catalog, owned, it.id)) throw new Error(`You don't own ${it.name} yet`);
          equipped = { ...equipped, [slot]: it.id };
          return view();
        }
        case "cosmetics_unequip": {
          const next = { ...equipped };
          delete next[args.slot as Slot];
          equipped = next;
          return view();
        }
        case "cosmetics_texture": {
          const it = catalog.items.find((i) => i.id === args.item);
          if (!it?.texture) return null;
          return artUrl(it.texture) ?? (slotOf(it) === "cape" ? drawCape(it.id) : null);
        }
        case "cosmetics_checkout":
          throw new Error("The store isn't set up yet.");
        default:
          return null;
      }
    },
  };
}

// Made on first use: lib/cosmetics.ts → swoop.ts → fake.ts → here is an import cycle, so
// nothing from lib/cosmetics.ts may run while modules load.
let shared: ReturnType<typeof createCosmeticsFake> | null = null;
export const cosmeticsFake = {
  handles: (command: string) => command.startsWith("cosmetics_"),
  call(command: string, args: Record<string, unknown>): unknown {
    shared ??= createCosmeticsFake(realCatalog ? withDefaults(realCatalog) : FIXTURE_CATALOG);
    return shared.call(command, args);
  },
};

// ---------- Stand-in capes ----------

/** Two greys and a mark per sample cape; anything else gets a plain grey. */
const CAPE_LOOKS: Record<string, [base: string, mark: string]> = {
  "cape-alabaster": ["#d9d9d6", "#8c8c88"],
  "cape-slate": ["#4a4d52", "#2f3135"],
  "cape-ember": ["#2b2724", "#e0742c"],
  "cape-frost": ["#dfe8ee", "#9fb6c6"],
  "cape-harbor": ["#2e4756", "#e8e2d0"],
};

/** A 64×32 cape texture in Minecraft's layout (back face at 1,1, 10×16), as a data: URL. */
function drawCape(id: string): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 32;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const [base, mark] = CAPE_LOOKS[id] ?? ["#808080", "#5c5c5c"];
  g.fillStyle = base;
  g.fillRect(0, 0, 22, 17);
  g.fillStyle = mark;
  // A different mark per cape, on the back face (x 1–10, y 1–16) and its inside (x 12–21).
  for (const x0 of [1, 12]) {
    if (id === "cape-alabaster") {
      for (let y = 1; y < 17; y++) g.fillRect(x0 + ((y * 3) % 10), y, 2, 1);
    } else if (id === "cape-ember") {
      g.fillRect(x0, 11, 10, 2);
      g.fillRect(x0, 14, 10, 1);
    } else if (id === "cape-frost") {
      for (let y = 2; y < 16; y += 4) g.fillRect(x0 + 4, y, 2, 2);
    } else if (id === "cape-harbor") {
      g.fillRect(x0 + 2, 3, 6, 1);
      g.fillRect(x0 + 2, 5, 6, 1);
    } else {
      g.fillRect(x0, 1, 10, 2);
    }
  }
  return canvas.toDataURL("image/png");
}
