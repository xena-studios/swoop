// What "New instance" (routes/creator.tsx) has been told so far, shared by its steps.
import type { SourceKind } from "@/components/start-chooser";
import type { LoaderId, PackSource } from "@/lib/swoop";

export type Kind = SourceKind;

/** The loader a Modrinth pack version runs on (its `loaders`), in Swoop's names. */
export function packLoader(loaders: string[]): LoaderId | null {
  for (const l of ["neoforge", "forge", "quilt", "fabric"] as const) {
    if (loaders.includes(l)) return l;
  }
  return null;
}

export interface ChosenPack {
  source: PackSource;
  title: string;
  version: string;
  game: string | null;
  /** The loader the pack runs on, when known before it's downloaded. */
  loader?: LoaderId | null;
  iconUrl?: string | null;
}

export interface Choices {
  kind: Kind;
  version: string;
  vanilla: boolean;
  /** A loader the player picked (Quilt, NeoForge, Forge); null means the right Fabric. */
  loaderPick: LoaderId | null;
  /** The picked loader's version; null means its recommended build. */
  loaderVersion: string | null;
  pack: ChosenPack | null;
  name: string;
  /** The player typed a name: stop suggesting one. */
  named: boolean;
  /** Null: what it is (its modpack's, Swoop's or its loader's). */
  icon: string | null;
  features: string[];
  memoryStep: number | null;
  /** Modrinth packs: load Swoop Core with the pack (docs/instances.md). */
  core: boolean;
}
