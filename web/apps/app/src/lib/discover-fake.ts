// The discover commands in a plain browser (`pnpm app`, the site's live demo): CurseForge
// modpacks, mods, resource packs and shaders, and FTB, ATLauncher and Technic modpacks, each
// with a description, a gallery (Swoop's own captures), versions and changelogs. CurseForge
// answers as it does through Swoop's proxy; with `?cfdown` it can't be reached until a key is
// entered in Settings (lib/modpacks-fake.ts). Installing a CurseForge mod goes into lib/content-fake.ts's instances.
import type { Fit, Item, Kind, Plan, PlanItem, Version } from "./content";
import { contentFake, fakeBody } from "./content-fake";
import type {
  Category,
  DiscoverCommand,
  RawDetails,
  RawHit,
  RawPage,
  RawQuery,
  RawRelease,
  Source,
} from "./discover";
import { fake } from "./fake";
import { fakeGallery, fakeIcon } from "./fake-gallery";
import { modpacksFake } from "./modpacks-fake";
import type { Instance } from "./swoop";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NO_KEY = "CURSEFORGE_KEY: CurseForge can't be reached right now";
const NOW = Math.floor(Date.UTC(2026, 11, 18) / 1000);
const DAY = 86_400;

interface FakePack {
  source: Exclude<Source, "modrinth">;
  id: string;
  kind: Kind;
  title: string;
  authors: string[];
  description: string;
  downloads: number;
  games: string[];
  loaders: string[];
  /** CurseForge category ids. */
  categories: string[];
  pictures: number;
  age: number;
  /** CurseForge projects it needs. */
  needs?: string[];
  /** The author forbids other apps from downloading it. */
  locked?: boolean;
}

const CF_CATEGORIES: Record<Kind, Category[]> = {
  modpack: [
    { id: "4475", name: "Adventure and RPG" },
    { id: "4472", name: "Tech" },
    { id: "4473", name: "Magic" },
    { id: "4479", name: "Hardcore" },
    { id: "5128", name: "Vanilla+" },
  ],
  mod: [
    { id: "421", name: "API and Library" },
    { id: "423", name: "Map and Information" },
    { id: "6814", name: "Performance" },
    { id: "420", name: "Storage" },
    { id: "412", name: "Technology" },
  ],
  resourcepack: [
    { id: "393", name: "16x" },
    { id: "394", name: "32x" },
    { id: "403", name: "Traditional" },
  ],
  shader: [
    { id: "6553", name: "Realistic" },
    { id: "6554", name: "Fantasy" },
    { id: "6555", name: "Vanilla" },
  ],
};

const cf = (p: Omit<FakePack, "source">): FakePack => ({ source: "curseforge", ...p });

const PACKS: FakePack[] = [
  // CurseForge modpacks
  cf({
    id: "715572",
    kind: "modpack",
    title: "All the Mods 9",
    authors: ["ATMTeam"],
    description:
      "Kitchen-sink pack for 1.20.1: hundreds of mods and a quest line to tie them together.",
    downloads: 15_000_000,
    games: ["1.20.1"],
    loaders: ["forge"],
    categories: ["4472", "4473"],
    pictures: 6,
    age: 4,
  }),
  cf({
    id: "285109",
    kind: "modpack",
    title: "RLCraft",
    authors: ["Shivaxi"],
    description: "A hardcore survival overhaul: dragons, thirst, and a world that wants you dead.",
    downloads: 21_000_000,
    games: ["1.12.2"],
    loaders: ["forge"],
    categories: ["4475", "4479"],
    pictures: 4,
    age: 120,
  }),
  cf({
    id: "925200",
    kind: "modpack",
    title: "Better MC [FORGE]",
    authors: ["LunaPixelStudios", "SharkieTheShark"],
    description:
      "Vanilla, but better: new biomes, structures and mobs that still feel like Minecraft.",
    downloads: 6_800_000,
    games: ["1.20.1"],
    loaders: ["forge"],
    categories: ["4475", "5128"],
    pictures: 5,
    age: 18,
  }),
  // CurseForge mods
  cf({
    id: "238222",
    kind: "mod",
    title: "Just Enough Items (JEI)",
    authors: ["mezz"],
    description: "View items and recipes.",
    downloads: 412_000_000,
    games: ["26.4", "1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric", "forge", "neoforge"],
    categories: ["423"],
    pictures: 3,
    age: 2,
  }),
  cf({
    id: "324717",
    kind: "mod",
    title: "Jade",
    authors: ["Snownee"],
    description: "Shows what you're looking at, and what's inside it.",
    downloads: 120_000_000,
    games: ["26.4", "1.21.4", "1.21.1"],
    loaders: ["fabric", "forge", "neoforge"],
    categories: ["423"],
    pictures: 2,
    age: 7,
  }),
  cf({
    id: "422301",
    kind: "mod",
    title: "Sophisticated Backpacks",
    authors: ["P3pp3rF1y"],
    description: "Backpacks that upgrade: more slots, auto-pickup, and a crafting grid.",
    downloads: 98_000_000,
    games: ["1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric", "forge", "neoforge"],
    categories: ["420"],
    pictures: 4,
    age: 11,
    needs: ["618298"],
  }),
  cf({
    id: "618298",
    kind: "mod",
    title: "Sophisticated Core",
    authors: ["P3pp3rF1y"],
    description: "The library Sophisticated Backpacks and Storage share.",
    downloads: 90_000_000,
    games: ["1.21.4", "1.21.1", "1.20.1"],
    loaders: ["fabric", "forge", "neoforge"],
    categories: ["421"],
    pictures: 0,
    age: 11,
  }),
  cf({
    id: "400100",
    kind: "mod",
    title: "Locked Example Mod",
    authors: ["example-author"],
    description: "Its author only allows downloads from CurseForge's own site.",
    downloads: 80_000,
    games: ["1.21.4"],
    loaders: ["fabric"],
    categories: ["412"],
    pictures: 0,
    age: 300,
    locked: true,
  }),
  // CurseForge resource packs and shaders
  cf({
    id: "236821",
    kind: "resourcepack",
    title: "Faithful 32x",
    authors: ["Faithful Resource Pack"],
    description: "The textures you know at twice the resolution.",
    downloads: 31_000_000,
    games: ["26.4", "1.21.4", "1.21.1", "1.8.9"],
    loaders: [],
    categories: ["394", "403"],
    pictures: 4,
    age: 15,
  }),
  cf({
    id: "627557",
    kind: "shader",
    title: "Complementary Shaders - Unbound",
    authors: ["EminGT"],
    description: "Complementary with its own look: brighter skies and stronger colour.",
    downloads: 9_400_000,
    games: ["26.4", "1.21.4", "1.21.1"],
    loaders: [],
    categories: ["6554"],
    pictures: 6,
    age: 21,
  }),
  // FTB
  {
    source: "ftb",
    id: "100",
    kind: "modpack",
    title: "FTB StoneBlock 3",
    authors: ["FTB Team"],
    description: "In a world surrounded by stone, build yourself a subterranean kingdom.",
    downloads: 2_536_038,
    games: ["1.18.2"],
    loaders: ["forge"],
    categories: ["Magic", "Tech", "Questing"],
    pictures: 3,
    age: 400,
  },
  {
    source: "ftb",
    id: "126",
    kind: "modpack",
    title: "FTB Evolution",
    authors: ["FTB Team"],
    description: "A big NeoForge pack with a quest book that follows you from stone age to space.",
    downloads: 1_204_000,
    games: ["1.21.1"],
    loaders: ["neoforge"],
    categories: ["Tech", "Exploration"],
    pictures: 4,
    age: 9,
  },
  {
    source: "ftb",
    id: "35",
    kind: "modpack",
    title: "FTB Revelation",
    authors: ["FTB Team"],
    description: "A general-purpose pack with a bit of everything.",
    downloads: 1_049_793,
    games: ["1.12.2"],
    loaders: ["forge"],
    categories: ["Kitchen Sink"],
    pictures: 1,
    age: 900,
  },
  // ATLauncher
  {
    source: "atlauncher",
    id: "491",
    kind: "modpack",
    title: "Sky Factory 4",
    authors: [],
    description: "Skyblock with trees, sieves and prestige.",
    downloads: 0,
    games: ["1.12.2"],
    loaders: [],
    categories: [],
    pictures: 0,
    age: 0,
  },
  {
    source: "atlauncher",
    id: "516",
    kind: "modpack",
    title: "Lithium",
    authors: [],
    description: "A small Fabric pack with biomes and a minimap.",
    downloads: 0,
    games: ["1.21.11"],
    loaders: [],
    categories: [],
    pictures: 0,
    age: 0,
  },
  {
    source: "atlauncher",
    id: "597",
    kind: "modpack",
    title: "All The Forge 10",
    authors: [],
    description: "A big NeoForge pack.",
    downloads: 0,
    games: ["1.21.1", "1.20.1"],
    loaders: [],
    categories: [],
    pictures: 0,
    age: 0,
  },
  // Technic
  {
    source: "technic",
    id: "tekkit-2",
    kind: "modpack",
    title: "Tekkit 2",
    authors: ["sct"],
    description: "Alchemy, factories and mines on 1.12.2.",
    downloads: 553_222,
    games: ["1.12.2"],
    loaders: [],
    categories: [],
    pictures: 1,
    age: 60,
  },
  {
    source: "technic",
    id: "tekkit-legends",
    kind: "modpack",
    title: "Tekkit Legends",
    authors: ["CanVox"],
    description: "Tekkit returns in this legendary pack!",
    downloads: 4_863_219,
    games: ["1.7.10"],
    loaders: [],
    categories: [],
    pictures: 1,
    age: 3_200,
  },
  {
    source: "technic",
    id: "attack-of-the-bteam",
    kind: "modpack",
    title: "Attack of the B-Team",
    authors: ["TechnicPack"],
    description: "Become a spider, build a castle in the sky, or both.",
    downloads: 9_100_000,
    games: ["1.6.4"],
    loaders: [],
    categories: [],
    pictures: 1,
    age: 3_900,
  },
];

const nameOf = (kind: Kind, id: string) => CF_CATEGORIES[kind].find((c) => c.id === id)?.name ?? id;

function find(source: Source, id: string): FakePack {
  const p = PACKS.find((x) => x.source === source && x.id === id);
  if (!p) throw new Error(`${source} has no project ${id}`);
  return p;
}

function hit(p: FakePack): RawHit {
  return {
    provider: p.source,
    id: p.id,
    kind: p.kind,
    title: p.title,
    description: p.description,
    icon_url: fakeIcon(`${p.source}${p.id}`, p.games),
    author: p.authors[0] ?? null,
    downloads: p.downloads,
    updated: p.age ? NOW - p.age * DAY : null,
    game_versions: p.games,
    loaders: p.loaders,
    categories: p.categories.map((c) => nameOf(p.kind, c)),
    url: pageUrl(p),
  };
}

function pageUrl(p: FakePack): string {
  switch (p.source) {
    case "curseforge":
      return `https://www.curseforge.com/minecraft/${p.kind === "modpack" ? "modpacks" : p.kind === "mod" ? "mc-mods" : p.kind === "shader" ? "shaders" : "texture-packs"}/${p.id}`;
    case "ftb":
      return `https://www.feed-the-beast.com/modpacks/${p.id}`;
    case "atlauncher":
      return `https://atlauncher.com/pack/${p.title.replace(/[^A-Za-z0-9]/g, "")}`;
    case "technic":
      return `https://www.technicpack.net/modpack/${p.id}`;
  }
}

function details(p: FakePack): RawDetails {
  const h = hit(p);
  const cfHtml = p.source === "curseforge";
  const body = cfHtml
    ? `<h2>About</h2><p>${p.description}</p><ul><li>Runs on ${p.games.join(", ")}</li><li>${p.loaders.length ? `Loaders: ${p.loaders.join(", ")}` : "No loader needed"}</li></ul><p><img src="${fakeGallery(p.id, 1)[0]?.url ?? ""}" alt="In game"></p><script>alert("never runs")</script>`
    : p.source === "atlauncher"
      ? p.description
      : fakeBody({ ...p, versions: p.games });
  return {
    provider: p.source,
    id: p.id,
    kind: p.kind,
    title: p.title,
    summary: p.description,
    body,
    icon_url: h.icon_url,
    authors: p.authors,
    downloads: p.downloads,
    updated: h.updated,
    game_versions: p.games,
    loaders: p.loaders,
    categories: h.categories,
    gallery: fakeGallery(`${p.source}${p.id}`, p.pictures).map((g, i) => ({
      ...g,
      thumb: null,
      title: p.source === "technic" ? "Background" : i === 1 ? null : g.title,
    })),
    links: {
      page: h.url,
      source: p.source === "curseforge" && p.kind === "mod" ? "https://example.com/source" : null,
      issues: p.source === "atlauncher" ? null : "https://example.com/issues",
      wiki: p.source === "ftb" ? "https://example.com/wiki" : null,
      discord:
        p.source === "atlauncher" || p.downloads > 5_000_000 ? "https://example.com/discord" : null,
      donate: [],
      other: p.source === "atlauncher" ? [{ label: "Website", url: "https://example.com" }] : [],
    },
    changelog:
      p.source === "technic"
        ? `- **2026-12-01**: [Updated to version 1.3.0](https://example.com/changelog) (${p.authors[0] ?? "author"})\n- **2026-10-14**: Updated to version 1.2.6`
        : null,
  };
}

function releases(p: FakePack): RawRelease[] {
  const out: RawRelease[] = [];
  const [newest, ...rest] = p.games;
  if (!newest) return out;
  const loaders = p.kind === "mod" || p.kind === "modpack" ? p.loaders : [];
  const at = (n: number) => NOW - (p.age + n * 12) * DAY;
  if (p.source === "technic")
    return [
      {
        id: "1.3.0",
        name: "1.3.0 (latest)",
        game_versions: [],
        loaders: [],
        channel: "beta",
        published: null,
      },
      {
        id: "1.2.6",
        name: "1.2.6 (recommended)",
        game_versions: [newest],
        loaders: [],
        channel: "release",
        published: null,
      },
      {
        id: "1.2.5",
        name: "1.2.5",
        game_versions: [],
        loaders: [],
        channel: "beta",
        published: null,
      },
    ];
  // One file per loader for the newest version (CurseForge's way), a beta, then older ones.
  const split = p.source === "curseforge" && p.kind === "mod" ? loaders : [loaders];
  let n = 0;
  for (const l of split) {
    const ls = Array.isArray(l) ? l : [l];
    out.push({
      id: `${p.id}${++n}`,
      name: `${p.title.split(" ")[0]?.toLowerCase()}-${newest}${ls.length === 1 ? `-${ls[0]}` : ""}-3.1.0`,
      game_versions: [newest],
      loaders: ls,
      channel: "release",
      published: p.source === "atlauncher" ? null : at(0),
    });
  }
  out.push({
    id: `${p.id}${++n}`,
    name: `${p.title.split(" ")[0]?.toLowerCase()}-${newest}-3.2.0-beta.1`,
    game_versions: [newest],
    loaders,
    channel: "beta",
    published: p.source === "atlauncher" ? null : at(1) + 20 * DAY,
  });
  for (const [i, g] of rest.entries()) {
    out.push({
      id: `${p.id}${++n}`,
      name: `${p.title.split(" ")[0]?.toLowerCase()}-${g}-2.${9 - i}.0`,
      game_versions: [g],
      loaders,
      channel: "release",
      published: p.source === "atlauncher" ? null : at(i + 2),
    });
  }
  return out.sort((a, b) => (b.published ?? 0) - (a.published ?? 0));
}

/** A CurseForge file as the resolver sees it (lib/content.ts `Version`). */
function asVersion(p: FakePack, game: string): Version {
  return {
    id: `${p.id}-${game}`,
    project_id: p.id,
    name: `${p.title} ${game}`,
    version_number: `${p.title.split(" ")[0]?.toLowerCase()}-${game}-3.1.0`,
    game_versions: [game],
    loaders:
      p.kind === "shader" ? ["iris", "optifine"] : p.kind === "mod" ? p.loaders : ["minecraft"],
    version_type: "release",
    date_published: new Date((NOW - p.age * DAY) * 1000).toISOString(),
    files: [
      {
        url: "",
        filename: `${p.title.replace(/\W+/g, "-").toLowerCase()}-${game}.${p.kind === "mod" ? "jar" : "zip"}`,
        primary: true,
        size: 900_000,
      },
    ],
  };
}

function why(p: FakePack, inst: Instance): string | null {
  if (p.kind === "mod" && inst.loader === "vanilla") return "Vanilla instances can't run mods";
  if (p.kind === "shader" && (inst.loader === "vanilla" || inst.loader === "legacy-fabric"))
    return inst.loader === "vanilla"
      ? "Shaders need a mod loader"
      : "Shaders need Minecraft 1.14 or newer";
  if (
    p.kind === "mod" &&
    !p.loaders.includes(inst.loader) &&
    !(inst.loader === "quilt" && p.loaders.includes("fabric"))
  )
    return `Not made for ${inst.loader === "legacy-fabric" ? "Legacy Fabric" : inst.loader}`;
  if (!p.games.includes(inst.game_version)) return `No build for Minecraft ${inst.game_version}`;
  if (p.locked) return "Only downloadable from CurseForge's site";
  return null;
}

function plan(p: FakePack, inst: Instance, items: Item[]): Plan {
  if (items.some((i) => i.project_id === p.id))
    return { items: [], missing: [], conflicts: [], already_installed: true };
  const item = (x: FakePack, of: string | null): PlanItem => ({
    kind: x.kind,
    project_id: x.id,
    title: x.title,
    icon_url: fakeIcon(`${x.source}${x.id}`, x.games),
    version: asVersion(x, inst.game_version),
    reason: of ? { kind: "dependency", of } : { kind: "requested" },
    replaces: null,
  });
  const deps = (p.needs ?? [])
    .map((id) => find("curseforge", id))
    .filter((d) => !items.some((i) => i.project_id === d.id));
  return {
    items: [item(p, null), ...deps.map((d) => item(d, p.title))],
    missing: [],
    conflicts: [],
    already_installed: false,
  };
}

function search(source: Source, q: RawQuery): RawPage {
  const text = q.query.trim().toLowerCase();
  const found = PACKS.filter(
    (p) =>
      p.source === source &&
      p.kind === q.kind &&
      (!text || `${p.title} ${p.description}`.toLowerCase().includes(text)) &&
      (!q.game || p.games.includes(q.game)) &&
      (!q.loader ||
        (q.kind !== "mod" && q.kind !== "modpack") ||
        source !== "curseforge" ||
        p.loaders.includes(q.loader)) &&
      (!q.category || p.categories.includes(q.category)),
  );
  if (q.sort === "downloads" || (!q.sort && !text)) found.sort((a, b) => b.downloads - a.downloads);
  if (q.sort === "updated" || q.sort === "newest") found.sort((a, b) => a.age - b.age);
  // FTB and Technic answer everything at once; the others page.
  const paged = source === "curseforge" || source === "atlauncher";
  if (!paged && q.offset > 0) return { hits: [], offset: q.offset, total: q.offset };
  const hits = paged ? found.slice(q.offset, q.offset + q.limit) : found;
  return { hits: hits.map(hit), offset: q.offset, total: found.length };
}

async function reachable(): Promise<boolean> {
  const s = (await modpacksFake.call("curseforge_key_status", {})) as { available: boolean };
  return s.available;
}

export const discoverFake = {
  async call(command: DiscoverCommand, args: Record<string, unknown>): Promise<unknown> {
    await sleep(160);
    const source = args.source as Source;
    if (source === "curseforge" && !(await reachable())) throw new Error(NO_KEY);
    switch (command) {
      case "discover_search":
        return search(source, args.query as RawQuery);
      case "discover_project":
        return details(find(source, String(args.id)));
      case "discover_versions":
        return releases(find(source, String(args.id)));
      case "discover_changelog": {
        const p = find(source, String(args.id));
        const v = releases(p).find((r) => r.id === args.version);
        if (source === "curseforge")
          return `<p><strong>${v?.name ?? "This file"}</strong></p><ul><li>Fixed items vanishing from backpacks</li><li>Updated translations</li></ul>`;
        if (source === "ftb")
          return `## ${v?.name ?? ""}\n\n- Updated 40 mods\n- New quests in chapter 3\n- Fixed the starter kit`;
        return null;
      }
      case "discover_categories":
        return source === "curseforge" ? CF_CATEGORIES[args.kind as Kind] : [];
      case "discover_fit": {
        const p = find(source, String(args.project));
        const all = await Promise.all(
          ((await fake.call("list_instances", {})) as Instance[]).map(async (inst) => ({
            inst,
            items: (await contentFake.target(inst.name)).items,
          })),
        );
        return all.map(({ inst, items }): Fit => {
          const reason = why(p, inst);
          return {
            instance: inst.name,
            version: reason ? null : `${p.id}-${inst.game_version}`,
            version_number: reason ? null : asVersion(p, inst.game_version).version_number,
            reason,
            installed: items.some((i) => i.project_id === p.id),
          };
        });
      }
      case "discover_plan":
      case "discover_install": {
        const p = find(source, String(args.project));
        const { inst, items } = await contentFake.target(String(args.instance));
        const reason = why(p, inst);
        if (reason) throw new Error(reason);
        const pl = plan(p, inst, items);
        if (command === "discover_plan") return pl;
        const total = pl.items.length * 10;
        for (const [i, it] of pl.items.entries()) {
          for (let step = 0; step <= 10; step++) {
            contentFake.emit({
              instance: inst.name,
              project: p.id,
              stage: `Downloading ${it.title}`,
              done: i * 10 + step,
              total,
            });
            await sleep(70);
          }
          const file = it.version.files[0]?.filename ?? `${it.project_id}.jar`;
          items.push({
            kind: it.kind,
            file,
            title: it.title,
            version_number: it.version.version_number,
            project_id: it.project_id,
            version_id: it.version.id,
            icon_url: it.icon_url,
            enabled: true,
            builtin: false,
            dependency: it.reason.kind === "dependency",
            size: 900_000,
            author: find("curseforge", it.project_id).authors[0] ?? null,
            provider: "curseforge",
            curseforge_id: Number(it.project_id),
            page_url: pageUrl(find("curseforge", it.project_id)),
            added: Math.floor(Date.now() / 1000),
          });
        }
        return items.map((x) => ({ ...x }));
      }
      default:
        return null;
    }
  },
};
