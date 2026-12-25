import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "../src/cleanup.ts";
import { MOJANG_KEYS, proofMessage } from "../src/mojang.ts";
import { hashSecret, now } from "../src/util.ts";
import { Api, signIn } from "./helpers/api.ts";
import { mojangDown, outbound, profiles, prove } from "./helpers/mojang.ts";

afterEach(() => {
  mojangDown.status = null;
});

const notch = { uuid: "0123456789abcdef0123456789abcdef", name: "Notch" };
/** A client with a challenge of its own. */
async function challenged() {
  const api = new Api();
  const ch = await api.post("/v1/auth/challenge");
  return { api, challenge: ch.body.challenge as string };
}

describe("signing in with a Mojang certificate", () => {
  it("issues a session for the account Mojang gave the key to", async () => {
    const { api, challenge } = await challenged();
    expect(challenge).toMatch(/^[0-9a-f]{64}$/);
    const v = await api.post("/v1/auth/verify", await prove(challenge, notch));
    expect(v.status).toBe(200);
    expect(v.body.uuid).toBe(notch.uuid);
    expect(v.body.name).toBe("Notch");
    expect(v.body.token).toMatch(/^swp_[A-Za-z0-9_-]{43}$/);
    // Only the token's hash is stored.
    const stored = await env.DB.prepare("SELECT id FROM sessions WHERE uuid = ?")
      .bind(v.body.uuid)
      .first<{ id: string }>();
    expect(stored?.id).toBe(await hashSecret(v.body.token));
    expect(stored?.id).not.toBe(v.body.token);

    api.token = v.body.token;
    const meRes = await api.get("/v1/auth/me");
    expect(meRes.body).toEqual({ signedIn: true, uuid: v.body.uuid, name: "Notch", admin: false });
  });

  it("has Mojang's own keys, whole", async () => {
    for (const key of MOJANG_KEYS.slice(0, 2)) {
      const spki = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
      const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" };
      const read = await crypto.subtle.importKey("spki", spki, algorithm, false, ["verify"]);
      expect((read.algorithm as { modulusLength?: number }).modulusLength).toBe(4096);
    }
  });

  it("asks only for the player's name, by UUID", async () => {
    const before = outbound.length;
    const steve = await signIn({ name: "Steve" });
    expect(outbound.slice(before)).toEqual([
      `https://playerdb.co/api/player/minecraft/${steve.uuid}`,
    ]);
  });

  it("refuses a certificate for someone else, a changed one and an expired one", async () => {
    const refused = async (change: (b: Record<string, string>) => void, expiresAt?: string) => {
      const { api, challenge } = await challenged();
      const body = await prove(challenge, notch, { expiresAt });
      change(body);
      const v = await api.post("/v1/auth/verify", body);
      expect([v.status, v.body.error]).toEqual([401, "certificate_invalid"]);
    };
    await refused((b) => {
      b.uuid = "f".repeat(32);
    });
    await refused((b) => {
      b.expiresAt = new Date(Date.now() + 9_000_000).toISOString();
    });
    await refused(() => {}, new Date(Date.now() - 1000).toISOString());
    await refused((b) => {
      b.publicKeySignature = b.signature as string;
    });
  });

  it("refuses a signature over anything but this challenge and account", async () => {
    const other = await challenged();
    const { api, challenge } = await challenged();
    for (const signed of [
      proofMessage(other.challenge, notch.uuid),
      proofMessage(challenge, "f".repeat(32)),
      new TextEncoder().encode(challenge),
    ]) {
      const fresh = await challenged();
      const v = await fresh.api.post(
        "/v1/auth/verify",
        await prove(fresh.challenge, notch, { signed }),
      );
      expect(v.body.error).toBe("certificate_invalid");
    }
    expect((await api.post("/v1/auth/verify", await prove(challenge, notch))).status).toBe(200);
  });

  it("takes each challenge once, also after a failed try", async () => {
    const { api, challenge } = await challenged();
    const body = await prove(challenge, notch);
    expect((await api.post("/v1/auth/verify", { ...body, signature: "AAAA" })).status).toBe(401);
    const again = await api.post("/v1/auth/verify", body);
    expect([again.status, again.body.error]).toEqual([400, "challenge_expired"]);
  });

  it("refuses a made-up challenge and malformed fields", async () => {
    const api = new Api();
    const body = await prove("f".repeat(64), notch);
    expect((await api.post("/v1/auth/verify", body)).body.error).toBe("challenge_expired");
    for (const bad of [{ uuid: "x" }, { publicKey: "not base64!" }, { expiresAt: "tomorrow" }]) {
      expect((await api.post("/v1/auth/verify", { ...body, ...bad })).status).toBe(400);
    }
  });

  it("keeps the name it knew when names can't be looked up", async () => {
    const known = { uuid: "c".repeat(32), name: "Known" };
    await signIn(known);
    mojangDown.status = 503;
    const { api, challenge } = await challenged();
    const v = await api.post("/v1/auth/verify", await prove(challenge, known));
    expect([v.status, v.body.name]).toEqual([200, "Known"]);
    const next = await challenged();
    const stranger = { uuid: "d".repeat(32), name: "Stranger" };
    const s = await next.api.post("/v1/auth/verify", await prove(next.challenge, stranger));
    expect([s.status, s.body.error]).toEqual([502, "lookup_unavailable"]);
    profiles.delete("stranger");
  });

  it("rate-limits sign-in per address", async () => {
    const api = new Api();
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await api.post("/v1/auth/challenge")).status;
    expect(last).toBe(429);
  });
});

describe("sessions", () => {
  it("treats a missing token as a guest and a bad one as signed out", async () => {
    const guest = new Api();
    expect((await guest.get("/v1/auth/me")).body).toEqual({ signedIn: false });
    const bad = await guest.req("GET", "/v1/auth/me", undefined, {
      authorization: "Bearer amb_nope",
    });
    expect(bad.status).toBe(401);
    const unknown = await guest.req("GET", "/v1/auth/me", undefined, {
      authorization: `Bearer amb_${"A".repeat(43)}`,
    });
    expect(unknown.status).toBe(401);
  });

  it("still takes a token with the old prefix until it expires", async () => {
    const api = await signIn();
    const old = `amb_${"B".repeat(43)}`;
    const add = (expires: number) =>
      env.DB.prepare(
        "INSERT OR REPLACE INTO sessions (id, uuid, created_at, expires_at, last_seen) VALUES (?, ?, 1, ?, ?)",
      )
        .bind(hashedOld, api.uuid, expires, now())
        .run();
    const hashedOld = await hashSecret(old);
    const guest = new Api();
    guest.token = old;
    await add(now() + 100);
    expect((await guest.get("/v1/auth/me")).body.uuid).toBe(api.uuid);
    await add(now() - 1);
    expect((await guest.get("/v1/auth/me")).status).toBe(401);
  });

  it("signs out one session, or all of them", async () => {
    const a = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    const b = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    expect((await a.post("/v1/auth/signout")).status).toBe(200);
    expect((await a.get("/v1/auth/me")).status).toBe(401);
    expect((await b.get("/v1/auth/me")).body.signedIn).toBe(true);
    const c = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    expect((await c.post("/v1/auth/signout-all")).status).toBe(200);
    expect((await b.get("/v1/auth/me")).status).toBe(401);
    expect((await c.get("/v1/auth/me")).status).toBe(401);
  });

  it("expires sessions and challenges, and the cleanup drops them", async () => {
    const api = await signIn();
    await env.DB.prepare("UPDATE sessions SET expires_at = 1 WHERE uuid = ?").bind(api.uuid).run();
    expect((await api.get("/v1/auth/me")).status).toBe(401);
    await new Api().post("/v1/auth/challenge");
    await env.DB.prepare("UPDATE challenges SET expires_at = 1").run();
    await cleanup(env);
    const left = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM sessions WHERE expires_at = 1) + (SELECT COUNT(*) FROM challenges) AS n",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
