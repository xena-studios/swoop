import { describe, expect, it } from "vitest";
import type { SearchHit, Version } from "./content";
import {
  ago,
  type DiscoverVersion,
  defaultPackVersion,
  filterVersions,
  fromModrinthHit,
  fromModrinthVersion,
  fromRawHit,
  gameSummary,
  installable,
  nextPage,
  packSource,
  SOURCES,
  sourceInfo,
} from "./discover";
import { discoverFake } from "./discover-fake";

const v = (
  id: string,
  games: string[],
  loaders: string[],
  channel: DiscoverVersion["channel"],
) => ({
  id,
  name: id,
  game_versions: games,
  loaders,
  channel,
  published: null,
});

describe("sources", () => {
  it("lists every site Swoop browses, Modrinth first", () => {
    expect(SOURCES.map((s) => s.id)).toEqual([
      "modrinth",
      "curseforge",
      "ftb",
      "atlauncher",
      "technic",
    ]);
    expect(sourceInfo("ftb").kinds).toEqual(["modpack"]);
    expect(sourceInfo("curseforge").sorts).not.toContain("follows");
  });

  it("installs single projects only from Modrinth and CurseForge", () => {
    expect(installable("modrinth", "mod")).toBe(true);
    expect(installable("curseforge", "shader")).toBe(true);
    expect(installable("curseforge", "modpack")).toBe(false);
    expect(installable("technic", "mod")).toBe(false);
  });
});

describe("mapping", () => {
  it("splits Modrinth's loaders out of its categories and puts the newest version first", () => {
    const hit: SearchHit = {
      project_id: "AANobbMI",
      project_type: "mod",
      slug: "sodium",
      author: "jellysquid3",
      title: "Sodium",
      description: "Fast",
      icon_url: null,
      downloads: 1,
      follows: 2,
      categories: ["optimization", "fabric", "quilt"],
      display_categories: ["optimization", "fabric"],
      versions: ["1.20.1", "1.21.4"],
      gallery: [],
      color: null,
      date_modified: "2026-12-01T00:00:00Z",
    };
    const h = fromModrinthHit(hit);
    expect(h.loaders).toEqual(["fabric", "quilt"]);
    expect(h.categories).toEqual(["optimization"]);
    expect(h.game_versions).toEqual(["1.21.4", "1.20.1"]);
    expect(h.updated).toBe(Date.parse("2026-12-01T00:00:00Z"));
  });

  it("turns seconds into milliseconds for the other sites", () => {
    const h = fromRawHit({
      provider: "ftb",
      id: "100",
      kind: "modpack",
      title: "StoneBlock",
      description: "",
      icon_url: null,
      author: null,
      downloads: 0,
      updated: 1_700_000_000,
      game_versions: [],
      loaders: [],
      categories: [],
      url: null,
    });
    expect(h.updated).toBe(1_700_000_000_000);
    expect(h.follows).toBeNull();
  });

  it("finds a Modrinth modpack's .mrpack for the creator", () => {
    const ver: Version = {
      id: "v1",
      project_id: "p",
      name: "FO 6.5",
      version_number: "6.5.0",
      game_versions: ["1.21.1"],
      loaders: ["fabric"],
      version_type: "beta",
      date_published: "2026-12-01T00:00:00Z",
      files: [
        { url: "https://x/readme.txt", filename: "readme.txt", primary: true, size: 1 },
        {
          url: "https://x/fo.mrpack",
          filename: "fo.mrpack",
          primary: false,
          size: 1,
          hashes: { sha1: "abc" },
        },
      ],
      changelog: "Notes",
    };
    const d = fromModrinthVersion(ver);
    expect(d.channel).toBe("beta");
    expect(d.file).toEqual({ url: "https://x/fo.mrpack", sha1: "abc" });
    expect(d.changelog).toBe("Notes");
    expect(packSource("modrinth", { id: "p", title: "FO" }, d)).toMatchObject({
      kind: "modrinth",
      url: "https://x/fo.mrpack",
      project: "p",
      version: "v1",
    });
    expect(packSource("ftb", { id: "100", title: "SB" }, d)).toMatchObject({
      kind: "provider",
      provider: "ftb",
      pack: "100",
    });
    expect(packSource("modrinth", { id: "p", title: "FO" }, { ...d, file: null })).toBeNull();
  });
});

describe("helpers", () => {
  it("pages until every result is loaded", () => {
    expect(nextPage({ hits: [fakeHit()], offset: 0, total: 3 })).toBe(1);
    expect(nextPage({ hits: [fakeHit()], offset: 2, total: 3 })).toBeUndefined();
    expect(nextPage({ hits: [], offset: 0, total: 3 })).toBeUndefined();
  });

  it("filters versions by game, loader and channel", () => {
    const all = [
      v("a", ["1.21.4"], ["fabric"], "release"),
      v("b", ["1.21.4"], ["neoforge"], "beta"),
      v("c", ["1.20.1"], [], "release"),
    ];
    expect(
      filterVersions(all, { game: "1.21.4", loader: null, channel: null }).map((x) => x.id),
    ).toEqual(["a", "b"]);
    // A version without loaders (a resource pack) isn't hidden by a loader filter.
    expect(
      filterVersions(all, { game: null, loader: "fabric", channel: null }).map((x) => x.id),
    ).toEqual(["a", "c"]);
    expect(
      filterVersions(all, { game: null, loader: null, channel: "beta" }).map((x) => x.id),
    ).toEqual(["b"]);
    expect(defaultPackVersion([all[1] as DiscoverVersion, all[0] as DiscoverVersion])?.id).toBe(
      "a",
    );
  });

  it("says how long ago, and summarises versions", () => {
    const now = Date.UTC(2026, 11, 20);
    expect(ago(null)).toBeNull();
    expect(ago(now - 3600_000, now)).toBe("today");
    expect(ago(now - 3 * 86_400_000, now)).toBe("3 days ago");
    expect(ago(now - 70 * 86_400_000, now)).toBe("2 months ago");
    expect(ago(now - 800 * 86_400_000, now)).toBe("2 years ago");
    expect(gameSummary(["1.21.4", "1.21.1", "1.20.1"])).toBe("1.21.4 and 2 more");
    expect(gameSummary(["1.8.9"])).toBe("1.8.9");
  });
});

describe("the fake backend", () => {
  it("answers CurseForge without a key, as Swoop's proxy does", async () => {
    const page = (await discoverFake.call("discover_search", {
      source: "curseforge",
      query: {
        query: "",
        kind: "mod",
        game: null,
        loader: null,
        category: null,
        sort: null,
        offset: 0,
        limit: 20,
      },
    })) as { hits: unknown[] };
    expect(page.hits.length).toBeGreaterThan(0);
  });

  it("has modpacks with pages and versions for FTB, ATLauncher and Technic", async () => {
    for (const source of ["ftb", "atlauncher", "technic"] as const) {
      const page = (await discoverFake.call("discover_search", {
        source,
        query: {
          query: "",
          kind: "modpack",
          game: null,
          loader: null,
          category: null,
          sort: null,
          offset: 0,
          limit: 20,
        },
      })) as { hits: { id: string }[] };
      expect(page.hits.length).toBeGreaterThan(0);
      const id = page.hits[0]?.id ?? "";
      const details = (await discoverFake.call("discover_project", {
        source,
        id,
        kind: "modpack",
      })) as {
        title: string;
      };
      expect(details.title).toBeTruthy();
      const versions = (await discoverFake.call("discover_versions", {
        source,
        id,
        kind: "modpack",
      })) as unknown[];
      expect(versions.length).toBeGreaterThan(0);
    }
  });
});

function fakeHit() {
  return fromRawHit({
    provider: "technic",
    id: "x",
    kind: "modpack",
    title: "X",
    description: "",
    icon_url: null,
    author: null,
    downloads: 0,
    updated: null,
    game_versions: [],
    loaders: [],
    categories: [],
    url: null,
  });
}
