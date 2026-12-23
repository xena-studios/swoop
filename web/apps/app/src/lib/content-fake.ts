// The content commands in a plain browser (`pnpm app`): a handful of believable Modrinth
// projects and per-instance content, with a fake install that reports progress, so the
// Mods screen and Content tab can be built and looked at without Rust.

import type {
  ContentCommand,
  ContentProgress,
  Fit,
  Item,
  Kind,
  Plan,
  Project,
  SearchHit,
  SearchPage,
  SearchQuery,
  Update,
  Version,
} from "./content";
import { fake } from "./fake";
import { fakeGallery } from "./fake-gallery";
import type { Instance } from "./swoop";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const progressHandlers = new Set<(p: ContentProgress) => void>();

const CDN = "https://cdn.modrinth.com/data";
interface FakeProject {
  id: string;
  slug: string;
  type: Kind;
  title: string;
  author: string;
  description: string;
  downloads: number;
  follows: number;
  categories: string[];
  /** Game versions with builds. */
  versions: string[];
  loaders: string[];
  icon: string | null;
  needs?: string[];
  /** How many gallery pictures it has. */
  pictures?: number;
  /** The rest of the team, after `author`. */
  team?: string[];
  /** Days since its last update. */
  age?: number;
}

const projects: FakeProject[] = [
  {
    id: "1KVo5zza",
    slug: "fabulously-optimized",
    type: "modpack",
    title: "Fabulously Optimized",
    author: "robotkoer",
    description: "Improve your graphics and performance with this simple modpack.",
    downloads: 12_400_000,
    follows: 6_100,
    categories: ["optimization", "lightweight"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric"],
    icon: `${CDN}/1KVo5zza/a39a1c98b424bcd29aaf3141c4f1589b2fdb51f8_96.webp`,
    pictures: 5,
    team: ["Madis0"],
    age: 3,
  },
  {
    id: "BYfVnHa7",
    slug: "simply-optimized",
    type: "modpack",
    title: "Simply Optimized",
    author: "fayer3",
    description:
      "The leading performance modpack: only optimizations, nothing that changes the game.",
    downloads: 2_100_000,
    follows: 1_900,
    categories: ["optimization"],
    versions: ["1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric", "quilt"],
    icon: null,
    pictures: 2,
    age: 12,
  },
  {
    id: "ADAS3Hw8",
    slug: "adrenaserver",
    type: "modpack",
    title: "Cobblestone Adventures",
    author: "example-packs",
    description: "Quests, new dungeons and a gentle tech line on NeoForge.",
    downloads: 840_000,
    follows: 2_400,
    categories: ["adventure", "multiplayer"],
    versions: ["1.21.1"],
    loaders: ["neoforge"],
    icon: null,
    pictures: 6,
    age: 40,
  },
  {
    id: "AANobbMI",
    slug: "sodium",
    type: "mod",
    title: "Sodium",
    author: "jellysquid3",
    description: "The fastest and most compatible rendering optimization mod for Minecraft.",
    downloads: 265_586_630,
    follows: 31_200,
    categories: ["optimization"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric"],
    icon: `${CDN}/AANobbMI/icon.png`,
    pictures: 4,
    team: ["IMS", "douira"],
    age: 12,
  },
  {
    id: "gvQqBUqZ",
    slug: "lithium",
    type: "mod",
    title: "Lithium",
    author: "jellysquid3",
    description: "No-compromises game logic optimization mod.",
    downloads: 98_412_000,
    follows: 14_800,
    categories: ["optimization"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric"],
    icon: `${CDN}/gvQqBUqZ/icon.png`,
  },
  {
    id: "mOgUt4GM",
    slug: "modmenu",
    type: "mod",
    title: "Mod Menu",
    author: "Prospector",
    description: "Adds a mod menu to view the list of mods you have installed.",
    downloads: 141_000_000,
    follows: 20_400,
    categories: ["utility"],
    versions: ["26.4", "1.21.4", "1.21.1"],
    loaders: ["fabric"],
    icon: `${CDN}/mOgUt4GM/5a20ed1450a0e1e79a1fe04e61bb4e5878bf1d20.png`,
    needs: ["P7dR8mSH"],
  },
  {
    id: "P7dR8mSH",
    slug: "fabric-api",
    type: "mod",
    title: "Fabric API",
    author: "modmuss50",
    description:
      "Lightweight and modular API providing common hooks and intercompatibility measures.",
    downloads: 180_000_000,
    follows: 22_000,
    categories: ["library"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric"],
    icon: `${CDN}/P7dR8mSH/icon.png`,
  },
  {
    id: "axolotl",
    slug: "axolotlclient",
    type: "mod",
    title: "AxolotlClient",
    author: "moehreag",
    description: "Customizable HUD and client quality-of-life features, for old and new versions.",
    downloads: 410_000,
    follows: 900,
    categories: ["utility", "social"],
    versions: ["1.8.9", "1.21.4"],
    loaders: ["legacy-fabric", "fabric"],
    icon: null,
  },
  {
    id: "XEJYvI0t",
    slug: "simple-pvp-edit",
    type: "resourcepack",
    title: "Simple PvP Edit",
    author: "packmaker",
    description: "A clean 16x edit for PvP: short swords, clear particles, low fire.",
    downloads: 173_672,
    follows: 410,
    categories: ["combat", "16x", "simplistic"],
    versions: ["1.8.9", "1.21.4", "26.4"],
    loaders: ["minecraft"],
    icon: null,
    pictures: 3,
    age: 200,
  },
  {
    id: "HVnmMxH1",
    slug: "complementary-reimagined",
    type: "shader",
    title: "Complementary Shaders - Reimagined",
    author: "EminGT",
    description: "Visual improvement while keeping the game's original feel.",
    downloads: 41_200_000,
    follows: 9_100,
    categories: ["semi-realistic"],
    versions: ["26.4", "1.21.4", "1.21.1"],
    loaders: ["iris", "optifine"],
    icon: `${CDN}/HVnmMxH1/icon.png`,
    pictures: 6,
    age: 21,
  },
  {
    id: "YL57xq9U",
    slug: "iris",
    type: "mod",
    title: "Iris Shaders",
    author: "coderbot",
    description:
      "A modern shader pack loader for Minecraft, compatible with existing OptiFine packs.",
    downloads: 98_000_000,
    follows: 16_000,
    categories: ["decoration", "optimization"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric", "neoforge"],
    icon: `${CDN}/YL57xq9U/icon.png`,
    pictures: 2,
    team: ["IMS"],
    age: 6,
  },
  {
    id: "F8BQNPWX",
    slug: "faithful-32x",
    type: "resourcepack",
    title: "Faithful 32x",
    author: "faithful-resources",
    description: "The classic look of Minecraft at twice the resolution.",
    downloads: 3_900_000,
    follows: 4_200,
    categories: ["32x", "vanilla-like"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1", "1.8.9"],
    loaders: ["minecraft"],
    icon: null,
    pictures: 4,
    age: 9,
  },
  {
    id: "Q1vvjJYV",
    slug: "bsl-shaders",
    type: "shader",
    title: "BSL Shaders",
    author: "CaptTatsu",
    description: "Bright, colourful and fast; a favourite since 2017.",
    downloads: 22_000_000,
    follows: 7_300,
    categories: ["semi-realistic", "fantasy"],
    versions: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["iris", "optifine"],
    icon: null,
    pictures: 5,
    age: 75,
  },
];

// `?fake&worst`: a project with a very long name and description.
const worst = typeof location !== "undefined" && new URLSearchParams(location.search).has("worst");
if (worst) {
  projects.unshift({
    id: "longlong",
    slug: "long",
    type: "mod",
    title:
      "The Extremely Long Named Quality Of Life And Performance Improvements Collection For Everyone",
    author: "someone-with-a-very-long-username-that-does-not-break",
    description:
      "Averyveryverylongunbrokenwordwithoutanyspacesthatshouldtruncateandnotoverflowthecardatall and then a normal sentence that keeps going for a while to fill three lines and beyond.",
    downloads: 9_999_999_999,
    follows: 123_456_789,
    categories: ["optimization", "utility", "decoration", "adventure"],
    versions: ["26.4", "1.8.9"],
    loaders: ["fabric", "legacy-fabric"],
    icon: null,
  });
}

const contents = new Map<string, Item[]>();

function hit(p: FakeProject): SearchHit {
  return {
    project_id: p.id,
    project_type: p.type,
    slug: p.slug,
    author: p.author,
    title: p.title,
    description: p.description,
    icon_url: p.icon,
    downloads: p.downloads,
    follows: p.follows,
    // Modrinth mixes loaders into the categories.
    categories: [...p.categories, ...p.loaders],
    display_categories: [...p.categories, ...p.loaders],
    // Modrinth lists versions oldest first.
    versions: [...p.versions].reverse(),
    gallery: [],
    color: null,
    date_modified: updated(p),
  };
}

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18);
const updated = (p: FakeProject) => new Date(NOW - (p.age ?? 30) * DAY).toISOString();

function version(p: FakeProject, game: string, n = 0): Version {
  const channel = n === 1 ? "beta" : n === 2 ? "alpha" : "release";
  const number = `${3 - Math.min(n, 2)}.${n === 0 ? 1 : 0}.0${n === 1 ? "-beta.2" : n === 2 ? "-alpha.1" : ""}+${game}`;
  const pack = p.type === "modpack";
  return {
    id: `${p.id}-${game}${n ? `-${n}` : ""}`,
    project_id: p.id,
    name: `${p.title} ${number}`,
    version_number: number,
    game_versions: [game],
    loaders: p.loaders,
    version_type: channel,
    date_published: new Date(NOW - ((p.age ?? 30) + n * 9) * DAY).toISOString(),
    files: [
      {
        url: pack ? `https://cdn.modrinth.com/data/${p.id}/versions/${n}/${p.slug}.mrpack` : "",
        filename: `${p.slug}-${number}.${pack ? "mrpack" : p.type === "mod" ? "jar" : "zip"}`,
        primary: true,
        size: 1_200_000,
        hashes: { sha1: "0".repeat(40) },
      },
    ],
    changelog:
      n === 0
        ? `## ${number}\n\n- Works with Minecraft ${game}\n- Fixed a crash when leaving a world\n- Faster loading on big packs`
        : n === 1
          ? `Beta for ${game}. Expect rough edges.`
          : null,
  };
}

/** A description like an author's: headings, a list, a picture, and a script that the
 *  sanitiser has to drop. */
function fakeBody(p: {
  title: string;
  description: string;
  loaders: string[];
  versions: string[];
  id: string;
}): string {
  const pic = fakeGallery(p.id, 1)[0];
  return [
    `## About`,
    p.description,
    pic ? `![${p.title} in game](${pic.url})` : "",
    `### What it does`,
    `- Works with **${p.loaders.join(", ")}**`,
    `- Builds for ${p.versions.join(", ")}`,
    `- Keeps your settings between updates`,
    `<script>alert("never runs")</script>`,
    `### Questions`,
    `Read the wiki first, then ask on the issue tracker. [Source](https://example.com/source)`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export { fakeBody };

/** Every build: a release per game version, and a beta and an alpha for the newest. */
function versionsOf(p: FakeProject): Version[] {
  const [newest, ...rest] = p.versions;
  if (!newest) return [];
  return [
    version(p, newest, 0),
    version(p, newest, 1),
    version(p, newest, 2),
    ...rest.map((g) => version(p, g, 0)),
  ].sort((a, b) => b.date_published.localeCompare(a.date_published));
}

function loaderOk(p: FakeProject, inst: Instance): string | null {
  if (p.type === "mod" && inst.loader === "vanilla") return "Vanilla instances can't run mods";
  if (p.type === "shader" && inst.loader !== "fabric")
    return "Shaders need Minecraft 1.14 or newer";
  if (p.type === "modpack") return "Modpacks become their own instance";
  if (p.type === "mod" && !p.loaders.includes(inst.loader))
    return `Not made for ${inst.loader === "legacy-fabric" ? "Legacy Fabric" : "Fabric"}`;
  if (!p.versions.includes(inst.game_version)) return `No build for ${inst.game_version}`;
  return null;
}

async function instance(name: string): Promise<Instance> {
  const all = (await fake.call("list_instances", {})) as Instance[];
  const inst = all.find((i) => i.name === name);
  if (!inst) throw new Error(`no instance named ${name}`);
  return inst;
}

function seeded(inst: Instance): Item[] {
  const cached = contents.get(inst.name);
  if (cached) return cached;
  const items: Item[] = [];
  if (inst.game_version === "1.8.9" && inst.loader !== "vanilla")
    items.push(builtin("mod", "Swoop", ""));
  if (inst.game_version === "1.8.9") items.push(builtin("resourcepack", "Swoop UI", "Swoop.zip"));
  if (inst.loader === "fabric") {
    const sodium = projects.find((p) => p.slug === "sodium");
    if (sodium) items.push(itemFor(sodium, inst.game_version, false));
    items.push({
      kind: "mod",
      file: "my-own-mod.jar",
      title: "my-own-mod",
      version_number: null,
      project_id: null,
      version_id: null,
      icon_url: null,
      enabled: false,
      builtin: false,
      dependency: false,
      size: 48_000,
      added: 1_797_000_000,
    });
    items.push({
      kind: "mod",
      file: "jei-fabric-19.21.jar",
      title: "Just Enough Items",
      version_number: null,
      project_id: null,
      version_id: null,
      icon_url: null,
      enabled: true,
      builtin: false,
      dependency: false,
      size: 1_400_000,
      author: "mezz",
      provider: "curseforge",
      curseforge_id: 238222,
      page_url: "https://www.curseforge.com/minecraft/mc-mods/jei",
      added: 1_796_000_000,
    });
  }
  contents.set(inst.name, items);
  return items;
}

function builtin(kind: Kind, title: string, file: string): Item {
  return {
    kind,
    file,
    title,
    version_number: "0.1.0",
    project_id: null,
    version_id: null,
    icon_url: null,
    enabled: true,
    builtin: true,
    dependency: false,
    size: 0,
  };
}

function itemFor(p: FakeProject, game: string, dependency: boolean): Item {
  const v = version(p, game);
  return {
    kind: p.type,
    file: v.files[0]?.filename ?? `${p.slug}.jar`,
    title: p.title,
    version_number: v.version_number,
    project_id: p.id,
    version_id: v.id,
    icon_url: p.icon,
    enabled: true,
    builtin: false,
    dependency,
    size: 1_200_000,
    author: p.author,
    provider: "modrinth",
    page_url: `https://modrinth.com/${p.type}/${p.slug}`,
    added: Math.floor(Date.now() / 1000),
  };
}

function plan(p: FakeProject, inst: Instance, items: Item[]): Plan {
  if (items.some((i) => i.project_id === p.id))
    return { items: [], missing: [], conflicts: [], already_installed: true };
  const deps = (p.needs ?? [])
    .map((id) => projects.find((x) => x.id === id))
    .filter((d): d is FakeProject => !!d && !items.some((i) => i.project_id === d.id));
  const toItem = (x: FakeProject, of: string | null) => ({
    kind: x.type,
    project_id: x.id,
    title: x.title,
    icon_url: x.icon,
    version: version(x, inst.game_version),
    reason: of ? ({ kind: "dependency", of } as const) : ({ kind: "requested" } as const),
    replaces: null,
  });
  return {
    items: [toItem(p, null), ...deps.map((d) => toItem(d, p.title))],
    missing: [],
    conflicts: [],
    already_installed: false,
  };
}

export const contentFake = {
  async call(command: ContentCommand, args: Record<string, unknown>): Promise<unknown> {
    await sleep(120);
    switch (command) {
      case "content_search": {
        const q = args.query as SearchQuery;
        const text = q.query.trim().toLowerCase();
        const all = projects.filter(
          (p) =>
            p.type === q.kind &&
            (!text || `${p.title} ${p.description}`.toLowerCase().includes(text)) &&
            (!q.game || p.versions.includes(q.game)) &&
            (!q.loader ||
              (q.kind !== "mod" && q.kind !== "modpack") ||
              p.loaders.includes(q.loader) ||
              (q.loader === "quilt" && p.loaders.includes("fabric"))) &&
            q.categories.every((c) => p.categories.includes(c)),
        );
        const by: Partial<Record<string, (a: FakeProject, b: FakeProject) => number>> = {
          downloads: (a, b) => b.downloads - a.downloads,
          follows: (a, b) => b.follows - a.follows,
          updated: (a, b) => (a.age ?? 30) - (b.age ?? 30),
          newest: (a, b) => (a.age ?? 30) - (b.age ?? 30),
        };
        const order = by[q.sort ?? (text ? "relevance" : "downloads")];
        if (order) all.sort(order);
        // Plenty of pages in worst mode, to exercise infinite scroll.
        const pool = worst ? Array.from({ length: 6 }, () => all).flat() : all;
        const limit = q.limit ?? 20;
        const page: SearchPage = {
          hits: pool.slice(q.offset, q.offset + limit).map((p, i) => ({
            ...hit(p),
            project_id: `${p.id}${worst ? `-${q.offset + i}` : ""}`,
          })),
          offset: q.offset,
          limit,
          total_hits: pool.length,
        };
        if (worst) await sleep(1200);
        return page;
      }
      case "content_project": {
        const id = String(args.project).split("-")[0] ?? "";
        const p = projects.find((x) => x.id === id || x.slug === id);
        if (!p) throw new Error("not found on Modrinth");
        const project: Project = {
          id: p.id,
          slug: p.slug,
          project_type: p.type,
          title: p.title,
          description: p.description,
          body: fakeBody(p),
          icon_url: p.icon,
          gallery: fakeGallery(p.id, p.pictures ?? 0).map((g, i) => ({ ...g, featured: i === 0 })),
          categories: p.categories,
          downloads: p.downloads,
          followers: p.follows,
          license: { id: "MIT", name: "MIT License", url: null },
          source_url: "https://example.com/source",
          issues_url: "https://example.com/issues",
          wiki_url: p.type === "mod" ? "https://example.com/wiki" : null,
          discord_url: p.follows > 5000 ? "https://example.com/discord" : null,
          // Modrinth lists them oldest first.
          game_versions: [...p.versions].reverse(),
          loaders: p.loaders,
          updated: updated(p),
          published: "2021-01-03T00:00:00Z",
          donation_urls:
            p.follows > 10_000 ? [{ platform: "Ko-fi", url: "https://example.com/donate" }] : [],
          authors: [p.author, ...(p.team ?? [])],
        };
        return project;
      }
      case "content_versions": {
        const p = projects.find((x) => x.id === String(args.project).split("-")[0]);
        return p ? versionsOf(p) : [];
      }
      case "content_fit": {
        const p = projects.find((x) => x.id === String(args.project).split("-")[0]);
        const all = (await fake.call("list_instances", {})) as Instance[];
        return all.map((inst): Fit => {
          const why = p ? loaderOk(p, inst) : "Not found";
          return {
            instance: inst.name,
            version: why ? null : `${p?.id}-${inst.game_version}`,
            version_number: why || !p ? null : version(p, inst.game_version).version_number,
            reason: why,
            installed: seeded(inst).some((i) => i.project_id === p?.id),
          };
        });
      }
      case "content_plan": {
        const inst = await instance(String(args.instance));
        const p = projects.find((x) => x.id === String(args.project).split("-")[0]);
        if (!p) throw new Error("not found on Modrinth");
        const why = loaderOk(p, inst);
        if (why) throw new Error(why);
        return plan(p, inst, seeded(inst));
      }
      case "content_install": {
        const inst = await instance(String(args.instance));
        const p = projects.find((x) => x.id === String(args.project).split("-")[0]);
        if (!p) throw new Error("not found on Modrinth");
        const why = loaderOk(p, inst);
        if (why) throw new Error(why);
        const items = seeded(inst);
        const pl = plan(p, inst, items);
        for (let i = 0; i < pl.items.length; i++) {
          const it = pl.items[i];
          if (!it) continue;
          const emit = (x: Partial<ContentProgress>) => {
            for (const h of progressHandlers)
              h({
                instance: inst.name,
                project: String(args.project),
                stage: null,
                done: null,
                total: null,
                ...x,
              });
          };
          emit({ stage: `Downloading ${it.title}` });
          for (let step = 0; step <= 10; step++) {
            emit({ done: i * 10 + step, total: pl.items.length * 10 });
            await sleep(90);
          }
          const src = projects.find((x) => x.id === it.project_id);
          if (src) items.push(itemFor(src, inst.game_version, it.reason.kind === "dependency"));
        }
        return items.map((x) => ({ ...x }));
      }
      case "content_list":
        // Copies, like the real backend's fresh JSON, so React Query sees the change.
        return seeded(await instance(String(args.instance))).map((i) => ({ ...i }));
      case "content_identify":
        return 0;
      case "content_updates": {
        const items = seeded(await instance(String(args.instance)));
        return items
          .filter((i) => i.title === "Sodium")
          .map(
            (i): Update => ({
              kind: i.kind,
              file: i.file,
              title: i.title,
              project_id: i.project_id ?? "",
              from: i.version_number ?? "",
              to: "1.0.1",
              version_id: "new",
            }),
          );
      }
      case "content_update": {
        const items = seeded(await instance(String(args.instance)));
        for (const i of items) if (i.title === "Sodium") i.version_number = "1.0.1";
        await sleep(600);
        return items;
      }
      case "content_set_enabled": {
        const items = seeded(await instance(String(args.instance)));
        const it = items.find((i) => i.kind === args.kind && i.file === args.file);
        if (!it || it.builtin) throw new Error("can't change built-in content");
        it.enabled = Boolean(args.enabled);
        return null;
      }
      case "content_remove": {
        const inst = await instance(String(args.instance));
        const items = seeded(inst);
        const at = items.findIndex((i) => i.kind === args.kind && i.file === args.file);
        if (at < 0 || items[at]?.builtin) throw new Error("can't remove built-in content");
        items.splice(at, 1);
        return null;
      }
      case "content_add_file": {
        const inst = await instance(String(args.instance));
        const file = String(args.file);
        const kind: Kind = file.endsWith(".jar") ? "mod" : "resourcepack";
        if (kind === "mod" && inst.loader === "vanilla")
          throw new Error("Vanilla instances can't run mods");
        seeded(inst).push({
          kind,
          file,
          title: file.replace(/\.(jar|zip)$/, ""),
          version_number: null,
          project_id: null,
          version_id: null,
          icon_url: null,
          enabled: true,
          builtin: false,
          dependency: false,
          size: (args.bytes as number[]).length,
        });
        return kind;
      }
      case "content_add_paths":
        return (args.paths as string[]).length;
      case "content_reveal":
        return null;
      default:
        return null;
    }
  },
  onProgress(handler: (p: ContentProgress) => void) {
    progressHandlers.add(handler);
    return () => {
      progressHandlers.delete(handler);
    };
  },
  /** For lib/discover-fake.ts: an instance and its (live) content list. */
  async target(name: string): Promise<{ inst: Instance; items: Item[] }> {
    const inst = await instance(name);
    return { inst, items: seeded(inst) };
  },
  /** For lib/discover-fake.ts: report install progress like the desktop does. */
  emit(p: ContentProgress) {
    for (const h of progressHandlers) h(p);
  },
};
