import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/components/markdown";
import {
  compactCount,
  type Fit,
  fileSize,
  filterItems,
  groupItems,
  type Item,
  itemKey,
  nextOffset,
  type Plan,
  pageLabel,
  planSummary,
  sortFits,
} from "./content";

const item = (over: Partial<Item>): Item => ({
  kind: "mod",
  file: "x.jar",
  title: "X",
  version_number: null,
  project_id: null,
  version_id: null,
  icon_url: null,
  enabled: true,
  builtin: false,
  dependency: false,
  size: 0,
  ...over,
});

describe("compactCount", () => {
  it("shortens big numbers", () => {
    expect(compactCount(512)).toBe("512");
    expect(compactCount(8_432)).toBe("8.4K");
    expect(compactCount(1_000)).toBe("1K");
    expect(compactCount(1_537_291)).toBe("1.5M");
    expect(compactCount(265_586_630)).toBe("266M");
    expect(compactCount(9_999_999_999)).toBe("10B");
  });
});

describe("nextOffset", () => {
  it("asks for the next page until everything is loaded", () => {
    const hits = Array.from({ length: 20 }, () => ({}) as never);
    expect(nextOffset({ hits, offset: 0, limit: 20, total_hits: 45 })).toBe(20);
    expect(nextOffset({ hits: hits.slice(0, 5), offset: 40, limit: 20, total_hits: 45 })).toBe(
      undefined,
    );
    expect(nextOffset({ hits: [], offset: 0, limit: 20, total_hits: 0 })).toBe(undefined);
  });
});

describe("filterItems", () => {
  const list = [
    item({ title: "Sodium", file: "sodium.jar", author: "jellysquid3", added: 40 }),
    item({ title: "Iris", file: "iris.jar", enabled: false, added: 30 }),
    item({ title: "Swoop", file: "", builtin: true }),
    item({ title: "Lithium", file: "lithium.jar", added: 20 }),
  ];
  it("matches name, file and author, ignoring case", () => {
    expect(filterItems(list, "JELLY", "name").map((i) => i.title)).toEqual(["Sodium"]);
    expect(filterItems(list, "iris.j", "name").map((i) => i.title)).toEqual(["Iris"]);
    expect(filterItems(list, "nothing", "name")).toEqual([]);
  });
  it("sorts by name, newest first, or on first; built-ins stay on top", () => {
    const titles = (s: "name" | "added" | "enabled") =>
      filterItems(list, "", s).map((i) => i.title);
    expect(titles("name")).toEqual(["Swoop", "Iris", "Lithium", "Sodium"]);
    expect(titles("added")).toEqual(["Swoop", "Sodium", "Iris", "Lithium"]);
    expect(titles("enabled")).toEqual(["Swoop", "Lithium", "Sodium", "Iris"]);
  });
  it("names the site for the page link", () => {
    expect(pageLabel(item({ page_url: "https://modrinth.com/mod/x", provider: "modrinth" }))).toBe(
      "View on Modrinth",
    );
    expect(pageLabel(item({ page_url: "https://cf/x", provider: "curseforge" }))).toBe(
      "View on CurseForge",
    );
    expect(pageLabel(item({}))).toBeNull();
  });
});

describe("groupItems", () => {
  it("groups by kind, mods first, built-ins first, then by name", () => {
    const groups = groupItems([
      item({ kind: "resourcepack", title: "Pack", file: "p.zip" }),
      item({ title: "zeta", file: "z.jar" }),
      item({ title: "Alpha", file: "a.jar" }),
      item({ title: "Swoop", file: "", builtin: true }),
      item({ kind: "shader", title: "Shade", file: "s.zip" }),
    ]);
    expect(groups.map((g) => g.kind)).toEqual(["mod", "resourcepack", "shader"]);
    expect(groups[0]?.items.map((i) => i.title)).toEqual(["Swoop", "Alpha", "zeta"]);
  });
  it("leaves out empty groups", () => {
    expect(groupItems([])).toEqual([]);
  });
  it("keys built-ins by title", () => {
    expect(itemKey(item({ file: "", title: "Swoop", builtin: true }))).toBe("mod:Swoop");
    expect(itemKey(item({ file: "a.jar" }))).toBe("mod:a.jar");
  });
});

describe("sortFits", () => {
  it("puts instances it runs on first", () => {
    const makeFit = (instance: string, reason: string | null): Fit => ({
      instance,
      reason,
      version: null,
      version_number: null,
      installed: false,
    });
    const sorted = sortFits([makeFit("b", "No build"), makeFit("c", null), makeFit("a", null)]);
    expect(sorted.map((f) => f.instance)).toEqual(["a", "c", "b"]);
  });
});

describe("planSummary", () => {
  const plan = (over: Partial<Plan>): Plan => ({
    items: [],
    missing: [],
    conflicts: [],
    already_installed: false,
    ...over,
  });
  const dep = { kind: "dependency", of: "A" } as const;
  const req = { kind: "requested" } as const;
  const planItem = (reason: typeof dep | typeof req) => ({
    kind: "mod" as const,
    project_id: "p",
    title: "P",
    icon_url: null,
    version: {} as never,
    reason,
    replaces: null,
  });
  it("describes what an install will do", () => {
    expect(planSummary(plan({ already_installed: true }))).toBe("Already installed");
    expect(planSummary(plan({ conflicts: ["A doesn't work with B"] }))).toBe(
      "A doesn't work with B",
    );
    expect(planSummary(plan({ missing: ["Fabric API"] }))).toBe("Nothing available for Fabric API");
    expect(planSummary(plan({ items: [planItem(req)] }))).toBe("");
    expect(planSummary(plan({ items: [planItem(req), planItem(dep)] }))).toBe(
      "Also adds 1 thing it needs",
    );
  });
});

describe("fileSize", () => {
  it("formats sizes", () => {
    expect(fileSize(0)).toBe("");
    expect(fileSize(900)).toBe("900 B");
    expect(fileSize(48_000)).toBe("47 KB");
    expect(fileSize(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});

describe("renderMarkdown", () => {
  it("keeps formatting and safe links", () => {
    const html = renderMarkdown("## Hi\n\n**bold** [site](https://example.com)");
    expect(html).toContain("<h2>Hi</h2>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('href="https://example.com"');
  });
  it("drops scripts, handlers, styles, frames and non-http links", () => {
    const html = renderMarkdown(
      '<script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">x</a><iframe src="https://e.com"></iframe><p style="color:red">y</p><img src="https://cdn.modrinth.com/a.png">',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("style=");
    expect(html).toContain('src="https://cdn.modrinth.com/a.png"');
  });
});
