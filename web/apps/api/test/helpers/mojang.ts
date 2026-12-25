// A stand-in for Mojang and PlayerDB: the Worker's outgoing fetches are answered here (the
// Worker runs in the tests' isolate), and `prove` makes what the launcher sends to sign in, with
// a key pair of ours added to the ones the API trusts.
import { vi } from "vitest";
import { MOJANG_KEYS, proofMessage } from "../../src/mojang.ts";
import { answerCurseforge } from "./curseforge.ts";
import { answerPaynow } from "./paynow.ts";

export interface Profile {
  uuid: string;
  name: string;
}

/** Every URL the Worker fetched. */
export const outbound: string[] = [];
/** Minecraft names → their profile, for the name lookup friend requests use. */
export const profiles = new Map<string, Profile>();
/** When set, player lookups answer with this status. */
export const mojangDown: { status: number | null } = { status: null };

const rsa = (hash: string, modulusLength: number) =>
  crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash,
      modulusLength,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"],
  ) as Promise<CryptoKeyPair>;
const spki = async (key: CryptoKey) =>
  new Uint8Array((await crypto.subtle.exportKey("spki", key)) as ArrayBuffer);
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** Mojang's key and one player's, made once: making RSA keys is slow. */
let keys: Promise<{ mojang: CryptoKeyPair; player: CryptoKeyPair }> | undefined;
function pairs() {
  keys ??= (async () => {
    const mojang = await rsa("SHA-1", 2048);
    MOJANG_KEYS.push(base64(await spki(mojang.publicKey)));
    return { mojang, player: await rsa("SHA-256", 2048) };
  })();
  return keys;
}

/** The body the launcher posts to /v1/auth/verify for `profile`. */
export async function prove(
  challenge: string,
  profile: Profile,
  opts: { expiresAt?: string; signed?: Uint8Array } = {},
): Promise<Record<string, string>> {
  profiles.set(profile.name.toLowerCase(), profile);
  const { mojang, player } = await pairs();
  const publicKey = await spki(player.publicKey);
  // Mojang sends more digits than it signs.
  const expiresAt =
    opts.expiresAt ?? new Date(Date.now() + 3_600_000).toISOString().replace("Z", "417Z");
  const payload = new Uint8Array(24 + publicKey.length);
  const view = new DataView(payload.buffer);
  view.setBigUint64(0, BigInt(`0x${profile.uuid.slice(0, 16)}`));
  view.setBigUint64(8, BigInt(`0x${profile.uuid.slice(16)}`));
  view.setBigUint64(16, BigInt(Date.parse(expiresAt.replace(/(\.\d{3})\d+Z$/, "$1Z"))));
  payload.set(publicKey, 24);
  const sign = async (key: CryptoKey, data: Uint8Array) =>
    base64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, data)));
  return {
    challenge,
    uuid: profile.uuid,
    publicKey: base64(publicKey),
    publicKeySignature: await sign(mojang.privateKey, payload),
    expiresAt,
    signature: await sign(player.privateKey, opts.signed ?? proofMessage(challenge, profile.uuid)),
  };
}

export function installMojang(): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input : input.url,
    );
    outbound.push(url.toString());
    if (url.origin === "https://playerdb.co") {
      if (mojangDown.status !== null) return new Response("down", { status: mojangDown.status });
      const who = decodeURIComponent(url.pathname.slice("/api/player/minecraft/".length));
      const p =
        profiles.get(who.toLowerCase()) ??
        [...profiles.values()].reverse().find((q) => q.uuid === who);
      if (!p) return Response.json({ code: "minecraft.invalid_username" }, { status: 400 });
      const player = { raw_id: p.uuid, username: p.name };
      return Response.json({ code: "player.found", success: true, data: { player } });
    }
    if (url.origin === "https://api.curseforge.com") return answerCurseforge(url, init);
    if (url.origin === "https://api.paynow.gg") return answerPaynow(url, init);
    throw new Error(`unexpected fetch in tests: ${url}`);
  });
}
