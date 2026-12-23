// An instance's Version tab (the components editor, like Prism's "Version" page) and the
// CurseForge export: typed wrappers over crates/swoop-desktop/src/components.rs. In a plain
// browser they run on a small in-memory fake.
import { queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { fake } from "./fake-lazy";
import type { Exported } from "./power";
import { call, type Instance, inDesktop, type LoaderId } from "./swoop";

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
type Command = keyof Commands;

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

// ---------- the browser fake ----------

interface FakeState {
  libraries: { name: string; repo: string | null; file: string | null; enabled: boolean }[];
  jar_mods: { file: string; enabled: boolean }[];
  patches: { name: string; json: string; enabled: boolean }[];
}

const states = new Map<string, FakeState>();
const stateOf = (name: string): FakeState => {
  let s = states.get(name);
  if (!s) {
    s = { libraries: [], jar_mods: [], patches: [] };
    states.set(name, s);
  }
  return s;
};

async function instanceOf(name: string): Promise<Instance> {
  const all = (await fake.call("list_instances", {})) as Instance[];
  const inst = all.find((i) => i.name === name);
  if (!inst) throw new Error(`no instance named ${name}`);
  return inst;
}

const LOADER_NAME: Record<string, string> = {
  fabric: "Fabric",
  "legacy-fabric": "Legacy Fabric",
  quilt: "Quilt",
  forge: "Forge",
  neoforge: "NeoForge",
};

function listOf(s: FakeState, id: string): { list: { enabled: boolean }[]; i: number } {
  const lists: [string, { enabled: boolean }[], (x: never) => string][] = [
    ["lib:", s.libraries, (x: { name: string }) => x.name],
    ["jarmod:", s.jar_mods, (x: { file: string }) => x.file],
    ["patch:", s.patches, (x: { name: string }) => x.name],
  ] as never;
  for (const [prefix, list, key] of lists) {
    if (!id.startsWith(prefix)) continue;
    const i = list.findIndex((x) => key(x as never) === id.slice(prefix.length));
    if (i >= 0) return { list, i };
  }
  throw new Error(`no component ${id}`);
}

async function componentsFake(command: Command, a: Record<string, unknown>): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 80));
  const name = String(a.instance ?? a.name);
  switch (command) {
    case "components_view": {
      const inst = await instanceOf(name);
      const s = stateOf(name);
      const managed = inst.modpack?.title ?? (inst.source === "swoop" ? "The Swoop modpack" : null);
      const rows: Row[] = [
        base("minecraft", "Minecraft", inst.game_version),
        base("lwjgl", "LWJGL", inst.game_version.startsWith("1.8") ? "2.9.4" : "3.3.3"),
      ];
      if (inst.loader !== "vanilla")
        rows.push({
          ...base("loader", LOADER_NAME[inst.loader] ?? inst.loader, inst.loader_version ?? null),
          detail: inst.loader_version ? null : "Recommended build",
          reset_by_update: Boolean(managed),
        });
      for (const l of s.libraries)
        rows.push({
          id: `lib:${l.name}`,
          kind: "library",
          name: l.file ?? l.name.split(":").slice(0, 2).join(":"),
          version: l.file ? null : (l.name.split(":")[2] ?? null),
          detail: l.repo ? `From ${l.repo}` : "A jar you added",
          enabled: l.enabled,
          reset_by_update: false,
        });
      for (const j of s.jar_mods)
        rows.push({
          id: `jarmod:${j.file}`,
          kind: "jarmod",
          name: j.file,
          version: null,
          detail: "Merged into the game jar",
          enabled: j.enabled,
          reset_by_update: false,
        });
      for (const p of s.patches)
        rows.push({
          id: `patch:${p.name}`,
          kind: "patch",
          name: p.name,
          version: null,
          detail: `Sets ${Object.keys(JSON.parse(p.json)).join(", ")}`,
          enabled: p.enabled,
          reset_by_update: false,
        });
      const view: ComponentsView = {
        rows,
        managed_by: managed,
        update_note: managed
          ? `${managed} manages this instance. A pack update sets the loader and its version back to the pack's; extra libraries, jar mods and patches are kept.`
          : null,
        patches: s.patches.map((p) => ({ name: p.name, json: p.json })),
        changed:
          s.libraries.length + s.jar_mods.length + s.patches.length > 0 ||
          (Boolean(inst.loader_version) && !managed),
      };
      return view;
    }
    case "components_add_maven": {
      const coords = String(a.coords).trim();
      const bad = checkCoords(coords);
      if (bad) throw new Error(bad);
      if (!String(a.repo).startsWith("https://"))
        throw new Error("Maven repositories have to be https addresses");
      const s = stateOf(name);
      if (s.libraries.some((l) => l.name === coords)) throw new Error(`${coords} is already added`);
      s.libraries.push({ name: coords, repo: String(a.repo), file: null, enabled: true });
      return null;
    }
    case "components_add_file": {
      const s = stateOf(name);
      const file = String(a.file);
      if (a.part === "jarmod") {
        s.jar_mods.push({ file, enabled: true });
        return `jarmod:${file}`;
      }
      s.libraries.push({ name: `local:${file}`, repo: null, file, enabled: true });
      return `lib:local:${file}`;
    }
    case "components_put_patch": {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(a.json));
      } catch {
        throw new Error("that isn't valid JSON");
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error('a patch is a JSON object, like {"+jvmArgs": ["-Dfoo=bar"]}');
      if (/OnError|OnOutOfMemoryError|agentpath|agentlib/i.test(String(a.json)))
        throw new Error(
          "that option isn't allowed in a patch: it can run programs outside the game",
        );
      const s = stateOf(name);
      const json = JSON.stringify(parsed, null, 2);
      const at = s.patches.find((p) => p.name === a.name);
      if (at) at.json = json;
      else s.patches.push({ name: String(a.name), json, enabled: true });
      return `patch:${a.name}`;
    }
    case "components_remove": {
      const { list, i } = listOf(stateOf(name), String(a.id));
      list.splice(i, 1);
      return null;
    }
    case "components_move": {
      const { list, i } = listOf(stateOf(name), String(a.id));
      const j = a.up ? i - 1 : i + 1;
      if (j >= 0 && j < list.length) {
        const [x] = list.splice(i, 1);
        if (x) list.splice(j, 0, x);
      }
      return null;
    }
    case "components_set_enabled": {
      const { list, i } = listOf(stateOf(name), String(a.id));
      const x = list[i];
      if (x) x.enabled = Boolean(a.enabled);
      return null;
    }
    case "components_revert": {
      states.delete(name);
      const inst = await instanceOf(name);
      const next = inst.modpack ? inst : { ...inst, loader_version: null };
      await call("update_instance", { instance: next });
      return next;
    }
    case "components_set_loader": {
      const inst = await instanceOf(name);
      const next = {
        ...inst,
        loader: a.loader as LoaderId,
        loader_version: (a.version as string) ?? null,
      };
      await call("update_instance", { instance: next });
      return next;
    }
    case "export_curseforge":
      return {
        path: `~/Downloads/${name} (CurseForge).zip`,
        notes: [
          "Swoop has no CurseForge key, so every file went into the pack itself instead of being linked.",
        ],
      };
    default:
      return null;
  }
}

function base(kind: RowKind, name: string, version: string | null): Row {
  return { id: "", kind, name, version, detail: null, enabled: true, reset_by_update: false };
}
