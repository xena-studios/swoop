// "Copy setup to another version" and Swoop Essentials (crates/swoop-core carryover.rs and
// essentials.rs, commands in crates/swoop-desktop/src/carry.rs). In a plain browser they run
// against lib/carry-fake.ts.
import { queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { carryFake } from "./fake-lazy";
import { inDesktop } from "./swoop";

export type CarryGroup = "settings" | "modpack" | "mods" | "resource_packs" | "shaders" | "worlds";
export type CarryStatus = "carried" | "converted" | "replaced" | "unavailable";

export type CarryAction =
  | { type: "options" }
  | { type: "copy"; path: string }
  | { type: "swoop_config" }
  | { type: "install"; project_id: string; version_id: string; kind: string }
  | { type: "modpack"; version_id: string }
  | { type: "none" };

export interface CarryItem {
  id: string;
  group: CarryGroup;
  title: string;
  status: CarryStatus;
  detail: string;
  selected: boolean;
  selectable: boolean;
  /** Comes with the modpack when the modpack item is ticked. */
  via_pack: boolean;
  action: CarryAction;
}

export interface CarryPlan {
  source: string;
  from_game: string;
  from_loader: string;
  game: string;
  loader: string;
  loader_reason: string;
  items: CarryItem[];
}

export interface CarryOutcome {
  instance: string;
  problems: string[];
  dropped_settings: string[];
}

export interface CarryDone {
  instance: string;
  outcome: CarryOutcome | null;
  error: string | null;
}

export interface SyncChoice {
  keys: boolean;
  video: boolean;
  audio: boolean;
  swoop: boolean;
}

export interface CarryLink {
  instances: string[];
  sync: SyncChoice;
}

export interface EssentialsSummary {
  builtin: string | null;
  mods: string[];
  shaders: string[];
  available: boolean;
  revision: number;
}

export type EssentialState =
  | { state: "present" }
  | { state: "add"; detail: string }
  | { state: "skipped"; detail: string }
  | { state: "unavailable"; detail: string };

export interface EssentialItem {
  slug: string;
  project_id: string;
  title: string;
  state: EssentialState;
}

export interface EssentialsPlan {
  builtin: string | null;
  items: EssentialItem[];
  revision: number;
  installed_revision: number | null;
  covered_by: string | null;
  remove: string[];
}

interface Commands {
  carry_plan: [{ source: string; game: string; loader?: string | null }, CarryPlan];
  carry_apply: [{ plan: CarryPlan; name: string; link: boolean }, string];
  carry_link_info: [{ name: string }, CarryLink | null];
  carry_link: [{ a: string; b: string; sync?: SyncChoice }, null];
  carry_unlink: [{ name: string }, null];
  essentials_summary: [{ game: string; loader: string }, EssentialsSummary];
  essentials_status: [{ name: string }, EssentialsPlan];
  essentials_update: [{ name: string }, string[]];
}
export type CarryCommand = keyof Commands;

export async function carry<C extends CarryCommand>(
  command: C,
  args: Commands[C][0],
): Promise<Commands[C][1]> {
  try {
    if (!inDesktop) return (await carryFake.call(command, args)) as Commands[C][1];
    return await invoke<Commands[C][1]>(command, args as Record<string, unknown>);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export async function onCarryDone(handler: (d: CarryDone) => void): Promise<UnlistenFn> {
  if (!inDesktop) return carryFake.onDone(handler);
  return listen<CarryDone>("carry-done", (e) => handler(e.payload));
}

export const carryQueries = {
  plan: (source: string, game: string, loader: string | null) =>
    queryOptions({
      queryKey: ["carry-plan", source, game, loader],
      queryFn: () => carry("carry_plan", { source, game, loader }),
      staleTime: 60_000,
      retry: false,
    }),
  link: (name: string) =>
    queryOptions({
      queryKey: ["carry-link", name],
      queryFn: () => carry("carry_link_info", { name }),
    }),
  essentialsSummary: (game: string, loader: string) =>
    queryOptions({
      queryKey: ["essentials-summary", game, loader],
      queryFn: () => carry("essentials_summary", { game, loader }),
      staleTime: Number.POSITIVE_INFINITY,
    }),
  essentials: (name: string) =>
    queryOptions({
      queryKey: ["essentials", name],
      queryFn: () => carry("essentials_status", { name }),
      staleTime: 5 * 60_000,
      retry: false,
    }),
};

// ---------- plan helpers (pure, tested) ----------

export const GROUPS: { id: CarryGroup; title: string }[] = [
  { id: "settings", title: "Settings" },
  { id: "modpack", title: "Modpack" },
  { id: "mods", title: "Mods" },
  { id: "resource_packs", title: "Resource packs" },
  { id: "shaders", title: "Shader packs" },
  { id: "worlds", title: "Worlds" },
];

/** Ticked modpack: its own mods are covered and can't be toggled one by one. */
export function packSelected(plan: CarryPlan): boolean {
  return plan.items.some((i) => i.group === "modpack" && i.selected);
}

/** Whether an item will run with the current ticks. */
export function isActive(plan: CarryPlan, item: CarryItem): boolean {
  return item.selected && !(item.via_pack && packSelected(plan));
}

/** Tick or untick one item (ignored when it can't be ticked). */
export function toggle(plan: CarryPlan, id: string): CarryPlan {
  return {
    ...plan,
    items: plan.items.map((i) =>
      i.id === id && i.selectable ? { ...i, selected: !i.selected } : i,
    ),
  };
}

/** Counts by status, for the summary line. */
export function counts(plan: CarryPlan): Record<CarryStatus, number> {
  const c: Record<CarryStatus, number> = { carried: 0, converted: 0, replaced: 0, unavailable: 0 };
  for (const i of plan.items) c[i.status] += 1;
  return c;
}

/** How many items will actually run. */
export function activeCount(plan: CarryPlan): number {
  return plan.items.filter((i) => isActive(plan, i)).length;
}

export const STATUS_MARK: Record<CarryStatus, string> = {
  carried: "✔",
  converted: "↻",
  replaced: "⇄",
  unavailable: "✖",
};

export const STATUS_LABEL: Record<CarryStatus, string> = {
  carried: "Carried",
  converted: "Converted",
  replaced: "Replaced",
  unavailable: "Not available",
};
