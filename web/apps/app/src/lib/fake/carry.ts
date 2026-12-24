// The browser stand-in for the carry and Essentials commands (`pnpm app`), modelled on a real
// plan Swoop made copying a Fabulously Optimized 26.4 instance.
import type { UnlistenFn } from "@tauri-apps/api/event";
import type {
  CarryDone,
  CarryItem,
  CarryLink,
  CarryPlan,
  EssentialsPlan,
  EssentialsSummary,
} from "../carry";
import type { Instance } from "../swoop";
import { fake } from "./app";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const done = new Set<(d: CarryDone) => void>();
let links: CarryLink[] = [];

const mod = (
  title: string,
  status: CarryItem["status"],
  detail: string,
  via_pack = false,
): CarryItem => ({
  id: `mod:${title}`,
  group: "mods",
  title,
  status,
  detail,
  selected: status !== "unavailable",
  selectable: status !== "unavailable",
  via_pack,
  action:
    status === "unavailable"
      ? { type: "none" }
      : { type: "install", project_id: title, version_id: `${title}-v`, kind: "mod" },
});

function plan(source: string, game: string, loader: string | null): CarryPlan {
  const old = Number(game.split(".")[1] ?? 99) < 14 && game.startsWith("1.");
  const ld = loader ?? (old ? "legacy-fabric" : "fabric");
  const legacy = ld === "legacy-fabric";
  const forge = ld === "forge";
  const items: CarryItem[] = [
    {
      id: "options",
      group: "settings",
      title: "Game settings",
      status: "converted",
      detail: old
        ? "Key bindings, video, sound and controls, converted for this version's key names."
        : "Key bindings, video, sound and controls. Settings this version doesn't have are left out.",
      selected: true,
      selectable: true,
      via_pack: false,
      action: { type: "options" },
    },
    {
      id: "swoop",
      group: "settings",
      title: "Swoop settings",
      status: "carried",
      detail:
        "HUD layout and styles, modules, menus, theme and waypoints. Modules this version doesn't have wait until it does.",
      selected: true,
      selectable: true,
      via_pack: false,
      action: { type: "swoop_config" },
    },
    {
      id: "servers",
      group: "settings",
      title: "Server list",
      status: "carried",
      detail: "Your saved multiplayer servers.",
      selected: true,
      selectable: true,
      via_pack: false,
      action: { type: "copy", path: "servers.dat" },
    },
    {
      id: "config",
      group: "settings",
      title: "Mod settings (config folder)",
      status: "carried",
      detail:
        "Each mod's own settings files. Some may not suit another version, so this is off by default.",
      selected: false,
      selectable: true,
      via_pack: false,
      action: { type: "copy", path: "config" },
    },
  ];
  const packHere = game === "1.20.1" && ld === "fabric";
  items.push({
    id: "modpack",
    group: "modpack",
    title: packHere ? "Fabulously Optimized" : "Fabulously Optimized 16.0.0",
    status: packHere ? "replaced" : "unavailable",
    detail: packHere
      ? "Install Fabulously Optimized 5.2.8 for 1.20.1. Its mods replace the ones that came with your copy; your own extra mods are still carried."
      : `No version for ${legacy ? "Legacy Fabric" : forge ? "Forge" : "Fabric"} ${game}, so its mods are carried one by one below.`,
    selected: packHere,
    selectable: packHere,
    via_pack: false,
    action: packHere ? { type: "modpack", version_id: "fo-1.20.1" } : { type: "none" },
  });
  if (legacy) {
    items.push(
      mod("Sodium", "replaced", `Rendering is built into Swoop on ${game}.`),
      mod("Entity Culling", "replaced", `Entity culling is built into Swoop on ${game}.`),
      mod("Zoomify", "replaced", `Zoom is built into Swoop on ${game}.`),
      mod("Lithium", "unavailable", `No build for Legacy Fabric ${game}.`),
      mod("Iris Shaders", "unavailable", `No build for Legacy Fabric ${game}.`),
      mod("Mouse Tweaks", "unavailable", `No build for Legacy Fabric ${game}.`),
    );
  } else if (forge) {
    items.push(
      mod(
        "Sodium",
        "replaced",
        `Sodium → Nothirium 0.4.9-beta (does the same job on Forge ${game}).`,
      ),
      mod(
        "FerriteCore",
        "replaced",
        `FerriteCore → FoamFix 0.10.15 (does the same job on Forge ${game}).`,
      ),
      mod("Entity Culling", "carried", `Version 1.6.3 for ${game}.`),
      mod("Mod Menu", "replaced", "Forge already has this."),
      mod("Lithium", "unavailable", `No build for Forge ${game}.`),
    );
  } else {
    items.push(
      mod("Sodium", "carried", `Version mc${game}-0.5.13 for ${game}.`, packHere),
      mod("Lithium", "carried", `Version mc${game}-0.11.4 for ${game}.`, packHere),
      mod("Iris Shaders", "carried", `Version 1.7.6 for ${game}.`, packHere),
      mod("Mouse Tweaks", "carried", `Version 2.26 for ${game}.`),
      mod("Skyboxify", "unavailable", `No build for Fabric ${game}.`, packHere),
    );
  }
  items.push(
    {
      id: "rp:SodiumTranslations.zip",
      group: "resource_packs",
      title: "SodiumTranslations",
      status: old ? "unavailable" : "carried",
      detail: old
        ? "Made for 1.20.1 to 26.4. Tick it to try anyway: Minecraft will warn."
        : "Turned on, in the same order.",
      selected: !old,
      selectable: true,
      via_pack: packHere,
      action: { type: "copy", path: "resourcepacks/SodiumTranslations.zip" },
    },
    {
      id: "rp:Fresh Animations.zip",
      group: "resource_packs",
      title: "Fresh Animations",
      status: "unavailable",
      detail:
        "Made for versions after 1.21.4 to the latest. Tick it to try anyway: Minecraft will warn.",
      selected: false,
      selectable: true,
      via_pack: false,
      action: { type: "copy", path: "resourcepacks/Fresh Animations.zip" },
    },
    {
      id: "shader:Complementary.zip",
      group: "shaders",
      title: "Complementary",
      status: legacy ? "unavailable" : "carried",
      detail: legacy
        ? "Shaders need Minecraft 1.14 or newer."
        : "Copied. Needs a shaders mod (Iris or Oculus), carried with your mods.",
      selected: !legacy,
      selectable: !legacy,
      via_pack: false,
      action: legacy ? { type: "none" } : { type: "copy", path: "shaderpacks/Complementary.zip" },
    },
    {
      id: "world:Survival",
      group: "worlds",
      title: "Survival",
      status: "unavailable",
      detail: "Made in 26.4. Opening it in an older version can break it.",
      selected: false,
      selectable: false,
      via_pack: false,
      action: { type: "none" },
    },
  );
  return {
    source,
    from_game: "26.4",
    from_loader: "fabric",
    game,
    loader: ld,
    loader_reason:
      loader != null
        ? "Chosen by you."
        : legacy
          ? `Fabric starts at 1.14; Legacy Fabric covers ${game}.`
          : "Same loader as now: Fabric.",
    items,
  };
}

const summary = (game: string, loader: string): EssentialsSummary =>
  loader === "legacy-fabric"
    ? {
        builtin: "Built into Swoop on this version: entity culling, chunk and memory fixes.",
        mods: [],
        shaders: [],
        available: true,
        revision: 1,
      }
    : loader === "forge"
      ? {
          builtin: null,
          mods: ["Embeddium", "FerriteCore", "ModernFix", "Entity Culling", "ImmediatelyFast"],
          shaders: ["Embeddium", "Oculus"],
          available: game <= "1.20.1",
          revision: 1,
        }
      : {
          builtin: null,
          mods: [
            "Sodium",
            "Lithium",
            "FerriteCore",
            "ImmediatelyFast",
            "Entity Culling",
            "ModernFix",
            "More Culling",
            "Dynamic FPS",
          ],
          shaders: ["Sodium", "Iris Shaders"],
          available: true,
          revision: 1,
        };

async function list(): Promise<Instance[]> {
  return (await fake.call("list_instances", {})) as Instance[];
}

async function status(name: string): Promise<EssentialsPlan> {
  const inst = (await list()).find((i) => i.name === name);
  const fo = inst?.pack?.includes("Fabulously");
  if (inst?.loader === "legacy-fabric") {
    return {
      builtin: summary("1.8.9", "legacy-fabric").builtin,
      items: [],
      revision: 1,
      installed_revision: null,
      covered_by: null,
      remove: [],
    };
  }
  const titles = summary(inst?.game_version ?? "1.21.4", inst?.loader ?? "fabric").mods;
  return {
    builtin: null,
    items: titles.map((t, i) => ({
      slug: t.toLowerCase(),
      project_id: t,
      title: t,
      state:
        fo || i < 3
          ? { state: "present" }
          : i === 5
            ? { state: "unavailable", detail: "No Fabric build for Minecraft 26.4" }
            : { state: "add", detail: "1.0.0" },
    })),
    revision: 1,
    installed_revision: fo ? null : 1,
    covered_by: fo ? (inst?.pack ?? null) : null,
    remove: [],
  };
}

export const carryFake = {
  async call(command: string, a: Record<string, unknown>): Promise<unknown> {
    await sleep(command === "carry_plan" ? 700 : 150);
    switch (command) {
      case "carry_plan":
        return plan(String(a.source), String(a.game), (a.loader as string | null) ?? null);
      case "carry_apply": {
        const p = a.plan as CarryPlan;
        const name = String(a.name);
        if ((await list()).some((i) => i.name === name))
          throw new Error(`an instance named ${name} already exists`);
        await fake.call("create_instance", {
          spec: {
            name,
            game_version: p.game,
            loader: p.loader,
            memory_mb: 2048,
            features: [],
            vanilla: false,
          },
        });
        if (a.link)
          links.push({
            instances: [p.source, name],
            sync: { keys: true, video: true, audio: true, swoop: true },
          });
        setTimeout(() => {
          for (const h of done)
            h({
              instance: name,
              outcome: {
                instance: name,
                problems: [],
                dropped_settings: ["toggleAttack", "graphicsPreset"],
              },
              error: null,
            });
        }, 2500);
        return name;
      }
      case "carry_link_info":
        return links.find((l) => l.instances.includes(String(a.name))) ?? null;
      case "carry_link":
        links.push({
          instances: [String(a.a), String(a.b)],
          sync: { keys: true, video: true, audio: true, swoop: true },
        });
        return null;
      case "carry_unlink":
        links = links
          .map((l) => ({ ...l, instances: l.instances.filter((i) => i !== a.name) }))
          .filter((l) => l.instances.length > 1);
        return null;
      case "essentials_summary":
        return summary(String(a.game), String(a.loader));
      case "essentials_status":
        return status(String(a.name));
      case "essentials_update":
        await sleep(900);
        return [];
      default:
        throw new Error(`fake: no ${command}`);
    }
  },
  onDone(handler: (d: CarryDone) => void): Promise<UnlistenFn> {
    done.add(handler);
    return Promise.resolve(() => done.delete(handler));
  },
};
