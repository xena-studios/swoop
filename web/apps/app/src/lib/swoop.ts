// The app's one door to Rust: typed wrappers over the desktop app's Tauri commands
// (crates/swoop-desktop/src/main.rs) and its events. In a plain browser (`pnpm app`)
// they run against a small fake (lib/fake/app.ts), so every screen can be built without Rust.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Catalog, LockerView, Slot } from "@/lib/cosmetics";
import type {
  CurseforgeKey,
  ManualFile,
  ModpackStatus,
  PackProvider,
  ProviderHit,
  ProviderVersion,
  ZipInfo,
} from "@/lib/modpacks";
import type { UpdateChannel, UpdateStatus } from "@/lib/updates";
import { fake } from "./fake/lazy";

/** `?fake` runs on the fake backend even inside the desktop app (screenshots), when
 *  the build has it (vite.config.ts). */
const forceFake =
  Boolean(import.meta.env.VITE_FAKES) &&
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).has("fake");
export const inDesktop =
  !forceFake && typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const appVersion: string = import.meta.env.VITE_SWOOP_VERSION ?? "dev";

export type LoaderId = "fabric" | "legacy-fabric" | "quilt" | "forge" | "neoforge" | "vanilla";

/** One loader version for a game version (crates/swoop-core loader.rs `LoaderBuild`). */
export interface LoaderBuild {
  version: string;
  label: string;
  stable: boolean;
  recommended: boolean;
}

/** A loader that can run a game version, with its builds (newest first). */
export interface LoaderChoice {
  loader: Exclude<LoaderId, "vanilla">;
  default_version: string | null;
  builds: LoaderBuild[];
}

/** The launcher's version, build and credits, as the macOS About panel shows them. */
export interface AboutInfo {
  version: string;
  /** The build's commit, when the build recorded one. */
  commit: string | null;
  copyright: string;
  credits: string;
  website: string;
}

export interface Instance {
  name: string;
  game_version: string;
  loader: LoaderId;
  /** The loader's version; the recommended build when absent. */
  loader_version?: string | null;
  memory_mb: number;
  /** Unix seconds. */
  created: number;
  /** A pixel icon id (lib/icons.ts) or an uploaded PNG data URL. */
  icon?: string | null;
  /** Extras chosen when it was made: "essentials", "shaders", "hud". */
  features?: string[];
  /** The modpack it came from ("Name 1.2.0"). */
  pack?: string | null;
  /** The server it was made for; Play joins it. */
  server?: string | null;
  /** Advanced: extra JVM arguments, added after Swoop's own. */
  jvm_args?: string[];
  // The power-user profile (crates/swoop-core profile.rs, stored flat in instance.json).
  /** Library group; ungrouped when absent. */
  group?: string | null;
  notes?: string | null;
  /** Total seconds played. */
  play_time_secs?: number;
  /** Unix seconds of the last launch. */
  last_played?: number | null;
  /** A saved Microsoft account's name, or `offline:<name>`; the launcher's when absent. */
  account?: string | null;
  /** Modrinth project ids "Update all" leaves alone. */
  pinned?: string[];
  /** The Modrinth modpack it's managed by. */
  modpack?: import("./power").ModpackLink | null;
  /** Instance settings → Advanced. */
  launch?: import("./power").LaunchOverrides;
  /** Where it came from (docs/instances.md); worked out by lib/pack.ts `sourceOf` when absent. */
  source?: import("./pack").InstanceSource;
  /** Which Swoop layer the launcher loads; lib/pack.ts `swoopLayerOf` gives the default. */
  swoop?: import("./pack").SwoopLayer;
}

export interface GameVersion {
  id: string;
  kind: "release" | "snapshot" | "old_beta" | "old_alpha";
  /** ISO date. */
  released: string;
}

export interface ServerStatus {
  address: string;
  online: number;
  max: number;
  latency_ms: number;
  version: string;
  motd: string;
  swoop: boolean;
}

export interface PackHit {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  icon_url: string | null;
  downloads: number;
  follows: number;
  versions: string[];
  categories: string[];
}

export interface PackVersion {
  id: string;
  name: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
  files: { url: string; filename: string; primary: boolean; hashes: Record<string, string> }[];
}

export interface PackInfo {
  name: string;
  version: string;
  game: string | null;
  fabric: boolean;
  /** The loader the pack asks for, and its version. */
  loader?: LoaderId | null;
  loader_version?: string | null;
  /** Every file the pack adds; mods are code, so the player sees these before joining. */
  files: string[];
  /** The pack's hash; joining installs only the pack the player confirmed. */
  sha1?: string;
}

export interface JoinInfo {
  address: string;
  game: string;
  loader: LoaderId;
  pack: PackInfo | null;
  instance: string;
  online: number;
  max: number;
  latency_ms: number;
  motd: string;
  swoop: boolean;
}

/** What a server from a `swoop://` link asks for, before anything is downloaded. */
export interface JoinPreview {
  address: string;
  /** When the server says; otherwise its pack decides. */
  game: string | null;
  loader: LoaderId | null;
  /** Where its pack comes from: a web address, or `modrinth:<version id>`. */
  pack: string | null;
  online: number;
  max: number;
  latency_ms: number;
}

export type PackSource =
  | {
      kind: "modrinth";
      url: string;
      sha1: string | null;
      label: string;
      /** With both, the instance follows the pack's updates. */
      project?: string;
      version?: string;
    }
  | { kind: "file"; path: string }
  /** A pack on another site (crates/swoop-core modpacks.rs). */
  | { kind: "provider"; provider: PackProvider; pack: string; version: string; label: string }
  /** A CurseForge modpack zip on disk. */
  | { kind: "curseforge"; path: string };

export interface NewInstance {
  name: string;
  game_version: string;
  vanilla: boolean;
  /** A chosen loader (wins over `vanilla`); the right Fabric for the version when absent. */
  loader?: LoaderId | null;
  loader_version?: string | null;
  icon: string | null;
  memory_mb: number;
  features: string[];
  pack: PackSource | null;
  server: string | null;
}

/** An `swoop://join/…` link (crates/swoop-desktop/src/links.rs). */
export interface JoinLink {
  address: string;
  /** `modrinth:<version id>`. */
  pack: string | null;
}

export interface AccountInfo {
  name: string;
  uuid: string;
}

export interface AccountsView {
  offline_name: string;
  /** The saved Microsoft account to play as; offline when null. */
  active_account: string | null;
  accounts: AccountInfo[];
  /** False until an account that owns Minecraft has signed in on this computer. */
  can_play_offline: boolean;
}

export interface DeviceCode {
  user_code: string;
  verification_uri: string;
}

/** Discord Rich Presence settings. */
export interface DiscordView {
  presence: boolean;
  show_server: boolean;
  /** This build has a Discord application ID. */
  available: boolean;
}

export type GameState = "installing" | "running" | "stopped";

export interface ProgressEvent {
  instance: string;
  stage: string | null;
  done: number | null;
  total: number | null;
}
export interface LogEvent {
  instance: string;
  lines: string[];
}
export interface StateEvent {
  instance: string;
  state: GameState;
  code: number | null;
  error: string | null;
}

interface Commands {
  game_versions: [Record<string, never>, GameVersion[]];
  list_instances: [Record<string, never>, Instance[]];
  create_instance: [{ spec: NewInstance }, Instance];
  loader_choices: [{ game: string }, LoaderChoice[]];
  loader_games: [{ loader: LoaderId }, string[]];
  modrinth_search: [{ query: string }, PackHit[]];
  modrinth_pack_versions: [{ project: string }, PackVersion[]];
  read_mrpack: [{ path: string }, PackInfo];
  modpack_search: [{ provider: PackProvider; query: string }, ProviderHit[]];
  modpack_versions: [{ provider: PackProvider; pack: string }, ProviderVersion[]];
  modpack_status: [{ instance: string }, ModpackStatus];
  modpack_update: [{ instance: string }, { notes: string[]; manual: ManualFile[] }];
  /** `paths`: a folder to look in, or the downloaded files themselves; none means the
   *  Downloads folder. */
  modpack_manual_add: [{ instance: string; paths: string[] }, { added: number; missing: number }];
  /** One file picked with the file picker, by name and bytes (sent raw, see `call`). */
  modpack_manual_file: [
    { instance: string; file: string; bytes: Uint8Array },
    { added: number; missing: number },
  ];
  curseforge_key_status: [Record<string, never>, CurseforgeKey];
  set_curseforge_key: [{ key: string }, CurseforgeKey];
  read_curseforge_zip: [{ path: string }, ZipInfo];
  stage_curseforge_zip: [{ bytes: Uint8Array }, string];
  stage_mrpack: [{ bytes: Uint8Array }, string];
  /** `pack`: an invite link's `modrinth:<version id>`, used when the server has none. */
  inspect_join: [{ address: string; pack: string | null }, JoinPreview];
  /** `fromLink`: the address came from a `swoop://` link, which has stricter rules. */
  plan_join: [{ address: string; pack?: string | null; fromLink: boolean }, JoinInfo];
  join_server: [
    { address: string; pack?: string | null; confirmedPack?: string | null; fromLink: boolean },
    string,
  ];
  open_raptr_app: [Record<string, never>, "launched" | "not_installed"];
  take_join_link: [Record<string, never>, JoinLink | null];
  ping_server: [{ address: string }, ServerStatus];
  recent_servers: [Record<string, never>, string[]];
  forget_server: [{ address: string }, null];
  update_instance: [{ instance: Instance }, null];
  delete_instance: [{ name: string }, null];
  open_instance_folder: [{ name: string }, null];
  open_url: [{ url: string }, null];
  /** Version, OS and paths for a problem report (Help → Report a Problem), without user names. */
  diagnostics: [Record<string, never>, string];
  /** Opens the launcher's logs folder, with a fresh diagnostics.txt in it. */
  show_logs_folder: [Record<string, never>, null];
  /** What the macOS About panel shows (menu.rs). */
  about: [Record<string, never>, AboutInfo];
  /** A menu command waiting for a launcher window that was closed (menu.rs). */
  menu_pending: [Record<string, never>, string | null];
  running: [Record<string, never>, { name: string; state: GameState }[]];
  play: [{ name: string; server: string | null }, null];
  stop: [{ name: string }, null];
  accounts: [Record<string, never>, AccountsView];
  set_player: [{ offlineName: string; activeAccount: string | null }, null];
  msa_start: [Record<string, never>, DeviceCode];
  msa_finish: [Record<string, never>, AccountInfo];
  remove_account: [{ name: string }, null];
  discord_settings: [Record<string, never>, DiscordView];
  set_discord_settings: [{ presence: boolean; showServer: boolean }, null];
  launcher_settings: [Record<string, never>, LauncherSettings];
  set_launcher_settings: [{ keepOpen: boolean }, null];
  /** Settings → Appearance; also colours the native window (runtime.rs). */
  set_theme: [{ theme: ThemeChoice }, null];
  /** Crashes since the window last asked (it may have been closed when they happened). */
  take_crash_notices: [Record<string, never>, CrashNotice[]];
  reenable_module: [{ name: string; module: string }, null];
  memory_advice: [{ gameVersion: string; modpackMods: number | null }, MemoryAdvice];
  /** Each instance's recent game output, kept while the window was closed. */
  game_log_backlogs: [Record<string, never>, Record<string, string[]>];
  /** Shows a crash report in the file manager (only files in Swoop's folder). */
  reveal_crash_report: [{ path: string }, null];
  beacon_fabric_supported: [{ version: string }, boolean];
  /** Swoop updating itself (updater.rs). */
  app_update_status: [Record<string, never>, UpdateStatus];
  app_update_check: [Record<string, never>, UpdateStatus];
  /** Installs and restarts, or waits for the game to close. */
  app_update_restart: [Record<string, never>, UpdateStatus];
  set_update_channel: [{ channel: UpdateChannel }, UpdateStatus];
  /** The Store and the Wardrobe's cosmetics (cosmetics.rs, docs/cosmetics.md). */
  cosmetics_catalog: [Record<string, never>, Catalog];
  cosmetics_locker: [Record<string, never>, LockerView];
  cosmetics_equip: [{ item: string }, LockerView];
  cosmetics_unequip: [{ slot: Slot }, LockerView];
  /** A cape's or wings' texture as a data: URL; null when it has none. */
  cosmetics_texture: [{ item: string }, string | null];
}

export type Command = keyof Commands;

/** Calls a command; a failure rejects with an Error carrying Rust's message. A `bytes`
 *  argument (a file) goes as the raw request body (see `invokeBytes`). */
export async function call<C extends Command>(
  command: C,
  ...args: Commands[C][0] extends Record<string, never> ? [] : [Commands[C][0]]
): Promise<Commands[C][1]> {
  const a = (args[0] ?? {}) as Record<string, unknown>;
  try {
    if (!inDesktop) return (await fake.call(command, a)) as Commands[C][1];
    if (a.bytes instanceof Uint8Array) {
      const { bytes, ...rest } = a;
      return await invokeBytes<Commands[C][1]>(command, bytes as Uint8Array, rest);
    }
    return await invoke<Commands[C][1]>(command, a);
  } catch (e) {
    const error = e instanceof Error ? e : new Error(String(e));
    // An instance with its own commands (wrapper, before/after) asks the player once
    // (components/power-overlays.tsx shows them, then plays or joins on "Allow").
    if (error.message.startsWith("CONFIRM_COMMANDS")) {
      const detail = confirmDetail(command, a, error.message);
      if (detail) {
        window.dispatchEvent(new CustomEvent(CONFIRM_COMMANDS_EVENT, { detail }));
        throw new Error(COMMANDS_PENDING);
      }
    }
    throw error;
  }
}

/** Raised when an instance's commands need the player's OK (components/power-overlays.tsx). */
export const CONFIRM_COMMANDS_EVENT = "swoop:confirm-commands";

/** What the approval dialog needs to carry on after "Allow": the instance, and the play or
 *  join that asked (with its server, so the game still joins it). */
export interface ConfirmCommands {
  name: string;
  server: string | null;
  join: {
    address: string;
    pack: string | null;
    confirmedPack: string | null;
    fromLink: boolean;
  } | null;
}

/** Exported for tests. */
export function confirmDetail(
  command: string,
  a: Record<string, unknown>,
  message: string,
): ConfirmCommands | null {
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  if (command === "play") return { name: str(a.name) ?? "", server: str(a.server), join: null };
  if (command === "join_server") {
    // join_server names the instance it picked only in its message.
    const name = /^CONFIRM_COMMANDS: (.+?) runs commands of its own/.exec(message)?.[1];
    if (!name) return null;
    const address = str(a.address) ?? "";
    return {
      name,
      server: address,
      join: {
        address,
        pack: str(a.pack),
        confirmedPack: str(a.confirmedPack),
        fromLink: a.fromLink === true,
      },
    };
  }
  return null;
}

/** Sends `bytes` as the raw request body, the other arguments as URI-encoded JSON in a
 *  `swoop-args` header (crates/swoop-desktop/src/raw.rs). A file sent as a JSON array of
 *  numbers (a 150 MB modpack) would freeze the window while it's built and parsed. Desktop
 *  only. */
export async function invokeBytes<T>(
  command: string,
  bytes: Uint8Array | number[],
  args: Record<string, unknown> = {},
): Promise<T> {
  const body = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  return await invoke<T>(command, body, {
    headers: { "swoop-args": encodeURIComponent(JSON.stringify(args)) },
  });
}

/** The crash safety net's report (swoop-core safety.rs `CrashInfo`). */
export interface CrashNotice {
  instance: string;
  /** One line: the crash and its exception. */
  summary: string;
  exit_code: number | null;
  swoop_involved: boolean;
  suspects: string[];
  /** Modules Swoop turned off because of this crash. */
  disabled: string[];
  /** The crash report or log it was read from. */
  report: string | null;
}

export interface LauncherSettings {
  /** Keep the launcher open while a game runs (it closes by default to free memory). */
  keepOpen: boolean;
  /** Settings → Appearance. */
  theme?: ThemeChoice;
}

export type ThemeChoice = "system" | "dark" | "light";

export interface MemoryAdvice {
  /** What Swoop sets by default, in MB. */
  recommended: number;
  /** The most Swoop suggests on this computer. */
  max_safe: number;
  /** Total RAM in MB, 0 when unknown. */
  system: number;
}

export interface Events {
  progress: ProgressEvent;
  "game-crash": CrashNotice;
  "game-log": LogEvent;
  "game-state": StateEvent;
  /** A join link is waiting: `take_join_link` hands it over. */
  "join-link": null;
  "app-update": UpdateStatus;
}

export async function on<E extends keyof Events>(
  event: E,
  handler: (payload: Events[E]) => void,
): Promise<UnlistenFn> {
  if (!inDesktop) return fake.on(event, handler as (p: unknown) => void);
  return listen<Events[E]>(event, (e) => handler(e.payload));
}

/** The play error when the approval dialog has taken over; nothing else to report. */
export const COMMANDS_PENDING = "Check the commands it runs first.";
