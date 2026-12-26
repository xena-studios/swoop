// A stand-in for the desktop app in a plain browser (`pnpm app`): a few instances, a fake
// install and game log, servers and modpacks, so every screen can be built and looked at
// without Rust.

import type {
  AccountsView,
  Command,
  DiscordView,
  GameVersion,
  Instance,
  JoinInfo,
  LoaderBuild,
  LoaderChoice,
  NewInstance,
  PackHit,
  PlayStats,
  Suggestion,
  TuneReport,
} from "../swoop";
import type { UpdateStatus } from "../updates";
import { cosmeticsFake } from "./cosmetics";
import { modpacksFake } from "./modpacks";

type Handler = (payload: unknown) => void;
const handlers = new Map<string, Set<Handler>>();
const emit = (event: string, payload: unknown) => {
  for (const h of handlers.get(event) ?? []) h(payload);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const now = Math.floor(Date.now() / 1000);
let launcherKeepOpen = false;
// `?fake&update`: an update downloaded and ready, to look at the banner and Settings.
const updateReady =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("update");
let fakeUpdate: UpdateStatus = {
  supported: true,
  channel: "stable",
  currentVersion: "0.1.0",
  lastChecked: now - 25 * 60,
  checking: false,
  available: updateReady
    ? {
        version: "0.2.0",
        current: "0.1.0",
        notes: "https://github.com/xena-studios/swoop/releases/tag/v0.2.0",
        date: null,
      }
    : null,
  ready: updateReady,
  restartPending: false,
  waitingForGame: false,
  error: null,
  releases: "https://github.com/xena-studios/swoop/releases",
};
let crashPending: unknown[] =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("crash")
    ? [
        {
          instance: "PvP 1.8.9",
          summary:
            "Unexpected error: java.lang.NullPointerException at com.swoopclient.mc.perf.EntityCulling.isVisible",
          exit_code: 1,
          swoop_involved: true,
          suspects: ["perf.entityculling"],
          disabled: ["perf.entityculling"],
          report: "/fake/instances/PvP 1.8.9/crash-reports/crash-2026-12-17.txt",
        },
      ]
    : [];
let instances: Instance[] = [
  {
    name: "PvP 1.8.9",
    game_version: "1.8.9",
    loader: "legacy-fabric",
    memory_mb: 2048,
    created: now,
    icon: "sword",
    features: ["essentials", "hud"],
    source: "swoop",
    group: "PvP",
    play_time_secs: 41_820,
    last_played: now - 2 * 3600,
  },
  {
    name: "Survival",
    game_version: "1.21.4",
    loader: "fabric",
    memory_mb: 4096,
    created: now - 60,
    icon: "tree",
    features: ["essentials", "shaders"],
    play_time_secs: 7_380,
    last_played: now - 3 * 86_400,
    // Uses Settings → Defaults for memory, opens maximised and shows its console on start.
    launch: { default_memory: true, maximized: true, show_console: true },
  },
  {
    name: "Fabulously Optimized",
    game_version: "1.21.1",
    loader: "fabric",
    memory_mb: 6144,
    created: now - 120,
    icon: "gem",
    pack: "Fabulously Optimized 6.4.0",
    modpack: {
      provider: null,
      project_id: "1KVo5zza",
      version_id: "1KVo5zza-1.21.1",
      title: "Fabulously Optimized",
      version_number: "6.4.0",
    },
    source: "modrinth",
    swoop: "core",
    group: "Optimized Fabric",
    play_time_secs: 600,
    last_played: now - 9 * 86_400,
    launch: { pre_launch: "echo starting $INST_NAME" },
  },
];
// Changes already made in "Run better on this computer", as `name:kind`.
const tuned = new Set<string>();
/** Survival is the one with things to change. */
function fakeTune(inst: Instance): TuneReport {
  const recommended = inst.pack
    ? 6144
    : /^1\.([0-9]|1[0-2])(\.|$)/.test(inst.game_version)
      ? 2048
      : 3072;
  const all: Suggestion[] =
    inst.name === "Survival"
      ? [
          { kind: "memory", from: 4096, to: 6144, why: "strained" },
          { kind: "render_distance", from: 24, to: 16 },
          { kind: "graphics" },
        ]
      : [];
  const more = all.find((s) => s.kind === "memory" && !tuned.has(`${inst.name}:memory`));
  return {
    memory: {
      recommended:
        more && "to" in more ? more.to : inst.name === "Survival" ? inst.memory_mb : recommended,
      max_safe: 9728,
      system: 16384,
    },
    cores: 8,
    suggestions: all.filter((s) => !tuned.has(`${inst.name}:${s.kind}`)),
  };
}
// `?fake&empty`: a first run, with no instances yet (the onboarding screen).
if (typeof location !== "undefined" && new URLSearchParams(location.search).has("empty"))
  instances = [];
// `?fake&worst`: worst-case data for stress tests (docs/ui-audit.md): very long and
// unbroken names, a long server address, 40 instances, and a slow instance list.
const worst = typeof location !== "undefined" && new URLSearchParams(location.search).has("worst");
if (worst) {
  instances = [
    {
      name: "My extremely long survival world with friends from school and the summer server",
      game_version: "1.21.4",
      loader: "fabric",
      memory_mb: 4096,
      created: now,
      icon: "tree",
    },
    {
      name: "Unbroken_name_with_no_spaces_at_all_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      game_version: "1.8.9",
      loader: "legacy-fabric",
      memory_mb: 2048,
      created: now,
      icon: "sword",
    },
    ...Array.from({ length: 38 }, (_, n) => ({
      name: `Instance ${n + 3}`,
      game_version: ["1.20.1", "1.16.5", "1.12.2", "1.7.10", "26.4"][n % 5] ?? "1.20.1",
      loader: "fabric" as const,
      memory_mb: 2048,
      created: now - n,
      icon: "grass",
    })),
  ];
}
// ?signed-out: a release build before anyone has signed in, where offline play is refused.
const signedOut =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("signed-out");
// ?signs-in: Microsoft sign-in is approved and works.
const signsIn =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("signs-in");
// ?installfail: an install can't reach the internet.
const installFails =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("installfail");
// ?playfail: starting a game fails before it comes up.
const playFails =
  typeof location !== "undefined" && new URLSearchParams(location.search).has("playfail");
// ?slow: an install takes long enough to look at, or to cancel.
const slow = typeof location !== "undefined" && new URLSearchParams(location.search).has("slow");
let accounts: AccountsView = {
  offline_name: "Steve_Builds",
  active_account: null,
  accounts: [],
  can_play_offline: !signedOut,
};
let discord: DiscordView = { presence: true, show_server: true, available: true };
let recent = worst
  ? ["a-very-long-server-address.play.minecraft-community-network.example.org:25570"]
  : ["play.example.net", "pvp.example.org:25570"];
const running = new Set<string>();
let fakeCpu = 0;
// What the instances above were played, spread over the last weeks: [days ago, hour, minutes].
const session = (instance: string, daysAgo: number, hour: number, minutes: number) => {
  const d = new Date();
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo, hour).getTime();
  return { instance, start: start / 1000, end: start / 1000 + minutes * 60 };
};
const fakeStats: PlayStats = {
  sessions: [
    session("PvP 1.8.9", 27, 19, 65),
    session("PvP 1.8.9", 25, 20, 40),
    session("Survival", 23, 16, 58),
    session("PvP 1.8.9", 20, 21, 110),
    session("PvP 1.8.9", 19, 18, 35),
    session("PvP 1.8.9", 14, 19, 95),
    session("PvP 1.8.9", 13, 20, 72),
    session("Fabulously Optimized", 9, 17, 10),
    session("PvP 1.8.9", 8, 19, 50),
    session("PvP 1.8.9", 6, 20, 84),
    session("Survival", 3, 15, 65),
    session("PvP 1.8.9", 2, 19, 46),
    session("PvP 1.8.9", 1, 20, 100),
  ],
  worlds: {
    worlds: instances.length ? 3 : 0,
    blocks_mined: 18_412,
    mobs_killed: 1_306,
    deaths: 41,
    jumps: 22_950,
    distance_m: 214_300,
  },
};

const RELEASES = [
  "1.21.4",
  "1.21.3",
  "1.21.1",
  "1.21",
  "1.20.6",
  "1.20.4",
  "1.20.1",
  "1.20",
  "1.19.4",
  "1.19.2",
  "1.18.2",
  "1.17.1",
  "1.16.5",
  "1.16.4",
  "1.15.2",
  "1.14.4",
  "1.13.2",
  "1.12.2",
  "1.12",
  "1.11.2",
  "1.10.2",
  "1.9.4",
  "1.8.9",
  "1.8.8",
  "1.8",
  "1.7.10",
  "1.7.2",
  "1.6.4",
  "1.5.2",
  "1.4.7",
  "1.3.2",
  "1.3.1",
  "1.2.5",
  "1.1",
  "1.0",
];
const versions: GameVersion[] = [
  { id: "25w02a", kind: "snapshot", released: "2025-01-08" },
  ...RELEASES.map((id, i) => ({
    id,
    kind: "release" as const,
    released: `${2024 - Math.floor(i / 3)}-06-01`,
  })),
  { id: "b1.8.1", kind: "old_beta", released: "2011-09-19" },
  { id: "b1.7.3", kind: "old_beta", released: "2011-07-08" },
  { id: "a1.2.6", kind: "old_alpha", released: "2010-12-03" },
  { id: "c0.30_01c", kind: "old_alpha", released: "2009-12-22" },
  { id: "rd-132211", kind: "old_alpha", released: "2009-05-13" },
];

const packs: PackHit[] = [
  [
    "fabulously-optimized",
    "Fabulously Optimized",
    "Improved performance and graphics, with familiar menus.",
    9_800_000,
    4_100,
  ],
  [
    "simply-optimized",
    "Simply Optimized",
    "The most efficient optimization modpack.",
    2_100_000,
    1_200,
  ],
  [
    "cobblemon",
    "Cobblemon Official",
    "Catch, train and battle in a new adventure.",
    1_600_000,
    3_400,
  ],
  ["additive", "Additive", "Vanilla-plus content, lovingly curated.", 1_200_000, 2_000],
].map(([slug, title, description, downloads, follows]) => ({
  project_id: String(slug),
  slug: String(slug),
  title: String(title),
  description: String(description),
  icon_url: null,
  downloads: Number(downloads),
  follows: Number(follows),
  versions: ["1.20.1", "1.21.1"],
  categories: ["fabric"],
}));

/** Instances still being made: cancelling removes them, as the desktop app does. */
const making = new Set<string>();

/** False when "stop" cancelled it. */
async function fakeInstall(name: string, thenRun: boolean): Promise<boolean> {
  running.add(name);
  emit("game-state", { instance: name, state: "installing", code: null, error: null });
  emit("progress", { instance: name, stage: "Downloading game files", done: null, total: null });
  for (let done = 0; done <= 400; done += 40) {
    emit("progress", { instance: name, stage: null, done, total: 400 });
    await sleep(slow ? 2000 : 150);
    if (!running.has(name)) return false; // cancelled: "stop" already said so
  }
  if (!thenRun) {
    running.delete(name);
    emit("game-state", { instance: name, state: "stopped", code: null, error: null });
    return true;
  }
  emit("game-state", { instance: name, state: "running", code: null, error: null });
  emit("game-log", { instance: name, lines: GAME_START });
  // Then a line now and then while it runs, so the console has something to follow.
  let n = 0;
  const tick = setInterval(() => {
    if (!running.has(name)) return clearInterval(tick);
    emit("game-log", { instance: name, lines: [GAME_TICK[n++ % GAME_TICK.length] as string] });
  }, 1500);
  return true;
}

const GAME_START = [
  "[19:41:02] [main/INFO]: Loading Minecraft 26.4 with Fabric Loader 0.20.1",
  "[19:41:02] [main/INFO]: Loading 132 mods:",
  "[19:41:03] [main/DEBUG]: Mixin config swoop.mixins.json loaded",
  "[19:41:04] [main/WARN]: Reference map 'iris.refmap.json' could not be read",
  "[19:41:06] [Render thread/INFO]: Setting user: Player",
  "[19:41:07] [Render thread/INFO]: Backend library: LWJGL version 3.4.3",
  "[19:41:09] [Render thread/ERROR]: Failed to load a texture for fancymenu:background",
  "java.io.FileNotFoundException: fancymenu:textures/background.png",
  "\tat net.minecraft.class_3300.method_14486(class_3300.java:88)",
  "\tat net.minecraft.class_1060.method_4616(class_1060.java:102)",
  "[19:41:12] [Render thread/INFO]: Sound engine started",
  "[19:41:13] [Render thread/INFO]: Created: 2048x1024x2 minecraft:textures/atlas/blocks.png-atlas",
];
const GAME_TICK = [
  "[19:42:30] [Server thread/INFO]: Player joined the game",
  "[19:42:31] [Render thread/DEBUG]: Chunk render distance changed to 12",
  "[19:42:44] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 2041ms or 40 ticks behind",
  "[19:43:02] [Render thread/INFO]: [CHAT] Welcome back!",
];

/** For the browser tests: game output as if an instance printed it. */
export function fakeGameLog(instance: string, lines: string[]) {
  emit("game-log", { instance, lines });
}

const plan = (address: string): JoinInfo => ({
  address,
  game: "1.20.1",
  loader: "fabric",
  pack: {
    name: "Example SMP",
    version: "3.1",
    game: "1.20.1",
    fabric: true,
    files: ["mods/sodium-0.5.11.jar", "mods/example-smp-core-3.1.jar", "config/example.toml"],
  },
  instance: address.split(":")[0] ?? address,
  online: 128,
  max: 500,
  latency_ms: 42,
  motd: "An example server",
  swoop: true,
});

/** The releases each loader covers, roughly, like `loader_games` returns. */
function fakeLoaderGames(loader: string): string[] {
  if (["ornithe", "babric", "liteloader"].includes(loader))
    return versions
      .map((v) => v.id)
      .filter((id) => fakeLoaderChoices(id).some((c) => c.loader === loader));
  const from = { quilt: "1.14", neoforge: "1.20.2", forge: "1.1" }[loader] ?? "1.3.1";
  return versions
    .filter((v) => v.kind === "release" || v.kind === "snapshot")
    .map((v) => v.id)
    .filter((id) => id.localeCompare(from, undefined, { numeric: true }) >= 0);
}

/** Plausible loader builds per game version, like `loader_choices` returns. */
function fakeLoaderChoices(game: string): LoaderChoice[] {
  const older = (v: string) => game.localeCompare(v, undefined, { numeric: true }) < 0;
  const build = (version: string, recommended = false, label = version): LoaderBuild => ({
    version,
    label,
    stable: !version.includes("beta"),
    recommended,
  });
  const out: LoaderChoice[] = [];
  const fabric = older("1.14") ? "legacy-fabric" : "fabric";
  out.push({
    loader: fabric,
    default_version: "0.20.1",
    builds: [build("0.20.1", true), build("0.20.0")],
  });
  if (!older("1.14")) {
    out.push({
      loader: "quilt",
      default_version: "0.30.2",
      builds: [build("0.31.0-beta.6"), build("0.30.2", true)],
    });
  }
  if (!older("1.20.2")) {
    out.push({
      loader: "neoforge",
      default_version: "21.1.268",
      builds: [build("21.1.268", true), build("21.1.267")],
    });
  }
  out.push({
    loader: "forge",
    default_version: `${game}-47.4.28`,
    builds: [build(`${game}-47.4.29`, false, "47.4.29"), build(`${game}-47.4.28`, true, "47.4.28")],
  });
  const fabric14 = { default_version: "0.20.1", builds: [build("0.20.1", true), build("0.20.0")] };
  if (/^[ab]/.test(game) || older("1.14.5")) out.push({ loader: "ornithe", ...fabric14 });
  if (game === "b1.7.3") out.push({ loader: "babric", ...fabric14 });
  if (!older("1.8") && older("1.13")) {
    const only = build("20171128.144431-4", true, game);
    out.push({ loader: "liteloader", default_version: only.version, builds: [only] });
  }
  return out;
}

export const fake = {
  async call(command: Command, args: Record<string, unknown>): Promise<unknown> {
    await sleep(80);
    // An update installs first, and can be cancelled (also lib/fake/pack.ts).
    if (command === "modpack_update" || command === ("fake_update" as Command)) {
      if (!(await fakeInstall(String(args.instance), false)))
        throw new Error("You cancelled the update.");
      if (command !== "modpack_update") return null;
    }
    if (modpacksFake.handles(command)) return modpacksFake.call(command, args);
    if (cosmeticsFake.handles(command)) return cosmeticsFake.call(command, args);
    switch (command) {
      case "game_versions":
        return versions;
      case "list_instances":
        if (worst) await sleep(3000);
        return instances;
      case "create_instance": {
        if (installFails)
          throw new Error("error sending request for url (https://piston-meta.mojang.com/mc/game)");
        const s = args.spec as NewInstance;
        const inst: Instance = {
          name: s.name,
          game_version: s.game_version,
          loader:
            s.loader ??
            (s.vanilla
              ? "vanilla"
              : s.game_version.localeCompare("1.14", undefined, { numeric: true }) < 0
                ? "legacy-fabric"
                : "fabric"),
          loader_version: s.loader_version ?? null,
          memory_mb: s.memory_mb,
          created: Math.floor(Date.now() / 1000),
          icon: s.icon,
          features: s.features,
          pack:
            s.pack?.kind === "modrinth" || s.pack?.kind === "provider"
              ? s.pack.label
              : s.pack?.kind === "curseforge"
                ? "All the Mods 9 0.2.60"
                : null,
        };
        // A pack from a site manages the instance, so Discover and the overview offer updates.
        const p = s.pack;
        const link =
          p?.kind === "provider"
            ? { provider: p.provider, project: p.pack, version: p.version }
            : p?.kind === "modrinth" && p.project && p.version
              ? { provider: "modrinth" as const, project: p.project, version: p.version }
              : null;
        if (link && p && "label" in p) {
          inst.modpack = {
            provider: link.provider === "modrinth" ? null : link.provider,
            project_id: link.project,
            version_id: link.version,
            title: p.label,
            version_number: p.label,
          };
        }
        modpacksFake.created(
          inst.name,
          s.pack?.kind === "curseforge",
          link && p && "label" in p
            ? { provider: link.provider, title: p.label, current: p.label }
            : undefined,
        );
        instances = [inst, ...instances];
        making.add(inst.name);
        void fakeInstall(inst.name, false).then(() => making.delete(inst.name));
        return inst;
      }
      case "loader_choices":
        return fakeLoaderChoices(String(args.game));
      case "loader_games":
        return fakeLoaderGames(String(args.loader));
      case "update_instance": {
        const next = args.instance as Instance;
        instances = instances.map((i) => (i.name === next.name ? next : i));
        return null;
      }
      case "delete_instance":
        instances = instances.filter((i) => i.name !== args.name);
        return null;
      case "running":
        return [...running].map((name) => ({ name, state: "running", started: now - 60 }));
      case "game_usage":
        if (!running.has(String(args.name))) return null;
        fakeCpu += 2000 * 8 * (0.16 + 0.05 * Math.sin(fakeCpu / 9000));
        return {
          memory_mb: Math.round(2150 + 180 * Math.sin(fakeCpu / 7000)),
          cpu_ms: Math.round(fakeCpu),
          cores: 8,
        };
      case "play_stats":
        return instances.length === 0 || worst ? { ...fakeStats, sessions: [] } : fakeStats;
      case "play": {
        if (running.has(String(args.name))) throw new Error(`${args.name} is already installing`);
        if (playFails) {
          // As the desktop app does: the failure is both an event and the answer.
          const error = "error sending request for url (https://piston-meta.mojang.com/mc/game)";
          emit("game-state", { instance: args.name, state: "installing", code: null, error: null });
          await sleep(200);
          emit("game-state", { instance: args.name, state: "stopped", code: null, error });
          throw new Error(error);
        }
        void fakeInstall(String(args.name), true);
        return null;
      }
      // Used by lib/fake/power.ts to add (or rename) an instance.
      case "fake_put_instance" as Command: {
        const next = args.instance as Instance;
        const replace = args.replace as string | null;
        instances = replace
          ? instances.map((i) => (i.name === replace ? next : i))
          : [next, ...instances];
        return null;
      }
      case "stop":
        if (!running.delete(String(args.name))) throw new Error(`${args.name} isn't running`);
        if (making.delete(String(args.name)))
          instances = instances.filter((i) => i.name !== args.name);
        emit("game-state", { instance: args.name, state: "stopped", code: null, error: null });
        return null;
      case "recent_servers":
        return recent;
      case "forget_server":
        recent = recent.filter((a) => a !== args.address);
        return null;
      case "ping_server":
        return {
          address: args.address,
          online: 37,
          max: 100,
          latency_ms: 48,
          version: "1.20.1",
          motd: "",
          swoop: true,
        };
      case "inspect_join": {
        const { address, game, loader, online, max, latency_ms } = plan(String(args.address));
        const pack = "https://play.example.net/example-smp-3.1.mrpack";
        return { address, game, loader, online, max, latency_ms, pack };
      }
      case "plan_join":
        return plan(String(args.address));
      case "join_server": {
        const p = plan(String(args.address));
        if (!instances.some((i) => i.name === p.instance))
          instances = [
            {
              name: p.instance,
              game_version: p.game,
              loader: "fabric",
              memory_mb: 4096,
              created: now,
              icon: "server",
              server: p.address,
            },
            ...instances,
          ];
        void fakeInstall(p.instance, true);
        return p.instance;
      }
      case "modrinth_search": {
        const q = String(args.query).toLowerCase();
        return packs.filter((p) => !q || p.title.toLowerCase().includes(q));
      }
      case "modrinth_pack_versions":
        return [
          {
            id: "v2",
            name: "6.4.0 for 1.21.1",
            version_number: "6.4.0",
            game_versions: ["1.21.1"],
            loaders: ["fabric"],
            files: [
              {
                url: "https://cdn.modrinth.com/x.mrpack",
                filename: "x.mrpack",
                primary: true,
                hashes: {},
              },
            ],
          },
          {
            id: "v1",
            name: "5.12.0 for 1.20.1",
            version_number: "5.12.0",
            game_versions: ["1.20.1"],
            loaders: ["fabric"],
            files: [
              {
                url: "https://cdn.modrinth.com/y.mrpack",
                filename: "y.mrpack",
                primary: true,
                hashes: {},
              },
            ],
          },
        ];
      case "read_mrpack":
        return {
          name: "My Pack",
          version: "1.0.0",
          game: "1.20.1",
          fabric: true,
          files: ["mods/a.jar"],
        };
      case "accounts":
        return accounts;
      case "discord_settings":
        return discord;
      case "set_discord_settings":
        discord = {
          ...discord,
          presence: Boolean(args.presence),
          show_server: Boolean(args.showServer),
        };
        return null;
      case "set_player":
        accounts = {
          ...accounts,
          offline_name: String(args.offlineName),
          active_account: (args.activeAccount as string | null) ?? null,
        };
        return null;
      case "diagnostics":
        return "Swoop dev (fake backend)";
      case "about":
        return {
          version: "0.1.0",
          commit: "a22b689",
          copyright: "© 2026 Xena Studios · AGPL-3.0",
          credits:
            "Swoop is open source: the launcher and mod under AGPL-3.0, the server plugin under MPL-2.0 and the protocol under MIT.\n\nBuilt with Tauri, React, TanStack, Fabric, Legacy Fabric, Forge, NeoForge, Mixin and Azul Zulu. Mods and packs come from Modrinth. Fonts: Epilogue, DM Sans, DM Mono and Pixelify Sans (OFL).\n\nNot an official Minecraft product. Not approved by or associated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB. Update notes © Mojang Studios, loaded from Mojang's servers.",
          website: "https://swoopclient.com",
        };
      case "app_update_status":
        return fakeUpdate;
      case "app_update_check":
        fakeUpdate = { ...fakeUpdate, lastChecked: Math.floor(Date.now() / 1000), error: null };
        return fakeUpdate;
      case "app_update_restart":
        fakeUpdate = { ...fakeUpdate, restartPending: true };
        return fakeUpdate;
      case "set_update_channel":
        fakeUpdate = { ...fakeUpdate, channel: args.channel === "beta" ? "beta" : "stable" };
        return fakeUpdate;
      case "launcher_settings":
        return { keepOpen: launcherKeepOpen, theme: "system" };
      case "set_theme":
        return null;
      case "set_launcher_settings":
        launcherKeepOpen = Boolean(args.keepOpen);
        return null;
      case "take_crash_notices": {
        // `?fake&crash`: one crash notice on load, to look at the dialog. Taken once, like
        // the desktop app's queue.
        const pending = crashPending;
        crashPending = [];
        return pending;
      }
      case "reenable_module":
      case "reveal_crash_report":
        return null;
      case "memory_advice": {
        const modern = !/^1\.([0-9]|1[0-2])(\.|$)/.test(String(args.gameVersion));
        const recommended = args.modpackMods ? 6144 : modern ? 3072 : 2048;
        return { recommended, max_safe: 9830, system: 16384 };
      }
      case "tune_report": {
        const i = instances.find((x) => x.name === args.name);
        return i ? fakeTune(i) : null;
      }
      case "tune_apply": {
        await sleep(300);
        const kinds = args.kinds as Suggestion["kind"][];
        instances = instances.map((i) => {
          if (i.name !== args.name) return i;
          const more = fakeTune(i).suggestions.find((s) => s.kind === "memory");
          for (const k of kinds) tuned.add(`${i.name}:${k}`);
          return more && "to" in more && kinds.includes("memory")
            ? { ...i, memory_mb: more.to, launch: { ...i.launch, default_memory: false } }
            : i;
        });
        return null;
      }
      case "game_log_backlogs":
        return {};
      case "beacon_fabric_supported":
        return /^(26\.4(\.|$)|1\.20\.1$)/.test(String(args.version));
      case "msa_start":
        if (signsIn)
          return { user_code: "ABCD1234", verification_uri: "https://www.microsoft.com/link" };
        throw new Error(
          "Microsoft login isn't configured: set SWOOP_MSA_CLIENT_ID to Swoop's Azure application (client) ID",
        );
      case "msa_finish": {
        await sleep(1500);
        const account = { name: "Alex_Mines", uuid: "ec561538f3fd461daff5086b22154bce" };
        accounts = {
          ...accounts,
          accounts: [account],
          active_account: account.name,
          can_play_offline: true,
        };
        return account;
      }
      default:
        return null;
    }
  },
  on(event: string, handler: Handler) {
    const set = handlers.get(event) ?? new Set();
    set.add(handler);
    handlers.set(event, set);
    return () => set.delete(handler);
  },
};
