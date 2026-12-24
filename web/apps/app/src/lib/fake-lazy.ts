// The fake backends answer for the desktop app when the UI runs in a plain browser (the
// preview, the e2e checks, the site's demo). They load on first use, and release builds leave
// them out: `VITE_FAKES` is set in vite.config.ts, and without it none of these imports are
// built. Each export here stands in for one of them with the same calls; subscribing resolves
// to the unsubscribe function, as Tauri's listen does.
import type { UnlistenFn } from "@tauri-apps/api/event";
import type { carryFake as CarryFake } from "./carry-fake";
import type { cloudFake as CloudFake } from "./cloud-fake";
import type { componentsFake as ComponentsFake } from "./components-fake";
import type { contentFake as ContentFake } from "./content-fake";
import type { discoverFake as DiscoverFake } from "./discover-fake";
import type { fake as Fake } from "./fake";
import type { friendsFake as FriendsFake } from "./friends-fake";
import type { packFake as PackFake } from "./pack-fake";
import type { powerFake as PowerFake } from "./power-fake";
import type { skinsFake as SkinsFake } from "./skins-fake";

function unlisten(off: () => unknown): UnlistenFn {
  return () => {
    off();
  };
}

const notBuilt = (): never => {
  throw new Error("This build of Swoop only runs in the desktop app");
};
const load = {
  carry: async () => (import.meta.env.VITE_FAKES ? await import("./carry-fake") : notBuilt()),
  cloud: async () => (import.meta.env.VITE_FAKES ? await import("./cloud-fake") : notBuilt()),
  components: async () =>
    import.meta.env.VITE_FAKES ? await import("./components-fake") : notBuilt(),
  content: async () => (import.meta.env.VITE_FAKES ? await import("./content-fake") : notBuilt()),
  discover: async () => (import.meta.env.VITE_FAKES ? await import("./discover-fake") : notBuilt()),
  fake: async () => (import.meta.env.VITE_FAKES ? await import("./fake") : notBuilt()),
  friends: async () => (import.meta.env.VITE_FAKES ? await import("./friends-fake") : notBuilt()),
  pack: async () => (import.meta.env.VITE_FAKES ? await import("./pack-fake") : notBuilt()),
  power: async () => (import.meta.env.VITE_FAKES ? await import("./power-fake") : notBuilt()),
  skins: async () => (import.meta.env.VITE_FAKES ? await import("./skins-fake") : notBuilt()),
};

export const fake = {
  call: (async (command, args) => (await load.fake()).fake.call(command, args)) as typeof Fake.call,
  on: async (...a: Parameters<typeof Fake.on>): Promise<UnlistenFn> =>
    unlisten((await load.fake()).fake.on(...a)),
};

export const powerFake = {
  call: (async (command, args) =>
    (await load.power()).powerFake.call(command, args)) as typeof PowerFake.call,
  onProgress: async (...a: Parameters<typeof PowerFake.onProgress>): Promise<UnlistenFn> =>
    unlisten(await (await load.power()).powerFake.onProgress(...a)),
};

export const contentFake = {
  call: (async (command, args) =>
    (await load.content()).contentFake.call(command, args)) as typeof ContentFake.call,
  onProgress: async (...a: Parameters<typeof ContentFake.onProgress>): Promise<UnlistenFn> =>
    unlisten((await load.content()).contentFake.onProgress(...a)),
};

export const carryFake = {
  call: (async (command, args) =>
    (await load.carry()).carryFake.call(command, args)) as typeof CarryFake.call,
  onDone: async (...a: Parameters<typeof CarryFake.onDone>): Promise<UnlistenFn> =>
    unlisten(await (await load.carry()).carryFake.onDone(...a)),
};

export const discoverFake = {
  call: (async (command, args) =>
    (await load.discover()).discoverFake.call(command, args)) as typeof DiscoverFake.call,
};

export const friendsFake = {
  call: (async (command, args) =>
    (await load.friends()).friendsFake.call(command, args)) as typeof FriendsFake.call,
  on: async (...a: Parameters<typeof FriendsFake.on>): Promise<UnlistenFn> =>
    unlisten((await load.friends()).friendsFake.on(...a)),
  onSelf: async (...a: Parameters<typeof FriendsFake.onSelf>): Promise<UnlistenFn> =>
    unlisten((await load.friends()).friendsFake.onSelf(...a)),
};

export const cloudFake = (async (command, args) =>
  (await load.cloud()).cloudFake(command, args)) as typeof CloudFake;

export const componentsFake = (async (command, args) =>
  (await load.components()).componentsFake(command, args)) as typeof ComponentsFake;

export const skinsFake = (async (command, args) =>
  (await load.skins()).skinsFake(command, args)) as typeof SkinsFake;

export const packFake = {
  status: async (...a: Parameters<typeof PackFake.status>) =>
    (await load.pack()).packFake.status(...a),
  update: async (...a: Parameters<typeof PackFake.update>) =>
    (await load.pack()).packFake.update(...a),
  coreDefault: async () => (await load.pack()).packFake.coreDefault(),
  setCoreDefault: async (...a: Parameters<typeof PackFake.setCoreDefault>) =>
    (await load.pack()).packFake.setCoreDefault(...a),
  availability: async (...a: Parameters<typeof PackFake.availability>) =>
    (await load.pack()).packFake.availability(...a),
};
