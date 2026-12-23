import { describe, expect, it } from "vitest";
import {
  activeCount,
  type CarryItem,
  type CarryPlan,
  counts,
  isActive,
  packSelected,
  toggle,
} from "./carry";
import { carryFake } from "./carry-fake";

const item = (id: string, over: Partial<CarryItem> = {}): CarryItem => ({
  id,
  group: "mods",
  title: id,
  status: "carried",
  detail: "",
  selected: true,
  selectable: true,
  via_pack: false,
  action: { type: "none" },
  ...over,
});

const plan = (items: CarryItem[]): CarryPlan => ({
  source: "FO 26.4",
  from_game: "26.4",
  from_loader: "fabric",
  game: "1.20.1",
  loader: "fabric",
  loader_reason: "",
  items,
});

describe("carry plan", () => {
  it("lets a ticked modpack cover its own mods", () => {
    const p = plan([
      item("modpack", { group: "modpack", status: "replaced" }),
      item("sodium", { via_pack: true }),
      item("extra"),
    ]);
    expect(packSelected(p)).toBe(true);
    expect(isActive(p, p.items[1] as CarryItem)).toBe(false);
    expect(activeCount(p)).toBe(2);
    const without = toggle(p, "modpack");
    expect(packSelected(without)).toBe(false);
    expect(activeCount(without)).toBe(2);
    expect(isActive(without, without.items[1] as CarryItem)).toBe(true);
  });

  it("never ticks what can't be ticked", () => {
    const p = plan([item("gone", { status: "unavailable", selected: false, selectable: false })]);
    expect(toggle(p, "gone").items[0]?.selected).toBe(false);
    const rp = plan([
      item("old-pack", { status: "unavailable", selected: false, selectable: true }),
    ]);
    expect(toggle(rp, "old-pack").items[0]?.selected).toBe(true);
  });

  it("counts by status", () => {
    const p = plan([
      item("a"),
      item("b", { status: "converted" }),
      item("c", { status: "replaced" }),
      item("d", { status: "unavailable" }),
      item("e", { status: "unavailable" }),
    ]);
    expect(counts(p)).toEqual({ carried: 1, converted: 1, replaced: 1, unavailable: 2 });
  });

  it("fake plans pick Legacy Fabric for old versions and explain why", async () => {
    const p = (await carryFake.call("carry_plan", {
      source: "FO 26.4",
      game: "1.12.2",
      loader: null,
    })) as CarryPlan;
    expect(p.loader).toBe("legacy-fabric");
    expect(p.loader_reason).toContain("Legacy Fabric covers 1.12.2");
    const sodium = p.items.find((i) => i.title === "Sodium");
    expect(sodium?.detail).toContain("built into Swoop");
  });
});
