// The power-user layer (docs/PRODUCT.md): instance management, import/export, per-instance
// launch overrides, the Java manager, launcher preferences, the data folder, worlds,
// screenshots, logs and offline profiles. Commands are in crates/swoop-desktop/src/power.rs;
// in a plain browser they run against lib/power-fake.ts.
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { createElement } from "react";
import { toast } from "@/components/ui/toast";
import { ExplainedError } from "@/lib/errors";
import { powerFake } from "./fake-lazy";
import { liveOf } from "./live";
import { COMMANDS_PENDING, type Instance, inDesktop } from "./swoop";

/** Instance settings → Advanced (crates/swoop-core profile.rs `LaunchOverrides`). */
export interface LaunchOverrides {
  java_path?: string | null;
  java_major?: number | null;
  memory_min_mb?: number | null;
  window_width?: number | null;
  window_height?: number | null;
  fullscreen?: boolean;
  env?: Record<string, string>;
  wrapper?: string | null;
  pre_launch?: string | null;
  post_exit?: string | null;
  game_dir?: string | null;
  offline_name?: string | null;
  world?: string | null;
  /** Open the game window as large as the screen allows. */
  maximized?: boolean;
  /** Keep the launcher open while it runs (true) or close it (false); Settings when absent. */
  keep_launcher_open?: boolean | null;
  /** Open the instance's Console when it starts (keeps the launcher open). */
  show_console?: boolean;
  /** Linux: Feral GameMode, MangoHud, PRIME offload, the system's GLFW and OpenAL. */
  gamemode?: boolean;
  mangohud?: boolean;
  discrete_gpu?: boolean;
  system_glfw?: boolean;
  system_openal?: boolean;
  /** Memory and JVM arguments come from Settings → Game. */
  default_memory?: boolean;
  default_jvm_args?: boolean;
}

export interface ModpackLink {
  /** The site; Modrinth when absent. */
  provider?: import("./modpacks").PackProvider | null;
  project_id: string;
  version_id: string;
  title: string;
  version_number: string;
}

export type ImportSource = "prism" | "multimc" | "curseforge" | "atlauncher" | "official";

export interface Found {
  source: ImportSource;
  path: string;
  name: string;
  game_version: string;
  loader: string;
  loader_version: string | null;
  group: string | null;
  pack: string | null;
}

export interface Install {
  source: ImportSource;
  label: string;
  root: string;
  instances: Found[];
}

export interface Imported {
  instance: Instance;
  notes: string[];
}

export interface ExportItem {
  path: string;
  default: boolean;
}

export interface Exported {
  path: string;
  notes: string[];
}

export interface JavaInfo {
  path: string;
  major: number;
  version: string;
  vendor: string;
  arch: string;
  managed: boolean;
}

export interface JavaView {
  managed: JavaInfo[];
  detected: JavaInfo[];
  defaults: Record<string, string>;
}

export interface Prefs {
  show_advanced: boolean;
  parallel_downloads?: number | null;
  proxy?: string | null;
  java_defaults?: Record<string, string>;
  /** Settings → Game: memory (MB) for instances that use the default. */
  default_memory_mb?: number | null;
  /** Settings → Game: JVM arguments for instances that use the default. */
  default_jvm_args?: string[];
}

/** The memory an instance starts with: the default when it uses it and one is set. */
export function effectiveMemory(inst: Instance, prefs: Prefs | undefined): number {
  const d = prefs?.default_memory_mb;
  return inst.launch?.default_memory && d ? d : inst.memory_mb;
}

/** The memory an instance starts with, for screens that show it. */
export function useMemoryOf(inst: Instance): number {
  const prefs = useQuery({ ...powerQueries.prefs(), staleTime: 60_000 });
  return effectiveMemory(inst, prefs.data);
}

/** The JVM arguments an instance starts with. */
export function effectiveJvmArgs(inst: Instance, prefs: Prefs | undefined): string[] {
  return inst.launch?.default_jvm_args ? (prefs?.default_jvm_args ?? []) : (inst.jvm_args ?? []);
}

export interface DataFolder {
  current: string;
  default: string;
  fixed: boolean;
}

export interface World {
  folder: string;
  name: string;
  last_played: number | null;
  size_bytes: number;
  icon: string | null;
  datapacks: number;
  /** As text: seeds don't fit in a JavaScript number. */
  seed: string | null;
  game_mode: "survival" | "creative" | "adventure" | "spectator" | "hardcore" | null;
  /** The version it was last played in (1.9 and newer record it). */
  version: string | null;
}

/** One entry of an instance's multiplayer list (servers.dat). */
export interface Server {
  name: string;
  address: string;
  /** The icon the game saved, as a data URL. */
  icon: string | null;
  /** Use the server's resource pack: true yes, false no, null ask. */
  accept_textures: boolean | null;
}

/** A crash report read by crates/swoop-core gamefiles::read_crash. */
export interface CrashReport {
  file: string;
  text: string;
  summary: string;
  /** The likely cause in plain words, when Swoop recognises it. */
  hint: string | null;
  /** Lines (from 0) worth reading first. */
  highlight: number[];
  suspected_mods: string[];
  swoop_involved: boolean;
  suspects: string[];
}

export interface Datapack {
  file: string;
  size_bytes: number;
  folder: boolean;
}

export interface Screenshot {
  file: string;
  path: string;
  size_bytes: number;
  taken: number;
}

export interface LogFile {
  file: string;
  crash: boolean;
  size_bytes: number;
  modified: number;
}

export interface PowerProgress {
  instance: string;
  stage: string | null;
  done: number | null;
  total: number | null;
}

interface Commands {
  approve_commands: [{ name: string }, null];
  instance_duplicate: [{ name: string; newName: string }, Instance];
  instance_rename: [{ name: string; newName: string }, Instance];
  instance_shortcut: [{ name: string }, string];
  import_sources: [Record<string, never>, Install[]];
  import_found: [{ found: Found; name?: string | null }, Imported];
  import_path: [{ path: string; name?: string | null }, Imported];
  export_items: [{ name: string }, ExportItem[]];
  export_instance: [
    { name: string; format: "mrpack" | "prism"; include: string[]; version?: string | null },
    Exported,
  ];
  java_list: [Record<string, never>, JavaView];
  java_install: [{ major: number }, JavaInfo];
  java_remove: [{ major: number }, null];
  java_check: [{ path: string }, JavaInfo];
  java_set_default: [{ major: number; path: string | null }, null];
  prefs_get: [Record<string, never>, Prefs];
  prefs_set: [{ prefs: Prefs }, null];
  data_folder: [Record<string, never>, DataFolder];
  data_folder_move: [{ to: string }, null];
  worlds_list: [{ name: string }, World[]];
  world_backup: [{ name: string; world: string }, string];
  world_copy: [{ name: string; world: string; to: string }, string];
  world_delete: [{ name: string; world: string }, null];
  datapacks_list: [{ name: string; world: string }, Datapack[]];
  datapack_add: [{ name: string; world: string; path: string }, null];
  datapack_remove: [{ name: string; world: string; file: string }, null];
  screenshots_list: [{ name: string }, Screenshot[]];
  screenshot_data: [{ name: string; file: string }, string];
  screenshot_reveal: [{ name: string; file: string }, null];
  screenshot_delete: [{ name: string; file: string }, null];
  logs_list: [{ name: string }, LogFile[]];
  log_read: [{ name: string; file: string }, string];
  log_upload: [{ name: string; file: string }, string];
  open_game_subfolder: [{ name: string; folder: string }, null];
  offline_profiles: [Record<string, never>, string[]];
  offline_profiles_set: [{ names: string[] }, null];
  content_known_conflicts: [{ instance: string; title: string }, string[]];
  pack_files: [{ instance: string }, string[]];
  world_rename: [{ name: string; world: string; newName: string }, null];
  world_export: [{ name: string; world: string }, string];
  world_import: [{ name: string; path: string }, string];
  servers_list: [{ name: string }, Server[]];
  server_add: [
    { name: string; serverName: string; address: string; acceptTextures: boolean | null },
    null,
  ];
  server_edit: [
    {
      name: string;
      index: number;
      address: string;
      newName: string;
      newAddress: string;
      acceptTextures: boolean | null;
    },
    null,
  ];
  server_remove: [{ name: string; index: number; address: string }, null];
  server_move: [{ name: string; index: number; address: string; to: number }, null];
  crash_read: [{ name: string; file: string }, CrashReport];
  log_reveal: [{ name: string; file: string }, null];
}
export type PowerCommand = keyof Commands;

export async function power<C extends PowerCommand>(
  command: C,
  ...args: Commands[C][0] extends Record<string, never> ? [] : [Commands[C][0]]
): Promise<Commands[C][1]> {
  const a = (args[0] ?? {}) as Commands[C][0];
  try {
    if (!inDesktop) return (await powerFake.call(command, a)) as Commands[C][1];
    return await invoke<Commands[C][1]>(command, a);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** Add a world from a .zip the player picked: its bytes go as the raw request body (a world
 *  can be hundreds of megabytes; see world_import_bytes in power.rs). Returns the folder. */
export async function importWorldFile(name: string, file: File): Promise<string> {
  if (!inDesktop)
    return (await powerFake.call("world_import", { name, path: file.name })) as string;
  try {
    return await invoke<string>("world_import_bytes", new Uint8Array(await file.arrayBuffer()), {
      headers: {
        "swoop-instance": encodeURIComponent(name),
        "swoop-file": encodeURIComponent(file.name),
      },
    });
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export async function onPowerProgress(handler: (p: PowerProgress) => void): Promise<UnlistenFn> {
  if (!inDesktop) return powerFake.onProgress(handler);
  return listen<PowerProgress>("power-progress", (e) => handler(e.payload));
}

export const powerQueries = {
  sources: () =>
    queryOptions({
      queryKey: ["import-sources"],
      queryFn: () => power("import_sources"),
      staleTime: 5 * 60_000,
    }),
  exportItems: (name: string) =>
    queryOptions({
      queryKey: ["export-items", name],
      queryFn: () => power("export_items", { name }),
    }),
  java: () =>
    queryOptions({ queryKey: ["java"], queryFn: () => power("java_list"), staleTime: 60_000 }),
  prefs: () => queryOptions({ queryKey: ["prefs"], queryFn: () => power("prefs_get") }),
  dataFolder: () =>
    queryOptions({ queryKey: ["data-folder"], queryFn: () => power("data_folder") }),
  worlds: (name: string) =>
    queryOptions({ queryKey: ["worlds", name], queryFn: () => power("worlds_list", { name }) }),
  datapacks: (name: string, world: string) =>
    queryOptions({
      queryKey: ["datapacks", name, world],
      queryFn: () => power("datapacks_list", { name, world }),
    }),
  screenshots: (name: string) =>
    queryOptions({
      queryKey: ["screenshots", name],
      queryFn: () => power("screenshots_list", { name }),
    }),
  screenshot: (name: string, file: string) =>
    queryOptions({
      queryKey: ["screenshot", name, file],
      queryFn: () => power("screenshot_data", { name, file }),
      staleTime: Number.POSITIVE_INFINITY,
    }),
  logs: (name: string) =>
    queryOptions({ queryKey: ["logs", name], queryFn: () => power("logs_list", { name }) }),
  log: (name: string, file: string) =>
    queryOptions({
      queryKey: ["log", name, file],
      queryFn: () => power("log_read", { name, file }),
    }),
  servers: (name: string) =>
    queryOptions({ queryKey: ["servers", name], queryFn: () => power("servers_list", { name }) }),
  crash: (name: string, file: string) =>
    queryOptions({
      queryKey: ["crash", name, file],
      queryFn: () => power("crash_read", { name, file }),
    }),
  offline: () =>
    queryOptions({ queryKey: ["offline-profiles"], queryFn: () => power("offline_profiles") }),
  packFiles: (instance: string) =>
    queryOptions({
      queryKey: ["pack-files", instance],
      queryFn: () => power("pack_files", { instance }),
    }),
};

// prefs_set replaces the whole object, so saves go out one at a time, each merged onto the
// newest prefs (saves still on their way included): two quick changes don't undo each other.
let prefsQueue: Promise<unknown> = Promise.resolve();
let prefsPending = 0;

/** Saves part of Swoop's preferences. The cache shows the change at once; once the last
 *  save in a row lands (or one fails), prefs are read again. */
export function savePrefs(
  client: QueryClient,
  next: Partial<Prefs>,
  write: (prefs: Prefs) => Promise<unknown> = (prefs) => power("prefs_set", { prefs }),
): Promise<void> {
  const key = powerQueries.prefs().queryKey;
  void client.cancelQueries({ queryKey: key });
  const merged: Prefs = { show_advanced: false, ...client.getQueryData(key), ...next };
  client.setQueryData(key, merged);
  prefsPending++;
  const done = prefsQueue.catch(() => {}).then(() => write(merged));
  prefsQueue = done;
  return done.then(
    () => {
      if (--prefsPending === 0) void client.invalidateQueries({ queryKey: key });
    },
    (e: unknown) => {
      prefsPending--;
      void client.invalidateQueries({ queryKey: key });
      throw e instanceof Error ? e : new Error(String(e));
    },
  );
}

// ---------- helpers ----------

/** Opens one of an instance's game folders (saves, config…), and says so when that fails. */
export function openGameFolder(name: string, folder: string): void {
  void power("open_game_subfolder", { name, folder }).catch((e: Error) =>
    toast.error("Couldn't open the folder", e.message),
  );
}

/** "Play" refused because the instance runs commands the player hasn't approved yet. */
export const CONFIRM_COMMANDS = "CONFIRM_COMMANDS";

export function needsCommandApproval(e: unknown): boolean {
  return e instanceof Error && e.message.startsWith(CONFIRM_COMMANDS);
}

/** A failed Play is said once: by the commands dialog when it's already asking, by the
 *  instance's own message where one is on screen (components/play-problem.tsx), else by a
 *  toast. */
export function playFailed(e: Error, instance?: string) {
  if (e.message === COMMANDS_PENDING) return;
  // The failure also arrives as an event, in either order, and its message takes a render.
  setTimeout(() => {
    const said =
      instance !== undefined &&
      liveOf(instance).error === e.message &&
      [...document.querySelectorAll<HTMLElement>("[data-play-problem]")].some(
        (el) => el.dataset.playProblem === instance && el.checkVisibility(),
      );
    if (!said)
      toast.error("Couldn't start the game", createElement(ExplainedError, { message: e.message }));
  }, 200);
}

/** 7384 -> "2h 3m", 95 -> "1m", 20 -> "Under a minute", 0 -> "Not yet". */
export function playTime(secs: number | undefined): string {
  const s = secs ?? 0;
  if (s <= 0) return "Not yet";
  if (s < 60) return "Under a minute";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** "3 days ago", "Just now", from unix seconds. */
export function ago(unixSecs: number | null | undefined, now = Date.now() / 1000): string {
  if (!unixSecs) return "Never";
  const d = Math.max(0, now - unixSecs);
  if (d < 90) return "Just now";
  if (d < 3600) return `${Math.round(d / 60)} minutes ago`;
  if (d < 86_400) {
    const h = Math.round(d / 3600);
    return h === 1 ? "An hour ago" : `${h} hours ago`;
  }
  const days = Math.round(d / 86_400);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(unixSecs * 1000).toLocaleDateString(undefined, { dateStyle: "medium" });
}

/** 5_501_524 -> "5.2 MB". */
export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

export type SortKey = "name" | "played" | "version" | "created";

/** Compare Minecraft versions: 26.4 > 1.21.11 > 1.21.4 > 1.8.9. */
export function compareGame(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function sortInstances(list: Instance[], key: SortKey): Instance[] {
  const out = [...list];
  out.sort((a, b) => {
    switch (key) {
      case "name":
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
      case "played":
        return (b.last_played ?? 0) - (a.last_played ?? 0) || a.name.localeCompare(b.name);
      case "version":
        return compareGame(b.game_version, a.game_version) || a.name.localeCompare(b.name);
      default:
        return b.created - a.created;
    }
  });
  return out;
}

/** Instances by group name ("" = ungrouped, last), groups alphabetical. */
export function groupInstances(list: Instance[]): [string, Instance[]][] {
  const map = new Map<string, Instance[]>();
  for (const i of list) {
    const g = i.group?.trim() ?? "";
    map.set(g, [...(map.get(g) ?? []), i]);
  }
  return [...map.entries()].sort(([a], [b]) => {
    if (a === "") return 1;
    if (b === "") return -1;
    return a.localeCompare(b, undefined, { sensitivity: "base" });
  });
}

/** Split a command line the way the launcher does (quotes group words). */
export function splitArgs(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inWord = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < s.length) cur += s[++i];
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      inWord = true;
    } else if (c === "\\" && i + 1 < s.length) {
      cur += s[++i];
      inWord = true;
    } else if (/\s/.test(c)) {
      if (inWord) out.push(cur);
      cur = "";
      inWord = false;
    } else {
      cur += c;
      inWord = true;
    }
  }
  if (quote) throw new Error("A quote isn't closed.");
  if (inWord) out.push(cur);
  return out;
}

/** "KEY=value" lines <-> a map; bad lines are reported. */
export function parseEnv(text: string): { env: Record<string, string>; bad: string[] } {
  const env: Record<string, string> = {};
  const bad: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf("=");
    const key = i > 0 ? line.slice(0, i).trim() : "";
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      bad.push(line);
      continue;
    }
    env[key] = line.slice(i + 1);
  }
  return { env, bad };
}

export function formatEnv(env: Record<string, string> | undefined): string {
  return Object.entries(env ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
}
