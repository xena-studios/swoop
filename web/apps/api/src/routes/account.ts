// Deleting an account (docs/swoop-api.md, "Deleting an account"): the player's own request, or
// an admin's on behalf of someone who wrote to support.

import { type Context, Hono } from "hono";
import { me, requireAuth } from "../auth.ts";
import type { AppEnv } from "../env.ts";
import { friendsOf, presenceOf } from "../presence/object.ts";
import { auditStatement } from "../util.ts";
import { forgetPlayer } from "./cosmetics.ts";
import { forgetTexture } from "./skins.ts";

export const accountRoutes = new Hono<AppEnv>();

accountRoutes.delete("/me", requireAuth, async (c) => {
  const p = me(c);
  await deleteAccount(c, p.uuid, p.uuid);
  return c.json({ ok: true });
});

/** Deletes everything kept about a player: likes, reports, friends, messages (both copies),
 *  shared skins and their pictures, cosmetics, settings, sessions and the profile. What stays:
 *  a ban, other players' blocks against them, and the audit log until its rows are 90 days old.
 *  The profile and its sessions go last, so if a step fails the player is still signed in and
 *  can ask again. */
export async function deleteAccount(c: Context<AppEnv>, uuid: string, by: string): Promise<void> {
  const db = c.env.DB;
  const friends = await friendsOf(db, uuid);
  // Friendships first: from here nobody can send them anything new.
  await db.batch([
    db
      .prepare(
        `INSERT INTO kept_blocks (blocked, blocker, since)
         SELECT ?1, CASE WHEN a_uuid = ?1 THEN b_uuid ELSE a_uuid END, since FROM friendships
         WHERE (a_uuid = ?1 OR b_uuid = ?1) AND state = 'blocked' AND actor <> ?1
         ON CONFLICT DO NOTHING`,
      )
      .bind(uuid),
    db.prepare("DELETE FROM friendships WHERE a_uuid = ?1 OR b_uuid = ?1").bind(uuid),
    db
      .prepare(
        "UPDATE skins SET likes = likes - 1 WHERE id IN (SELECT skin_id FROM likes WHERE uuid = ?)",
      )
      .bind(uuid),
    db.prepare("DELETE FROM likes WHERE uuid = ?").bind(uuid),
    // A skin their report helped hide stays hidden until a moderator looks.
    db
      .prepare(
        "UPDATE skins SET reports = reports - 1 WHERE id IN (SELECT skin_id FROM reports WHERE uuid = ?)",
      )
      .bind(uuid),
    db.prepare("DELETE FROM reports WHERE uuid = ?").bind(uuid),
  ]);

  // The other side's copy of each conversation, then everything in their own object.
  const own = presenceOf(c.env, uuid);
  const peers = new Set([...friends, ...(await own.peers())]);
  await Promise.all([...peers].map((f) => presenceOf(c.env, f).forget(f, uuid, true)));
  await own.erase();

  const skins = await db
    .prepare("SELECT hash FROM skins WHERE owner_uuid = ?")
    .bind(uuid)
    .all<{ hash: string }>();
  const hashes = skins.results.map((r) => r.hash);
  if (hashes.length) await c.env.SKINS.delete(hashes.map((h) => `skins/${h}.png`));

  await db.batch([
    db.prepare("DELETE FROM cosmetic_ownership WHERE uuid = ?").bind(uuid),
    db.prepare("DELETE FROM purchases WHERE uuid = ?").bind(uuid),
    db.prepare("DELETE FROM coin_purchases WHERE uuid = ?").bind(uuid),
    db.prepare("DELETE FROM coin_ledger WHERE uuid = ?").bind(uuid),
    // Takes the skins, what they wear, their settings and their sessions with it.
    db.prepare("DELETE FROM players WHERE uuid = ?").bind(uuid),
    auditStatement(c, {
      action: by === uuid ? "account.delete" : "admin.delete_account",
      uuid: by,
      target: uuid,
    }),
  ]);
  await forgetPlayer(c, uuid);
  c.executionCtx.waitUntil(Promise.all(hashes.map((h) => forgetTexture(c, h))));
}
