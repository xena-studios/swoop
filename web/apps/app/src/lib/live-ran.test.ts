import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";

type Handler = (p: Record<string, unknown>) => void;
const handlers: Record<string, Handler> = {};
let stopFails: string | null = null;
vi.mock("./swoop", () => ({
  call: async (command: string) => {
    if (command === "stop" && stopFails) throw new Error(stopFails);
    return command === "running" ? [] : {};
  },
  on: async (event: string, handler: Handler) => {
    handlers[event] = handler;
    return () => {};
  },
}));

const { liveOf, startLive, stopInstance, withInstall } = await import("./live");

it("tells a start that failed from a game that stopped", () => {
  startLive(new QueryClient());
  const state = (instance: string, state: string, code: number | null, error: string | null) =>
    handlers["game-state"]?.({ instance, state, code, error });

  state("A", "installing", null, null);
  state("A", "stopped", null, "no internet");
  expect(liveOf("A")).toMatchObject({ error: "no internet", ran: false });

  state("A", "installing", null, null);
  expect(liveOf("A").error).toBeNull();
  state("A", "running", null, null);
  state("A", "stopped", 1, null);
  expect(liveOf("A")).toMatchObject({ error: "The game exited with code 1.", ran: true });

  // Cancelled: nothing went wrong.
  state("B", "installing", null, null);
  state("B", "stopped", null, null);
  expect(liveOf("B")).toMatchObject({ state: "stopped", error: null, ran: false });
});

const say = (instance: string, state: string, error: string | null = null) =>
  handlers["game-state"]?.({ instance, state, code: null, error });

it("remembers that the player cancelled an install, until the next one", async () => {
  say("B", "installing");
  await stopInstance("B");
  say("B", "stopped");
  expect(liveOf("B")).toMatchObject({ cancelled: true, error: null });
  say("B", "installing");
  expect(liveOf("B").cancelled).toBe(false);
  // Stopping a game isn't cancelling.
  say("B", "running");
  await stopInstance("B");
  say("B", "stopped");
  expect(liveOf("B").cancelled).toBe(false);
});

it("doesn't call a stop that failed a cancel", async () => {
  say("C", "installing");
  stopFails = "C isn't running";
  await expect(stopInstance("C")).resolves.toBeUndefined();
  expect(liveOf("C").cancelled).toBe(false);
  stopFails = "no answer";
  await expect(stopInstance("C")).rejects.toThrow("no answer");
  expect(liveOf("C").cancelled).toBe(false);
  stopFails = null;
});

it("follows a new instance's install to its end", async () => {
  const { made, over } = await withInstall("D", async () => "made");
  expect(made).toBe("made");
  say("D", "installing");
  say("D", "stopped", "no space left");
  expect((await over).error).toBe("no space left");
});
