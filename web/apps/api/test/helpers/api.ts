// Test clients: an HTTP client with a bearer token and its own address, signing in through
// the (stubbed) Mojang handshake, and skin pictures.
import { exports } from "cloudflare:workers";
import { encodePng } from "../../src/png.ts";
import { join } from "./mojang.ts";

export const BASE = "https://api.swoopclient.com";
export const ADMIN_UUID = "00000000000000000000000000ad0001";
const fetchWorker = (input: string, init?: RequestInit) => exports.default.fetch(input, init);

// biome-ignore lint/suspicious/noExplicitAny: test responses are loose JSON
export type Json = any;

export interface Res {
  status: number;
  body: Json;
  headers: Headers;
}

let ipCounter = 0;
/** A fresh client IP in a /24 of its own, so rate limits from one test never reach another. */
export const freshIp = () => {
  const n = ipCounter++;
  return `10.${(n >> 8) & 255}.${n & 255}.1`;
};

export class Api {
  token: string | undefined;
  uuid = "";
  name = "";
  ip = freshIp();
  origin: string | undefined;

  async req(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Res> {
    const h = new Headers({ "cf-connecting-ip": this.ip, ...headers });
    if (body !== undefined) h.set("content-type", "application/json");
    if (this.token && !("authorization" in headers)) h.set("authorization", `Bearer ${this.token}`);
    if (this.origin) h.set("origin", this.origin);
    const res = await fetchWorker(`${BASE}${path}`, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get("content-type") ?? "";
    let parsed: Json;
    if (type.includes("application/json")) parsed = await res.json();
    else if (type.startsWith("image/")) parsed = new Uint8Array(await res.arrayBuffer());
    else parsed = await res.text();
    return { status: res.status, body: parsed, headers: res.headers };
  }

  get = (path: string) => this.req("GET", path);
  post = (path: string, body: unknown = {}) => this.req("POST", path, body);
  del = (path: string) => this.req("DELETE", path);
}

let people = 0;

/** A Minecraft account signed in to Swoop the way the launcher does it. */
export async function signIn(opts: { uuid?: string; name?: string } = {}): Promise<Api> {
  const n = ++people;
  const api = new Api();
  const uuid = opts.uuid ?? n.toString(16).padStart(32, "0");
  const name = opts.name ?? `Player${n}`;
  const ch = await api.post("/v1/auth/challenge");
  if (ch.status !== 200) throw new Error(`challenge: ${ch.status}`);
  join(ch.body.serverId, { uuid, name });
  const v = await api.post("/v1/auth/verify", { username: name, serverId: ch.body.serverId });
  if (v.status !== 200) throw new Error(`verify: ${v.status} ${JSON.stringify(v.body)}`);
  api.token = v.body.token;
  api.uuid = uuid;
  api.name = name;
  return api;
}

let seed = 1;
/** A different random 64×64 (or `height`) skin each call. */
export async function skinPng(height = 64): Promise<Uint8Array> {
  const rgba = new Uint8Array(64 * height * 4);
  let s = seed++ * 2654435761;
  for (let i = 0; i < rgba.length; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    rgba[i] = i % 4 === 3 ? 255 : s >>> 24;
  }
  return encodePng({ width: 64, height, rgba });
}

export function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export async function upload(
  api: Api,
  opts: { name?: string; tags?: string[]; model?: string; png?: Uint8Array } = {},
): Promise<Res> {
  const png = opts.png ?? (await skinPng());
  return api.post("/v1/skins", {
    name: opts.name ?? "My skin",
    model: opts.model ?? "classic",
    tags: opts.tags ?? [],
    png: b64(png),
  });
}
