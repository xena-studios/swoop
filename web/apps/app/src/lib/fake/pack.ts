// Swoop's own pack commands (lib/pack.ts) in a plain browser.
import { loaderLabel } from "../format";
import type { PackStatus, SwoopAvailability } from "../pack";
import type { LoaderId } from "../swoop";
import { fake } from "./app";

let coreDefault = true;
const updated = new Set<string>();

function status(instance: string): PackStatus {
  // The sample "PvP 1.8.9" is one Swoop revision behind, so the Update button shows.
  const behind = instance === "PvP 1.8.9" && !updated.has(instance);
  return {
    managed: true,
    revision: 3,
    installed_revision: behind ? 2 : 3,
    update_available: behind,
    changes: behind ? ["Swoop 0.1.1", "Swoop resource pack r3"] : [],
  };
}

/** The browser preview's stand-in for compat.rs's table (the desktop app asks Rust). */
const FAKE_SWOOP: Partial<Record<LoaderId, string[]>> = {
  "legacy-fabric": ["1.8.9"],
  fabric: ["1.20", "1.20.1", "1.21.4", "26.4", "26.4.1"],
  quilt: ["1.20", "1.20.1", "26.4", "26.4.1"],
  forge: ["1.8.9", "1.20", "1.20.1"],
  neoforge: ["26.4"],
};

function availability(game: string, loader: LoaderId): SwoopAvailability {
  const on = FAKE_SWOOP[loader]?.includes(game) ?? false;
  if (on) return { core: true, full: true, note: null };
  return {
    core: false,
    full: false,
    note:
      loader === "vanilla"
        ? "Swoop needs a mod loader"
        : `Swoop isn't available for ${loaderLabel[loader]} ${game} yet`,
  };
}

export const packFake = {
  status,
  async update(instance: string): Promise<{ problems: string[] }> {
    await fake.call("fake_update" as "modpack_update", { instance });
    updated.add(instance);
    return { problems: [] };
  },
  coreDefault: () => coreDefault,
  setCoreDefault(on: boolean): boolean {
    coreDefault = on;
    return on;
  },
  availability,
};
