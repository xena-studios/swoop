import { describe, expect, it } from "vitest";
import { type Searchable, score, searchSettings } from "./settings-search";

const items: Searchable[] = [
  { id: "theme", category: "appearance", label: "Theme", description: "System, dark or light." },
  {
    id: "memory",
    category: "game",
    label: "Default memory",
    description: "For instances that use the default.",
    keywords: ["ram", "heap"],
  },
  {
    id: "proxy",
    category: "downloads",
    label: "Proxy",
    description: "Send downloads through a proxy.",
  },
  {
    id: "parallel",
    category: "downloads",
    label: "Downloads at once",
    description: "How many files download together.",
  },
];
const order = ["appearance", "game", "downloads"];

describe("settings search", () => {
  it("matches the label, the description and keywords", () => {
    expect(score(items[0] as Searchable, "theme")).toBeGreaterThan(0);
    expect(score(items[0] as Searchable, "dark")).toBeGreaterThan(0);
    expect(score(items[1] as Searchable, "RAM")).toBeGreaterThan(0);
    expect(score(items[1] as Searchable, "theme")).toBe(0);
  });

  it("needs every word, in any order", () => {
    expect(score(items[1] as Searchable, "memory default")).toBeGreaterThan(0);
    expect(score(items[1] as Searchable, "memory light")).toBe(0);
  });

  it("groups by category in the given order, best match first", () => {
    const groups = searchSettings(items, order, "download");
    expect(groups.map((g) => g.category)).toEqual(["downloads"]);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(["parallel", "proxy"]);
  });

  it("finds nothing for an empty or unknown query", () => {
    expect(searchSettings(items, order, "  ")).toEqual([]);
    expect(searchSettings(items, order, "zzz")).toEqual([]);
  });

  it("ignores accents and case", () => {
    expect(score(items[0] as Searchable, "THÉME")).toBeGreaterThan(0);
  });
});
