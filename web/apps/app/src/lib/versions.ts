// The version picker's model: releases grouped into eras ("1.21", "1.8"…), with badges, and
// the loader Swoop will use for each (Legacy Fabric before 1.14, Fabric after). Whether Swoop
// itself exists for a version and loader comes from the launcher: lib/pack.ts `swoopAvailability`.
import type { GameVersion, Instance, LoaderId } from "./swoop";

export interface Era {
  /** "1.21", or "26" for the year-numbered releases. */
  id: string;
  versions: GameVersion[];
}

/** The versions people pick most; starred in the picker. */
export const POPULAR = new Set(["1.8.9", "1.12.2", "1.16.5", "1.20.1", "1.21.1", "1.21.4"]);

export function eraOf(id: string): string {
  const parts = id.split(".");
  // Snapshots like "24w14a" or "26.1-snapshot-3" go with their release line where we can tell.
  if (parts[0] === "1" && parts[1]) return `1.${parts[1].replace(/[^0-9].*$/, "")}`;
  return parts[0]?.replace(/[^0-9].*$/, "") || id;
}

export function groupEras(versions: GameVersion[]): Era[] {
  const eras: Era[] = [];
  for (const v of versions) {
    const id = eraOf(v.id);
    const last = eras.at(-1);
    if (last && last.id === id) last.versions.push(v);
    else eras.push({ id, versions: [v] });
  }
  return eras;
}

/** Compare release ids like "1.8.9" < "1.14" < "26.4". Non-numeric parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((p) => Number.parseInt(p, 10) || 0);
  const pb = b.split(/[.-]/).map((p) => Number.parseInt(p, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Beta, Alpha, Classic and earlier: ids like b1.7.3, a1.2.6, c0.30_01c, rd-132211. */
export function isPreRelease(version: string): boolean {
  return /^(?:a|b|c|rd-|inf-)/.test(version);
}

export function loaderFor(version: string): LoaderId {
  // The 1.2 snapshots (11w47a to 12w08a) are older than any loader too.
  if (isPreRelease(version) || /^(?:11w|12w0)/.test(version)) return "vanilla";
  if (/^\d+\.\d/.test(version) && compareVersions(version, "1.3.1") < 0) return "vanilla";
  return compareVersions(version, "1.14") < 0 ? "legacy-fabric" : "fabric";
}

export const loaderWhy: Record<LoaderId, string> = {
  "legacy-fabric": "Fabric for versions before 1.14, with native Apple Silicon support.",
  fabric: "Light and fast, and where the performance mods live.",
  quilt: "A Fabric fork that also runs most Fabric mods.",
  neoforge: "For NeoForge mods and modpacks.",
  forge: "For Forge mods and modpacks.",
  ornithe: "Fabric for old versions, back to Alpha. For mods made for Ornithe.",
  babric: "Fabric for Beta 1.7.3 and its mods.",
  liteloader: "For .litemod mods from 1.8 to 1.12.2.",
  vanilla: "No mod loader: the game exactly as Mojang ships it.",
};

/** A loader version as the player knows it: Forge's Maven names carry the game version
 *  ("1.20.1-47.4.28", "1.8.9-11.15.1.2318-1.8.9"); show just Forge's part. */
export function loaderVersionLabel(
  inst: Pick<Instance, "game_version" | "loader_version">,
): string {
  const v = inst.loader_version ?? "";
  const prefix = `${inst.game_version}-`;
  const suffix = `-${inst.game_version}`;
  let out = v.startsWith(prefix) ? v.slice(prefix.length) : v;
  if (out.endsWith(suffix)) out = out.slice(0, -suffix.length);
  return out;
}

export function badgeFor(v: GameVersion, latest: string | undefined): string | null {
  if (v.id === latest) return "New";
  if (v.id === "1.8.9") return "PvP classic";
  if (v.kind === "snapshot") return "Snapshot";
  return null;
}

/** Memory a version usually needs, in MB, before the computer has been looked at. */
export function recommendedMemory(version: string, modpack: boolean): number {
  if (modpack) return 6144;
  return compareVersions(version, "1.13") < 0 ? 2048 : 3072;
}
