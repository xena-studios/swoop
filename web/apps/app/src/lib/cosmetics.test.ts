import { describe, expect, it } from "vitest";
import { validateStoreSearch } from "@/routes/search";
import {
  artUrl,
  bundleWorth,
  type Catalog,
  featured,
  formatCoins,
  formatUsd,
  type LockerView,
  packTotal,
  slotOf,
} from "./cosmetics";
import { createCosmeticsFake, FIXTURE_CATALOG, startingItems } from "./fake/cosmetics";

describe("cosmetics helpers", () => {
  it("maps categories to slots", () => {
    expect(slotOf({ category: "capes" })).toBe("cape");
    expect(slotOf({ category: "bodywear" })).toBe("body");
    expect(slotOf({ category: "emotes" })).toBe("emote");
    expect(slotOf({ category: "bundles" })).toBeNull();
    expect(slotOf({ category: "unknown" })).toBeNull();
  });

  it("formats prices", () => {
    expect(formatUsd(4.99)).toBe("$4.99");
    expect(formatUsd(10)).toBe("$10.00");
    expect(formatCoins(1250)).toBe("1,250");
    expect(packTotal({ id: "p", coins: 1000, bonus: 100, priceUsd: 9.99 })).toBe(1100);
  });

  it("features tagged items first, else one of each kind without partners", () => {
    expect(featured(FIXTURE_CATALOG).map((i) => i.id)).toEqual([
      "cape-alabaster",
      "wings-feather",
      "bundle-starter",
    ]);
    const untagged: Catalog = {
      ...FIXTURE_CATALOG,
      items: FIXTURE_CATALOG.items.map((i) => ({
        ...i,
        tags: i.tags.filter((t) => t !== "featured"),
      })),
    };
    expect(featured(untagged).map((i) => i.id)).toEqual([
      "bundle-starter",
      "cape-alabaster",
      "wings-feather",
    ]);
    expect(featured({ ...FIXTURE_CATALOG, items: [] })).toEqual([]);
  });

  it("adds up what a bundle is worth", () => {
    const starter = FIXTURE_CATALOG.items.find((i) => i.id === "bundle-starter");
    expect(starter && bundleWorth(FIXTURE_CATALOG, starter)).toBeCloseTo(3.99 + 2.99 + 2.99);
  });

  it("has no art until assets/cosmetics lands, and never leaves the folder", () => {
    expect(artUrl(null)).toBeNull();
    expect(artUrl("../brand/icon-1024.png")).toBeNull();
    expect(artUrl("icons/does-not-exist.png")).toBeNull();
  });

  it("keeps only known store search params", () => {
    expect(validateStoreSearch({ tab: "locker", category: "capes" })).toEqual({
      tab: "locker",
      category: "capes",
    });
    expect(validateStoreSearch({ tab: "other", partner: "../x", category: 3 })).toEqual({});
  });
});

describe("fixture catalog", () => {
  it("follows the contract", () => {
    const ids = new Set<string>();
    for (const i of FIXTURE_CATALOG.items) {
      expect(i.id).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(i.id)).toBe(false);
      ids.add(i.id);
      expect(FIXTURE_CATALOG.categories.some((c) => c.id === i.category)).toBe(true);
      if (i.partner) expect(FIXTURE_CATALOG.partners.some((p) => p.id === i.partner)).toBe(true);
      for (const inner of i.items) expect(FIXTURE_CATALOG.items.some((x) => x.id === inner));
    }
    // No partners for now: the Store hides their sections while there are none.
    expect(FIXTURE_CATALOG.partners).toEqual([]);
  });
});

describe("fake store", () => {
  it("starts with a few items", () => {
    expect(startingItems(FIXTURE_CATALOG)).toEqual([
      "cape-alabaster",
      "cape-slate",
      "wings-feather",
      "hat-beanie",
      "pet-fox",
    ]);
  });

  it("equips and unequips owned items by slot", () => {
    const fake = createCosmeticsFake(FIXTURE_CATALOG);
    expect(fake.handles("cosmetics_locker")).toBe(true);
    expect(fake.handles("skins_list")).toBe(false);
    const start = fake.call("cosmetics_locker", {}) as LockerView;
    expect(start.signed_in).toBe(true);
    expect(start.coins).toBe(1250);
    expect(start.equipped).toEqual({ cape: "cape-alabaster" });

    let view = fake.call("cosmetics_equip", { item: "cape-slate" }) as LockerView;
    expect(view.equipped.cape).toBe("cape-slate");
    view = fake.call("cosmetics_equip", { item: "hat-beanie" }) as LockerView;
    expect(view.equipped).toEqual({ cape: "cape-slate", hat: "hat-beanie" });
    view = fake.call("cosmetics_unequip", { slot: "cape" }) as LockerView;
    expect(view.equipped).toEqual({ hat: "hat-beanie" });

    expect(() => fake.call("cosmetics_equip", { item: "hat-crown" })).toThrow(/don't own/);
    expect(() => fake.call("cosmetics_equip", { item: "bundle-starter" })).toThrow(/wear/);
    expect(() => fake.call("cosmetics_equip", { item: "nope" })).toThrow(/no cosmetic/);
  });

  it("gives an item or Coins once the checkout is paid", () => {
    const fake = createCosmeticsFake(FIXTURE_CATALOG);
    const locker = () => fake.call("cosmetics_locker", {}) as LockerView;
    fake.call("cosmetics_checkout", { what: { item: "cape-ember" } });
    expect(locker().owned).not.toContain("cape-ember");
    expect(locker().owned).toContain("cape-ember");
    fake.call("cosmetics_checkout", { what: { pack: "coins-1000" } });
    locker();
    expect(locker().coins).toBe(2350);
    const after = fake.call("cosmetics_buy", { item: "wings-glass" }) as LockerView;
    expect(after.coins).toBe(1351);
    expect(after.owned).toContain("wings-glass");
  });

  it("shows nothing as owned before signing in to Swoop", () => {
    const fake = createCosmeticsFake(FIXTURE_CATALOG, { signedIn: false });
    const before = fake.call("cosmetics_locker", {}) as LockerView;
    expect([before.owned, before.coins, before.equipped]).toEqual([[], 0, {}]);
    expect(() => fake.call("cosmetics_checkout", { what: { item: "cape-ember" } })).toThrow(
      /Sign in/,
    );
    fake.signIn();
    expect((fake.call("cosmetics_locker", {}) as LockerView).owned.length).toBeGreaterThan(0);
  });

  it("has no texture for items the game doesn't draw", () => {
    const fake = createCosmeticsFake(FIXTURE_CATALOG);
    expect(fake.call("cosmetics_texture", { item: "hat-beanie" })).toBeNull();
    expect(fake.call("cosmetics_texture", { item: "nope" })).toBeNull();
  });
});

describe("the real catalog on the fake backend", () => {
  it("loads, with bundle-less items defaulted", async () => {
    const { withDefaults, createCosmeticsFake } = await import("./fake/cosmetics");
    const real = Object.values(
      import.meta.glob("../../../../../assets/cosmetics/catalog.json", {
        eager: true,
        import: "default",
      }),
    )[0] as Catalog | undefined;
    if (!real) return;
    const view = createCosmeticsFake(withDefaults(real)).call("cosmetics_locker", {}) as LockerView;
    expect(view.coins).toBe(1250);
    expect(view.owned.length).toBeGreaterThan(0);
  });
});
