// The browser stand-in for Swoop's online services (lib/cloud.ts): one account and a small
// sample gallery, in memory.
import type { CloudUser, Cmd, GallerySkin, LikeState, SkinPage, SkinQuery } from "../cloud.ts";
import { storeSignIn } from "./cosmetics.ts";
import { forgetAccount } from "./friends.ts";
import { character } from "./skins.ts";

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
  // Every other one is Swoop's own, which has no owner.
  owner:
    i % 2 ? null : { uuid: "a".repeat(32), name: ["Builder_Bea", "Rook", "Fern"][i / 2] ?? "" },
  created: 1797500000 - i * 3600,
  likes: [42, 17, 8, 3, 11, 26][i] as number,
  downloads: [120, 40, 22, 5, 31, 64][i] as number,
  texture: fakeTexture(i),
}));
let fakeSignedIn = false;
/** The stand-in signs in as the account it's given (its UUID), like the real one. */
let fakeUser: CloudUser = FAKE_USER;

export async function cloudFake(command: Cmd, args: unknown): Promise<unknown> {
  const a = args as Record<string, unknown>;
  switch (command) {
    case "cloud_sign_in": {
      const account = String(a.account ?? "");
      fakeUser = /^[0-9a-f]{32}$/.test(account) ? { ...FAKE_USER, uuid: account } : FAKE_USER;
      fakeSignedIn = true;
      storeSignIn();
      return fakeUser;
    }
    case "cloud_sessions":
      return fakeSignedIn ? [fakeUser] : [];
    case "cloud_renew":
      return false;
    case "cloud_delete_account":
      forgetAccount();
      fakeSignedIn = false;
      return null;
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
      return fakeSkins.filter((s) => s.owner?.uuid === fakeUser.uuid);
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
