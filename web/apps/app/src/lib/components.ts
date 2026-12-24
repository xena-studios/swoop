// An instance's Version tab (the components editor, like Prism's "Version" page) and the
// CurseForge export: typed wrappers over crates/swoop-desktop/src/components.rs. In a plain
// browser they run on a small in-memory fake (lib/components-fake.ts).
import { queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { componentsFake } from "./fake-lazy";
import type { Exported } from "./power";
import { type Instance, inDesktop, type LoaderId } from "./swoop";

export type RowKind = "minecraft" | "lwjgl" | "loader" | "library" | "jarmod" | "patch";

export interface Row {
  /** For remove / move / switch; empty for Minecraft, LWJGL and the loader. */
  id: string;
  kind: RowKind;
  name: string;
  version: string | null;
  detail: string | null;
  enabled: boolean;
  /** A pack update puts it back to the pack's. */
  reset_by_update: boolean;
}

export interface PatchText {
  name: string;
  json: string;
}

export interface ComponentsView {
  rows: Row[];
  managed_by: string | null;
  update_note: string | null;
  patches: PatchText[];
  changed: boolean;
}

interface Commands {
  components_view: [{ instance: string }, ComponentsView];
  components_add_maven: [{ instance: string; coords: string; repo: string }, null];
  components_add_file: [
    { instance: string; part: "library" | "jarmod"; file: string; bytes: number[] },
    string,
  ];
  components_put_patch: [{ instance: string; name: string; json: string }, string];
  components_remove: [{ instance: string; id: string }, null];
  components_move: [{ instance: string; id: string; up: boolean }, null];
  components_set_enabled: [{ instance: string; id: string; enabled: boolean }, null];
  components_revert: [{ instance: string }, Instance];
  components_set_loader: [{ instance: string; loader: LoaderId; version: string | null }, Instance];
  export_curseforge: [{ name: string; include: string[]; version?: string | null }, Exported];
}
export type Command = keyof Commands;

export async function components<C extends Command>(
  command: C,
  args: Commands[C][0],
): Promise<Commands[C][1]> {
  try {
    if (!inDesktop) return (await componentsFake(command, args)) as Commands[C][1];
    return await invoke<Commands[C][1]>(command, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const componentsQueries = {
  view: (instance: string) =>
    queryOptions({
      queryKey: ["components", instance],
      queryFn: () => components("components_view", { instance }),
    }),
};

export const MAVEN_CENTRAL = "https://repo1.maven.org/maven2/";

/** Rows the player can move: a library, jar mod or patch with a neighbour of its kind. */
export function movable(rows: Row[], row: Row): { up: boolean; down: boolean } {
  const same = rows.filter((r) => r.kind === row.kind && r.id);
  const i = same.findIndex((r) => r.id === row.id);
  return { up: i > 0, down: i >= 0 && i < same.length - 1 };
}

/** Maven coordinates, checked the way swoop-core checks them (so the form can say so early). */
export function checkCoords(coords: string): string | null {
  const [main = "", ext] = coords.trim().split("@");
  const parts = main.split(":");
  const ok = (p: string) =>
    /^[A-Za-z0-9_.+-]+$/.test(p) && !p.startsWith(".") && !p.endsWith(".") && !p.includes("..");
  if (parts.length < 3 || parts.length > 4 || !parts.every(ok))
    return "Use group:artifact:version, like org.ow2.asm:asm:9.7";
  if (ext !== undefined && !/^[A-Za-z0-9]+$/.test(ext))
    return "The part after @ is a file extension like jar";
  return null;
}
