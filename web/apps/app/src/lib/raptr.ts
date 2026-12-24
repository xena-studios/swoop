// Hosting, powered by Raptr: the Host screen's connection to Raptr's engine. The desktop
// app carries JSON-RPC lines to and from `raptr proxy` (crates/swoop-desktop/src/host.rs);
// `@raptr/protocol`'s LineTransport and RaptrClient speak the protocol over them. In a
// plain browser (`pnpm app`, or `?fake`) the protocol's own FakeEngine answers instead.
//
// Nothing connects until the Host screen asks: players who never host never start Raptr.
import { type Event, LineTransport, RaptrClient, type SubscribeParams } from "@raptr/protocol";
import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState, useSyncExternalStore } from "react";
import { inDesktop } from "./swoop";

export interface HostHello {
  version: string;
  /** "swoop" when Swoop started the engine for itself; null for the Raptr app or the
   *  person's own `raptr serve`. */
  guest: string | null;
  /** The Raptr app answers: "Open in Raptr" brings its window forward. */
  window: boolean;
  data_dir: string;
  /** Swoop started the engine just now. */
  started: boolean;
}

export type HostState =
  | { kind: "idle" }
  | { kind: "connecting" }
  | { kind: "ready"; hello: HostHello }
  /** The player stopped hosting: Swoop's engine exited and nothing reconnects until they
   *  host again. */
  | { kind: "stopped" }
  | { kind: "error"; message: string };

type Listener = () => void;

class HostConnection {
  state: HostState = { kind: "idle" };
  readonly client: RaptrClient;
  private connected = false;
  private readonly transport: LineTransport | null;
  private readonly listeners = new Set<Listener>();
  private connecting: Promise<void> | null = null;
  private retry = 0;
  /** `stopHosting` asked the engine to exit: the drop that follows isn't a failure. */
  private stopping = false;
  /** The connection dropped: the next connect gives the Raptr app time to take over
   *  before Swoop starts its own engine again (host.rs, `after_drop`). */
  private dropped = false;

  constructor() {
    if (inDesktop) {
      this.transport = new LineTransport(
        (line) => {
          if (!this.connected) throw new Error("not connected to Raptr");
          invoke("raptr_send", { line }).catch((e: unknown) => this.lost(String(e)));
        },
        () => this.connected,
      );
      this.client = new RaptrClient(this.transport);
      void listen("raptr-closed", () => this.lost("the connection to Raptr closed"));
    } else {
      this.transport = null;
      this.client = new RaptrClient(lazyFake());
    }
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(state: HostState) {
    this.state = state;
    for (const l of this.listeners) l();
  }

  /** Ask Swoop's guest engine to exit (it hands over to nobody: its servers are already
   *  stopped). The connection then closes and the state becomes "stopped". */
  async exitEngine(): Promise<void> {
    if (!inDesktop) {
      this.set({ kind: "stopped" });
      return;
    }
    this.stopping = true;
    try {
      await this.client.call("handoff");
    } catch (e) {
      // The engine may close the connection before its reply arrives; that's the goal.
      if (this.connected) {
        this.stopping = false;
        throw e;
      }
    }
  }

  /** Connect if not connected (starting Raptr when nothing runs). */
  ensure(): Promise<void> {
    if (this.state.kind === "ready") return Promise.resolve();
    if (!this.connecting) {
      this.connecting = this.connect().finally(() => {
        this.connecting = null;
      });
    }
    return this.connecting;
  }

  private async connect() {
    this.set({ kind: "connecting" });
    if (!inDesktop || !this.transport) {
      this.set({
        kind: "ready",
        hello: { version: "fake", guest: "swoop", window: false, data_dir: "", started: false },
      });
      return;
    }
    try {
      const transport = this.transport;
      const lines = new Channel<string>();
      lines.onmessage = (line) => transport.receive(line);
      const hello = await invoke<HostHello>("raptr_connect", {
        lines,
        afterDrop: this.dropped,
      });
      this.connected = true;
      this.dropped = false;
      this.retry = 0;
      this.set({ kind: "ready", hello });
      // Ask the new engine for the events the screens want again.
      transport.reconnected();
    } catch (e) {
      this.set({ kind: "error", message: String(e) });
      throw e;
    }
  }

  /** The connection dropped (the Raptr app took over from Swoop's engine, or Raptr
   *  stopped): fail what's waiting, then connect again, to whoever owns the servers now. */
  private lost(reason: string) {
    if (!this.connected) return;
    this.connected = false;
    this.transport?.close(reason);
    if (this.stopping) {
      this.stopping = false;
      this.set({ kind: "stopped" });
      return;
    }
    this.dropped = true;
    const wait = Math.min(500 * 2 ** this.retry++, 8000);
    this.set({ kind: "connecting" });
    setTimeout(() => void this.ensure().catch(() => {}), wait);
  }
}

/** How long servers get to stop (they save their worlds first). */
const STOP_WAIT_MS = 90_000;

/** Stop every server Swoop's engine runs, then the engine itself. Only for the engine
 *  Swoop started (`hello.guest === "swoop"`): the Raptr app's engine, or someone's own
 *  `raptr serve`, is theirs to stop. Servers are stopped first, so Raptr has nothing to
 *  start again when the app next opens. */
export async function stopHosting(): Promise<void> {
  const state = host.state;
  if (state.kind !== "ready" || state.hello.guest !== "swoop")
    throw new Error("Raptr here isn't Swoop's to stop");
  const isOff = (s: string) => ["stopped", "crashed", "install_failed"].includes(s);
  const servers = await raptr.call("list_servers");
  await Promise.all(
    servers.filter((s) => !isOff(s.state)).map((s) => raptr.call("stop", { id: s.id })),
  );
  const deadline = Date.now() + STOP_WAIT_MS;
  for (;;) {
    const now = await raptr.call("list_servers");
    if (now.every((s) => isOff(s.state))) break;
    if (Date.now() > deadline) throw new Error("A server is taking too long to stop");
    await new Promise((r) => setTimeout(r, 1000));
  }
  await host.exitEngine();
}

/** The fake engine, loaded only when needed (it's big: every screen of Raptr's) and left out
 *  of release builds (vite.config.ts). */
function lazyFake() {
  let engine: Promise<import("@raptr/protocol/fake").FakeEngine> | null = null;
  const get = () => {
    if (import.meta.env.VITE_FAKES)
      engine ??= import("@raptr/protocol/fake").then((m) => new m.FakeEngine());
    return engine ?? Promise.reject(new Error("This build of Swoop only runs in the desktop app"));
  };
  return {
    call: async (method: string, params: object) => (await get()).call(method, params),
    subscribe(filter: SubscribeParams, onEvent: (event: Event) => void) {
      let stop: (() => void) | null = null;
      let stopped = false;
      void get().then((e) => {
        if (!stopped) stop = e.subscribe(filter, onEvent);
      });
      return () => {
        stopped = true;
        stop?.();
      };
    },
  };
}

export const host = new HostConnection();
/** Every protocol call, typed: `raptr.call("start", { id })`. */
export const raptr = host.client;

/** The connection's state, connecting on first use. */
export function useHost(): HostState {
  const state = useSyncExternalStore(host.subscribe, () => host.state);
  useEffect(() => {
    void host.ensure().catch(() => {});
  }, []);
  return state;
}

/** Engine events while mounted (and connected again after a reconnect). */
export function useRaptrEvents(
  onEvent: (event: Event) => void,
  filter: Partial<SubscribeParams> = {},
  ready = true,
) {
  const key = JSON.stringify(filter);
  const [handler] = useState(() => ({ current: onEvent }));
  handler.current = onEvent;
  useEffect(() => {
    if (!ready) return;
    const parsed = JSON.parse(key) as Partial<SubscribeParams>;
    return raptr.subscribe((e) => handler.current(e), parsed);
  }, [key, ready, handler]);
}

/** `swoop://join/<address>?pack=modrinth:<version id>`: friends open it in Swoop, which
 *  installs the server's modpack and joins. */
export function inviteLink(address: string, modpackVersion?: string | null): string {
  const base = `swoop://join/${address}`;
  return modpackVersion ? `${base}?pack=modrinth:${modpackVersion}` : base;
}

/** The server version for a client version: the same one, or for 1.8.x (all one network
 *  protocol) the newest 1.8 server (1.8.9 clients join Paper 1.8.8). Other minor versions
 *  usually can't join each other, so there's no guessing beyond that. */
export function serverVersionFor(game: string, offered: string[]): string | null {
  if (offered.includes(game)) return game;
  if (game === "1.8" || game.startsWith("1.8."))
    return offered.find((v) => v === "1.8" || v.startsWith("1.8.")) ?? null;
  return null;
}

/** Put a file in a server's folder through Raptr's chunked upload (checked with SHA-256
 *  before it lands). `onProgress` gets the fraction sent. */
export async function uploadFile(
  id: string,
  path: string,
  bytes: Uint8Array,
  { overwrite = false, onProgress }: { overwrite?: boolean; onProgress?: (f: number) => void } = {},
): Promise<void> {
  await host.ensure();
  const begun = await raptr.call("file_upload_begin", { id, path, size: bytes.length, overwrite });
  const step = Math.max(1, begun.chunk_size);
  for (let offset = 0; offset < bytes.length; offset += step) {
    const data = toBase64(bytes.subarray(offset, offset + step));
    await raptr.call("file_upload_chunk", { upload: begun.upload, offset, data });
    onProgress?.(Math.min(1, (offset + step) / bytes.length));
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  const sha256 = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  await raptr.call("file_upload_end", { upload: begun.upload, sha256 });
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
