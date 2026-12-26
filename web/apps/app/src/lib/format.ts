import type { GameState, LoaderId } from "./swoop";

export const loaderLabel: Record<LoaderId, string> = {
  fabric: "Fabric",
  "legacy-fabric": "Legacy Fabric",
  quilt: "Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
  ornithe: "Ornithe",
  babric: "Babric",
  liteloader: "LiteLoader",
  vanilla: "Vanilla",
};

export type Tone = "ok" | "warn" | "idle";

export const stateLabel: Record<GameState, string> = {
  installing: "Installing",
  running: "Running",
  stopped: "Ready",
};

export const stateTone = (s: GameState): Tone =>
  s === "running" ? "ok" : s === "installing" ? "warn" : "idle";

/** "2.0 GB" for 2048 MB. */
export const memory = (mb: number) => `${(mb / 1024).toFixed(1)} GB`;

/** Whole percent, or null while the total is unknown. */
export const percent = (done: number | null, total: number | null) =>
  done !== null && total ? Math.min(100, Math.floor((done / total) * 100)) : null;
