// The power layer's stand-in for a plain browser (`pnpm app`), so its screens can be built
// and looked at without Rust. Instances come from the main fake (lib/fake/app.ts).

import type {
  CrashReport,
  Datapack,
  Install,
  JavaInfo,
  LogFile,
  PowerProgress,
  Prefs,
  Screenshot,
  Server,
  World,
} from "../power";
import type { Instance } from "../swoop";
import { fake } from "./app";

type Handler = (p: PowerProgress) => void;
const handlers = new Set<Handler>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = Math.floor(Date.now() / 1000);

// Settings → Defaults has a memory default, which "Survival" (lib/fake/app.ts) uses.
let prefs: Prefs = {
  show_advanced: false,
  parallel_downloads: null,
  proxy: null,
  default_memory_mb: 4096,
  default_jvm_args: [],
};
let offline = ["Player", "PvPAlt"];
const approved = new Set<string>();

const managed: JavaInfo[] = [
  {
    path: "~/Swoop/java/zulu-8/bin/java",
    major: 8,
    version: "1.8.0_514",
    vendor: "Azul Systems, Inc.",
    arch: "aarch64",
    managed: true,
  },
  {
    path: "~/Swoop/java/zulu-21/bin/java",
    major: 21,
    version: "21.0.13",
    vendor: "Azul Systems, Inc.",
    arch: "aarch64",
    managed: true,
  },
  {
    path: "~/Swoop/java/zulu-25/bin/java",
    major: 25,
    version: "25.0.5.1",
    vendor: "Azul Systems, Inc.",
    arch: "aarch64",
    managed: true,
  },
];
const detected: JavaInfo[] = [
  {
    path: "/Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home/bin/java",
    major: 17,
    version: "17.0.20.1",
    vendor: "Eclipse Adoptium",
    arch: "aarch64",
    managed: false,
  },
  {
    path: "/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home/bin/java",
    major: 21,
    version: "21.0.12.1",
    vendor: "Eclipse Adoptium",
    arch: "aarch64",
    managed: false,
  },
];
let defaults: Record<string, string> = {};

const sources: Install[] = [
  {
    source: "prism",
    label: "Prism Launcher",
    root: "~/Library/Application Support/PrismLauncher",
    instances: [
      {
        source: "prism",
        path: "/prism/26.4",
        name: "26.4",
        game_version: "26.4",
        loader: "fabric",
        loader_version: "0.20.1",
        group: "Optimized Fabric",
        pack: "Fabulously Optimized 16.0.0-alpha.2 for 26.4",
      },
      {
        source: "prism",
        path: "/prism/1.21.11",
        name: "1.21.11",
        game_version: "1.21.11",
        loader: "fabric",
        loader_version: "0.18.4",
        group: "Optimized Fabric",
        pack: "Fabulously Optimized 10.2.0",
      },
      {
        source: "prism",
        path: "/prism/1.18.2",
        name: "1.18.2",
        game_version: "1.18.2",
        loader: "fabric",
        loader_version: "0.16.14",
        group: "Optimized Fabric",
        pack: null,
      },
    ],
  },
  {
    source: "official",
    label: "Minecraft Launcher",
    root: "~/Library/Application Support/minecraft",
    instances: [
      {
        source: "official",
        path: "/mc#latest",
        name: "Latest release",
        game_version: "26.4",
        loader: "vanilla",
        loader_version: null,
        group: null,
        pack: null,
      },
    ],
  },
];

const worlds: Record<string, World[]> = {};
function worldsFor(name: string): World[] {
  worlds[name] ??= [
    {
      folder: "Survival",
      name: "Survival",
      last_played: (now - 3600) * 1000,
      size_bytes: 48_211_000,
      icon: null,
      datapacks: 2,
      seed: "-4172144997902289642",
      game_mode: "survival",
      version: "26.4",
    },
    {
      folder: "Creative Build",
      name: "Creative build",
      last_played: (now - 5 * 86_400) * 1000,
      size_bytes: 12_400_000,
      icon: null,
      datapacks: 0,
      seed: "424242",
      game_mode: "creative",
      version: "1.21.11",
    },
    {
      folder: "New World",
      name: "New World",
      last_played: (now - 40 * 86_400) * 1000,
      size_bytes: 3_100_000,
      icon: null,
      datapacks: 0,
      seed: "8675309",
      game_mode: "hardcore",
      version: null,
    },
  ];
  return worlds[name] as World[];
}
const datapacks: Datapack[] = [
  { file: "vanilla-tweaks.zip", size_bytes: 41_000, folder: false },
  { file: "coordinates-hud", size_bytes: 9_000, folder: true },
];
const shots: Record<string, Screenshot[]> = {};
function shotsFor(name: string): Screenshot[] {
  shots[name] ??= [0, 1, 2, 3, 4].map((n) => ({
    file: `2026-12-1${7 - n}_19.4${n}.12.png`,
    path: `/fake/${name}/screenshots/${n}.png`,
    size_bytes: 1_800_000 + n * 120_000,
    taken: now - n * 86_400 - 600,
  }));
  return shots[name] as Screenshot[];
}
const servers: Record<string, Server[]> = {};
function serversFor(name: string): Server[] {
  servers[name] ??= [
    {
      name: "Hypixel",
      address: "mc.hypixel.net",
      icon: swatchIcon,
      accept_textures: true,
    },
    { name: "Friends SMP", address: "smp.example.net:25570", icon: null, accept_textures: null },
    { name: "Local test", address: "localhost", icon: null, accept_textures: false },
  ];
  return servers[name] as Server[];
}
function serverAt(name: string, index: number, address: string): Server {
  const s = serversFor(name)[index];
  if (!s || s.address !== address)
    throw new Error("the server list changed since it was shown; look again and retry");
  return s;
}

const crashText = [
  "---- Minecraft Crash Report ----",
  "// Don't be sad. Have a hug!",
  "",
  "Time: 2026-12-16 21:03:44",
  "Description: Rendering screen",
  "",
  'java.lang.NullPointerException: Cannot invoke "net.minecraft.class_310.method_1551()" because "client" is null',
  "\tat com.example.fancymenu.TitleScreenMixin.render(TitleScreenMixin.java:88)",
  "\tat net.minecraft.class_442.method_25394(class_442.java:221)",
  "\tat net.minecraft.class_757.method_3192(class_757.java:960)",
  "Caused by: java.lang.IllegalStateException: Mixin apply failed fancymenu.mixins.json:TitleScreenMixin",
  "\tat org.spongepowered.asm.mixin.transformer.MixinProcessor.applyMixins(MixinProcessor.java:392)",
  "",
  "A detailed walkthrough of the error, its code path and all known details is as follows:",
  "---------------------------------------------------------------------------------------",
  "",
  "-- Head --",
  "Thread: Render thread",
  "Suspected Mods: FancyMenu (fancymenu)",
  "",
  "-- System Details --",
  "Details:",
  "\tMinecraft Version: 26.4",
  "\tOperating System: Mac OS X (aarch64) version 27.0.1",
  "\tJava Version: 25.0.5.1, Azul Systems, Inc.",
  "\tMemory: 812 MB / 4096 MB up to 4096 MB",
  "\tFabric Mods: 132 mods",
].join("\n");

function fakeCrash(file: string): CrashReport {
  const text = file.startsWith("hs_err")
    ? [
        "#",
        "# A fatal error has been detected by the Java Runtime Environment:",
        "#",
        "#  SIGSEGV (0xb) at pc=0x000000019a3c, pid=4242, tid=259",
        "#",
        "# JRE version: OpenJDK Runtime Environment Zulu25 (25.0.5.1)",
        "# Problematic frame:",
        "# C  [libGL.dylib+0x3c41]  glDrawElements+0x21",
        "#",
        "# No core dump will be written.",
      ].join("\n")
    : file.startsWith("crash")
      ? crashText
      : latestLog;
  const lines = text.split("\n");
  const at = (p: (l: string) => boolean) => lines.findIndex(p);
  const highlight = file.startsWith("hs_err")
    ? [6, 7]
    : file.startsWith("crash")
      ? [4, 6, 7, 10, 11, at((l) => l.startsWith("Suspected"))]
      : [];
  return {
    file,
    text,
    summary: file.startsWith("hs_err")
      ? "C  [libGL.dylib+0x3c41]  glDrawElements+0x21"
      : "Rendering screen: java.lang.NullPointerException: Cannot invoke ...",
    hint: file.startsWith("hs_err")
      ? "Java crashed inside the graphics driver or the game's graphics library. Updating your graphics driver usually helps; shader packs and some performance mods can also cause it."
      : file.startsWith("crash")
        ? "A mod couldn't change the game's code. It's usually a mod made for a different game version, or two mods that don't work together."
        : null,
    highlight,
    suspected_mods: file.startsWith("crash") ? ["FancyMenu (fancymenu)"] : [],
    swoop_involved: false,
    suspects: [],
  };
}

const logs: LogFile[] = [
  { file: "logs/latest.log", crash: false, size_bytes: 48_211, modified: now - 600 },
  {
    file: "crash-reports/crash-2026-12-16_21.03.44-client.txt",
    crash: true,
    size_bytes: 9_120,
    modified: now - 86_400,
  },
  { file: "logs/2026-12-16-1.log.gz", crash: false, size_bytes: 12_004, modified: now - 90_000 },
  { file: "hs_err_pid4242.log", crash: true, size_bytes: 61_120, modified: now - 4 * 86_400 },
];
const latestLog = [
  "[19:41:02] [main/INFO]: Loading Minecraft 26.4 with Fabric Loader 0.20.1",
  "[19:41:02] [main/INFO]: Loading 132 mods:",
  "[19:41:04] [main/WARN]: Reference map 'iris.refmap.json' could not be read",
  "[19:41:06] [Render thread/INFO]: Setting user: Player",
  "[19:41:07] [Render thread/INFO]: Backend library: LWJGL version 3.4.3",
  "[19:41:09] [Render thread/ERROR]: The specified mixin 'dev.isxander.controlify.compat.iris.mixins.BaseOptionElementWidgetMixin' was not found",
  "[19:41:12] [Render thread/INFO]: Sound engine started",
  "[19:41:13] [Render thread/INFO]: Created: 2048x1024x2 minecraft:textures/atlas/blocks.png-atlas",
  "[19:42:30] [Server thread/INFO]: Player joined the game",
].join("\n");

// A tiny generated picture (sky over grass) so the gallery has something to show.
const swatch =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><defs><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='#6fa8dc'/><stop offset='.62' stop-color='#cfe2f3'/><stop offset='.62' stop-color='#6aa84f'/><stop offset='1' stop-color='#38761d'/></linearGradient></defs><rect width='160' height='90' fill='url(#g)'/></svg>",
  );

const swatchIcon =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' fill='#e8a33d'/><rect x='16' y='16' width='32' height='32' fill='#5b3a12'/></svg>",
  );

async function instances(): Promise<Instance[]> {
  return (await fake.call("list_instances", {})) as Instance[];
}

async function progress(instance: string, steps: string[]) {
  for (const stage of steps) {
    for (const h of handlers) h({ instance, stage, done: null, total: null });
    await sleep(350);
  }
}

export const powerFake = {
  onProgress(handler: Handler) {
    handlers.add(handler);
    return Promise.resolve(() => handlers.delete(handler));
  },

  async call(command: string, args: Record<string, unknown>): Promise<unknown> {
    await sleep(120);
    const name = args.name as string;
    switch (command) {
      case "approve_commands":
        approved.add(name);
        return null;
      case "instance_duplicate":
      case "instance_rename": {
        const list = await instances();
        const from = list.find((i) => i.name === name);
        if (!from) throw new Error(`no instance named ${name}`);
        const to = String(args.newName).trim();
        if (!to) throw new Error("instance names must be 1 to 64 characters");
        if (list.some((i) => i.name === to))
          throw new Error(`an instance named ${to} already exists`);
        const copy = { ...from, name: to };
        if (command === "instance_duplicate") {
          copy.play_time_secs = 0;
          copy.last_played = null;
          copy.created = now;
        }
        await fake.call("fake_put_instance" as never, {
          instance: copy,
          replace: command === "instance_rename" ? name : null,
        });
        return copy;
      }
      case "instance_shortcut":
        return `~/Desktop/${name}.webloc`;
      case "import_sources":
        return sources;
      case "import_found":
      case "import_path": {
        const f = (args.found as
          | {
              name: string;
              game_version: string;
              loader: string;
              group: string | null;
              pack: string | null;
            }
          | undefined) ?? {
          name: String(args.path).split("/").pop() ?? "Imported",
          game_version: "1.20.1",
          loader: "forge",
          group: null,
          pack: null,
        };
        await progress(f.name, [`Copying ${f.name}`]);
        const list = await instances();
        let n = (args.name as string | null) ?? f.name;
        let k = 2;
        while (list.some((i) => i.name === n)) n = `${f.name} (${k++})`;
        const inst = {
          name: n,
          game_version: f.game_version,
          loader: f.loader,
          memory_mb: 4096,
          created: now,
          icon: "grass",
          pack: f.pack,
          group: f.group,
          play_time_secs: 174,
          last_played: now - 3 * 86_400,
        } as Instance;
        await fake.call("fake_put_instance" as never, { instance: inst, replace: null });
        return {
          instance: inst,
          notes: f.pack ? ["Linked to its Modrinth modpack, so Swoop can update it."] : [],
        };
      }
      case "export_items":
        return [
          { path: "config", default: true },
          { path: "mods", default: true },
          { path: "options.txt", default: true },
          { path: "resourcepacks", default: true },
          { path: "saves", default: false },
          { path: "screenshots", default: false },
          { path: "servers.dat", default: false },
          { path: "shaderpacks", default: true },
        ];
      case "export_instance":
        await progress(name, ["Packing files"]);
        return {
          path: `~/Downloads/${name}.${args.format === "prism" ? "zip" : "mrpack"}`,
          notes: [],
        };
      case "java_list":
        return { managed, detected, defaults };
      case "java_install": {
        const major = args.major as number;
        await progress(`java-${major}`, [`Downloading Java ${major}`, `Installing Java ${major}`]);
        const info = {
          path: `~/Swoop/java/zulu-${major}/bin/java`,
          major,
          version: `${major}.0.1`,
          vendor: "Azul Systems, Inc.",
          arch: "aarch64",
          managed: true,
        };
        if (!managed.some((j) => j.major === major)) managed.push(info);
        managed.sort((a, b) => a.major - b.major);
        return info;
      }
      case "java_remove": {
        const i = managed.findIndex((j) => j.major === args.major);
        if (i >= 0) managed.splice(i, 1);
        return null;
      }
      case "java_check": {
        const p = String(args.path);
        const hit = [...managed, ...detected].find((j) => j.path === p);
        if (hit) return hit;
        if (!p.endsWith("java")) throw new Error(`${p} doesn't exist`);
        return {
          path: p,
          major: 17,
          version: "17.0.9",
          vendor: "Eclipse Adoptium",
          arch: "aarch64",
          managed: false,
        };
      }
      case "java_set_default": {
        const key = String(args.major);
        const { [key]: _, ...rest } = defaults;
        defaults = args.path ? { ...rest, [key]: String(args.path) } : rest;
        return null;
      }
      case "prefs_get":
        return prefs;
      case "prefs_set":
        prefs = { ...prefs, ...(args.prefs as Prefs) };
        return null;
      case "data_folder":
        return {
          current: "~/Library/Application Support/Swoop",
          default: "~/Library/Application Support/Swoop",
          fixed: false,
        };
      case "data_folder_move":
        throw new Error("Moving the data folder needs the desktop app.");
      case "worlds_list":
        return worldsFor(name);
      case "world_backup":
        await progress(name, ["Zipping world"]);
        return `~/Swoop/instances/${name}/backups/${args.world} 2026-12-17.zip`;
      case "world_copy":
        return args.world;
      case "world_delete":
        worlds[name] = worldsFor(name).filter((w) => w.folder !== args.world);
        return null;
      case "datapacks_list":
        return [...datapacks];
      case "datapack_add": {
        const file = String(args.path).split(/[\\/]/).pop() ?? "datapack.zip";
        if (!datapacks.some((d) => d.file === file))
          datapacks.push({ file, size_bytes: 24_000, folder: false });
        return null;
      }
      case "datapack_remove": {
        const at = datapacks.findIndex((d) => d.file === args.file);
        if (at >= 0) datapacks.splice(at, 1);
        return null;
      }
      case "screenshots_list":
        return shotsFor(name);
      case "screenshot_data":
        return swatch;
      case "screenshot_reveal":
        return null;
      case "screenshot_delete":
        shots[name] = shotsFor(name).filter((s) => s.file !== args.file);
        return null;
      case "logs_list":
        return logs;
      case "log_read":
        return fakeCrash(String(args.file)).text;
      case "log_upload":
        return "https://mclo.gs/aB3dEfG";
      case "crash_read":
        return fakeCrash(String(args.file));
      case "log_reveal":
        return null;
      case "world_rename": {
        const w = worldsFor(name).find((x) => x.folder === args.world);
        if (!w) throw new Error(`there's no world called ${args.world}`);
        const n = String(args.newName).trim();
        if (!n) throw new Error("world names are 1 to 128 characters");
        w.name = n;
        return null;
      }
      case "world_export":
        await progress(name, ["Zipping world"]);
        return `~/Downloads/${args.world}.zip`;
      case "world_import": {
        const stem =
          String(args.path)
            .split("/")
            .pop()
            ?.replace(/\.zip$/i, "") || "Imported world";
        let folder = stem;
        for (let k = 2; worldsFor(name).some((w) => w.folder === folder); k++)
          folder = `${stem} (${k})`;
        worldsFor(name).unshift({
          folder,
          name: folder,
          last_played: null,
          size_bytes: 8_400_000,
          icon: null,
          datapacks: 0,
          seed: "123456789",
          game_mode: "survival",
          version: "1.20.1",
        });
        return folder;
      }
      case "servers_list":
        return serversFor(name).map((s) => ({ ...s }));
      case "server_add": {
        const address = String(args.address).trim();
        if (!address || /\s/.test(address))
          throw new Error("a server address can't be empty or have spaces in it");
        serversFor(name).push({
          name: String(args.serverName).trim() || "Minecraft Server",
          address,
          icon: null,
          accept_textures: (args.acceptTextures as boolean | null) ?? null,
        });
        return null;
      }
      case "server_edit": {
        const s = serverAt(name, args.index as number, String(args.address));
        const address = String(args.newAddress).trim();
        if (!address || /\s/.test(address))
          throw new Error("a server address can't be empty or have spaces in it");
        if (address !== s.address) s.icon = null;
        s.name = String(args.newName).trim();
        s.address = address;
        s.accept_textures = (args.acceptTextures as boolean | null) ?? null;
        return null;
      }
      case "server_remove":
        serverAt(name, args.index as number, String(args.address));
        serversFor(name).splice(args.index as number, 1);
        return null;
      case "server_move": {
        const list = serversFor(name);
        const s = serverAt(name, args.index as number, String(args.address));
        list.splice(args.index as number, 1);
        list.splice(args.to as number, 0, s);
        return null;
      }
      case "open_game_subfolder":
        return null;
      case "offline_profiles":
        return offline;
      case "offline_profiles_set":
        offline = args.names as string[];
        return null;
      case "content_known_conflicts":
        return /embeddium|rubidium|optifine/i.test(String(args.title)) ? ["Sodium"] : [];
      case "pack_files":
        return ["mods/sodium-fabric-0.6.0.jar", "mods/lithium-fabric-0.14.0.jar"];
      default:
        throw new Error(`fake: no command ${command}`);
    }
  },

  /** For the play command's approval check in the main fake. */
  approved: (name: string) => approved.has(name),
};
