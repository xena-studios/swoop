// A launcher's presence socket in tests: connects through the Worker like the launcher does,
// and collects what the player's object sends.
import { exports } from "cloudflare:workers";
import { type Api, BASE, type Json } from "./api.ts";

export interface Live {
  ws: WebSocket;
  frames: Json[];
  closed: { code: number } | null;
  /** The next frame of `type` (one already received and not yet taken counts). */
  next(type: string, timeout?: number): Promise<Json>;
  send(frame: unknown): void;
}

export async function connect(api: Api): Promise<Live> {
  const res = await exports.default.fetch(`${BASE}/v1/presence/connect`, {
    headers: {
      upgrade: "websocket",
      authorization: `Bearer ${api.token}`,
      "cf-connecting-ip": api.ip,
    },
  });
  if (res.status !== 101 || !res.webSocket) {
    throw new Error(`connect: ${res.status} ${await res.text()}`);
  }
  const ws = res.webSocket;
  ws.accept();
  const frames: Json[] = [];
  const taken = new Set<number>();
  const waiters: (() => void)[] = [];
  const live: Live = {
    ws,
    frames,
    closed: null,
    send: (frame) => ws.send(typeof frame === "string" ? frame : JSON.stringify(frame)),
    next: (type, timeout = 2000) =>
      new Promise((resolve, reject) => {
        const look = () => {
          const i = frames.findIndex((f, n) => !taken.has(n) && f.type === type);
          if (i < 0) return false;
          taken.add(i);
          resolve(frames[i]);
          return true;
        };
        if (look()) return;
        const waiter = () => {
          if (!look()) return;
          clearTimeout(timer);
          waiters.splice(waiters.indexOf(waiter), 1);
        };
        const timer = setTimeout(() => {
          waiters.splice(waiters.indexOf(waiter), 1);
          reject(new Error(`no "${type}" frame`));
        }, timeout);
        waiters.push(waiter);
      }),
  };
  ws.addEventListener("message", (e) => {
    const text = typeof e.data === "string" ? e.data : "";
    frames.push(text === "pong" ? { type: "pong" } : JSON.parse(text));
    for (const w of [...waiters]) w();
  });
  ws.addEventListener("close", (e) => {
    live.closed = { code: e.code };
    for (const w of [...waiters]) w();
  });
  return live;
}

/** Waits until `check` holds (the objects work asynchronously from the caller's view). */
export async function until(check: () => boolean | Promise<boolean>, timeout = 2000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("timed out waiting");
}

/** Two signed-in players who are friends. */
export async function befriend(a: Api, b: Api): Promise<void> {
  const ask = await a.post("/v1/friends/requests", { name: b.name });
  if (ask.status !== 201) throw new Error(`request: ${ask.status} ${JSON.stringify(ask.body)}`);
  const ok = await b.post(`/v1/friends/${a.uuid}/accept`);
  if (ok.status !== 200) throw new Error(`accept: ${ok.status} ${JSON.stringify(ok.body)}`);
}
