// Swoop's online services: signing a Microsoft account in to Swoop's API (api.swoopclient.com)
// and the community skin gallery. The commands are in crates/swoop-desktop/src/cloud.rs; the
// API itself is web/apps/api (docs/swoop-api.md). Session tokens never reach the web view:
// commands take the signed-in account's `uuid` and Rust adds the token.
//
// The gallery UI (the skin editor work) builds on `cloud` below. In a plain browser (`pnpm
// app`) there's no Rust, so calls answer from a small stand-in gallery.

import { invoke } from "@tauri-apps/api/core";
import { character } from "./skins-fake.ts";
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
  owner: { uuid: string; name: string };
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
  cloud_sign_out: [{ uuid: string }, null];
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

type Cmd = keyof CloudCommands;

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
      return (await fakeCall(command, args)) as CloudCommands[C][1];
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
  signOut: (uuid: string) => call("cloud_sign_out", { uuid }),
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

// --- The browser stand-in ------------------------------------------------------------------

const FAKE_USER: CloudUser = {
  uuid: "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
  name: "Ada",
  expiresAt: 4e9,
};

/** Stand-in skins, drawn here (original art, not anyone's real skin). */
const FAKE_LOOKS: [string, string, string, string, string, string][] = [
  ["#d9a066", "#3b2414", "#5a3a1a", "#3a3a3a", "#f5a524", "#c97f0e"],
  ["#f6d2b8", "#e07aa0", "#ffffff", "#c45a84", "#f7b7cf", "#e07aa0"],
  ["#8d5a3b", "#111111", "#1d1d2b", "#20202a", "#3a4d7a", "#1b2442"],
  ["#c68642", "#6b4a2b", "#d6b98c", "#8a6b45", "#e8d3a8", "#a07c4a"],
  ["#e0ac69", "#2b2b2b", "#2f7a3e", "#24402a", "#7bc96f", "#2f7a3e"],
  ["#f1c27d", "#b5651d", "#7b1fa2", "#311b92", "#ab47bc", "#6a1b9a"],
];
const fakeTexture = (i: number) => {
  const look = FAKE_LOOKS[i % FAKE_LOOKS.length] as (typeof FAKE_LOOKS)[number];
  return character(...look) || "data:,";
};
const pngBase64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(",") + 1);

const fakeSkins: GallerySkin[] = [
  "Swoop knight",
  "Cherry blossom",
  "Night ranger",
  "Desert scout",
  "Moss walker",
  "Violet mage",
].map((name, i) => ({
  id: `skn_fake${i}`,
  name,
  model: i % 2 ? "slim" : "classic",
  tags: [["pvp", "knight"], ["nature", "pink"], ["dark", "pvp"], ["desert"], ["nature"], ["magic"]][
    i
  ] as string[],
  width: 64,
  height: 64,
  owner: {
    uuid: "a".repeat(32),
    name: ["Builder_Bea", "Ana_C", "Rook", "Dune", "Fern", "Iris_V"][i] as string,
  },
  created: 1797500000 - i * 3600,
  likes: [42, 17, 8, 3, 11, 26][i] as number,
  downloads: [120, 40, 22, 5, 31, 64][i] as number,
  texture: fakeTexture(i),
}));
let fakeSignedIn = false;
/** The stand-in signs in as the account it's given (its UUID), like the real one. */
let fakeUser: CloudUser = FAKE_USER;

async function fakeCall(command: Cmd, args: unknown): Promise<unknown> {
  const a = args as Record<string, unknown>;
  switch (command) {
    case "cloud_sign_in": {
      const account = String(a.account ?? "");
      fakeUser = /^[0-9a-f]{32}$/.test(account) ? { ...FAKE_USER, uuid: account } : FAKE_USER;
      fakeSignedIn = true;
      return fakeUser;
    }
    case "cloud_sessions":
      return fakeSignedIn ? [fakeUser] : [];
    case "cloud_sign_out":
      fakeSignedIn = false;
      return null;
    case "cloud_skins": {
      const q = (a.query ?? {}) as SkinQuery;
      let list = fakeSkins.filter(
        (s) =>
          (!q.tag || s.tags.includes(q.tag)) &&
          (!q.q || s.name.toLowerCase().includes(q.q.toLowerCase())),
      );
      if (q.sort === "popular" || q.sort === "trending") {
        list = [...list].sort((x, y) => y.likes - x.likes);
      }
      return { skins: list, next: null } satisfies SkinPage;
    }
    case "cloud_skin": {
      const s = fakeSkins.find((x) => x.id === a.id);
      if (!s) throw { code: "not_found", message: "That skin isn't there any more." };
      return s;
    }
    case "cloud_my_skins":
      return fakeSkins.filter((s) => s.owner.uuid === fakeUser.uuid);
    case "cloud_like_skin": {
      const s = fakeSkins.find((x) => x.id === a.id);
      if (!s) throw { code: "not_found", message: "That skin isn't there any more." };
      const liked = Boolean(a.liked);
      if (s.liked !== liked) s.likes += liked ? 1 : -1;
      s.liked = liked;
      return { liked, likes: s.likes } satisfies LikeState;
    }
    case "cloud_upload_skin": {
      if (!fakeSignedIn) throw { code: "signed_out", message: "Sign in to Swoop first." };
      const skin: GallerySkin = {
        ...(fakeSkins[0] as GallerySkin),
        id: `skn_new${Date.now()}`,
        name: String(a.name),
        model: a.model === "slim" ? "slim" : "classic",
        tags: (a.tags as string[]) ?? [],
        owner: { uuid: fakeUser.uuid, name: fakeUser.name },
        created: Math.floor(Date.now() / 1000),
        likes: 0,
        downloads: 0,
        texture: `data:image/png;base64,${String(a.png)}`,
      };
      fakeSkins.unshift(skin);
      return skin;
    }
    case "cloud_report_skin":
    case "cloud_delete_skin":
      return null;
    case "cloud_download_skin": {
      const s = fakeSkins.find((x) => x.id === a.id);
      if (!s) throw { code: "not_found", message: "That skin isn't there any more." };
      s.downloads += 1;
      return pngBase64(s.texture);
    }
  }
}
