// Modpacks from every site the creator browses (crates/swoop-core modpacks.rs; commands in
// crates/swoop-desktop/src/modpacks.rs): Modrinth through its own commands, CurseForge, FTB,
// ATLauncher and Technic through one shape. Also an instance's pack status and the files a
// pack needs the player to download by hand.
import { queryOptions } from "@tanstack/react-query";
import atlauncher from "@/assets/brands/atlauncher.png";
import curseforge from "@/assets/brands/curseforge.svg";
import ftb from "@/assets/brands/ftb.png";
import modrinth from "@/assets/brands/modrinth.svg";
import technic from "@/assets/brands/technic.png";
import type { PackProvider } from "@/components/start-chooser";
import { call } from "./swoop";

export type { PackProvider };

export interface ProviderInfo {
  id: PackProvider;
  label: string;
  /** The site's own mark (src/assets/brands; see its README). */
  mark: string;
  /** Where the results come from, said once under them. */
  credit: string;
}

/** In the order the modpack step offers them; Modrinth first. */
export const PROVIDERS: ProviderInfo[] = [
  { id: "modrinth", label: "Modrinth", mark: modrinth, credit: "Modpacks from Modrinth." },
  {
    id: "curseforge",
    label: "CurseForge",
    mark: curseforge,
    credit: "Modpacks from CurseForge, through its API.",
  },
  { id: "ftb", label: "FTB", mark: ftb, credit: "Modpacks from Feed The Beast (FTB)." },
  {
    id: "atlauncher",
    label: "ATLauncher",
    mark: atlauncher,
    credit: "Modpacks from ATLauncher's public pack list.",
  },
  {
    id: "technic",
    label: "Technic",
    mark: technic,
    credit: "Modpacks from the Technic Platform.",
  },
];

export function providerInfo(id: PackProvider): ProviderInfo {
  return PROVIDERS.find((p) => p.id === id) ?? (PROVIDERS[0] as ProviderInfo);
}

/** A modpack in search results (swoop-core `modpacks::Hit`). */
export interface ProviderHit {
  provider: PackProvider;
  id: string;
  title: string;
  description: string;
  icon_url: string | null;
  /** 0 when the site doesn't say. */
  downloads: number;
  /** Newest first. */
  game_versions: string[];
  author: string | null;
  url: string | null;
}

/** One version of a pack (swoop-core `modpacks::Version`). */
export interface ProviderVersion {
  id: string;
  name: string;
  game: string | null;
  loader: string | null;
  stable: boolean;
  released: number | null;
}

/** A file a pack needs that Swoop may not download (swoop-core `modpacks::ManualFile`). */
export interface ManualFile {
  path: string;
  name: string;
  file_name?: string | null;
  url: string;
  sha1?: string | null;
  md5?: string | null;
  id: string;
}

export interface ModpackStatus {
  managed: boolean;
  provider: PackProvider | null;
  title: string | null;
  current: string | null;
  latest: ProviderVersion | null;
  update_available: boolean;
  manual: ManualFile[];
}

/** How Swoop reaches CurseForge (desktop `curseforge_key_status`). */
export interface CurseforgeKey {
  /** Some route should work: Swoop's proxy (unless it just failed), a built-in key, or the
   *  player's own. */
  available: boolean;
  /** This build carries a key, used only when the proxy is down. */
  built_in: boolean;
  /** The player entered their own key, used instead of the proxy. */
  own: boolean;
}

/** What's in a CurseForge modpack zip (desktop `read_curseforge_zip`). */
export interface ZipInfo {
  name: string;
  version: string;
  game: string;
  loader: string | null;
  mods: number;
  key: boolean;
}

/** CurseForge out of reach (Swoop's proxy down, and no key to fall back on) fails with this
 *  prefix (swoop-core curseforge.rs). */
export function needsCurseforgeKey(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("CURSEFORGE_KEY");
}

/** What to say when CurseForge can't be used, for Discover and New instance alike. When Swoop's
 *  own server has no CurseForge access yet, trying again soon won't help, so it isn't offered. */
export function curseforgeProblem(error: unknown): { title: string; body: string; retry: boolean } {
  const notSetUp = error instanceof Error && /isn't available in Swoop yet/.test(error.message);
  return notSetUp
    ? {
        title: "CurseForge isn't available in Swoop yet",
        body: "Modrinth, FTB, ATLauncher and Technic work now.",
        retry: false,
      }
    : {
        title: "CurseForge can't be reached right now",
        body: "Try again in a few minutes. Modrinth, FTB, ATLauncher and Technic still work.",
        retry: true,
      };
}

/** A site's loader name in Swoop's ids, when it's one Swoop installs. */
export function loaderOf(
  name: string | null | undefined,
): "fabric" | "quilt" | "forge" | "neoforge" | null {
  const n = name?.toLowerCase();
  return n === "fabric" || n === "quilt" || n === "forge" || n === "neoforge" ? n : null;
}

/** The version the creator picks first: the newest stable one, else the newest. */
export function defaultVersion(versions: ProviderVersion[]): ProviderVersion | undefined {
  return versions.find((v) => v.stable) ?? versions[0];
}

/** "3 files", "1 file". */
export function files(n: number): string {
  return `${n} file${n === 1 ? "" : "s"}`;
}

export const modpackQueries = {
  search: (provider: PackProvider, query: string) =>
    queryOptions({
      queryKey: ["modpack-search", provider, query],
      queryFn: () => call("modpack_search", { provider, query }),
      staleTime: 5 * 60_000,
      retry: false,
    }),
  versions: (provider: PackProvider, pack: string) =>
    queryOptions({
      queryKey: ["modpack-versions", provider, pack],
      queryFn: () => call("modpack_versions", { provider, pack }),
      staleTime: 5 * 60_000,
    }),
  status: (instance: string) =>
    queryOptions({
      queryKey: ["modpack-status", instance],
      queryFn: () => call("modpack_status", { instance }),
      staleTime: 10 * 60_000,
      retry: false,
    }),
  curseforgeKey: () =>
    queryOptions({
      queryKey: ["curseforge-key"],
      queryFn: () => call("curseforge_key_status"),
    }),
};
