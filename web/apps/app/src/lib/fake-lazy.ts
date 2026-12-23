// The fake backends answer for the desktop app when the UI runs in a plain browser (the
// preview, the e2e checks). They're big and the desktop app never uses them, so they load on
// first use instead of shipping in the main bundle, like Raptr's fake engine (lib/raptr.ts).
// Each export here stands in for one of them with the same calls; subscribing resolves to
// the unsubscribe function, as Tauri's listen does.
import type { UnlistenFn } from "@tauri-apps/api/event";
import type { carryFake as CarryFake } from "./carry-fake";
import type { contentFake as ContentFake } from "./content-fake";
import type { discoverFake as DiscoverFake } from "./discover-fake";
import type { fake as Fake } from "./fake";
import type { friendsFake as FriendsFake } from "./friends-fake";
import type { powerFake as PowerFake } from "./power-fake";

function unlisten(off: () => unknown): UnlistenFn {
  return () => {
    off();
  };
}

export const fake = {
  call: (async (command, args) =>
    (await import("./fake")).fake.call(command, args)) as typeof Fake.call,
  on: async (...a: Parameters<typeof Fake.on>): Promise<UnlistenFn> =>
    unlisten((await import("./fake")).fake.on(...a)),
};

export const powerFake = {
  call: (async (command, args) =>
    (await import("./power-fake")).powerFake.call(command, args)) as typeof PowerFake.call,
  onProgress: async (...a: Parameters<typeof PowerFake.onProgress>): Promise<UnlistenFn> =>
    unlisten(await (await import("./power-fake")).powerFake.onProgress(...a)),
};

export const contentFake = {
  call: (async (command, args) =>
    (await import("./content-fake")).contentFake.call(command, args)) as typeof ContentFake.call,
  onProgress: async (...a: Parameters<typeof ContentFake.onProgress>): Promise<UnlistenFn> =>
    unlisten((await import("./content-fake")).contentFake.onProgress(...a)),
};

export const carryFake = {
  call: (async (command, args) =>
    (await import("./carry-fake")).carryFake.call(command, args)) as typeof CarryFake.call,
  onDone: async (...a: Parameters<typeof CarryFake.onDone>): Promise<UnlistenFn> =>
    unlisten(await (await import("./carry-fake")).carryFake.onDone(...a)),
};

export const discoverFake = {
  call: (async (command, args) =>
    (await import("./discover-fake")).discoverFake.call(command, args)) as typeof DiscoverFake.call,
};

export const friendsFake = {
  call: (async (command, args) =>
    (await import("./friends-fake")).friendsFake.call(command, args)) as typeof FriendsFake.call,
  on: async (...a: Parameters<typeof FriendsFake.on>): Promise<UnlistenFn> =>
    unlisten((await import("./friends-fake")).friendsFake.on(...a)),
  onSelf: async (...a: Parameters<typeof FriendsFake.onSelf>): Promise<UnlistenFn> =>
    unlisten((await import("./friends-fake")).friendsFake.onSelf(...a)),
};
