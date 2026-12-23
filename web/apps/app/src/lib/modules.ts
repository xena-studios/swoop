// Display names for Swoop's in-game module ids (docs/mod-v0.1.md), for messages like
// "Swoop turned off Entity culling after a crash".
import { MODULE_GROUPS } from "./beacon";

const EXTRA: Record<string, string> = {
  "perf.entityculling": "Entity culling",
  "perf.fastfont": "Fast text",
  "perf.batching": "Draw batching",
  "perf.chunks": "Chunk updates",
  "perf.memory": "Memory fixes",
  "perf.startup": "Faster startup",
  betterf3: "Better F3",
  skins3d: "3D skin layers",
  oldanimations: "1.7 animations",
};

const NAMES: Record<string, string> = {
  ...Object.fromEntries(MODULE_GROUPS.flatMap((g) => g.modules.map((m) => [m.id, m.name]))),
  ...EXTRA,
};

/** A module's name, or a readable form of its id when Swoop doesn't know it. */
export function moduleName(id: string): string {
  if (NAMES[id]) return NAMES[id];
  const words = id
    .replace(/^perf\./, "")
    .replace(/[._-]+/g, " ")
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "A", "A and B", "A, B and C". */
export function listNames(ids: string[]): string {
  const names = ids.map(moduleName);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
