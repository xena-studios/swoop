// Swoop's mod and modpack for other launchers (the download page's "For other launchers").
//
// mods.json is the output of `swoop downloads --json` (crates/swoop-core/src/downloads.rs),
// made from the jars the launcher bundles; a test fails when it's out of date. Regenerate it
// with `cargo run -q -p swoop-cli -- downloads --json > web/apps/site/src/data/mods.json`.
// Every file it names is a release asset under that name (docs/RELEASING.md).

import data from "./mods.json";

/** The loader families the jars are built for. Fabric's jars also run on Quilt. */
export type Family = "fabric" | "forge" | "neoforge" | "legacy-fabric";

export interface ModDownload {
  game: string;
  loader: Family;
  /** "full": Swoop Core and Swoop. "core": only Swoop Core exists so far. */
  layer: "full" | "core";
  /**
   * `mixin`: Swoop's Mixin loader, which Forge 1.13.2 to 1.14.4 need next to the others.
   */
  jars: { core: string; full: string | null; mixin?: string };
  /** The modpack by loader slug (fabric, quilt, forge, neoforge, legacy-fabric). */
  packs: Record<string, string>;
}

export const MOD_DOWNLOADS = data.downloads as ModDownload[];

/** Every file the release must have for this section to switch on. */
export const MOD_ASSETS: string[] = data.assets;

export const FAMILIES: Family[] = ["fabric", "forge", "neoforge", "legacy-fabric"];

export const FAMILY_NAMES: Record<Family, string> = {
  fabric: "Fabric / Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
  "legacy-fabric": "Legacy Fabric",
};

/** Names for the pack's own loader (a Fabric / Quilt version has one pack for each). */
export const PACK_LOADER_NAMES: Record<string, string> = {
  fabric: "Fabric",
  quilt: "Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
  "legacy-fabric": "Legacy Fabric",
};

/** Where a family's mods go, in words ("a Fabric or Quilt instance"). */
export const FAMILY_INSTANCE: Record<Family, string> = {
  fabric: "Fabric or Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
  "legacy-fabric": "Legacy Fabric",
};
