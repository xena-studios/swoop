// What's happening to each instance right now (installing, running, its log), fed by the
// desktop app's events. A tiny store read with useSyncExternalStore: these values tick many
// times a second, which doesn't belong in the query cache.
import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { queryClient } from "./queries";
import { call, type GameState, on } from "./swoop";

/** Lines kept per instance; older ones drop off the top. The console draws only the lines
 *  on screen, so this many stay fast. */
export const LOG_LIMIT = 100_000;

export interface Live {
  state: GameState;
  stage: string | null;
  done: number | null;
  total: number | null;
  /** Why the last start failed, or the exit code if the game crashed. */
  error: string | null;
  /** Whether the game came up before it stopped, so `error` is a crash and not a failed start. */
  ran: boolean;
  /** When the game came up, and when it closed, in unix seconds. */
  startedAt: number | null;
  endedAt: number | null;
  /** The player cancelled the install, so it ended without a problem and without a game. */
  cancelled: boolean;
  log: string[];
  /** Lines received since the log last started over, still counting once the oldest drop off. */
  received: number;
}

const idle: Live = {
  state: "stopped",
  stage: null,
  done: null,
  total: null,
  error: null,
  ran: false,
  startedAt: null,
  endedAt: null,
  cancelled: false,
  log: [],
  received: 0,
};
let byInstance: Record<string, Live> = {};
const listeners = new Set<() => void>();

function update(name: string, change: (prev: Live) => Live) {
  byInstance = { ...byInstance, [name]: change(byInstance[name] ?? idle) };
  for (const l of listeners) l();
}

/** Appends lines, keeping the newest LOG_LIMIT. Exported for tests. */
export function appendLog(log: string[], lines: string[]): string[] {
  const next = log.concat(lines);
  return next.length > LOG_LIMIT ? next.slice(next.length - LOG_LIMIT) : next;
}

/** A game session ended: what it may have changed on disk (worlds, screenshots, logs, the
 *  server list) and the instance's play time and last played are read again. Exported for
 *  tests. */
export function refreshAfterGame(client: QueryClient, name: string) {
  for (const key of ["worlds", "datapacks", "screenshots", "logs", "log", "servers"])
    void client.invalidateQueries({ queryKey: [key, name] });
  void client.invalidateQueries({ queryKey: ["instances"] });
  void client.invalidateQueries({ queryKey: ["recent-servers"] });
}

let started = false;
export function startLive(client: QueryClient = queryClient) {
  if (started) return;
  started = true;
  void on("progress", (p) =>
    update(p.instance, (prev) => ({
      ...prev,
      stage: p.stage ?? prev.stage,
      done: p.done ?? (p.stage ? null : prev.done),
      total: p.total ?? (p.stage ? null : prev.total),
    })),
  );
  void on("game-log", (p) =>
    update(p.instance, (prev) => ({
      ...prev,
      log: appendLog(prev.log, p.lines),
      received: prev.received + p.lines.length,
    })),
  );
  void on("game-state", (p) => {
    const before = (byInstance[p.instance] ?? idle).state;
    if (p.state === "stopped" && before !== "stopped") refreshAfterGame(client, p.instance);
    update(p.instance, (prev) => {
      if (p.state === "installing")
        return {
          ...prev,
          state: p.state,
          stage: "Preparing",
          done: null,
          total: null,
          error: null,
          ran: false,
          startedAt: null,
          endedAt: null,
          cancelled: false,
          log: [],
          received: 0,
        };
      if (p.state === "running")
        return {
          ...prev,
          state: p.state,
          stage: null,
          done: null,
          total: null,
          startedAt: Date.now() / 1000,
          endedAt: null,
          cancelled: false,
        };
      const crashed =
        p.code !== null && p.code !== 0 ? `The game exited with code ${p.code}.` : null;
      return {
        ...prev,
        state: p.state,
        stage: null,
        done: null,
        total: null,
        error: p.error ?? crashed,
        // An exit code also means it ran, when the window opened too late to see it start.
        ran: prev.state === "running" || p.code !== null,
        endedAt: prev.startedAt === null ? null : Date.now() / 1000,
      };
    });
  });
  // Games started before the window opened: the launcher can close while a game runs, and
  // opens again when it exits or from the Dock.
  void call("running")
    .then((games) => {
      for (const g of games)
        update(g.name, (prev) => ({
          ...prev,
          state: g.state,
          startedAt: g.started,
        }));
    })
    // Nothing to show: no game is marked running, and its events still arrive.
    .catch(() => {});
  // What they printed meanwhile, from the desktop app's backlog. Lines can arrive here
  // while it's on its way, so the two are joined where they overlap.
  void call("game_log_backlogs")
    .then((backlogs) => {
      for (const [name, lines] of Object.entries(backlogs))
        update(name, (prev) => {
          const log = mergeBacklog(lines, prev.log);
          return { ...prev, log, received: prev.received + log.length - prev.log.length };
        });
    })
    .catch(() => {});
}

/** The backlog, then whatever arrived live that it doesn't already end with. Lines seen
 *  live started arriving before the backlog was read, so the start of `live` may repeat
 *  the end of `backlog`. Exported for tests. */
export function mergeBacklog(backlog: string[], live: string[]): string[] {
  let overlap = Math.min(backlog.length, live.length);
  while (overlap > 0) {
    const tail = backlog.slice(backlog.length - overlap);
    if (tail.every((line, i) => line === live[i])) break;
    overlap--;
  }
  return appendLog(backlog, live.slice(overlap));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** What's known about an instance right now, outside React. */
export function liveOf(name: string): Live {
  return byInstance[name] ?? idle;
}

export function useLive(name: string): Live {
  return useSyncExternalStore(subscribe, () => liveOf(name));
}

/** Stop the game, or cancel what's being installed. For a new instance that also moves what
 *  was made of it to the Trash. */
export async function stopInstance(name: string): Promise<void> {
  // Noted first: the event that it stopped can arrive before the answer.
  const installing = liveOf(name).state === "installing";
  if (installing) update(name, (prev) => ({ ...prev, cancelled: true }));
  try {
    await call("stop", { name });
  } catch (e) {
    if (installing) update(name, (prev) => ({ ...prev, cancelled: false }));
    // It ended by itself just before.
    if (e instanceof Error && e.message.endsWith("isn't running")) return;
    throw e;
  }
}

/** Runs `start`, which begins installing `name` in the background, and gives what it made with
 *  `over`: how that install ended. */
export async function withInstall<T>(
  name: string,
  start: () => Promise<T>,
): Promise<{ made: T; over: Promise<Live> }> {
  let off = () => {};
  const over = new Promise<Live>((resolve) => {
    let seen = false;
    const look = () => {
      const now = liveOf(name);
      if (now.state === "installing") seen = true;
      else if (seen) {
        off();
        resolve(now);
      }
    };
    const stop = subscribe(look);
    off = () => void stop();
  });
  try {
    return { made: await start(), over };
  } catch (e) {
    off();
    throw e;
  }
}

/** The console's "Clear": forget what the game printed so far (the game isn't touched). */
export function clearLog(name: string) {
  update(name, (prev) => ({ ...prev, log: [] }));
}
