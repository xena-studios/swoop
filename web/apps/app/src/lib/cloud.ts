// Swoop's online services: signing a Microsoft account in to Swoop's API (api.swoopclient.com)
// and the community skin gallery. The commands are in crates/swoop-desktop/src/cloud.rs; the
// API itself is web/apps/api (docs/swoop-api.md). Session tokens never reach the web view:
// commands take the signed-in account's `uuid` and Rust adds the token.
//
// The gallery UI (the skin editor work) builds on `cloud` below. In a plain browser (`pnpm
// app`) there's no Rust, so calls answer from a small stand-in gallery.

import type { QueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { cloudFake } from "./fake/lazy.ts";
import { inDesktop } from "./swoop.ts";

/**
 * In a plain browser, reads (browse, a skin, its picture) go to this API when set — e.g. a
 * local `pnpm --filter @swoop/api dev` at http://localhost:8787 — and the rest stays on the
 * stand-in. The desktop app always goes through Rust (`SWOOP_API_URL` there).
 */
const BROWSER_API = (import.meta.env.VITE_SWOOP_API_URL as string | undefined)?.replace(/\/$/, "");

export type SkinModel = "classic" | "slim";
export type SkinSort = "newest" | "popular" | "trending";
export type ReportReason = "inappropriate" | "stolen" | "spam" | "other";
export const REPORT_REASONS: ReportReason[] = ["inappropriate", "stolen", "spam", "other"];

/** Who is signed in to Swoop's API (never the token). */
export interface CloudUser {
  uuid: string;
  name: string;
  /** Unix seconds. */
  expiresAt: number;
}

export interface GallerySkin {
  id: string;
  name: string;
  model: SkinModel;
  tags: string[];
  width: number;
  /** 64, or 32 for an old-style skin. */
  height: number;
  /** Who shared it. Null for Swoop's own skins, shown with no name. */
  owner: { uuid: string; name: string } | null;
  /** Unix seconds. */
  created: number;
  likes: number;
  downloads: number;
  /** The PNG (CORS-enabled, cached for good): usable as a WebGL texture. A hidden skin's
   *  picture needs signing in, so for its owner and admins the app hands it over as a
   *  `data:` URL instead. */
  texture: string;
  /** Signed-in requests: whether you've liked it. */
  liked?: boolean;
  /** Your own skins: hidden while reports are reviewed. */
  hidden?: boolean;
}

export interface SkinQuery {
  sort?: SkinSort;
  tag?: string;
  /** Matches skin names. */
  q?: string;
  /** One player's skins (UUID without dashes). */
  owner?: string;
  cursor?: string;
  /** 1 to 60, default 24. */
  limit?: number;
}

export interface SkinPage {
  skins: GallerySkin[];
  next: string | null;
}

export interface LikeState {
  liked: boolean;
  likes: number;
}

/**
 * A failed call. `code`: the API's (`duplicate`, `rate_limited`, `invalid_skin`,
 * `upload_banned`, `quota`, `not_found`, …), `signed_out` (sign in again), `no_account` (no
 * Microsoft account saved), or `error` (network and the rest).
 */
export interface CloudError {
  code: string;
  message: string;
  /** `duplicate`: the skin already in the gallery. */
  skinId?: string;
  /** `rate_limited`: seconds to wait. */
  retryAfter?: number;
}

export function isCloudError(e: unknown): e is CloudError {
  return typeof e === "object" && e !== null && "code" in e && "message" in e;
}

interface CloudCommands {
  cloud_sign_in: [{ account: string }, CloudUser];
  cloud_sessions: [Record<string, never>, CloudUser[]];
  cloud_renew: [Record<string, never>, boolean];
  cloud_sign_out: [{ uuid: string }, null];
  cloud_delete_account: [{ uuid: string }, null];
  cloud_skins: [{ query: SkinQuery; uuid?: string }, SkinPage];
  cloud_skin: [{ id: string; uuid?: string }, GallerySkin];
  cloud_my_skins: [{ uuid: string }, GallerySkin[]];
  cloud_upload_skin: [
    { uuid: string; name: string; model: SkinModel; tags: string[]; png: string },
    GallerySkin,
  ];
  cloud_like_skin: [{ uuid: string; id: string; liked: boolean }, LikeState];
  cloud_report_skin: [{ uuid: string; id: string; reason: ReportReason }, null];
  cloud_delete_skin: [{ uuid: string; id: string }, null];
  /** The PNG as base64. */
  cloud_download_skin: [{ id: string; uuid?: string }, string];
}

export type Cmd = keyof CloudCommands;

async function call<C extends Cmd>(
  command: C,
  args: CloudCommands[C][0],
): Promise<CloudCommands[C][1]> {
  try {
    if (!inDesktop) {
      if (BROWSER_API && command in httpReads)
        return (await httpReads[command as keyof typeof httpReads](
          args as never,
        )) as CloudCommands[C][1];
      return (await cloudFake(command, args)) as CloudCommands[C][1];
    }
    return await invoke<CloudCommands[C][1]>(command, args);
  } catch (e) {
    // Rust sends a CloudError object (or a plain string from older commands).
    if (isCloudError(e)) throw e;
    throw { code: "error", message: e instanceof Error ? e.message : String(e) } as CloudError;
  }
}

/** Typed calls; each rejects with a `CloudError`. */
export const cloud = {
  signIn: (account: string) => call("cloud_sign_in", { account }),
  sessions: () => call("cloud_sessions", {}),
  /** Starts a new session when the active account's is running out; true when it did. */
  renew: () => call("cloud_renew", {}),
  signOut: (uuid: string) => call("cloud_sign_out", { uuid }),
  /** Deletes the Swoop account for good, and signs out. */
  deleteAccount: (uuid: string) => call("cloud_delete_account", { uuid }),
  skins: (query: SkinQuery, uuid?: string) => call("cloud_skins", { query, uuid }),
  skin: (id: string, uuid?: string) => call("cloud_skin", { id, uuid }),
  mySkins: (uuid: string) => call("cloud_my_skins", { uuid }),
  upload: (uuid: string, skin: { name: string; model: SkinModel; tags: string[]; png: string }) =>
    call("cloud_upload_skin", { uuid, ...skin }),
  like: (uuid: string, id: string, liked: boolean) => call("cloud_like_skin", { uuid, id, liked }),
  report: (uuid: string, id: string, reason: ReportReason) =>
    call("cloud_report_skin", { uuid, id, reason }),
  remove: (uuid: string, id: string) => call("cloud_delete_skin", { uuid, id }),
  download: (id: string, uuid?: string) => call("cloud_download_skin", { id, uuid }),
};

/** Everything that depends on who's signed in to Swoop, read again. */
export function refreshSwoop(client: QueryClient) {
  for (const queryKey of [
    ["cloud", "sessions"],
    ["friends", "me"],
    ["cosmetics", "locker"],
  ])
    void client.invalidateQueries({ queryKey });
}

/** Signs an account in to Swoop and refreshes what shows it. */
export async function signInToSwoop(client: QueryClient, uuid: string): Promise<CloudUser> {
  const user = await cloud.signIn(uuid);
  refreshSwoop(client);
  return user;
}

// --- Browser reads against a real API (no session: reads only) ------------------------------

async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BROWSER_API}${path}`, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (body?.error ?? {}) as { code?: string; message?: string };
    throw { code: e.code ?? "error", message: e.message ?? `HTTP ${res.status}` } as CloudError;
  }
  return body as T;
}

async function base64Of(url: string): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

const httpReads = {
  cloud_skins: ({ query }: { query: SkinQuery }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query))
      if (v !== undefined && v !== "") qs.set(k, String(v));
    return apiGet<SkinPage>(`/v1/skins?${qs}`);
  },
  cloud_skin: ({ id }: { id: string }) =>
    apiGet<GallerySkin>(`/v1/skins/${encodeURIComponent(id)}`),
  cloud_download_skin: async ({ id }: { id: string }) => {
    const { texture } = await apiGet<{ texture: string }>(
      `/v1/skins/${encodeURIComponent(id)}/download`,
      { method: "POST" },
    );
    return base64Of(texture);
  },
};
