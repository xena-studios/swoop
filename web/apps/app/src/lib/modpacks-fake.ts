// Other sites' modpacks for a plain browser (`pnpm app`): a few real-looking packs per site,
// their versions, and a pack status with files to download by hand. CurseForge answers, as it
// does through Swoop's proxy; `?cfdown` pretends it can't be reached (the proxy down and no
// key), until a key is entered in Settings. `?cfkey` pretends the player entered their own.

import { fakeIcon } from "./fake-gallery";
import type {
  CurseforgeKey,
  ManualFile,
  ModpackStatus,
  PackProvider,
  ProviderHit,
  ProviderVersion,
} from "./modpacks";

const flags = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
/** The player entered their own key. */
let ownKey = flags.has("cfkey");
/** Swoop's proxy can't be reached, or has no CurseForge access (test flags). */
const cfMissing = flags.has("cfmissing");
const cfDown = flags.has("cfdown") || cfMissing;
const cfAvailable = () => ownKey || !cfDown;
const keyStatus = (): CurseforgeKey => ({
  available: cfAvailable(),
  built_in: false,
  own: ownKey,
});
/** Instances made from a CurseForge zip in this session still wait for these. */
const waiting = new Map<string, ManualFile[]>();
/** Instances a pack manages: the demo's Fabulously Optimized has an update waiting. */
const managed = new Map<
  string,
  { provider: PackProvider; title: string; current: string; next: string }
>([
  [
    "Fabulously Optimized",
    { provider: "modrinth", title: "Fabulously Optimized", current: "6.4.0", next: "6.5.0" },
  ],
]);

type Row = [id: string, title: string, description: string, downloads: number, games: string[]];
const ROWS: Record<Exclude<PackProvider, "modrinth">, Row[]> = {
  curseforge: [
    ["715572", "All the Mods 9", "Kitchen-sink pack for 1.20.1.", 15_000_000, ["1.20.1"]],
    ["520914", "RLCraft", "A hardcore survival overhaul.", 21_000_000, ["1.12.2"]],
    ["925200", "Better MC [FORGE]", "Vanilla, but better.", 6_800_000, ["1.20.1"]],
  ],
  ftb: [
    [
      "100",
      "FTB StoneBlock 3",
      "In a world surrounded by stone, build yourself a kingdom.",
      2_535_126,
      ["1.18.2"],
    ],
    [
      "35",
      "FTB Revelation",
      "A general-purpose pack with a bit of everything.",
      1_049_793,
      ["1.12.2"],
    ],
    ["11", "FTB Lite 3", "A light 1.7.10 pack for older computers.", 210_000, ["1.7.10"]],
  ],
  atlauncher: [
    ["491", "Sky Factory 4", "Skyblock with trees, sieves and prestige.", 0, ["1.12.2"]],
    ["516", "Lithium", "A small Fabric pack with biomes and a minimap.", 0, ["1.21.11"]],
    ["597", "All The Forge 10", "A big NeoForge pack.", 0, ["1.21.1", "1.20.1"]],
  ],
  technic: [
    ["tekkit-2", "Tekkit 2", "Alchemy, factories and mines on 1.12.2.", 553_222, ["1.12.2"]],
    [
      "tekkit-legends",
      "Tekkit Legends",
      "Tekkit returns in this legendary pack!",
      4_863_200,
      ["1.7.10"],
    ],
    ["shivaxi-rlcraft", "RLCraft", "Hardcore survival on Technic.", 1_900_000, ["1.12.2"]],
  ],
};

function hits(provider: Exclude<PackProvider, "modrinth">, query: string): ProviderHit[] {
  const q = query.trim().toLowerCase();
  return ROWS[provider]
    .filter(([, title]) => !q || title.toLowerCase().includes(q))
    .map(([id, title, description, downloads, games]) => ({
      provider,
      id,
      title,
      description,
      icon_url: fakeIcon(`${provider}${id}`, games),
      downloads,
      game_versions: games,
      author: provider === "ftb" ? "FTB Team" : null,
      url: null,
    }));
}

function versions(provider: PackProvider, pack: string): ProviderVersion[] {
  const game =
    Object.values(ROWS)
      .flat()
      .find(([id]) => id === pack)?.[4][0] ?? "1.20.1";
  const loader = game === "1.21.11" ? "fabric" : "forge";
  const v = (id: string, name: string, stable: boolean): ProviderVersion => ({
    id,
    name,
    game,
    loader,
    stable,
    released: null,
  });
  if (provider === "technic")
    return [
      v("1.3.0", "1.3.0 (latest)", false),
      v("1.2.6", "1.2.6 (recommended)", true),
      v("1.2.5", "1.2.5", false),
    ];
  return [v("3", "1.11.8-beta", false), v("2", "1.11.7", true), v("1", "1.11.6", true)];
}

export const NO_KEY = cfMissing
  ? "CURSEFORGE_KEY: CurseForge isn't available in Swoop yet"
  : "CURSEFORGE_KEY: CurseForge can't be reached right now";

export const modpacksFake = {
  handles(command: string): boolean {
    return command.startsWith("modpack_") || command.includes("curseforge");
  },

  /** After a fake install: a CurseForge zip leaves files to download by hand. */
  created(
    name: string,
    fromZip: boolean,
    link?: { provider: PackProvider; title: string; current: string },
  ) {
    if (link) managed.set(name, { ...link, next: link.current });
    if (!fromZip || cfAvailable()) return;
    waiting.set(name, [
      {
        path: "mods/curseforge-4712866.jar",
        name: "CurseForge project 238222",
        url: "https://www.curseforge.com/projects/238222",
        id: "curseforge:238222",
      },
      {
        path: "mods/curseforge-5000001.jar",
        name: "CurseForge project 300000",
        url: "https://www.curseforge.com/projects/300000",
        id: "curseforge:300000",
      },
    ]);
  },

  call(command: string, args: Record<string, unknown>): unknown {
    const provider = args.provider as PackProvider;
    switch (command) {
      case "modpack_search":
        if (provider === "modrinth") throw new Error("Modrinth is searched with modrinth_search");
        if (provider === "curseforge" && !cfAvailable()) throw new Error(NO_KEY);
        return hits(provider, String(args.query ?? ""));
      case "modpack_versions":
        if (provider === "curseforge" && !cfAvailable()) throw new Error(NO_KEY);
        return versions(provider, String(args.pack));
      case "modpack_status": {
        const name = String(args.instance);
        const link = managed.get(name);
        const latest: ProviderVersion | null = link
          ? {
              id: "latest",
              name: link.next,
              game: null,
              loader: null,
              stable: true,
              released: null,
            }
          : null;
        const status: ModpackStatus = {
          managed: Boolean(link),
          provider: link?.provider ?? null,
          title: link?.title ?? null,
          current: link?.current ?? null,
          latest,
          update_available: Boolean(link && link.current !== link.next),
          manual: waiting.get(name) ?? [],
        };
        return status;
      }
      case "modpack_update": {
        const link = managed.get(String(args.instance));
        if (link) link.current = link.next;
        return { notes: [], manual: waiting.get(String(args.instance)) ?? [] };
      }
      case "modpack_manual_add":
      case "modpack_manual_file": {
        const name = String(args.instance);
        const list = waiting.get(name) ?? [];
        const picked = command === "modpack_manual_file" ? 1 : (args.paths as unknown[]).length;
        const added = Math.min(list.length, picked || list.length);
        waiting.set(name, list.slice(added));
        return { added, missing: list.length - added };
      }
      case "curseforge_key_status":
        return keyStatus();
      case "set_curseforge_key":
        ownKey = String(args.key).trim() !== "";
        return keyStatus();
      case "read_curseforge_zip":
        return {
          name: "All the Mods 9",
          version: "0.2.60",
          game: "1.20.1",
          loader: "forge",
          mods: 412,
          key: cfAvailable(),
        };
      case "stage_curseforge_zip":
        return "/fake/imports/atm9.zip";
      default:
        return null;
    }
  },
};
