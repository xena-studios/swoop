// Instance sources and the Swoop modpack (docs/instances.md, "Commands"): installing a Swoop
// instance from the pack, its status and updates, the Swoop Core switch, and "Add performance
// mods". The commands live in crates/swoop-desktop/src/swoop_pack.rs; in a plain browser they're
// stood in for here (an install is create_instance with Swoop's extras).
import { queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { fake, packFake } from "./fake/lazy";
import { loaderLabel } from "./format";
import { withInstall } from "./live";
import { queries, queryClient } from "./queries";
import { call, type Instance, inDesktop, type LoaderId } from "./swoop";
import { loaderFor, recommendedMemory } from "./versions";

export type InstanceSource = "swoop" | "modrinth" | "vanilla" | "import" | "custom";
/** Which Swoop layer the launcher loads for an instance. */
export type SwoopLayer = "full" | "core" | "off";

export interface SwoopPackPlan {
  game: string;
  loader: LoaderId;
  revision: number;
  swoop: { core: boolean; full: boolean; note?: string | null };
  mods: { title: string; version: string; state: string }[];
  resource_pack?: string | null;
  artifact: string;
}

export interface PackStatus {
  managed: boolean;
  revision: number | null;
  installed_revision?: number | null;
  update_available: boolean;
  changes: string[];
}

/** Where an instance came from; older instances have no `source`, so it's worked out. */
export function sourceOf(
  inst: Pick<Instance, "source" | "modpack" | "pack" | "loader" | "features">,
): InstanceSource {
  if (inst.source) return inst.source;
  if (inst.modpack || inst.pack) return "modrinth";
  if (inst.loader === "vanilla") return "vanilla";
  if (inst.features?.includes("hud") || inst.features?.includes("essentials")) return "swoop";
  return "custom";
}

/** The Swoop layer an instance runs with (docs/instances.md defaults when unset, as
 *  crates/swoop-core instance.rs `swoop_layer`). Whether Swoop exists for the instance's
 *  version and loader is a separate question: see `swoopAvailability`. */
export function swoopLayerOf(inst: Instance): SwoopLayer {
  if (sourceOf(inst) === "swoop") return "full";
  if (inst.swoop) return inst.swoop;
  if (inst.loader === "vanilla") return "off";
  const src = sourceOf(inst);
  return src === "modrinth" || src === "import" ? "core" : "full";
}

/** Whether Swoop (`full`) and Swoop Core (`core`) exist for a version and loader, from the jars
 *  the launcher ships (crates/swoop-core compat.rs, via `swoop_availability`). `note` says why
 *  not, e.g. "Swoop isn't available for NeoForge 1.21.1 yet". */
export interface SwoopAvailability {
  core: boolean;
  full: boolean;
  note?: string | null;
}

/** Swoop Core can be switched on Modrinth, imported and custom instances wherever Core exists
 *  for the instance's version and loader (Forge and NeoForge included). */
export function coreSwitchable(
  inst: Instance,
  avail: SwoopAvailability | null | undefined,
): boolean {
  const src = sourceOf(inst);
  return src !== "swoop" && src !== "vanilla" && inst.loader !== "vanilla" && Boolean(avail?.core);
}

/** The line to show when Swoop isn't available for an instance's version and loader; null when it
 *  is, on vanilla (which never has it), or while that isn't known yet. */
export function swoopMissingNote(
  inst: Pick<Instance, "game_version" | "loader">,
  avail: SwoopAvailability | null | undefined,
): string | null {
  if (!avail || avail.core || inst.loader === "vanilla") return null;
  return (
    avail.note || `Swoop isn't available for ${loaderLabel[inst.loader]} ${inst.game_version} yet`
  );
}

/** One of the desktop app's pack commands. Its errors reach the caller as they are: a pack that
 *  can't be found must never turn into another kind of instance. */
async function desktop<T>(command: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** Install a new Swoop instance (the Swoop modpack for that version). */
export async function installSwoop(spec: {
  name: string;
  game: string;
  loader?: LoaderId | null;
  /** None: Swoop's own. */
  icon?: string | null;
  /** None: what suits the version on this computer. */
  memory_mb?: number;
}): Promise<Instance> {
  if (inDesktop)
    return desktop<Instance>("swoop_pack_install", {
      name: spec.name,
      game: spec.game,
      // Swoop's own loader family unless one was picked (Fabric 1.14+, Legacy Fabric before).
      loader: spec.loader ?? loaderFor(spec.game),
      icon: spec.icon ?? null,
      memoryMb: spec.memory_mb ?? null,
    });
  const { made: inst, over } = await withInstall(spec.name, () =>
    call("create_instance", {
      spec: {
        name: spec.name,
        game_version: spec.game,
        vanilla: false,
        loader:
          spec.loader && spec.loader !== "fabric" && spec.loader !== "legacy-fabric"
            ? spec.loader
            : null,
        loader_version: null,
        icon: spec.icon ?? null,
        memory_mb: spec.memory_mb ?? recommendedMemory(spec.game, false),
        features: ["essentials", "hud"],
        pack: null,
        server: null,
      },
    }),
  );
  if ((await over).cancelled) throw new Error("You cancelled the install.");
  const tagged: Instance = { ...inst, source: "swoop", swoop: "full" };
  await fake.call("update_instance", { instance: tagged });
  return tagged;
}

export async function packStatus(instance: string): Promise<PackStatus> {
  if (!inDesktop) return packFake.status(instance);
  return desktop<PackStatus>("swoop_pack_status", { instance });
}

export async function packUpdate(instance: string): Promise<{ problems: string[] }> {
  if (inDesktop) return desktop("swoop_pack_update", { instance });
  return packFake.update(instance);
}

/** Switch Swoop Core on or off. */
export async function setSwoopCore(inst: Instance, on: boolean): Promise<Instance> {
  if (!inDesktop) {
    const next: Instance = { ...inst, swoop: on ? "core" : "off" };
    await fake.call("update_instance", { instance: next });
    return next;
  }
  return desktop<Instance>("swoop_core_set", { instance: inst.name, on });
}

export async function addPerformanceMods(
  instance: string,
): Promise<{ added: string[]; problems: string[] }> {
  if (!inDesktop) return { added: ["Sodium", "Lithium", "FerriteCore"], problems: [] };
  return desktop("performance_mods_add", { instance });
}

/** Settings → "Add Swoop Core to new modpacks". */
export async function coreDefault(): Promise<boolean> {
  if (!inDesktop) return packFake.coreDefault();
  return desktop<boolean>("swoop_core_default", {});
}

export async function setCoreDefault(on: boolean): Promise<boolean> {
  if (!inDesktop) return packFake.setCoreDefault(on);
  return desktop<boolean>("set_swoop_core_default", { on });
}

/** Whether Swoop and Swoop Core exist for `game` on `loader`. */
export async function swoopAvailability(
  game: string,
  loader: LoaderId,
): Promise<SwoopAvailability> {
  if (!inDesktop) return packFake.availability(game, loader);
  return desktop<SwoopAvailability>("swoop_availability", { game, loader });
}

/** The newest Minecraft release Swoop is made for. For a while after Mojang releases one, that's
 *  the release before it. */
async function newestWithSwoop(): Promise<string> {
  const versions = await queryClient.ensureQueryData(queries.versions());
  for (const v of versions) {
    if (v.kind !== "release") continue;
    const loader = loaderFor(v.id);
    if (loader === "vanilla") break;
    if ((await queryClient.ensureQueryData(packQueries.availability(v.id, loader))).full)
      return v.id;
  }
  throw new Error("Swoop isn't available for any version of Minecraft on this computer.");
}

export const packQueries = {
  newest: () => queryOptions({ queryKey: ["newest-with-swoop"], queryFn: newestWithSwoop }),
  availability: (game: string, loader: LoaderId) =>
    queryOptions({
      queryKey: ["swoop-availability", game, loader],
      queryFn: () => swoopAvailability(game, loader),
      // Fixed for a build: it's the jars the launcher ships.
      staleTime: Number.POSITIVE_INFINITY,
    }),
  coreDefault: () => queryOptions({ queryKey: ["swoop-core-default"], queryFn: coreDefault }),
  status: (instance: string) =>
    queryOptions({
      queryKey: ["swoop-pack-status", instance],
      queryFn: () => packStatus(instance),
      staleTime: 10 * 60_000,
    }),
  plan: (game: string, loader: LoaderId | null) =>
    queryOptions({
      queryKey: ["swoop-pack-plan", game, loader],
      queryFn: async () =>
        inDesktop ? desktop<SwoopPackPlan>("swoop_pack_plan", { game, loader }) : null,
      staleTime: 10 * 60_000,
    }),
};
