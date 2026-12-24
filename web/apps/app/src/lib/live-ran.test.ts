import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";

type Handler = (p: Record<string, unknown>) => void;
const handlers: Record<string, Handler> = {};
vi.mock("./swoop", () => ({
  call: async (command: string) => (command === "running" ? [] : {}),
  on: async (event: string, handler: Handler) => {
    handlers[event] = handler;
    return () => {};
  },
}));

const { liveOf, startLive } = await import("./live");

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
