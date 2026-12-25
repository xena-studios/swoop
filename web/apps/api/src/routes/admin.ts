// Moderation, for the UUIDs in ADMIN_UUIDS: the review queue (skins hidden by reports),
// restoring or removing them, banning accounts, and deleting one on request; and cosmetics.

import { type Context, Hono } from "hono";
import { me, requireAdmin } from "../auth.ts";
import type { AppEnv } from "../env.ts";
import { ApiError, auditStatement, normUuid, now, readBody } from "../util.ts";
import { deleteAccount } from "./account.ts";
import { cosmeticAdminRoutes } from "./cosmetics.ts";
import { removeSkin, skinOwner, textureUrl } from "./skins.ts";

export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use("*", requireAdmin);
// Cosmetics: adding items, granting and taking them back (cosmetics.ts).
adminRoutes.route("/cosmetics", cosmeticAdminRoutes);

/** Skins hidden by reports, oldest first, with what they were reported for. */
adminRoutes.get("/review", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.hash, s.name, s.owner_uuid, p.name AS owner_name, s.reports, s.created_at
     FROM skins s JOIN players p ON p.uuid = s.owner_uuid
     WHERE s.hidden = 1 ORDER BY s.created_at LIMIT 100`,
  ).all<{
    id: string;
    hash: string;
    name: string;
    owner_uuid: string;
    owner_name: string;
    reports: number;
    created_at: number;
  }>();
  const out = [];
  for (const r of rows.results) {
    const reasons = await c.env.DB.prepare(
      "SELECT reason, COUNT(*) AS n FROM reports WHERE skin_id = ? GROUP BY reason",
    )
      .bind(r.id)
      .all<{ reason: string; n: number }>();
    out.push({
      id: r.id,
      name: r.name,
      owner: skinOwner(r.owner_uuid, r.owner_name),
      reports: r.reports,
      reasons: Object.fromEntries(reasons.results.map((x) => [x.reason, x.n])),
      created: r.created_at,
      texture: textureUrl(c.env, r.hash),
    });
  }
  return c.json({ skins: out });
});

/** Back in the gallery; the reports so far are cleared (new ones count from here). */
adminRoutes.post("/skins/:id/restore", async (c) => {
  const p = me(c);
  const id = c.req.param("id");
  const res = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE skins SET hidden = 0, reports = 0 WHERE id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM reports WHERE skin_id = ?").bind(id),
    auditStatement(c, { action: "admin.restore", uuid: p.uuid, target: id }),
  ]);
  if (!res[0]?.meta.changes) throw new ApiError(404, "not_found", "No such skin.");
  return c.json({ ok: true });
});

adminRoutes.post("/skins/:id/remove", async (c) => {
  const p = me(c);
  const row = await c.env.DB.prepare("SELECT id, hash FROM skins WHERE id = ?")
    .bind(c.req.param("id"))
    .first<{ id: string; hash: string }>();
  if (!row) throw new ApiError(404, "not_found", "No such skin.");
  await removeSkin(c, row, "admin.remove", p.uuid);
  return c.json({ ok: true });
});

/** Everyone banned from something, newest first. */
adminRoutes.get("/bans", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT b.uuid, p.name, b.uploads, b.friends, b.at FROM bans b
     LEFT JOIN players p ON p.uuid = b.uuid ORDER BY b.at DESC, b.uuid LIMIT 500`,
  ).all<{ uuid: string; name: string | null; uploads: number; friends: number; at: number }>();
  return c.json({
    bans: rows.results.map((r) => ({
      ...r,
      uploads: r.uploads === 1,
      friends: r.friends === 1,
    })),
  });
});

/** { banned, scope? }: "uploads" is sharing skins, "friends" is friend requests, messages and
 *  invites, and "all" (when left out) is both. Works for an account that's gone or hasn't
 *  signed in yet: the ban is there when it does. */
adminRoutes.post("/players/:uuid/ban", async (c) => {
  const p = me(c);
  const uuid = playerParam(c);
  const body = await readBody(c);
  if (typeof body.banned !== "boolean") {
    throw new ApiError(400, "bad_request", '"banned" must be true or false.');
  }
  const scope = body.scope ?? "all";
  if (scope !== "all" && scope !== "uploads" && scope !== "friends") {
    throw new ApiError(400, "bad_request", '"scope" is "all", "uploads" or "friends".');
  }
  const on = body.banned ? 1 : 0;
  // null: this scope stays as it is.
  const uploads = scope === "friends" ? null : on;
  const friends = scope === "uploads" ? null : on;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO bans (uuid, uploads, friends, at) VALUES (?1, COALESCE(?2, 0), COALESCE(?3, 0), ?4)
       ON CONFLICT (uuid) DO UPDATE SET uploads = COALESCE(?2, uploads),
         friends = COALESCE(?3, friends), at = excluded.at`,
    ).bind(uuid, uploads, friends, now()),
    c.env.DB.prepare("DELETE FROM bans WHERE uuid = ? AND uploads = 0 AND friends = 0").bind(uuid),
    auditStatement(c, {
      action: body.banned ? "admin.ban" : "admin.unban",
      uuid: p.uuid,
      target: uuid,
      detail: scope,
    }),
  ]);
  return c.json({ ok: true });
});

/** Deletes a player's account for them, when they ask by email (docs/swoop-api.md). */
adminRoutes.post("/players/:uuid/delete", async (c) => {
  const uuid = playerParam(c);
  const known = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM players WHERE uuid = ?1
     UNION ALL SELECT 1 FROM cosmetic_ownership WHERE uuid = ?1 LIMIT 1`,
  )
    .bind(uuid)
    .first();
  if (!known) throw new ApiError(404, "not_found", "No such player.");
  await deleteAccount(c, uuid, me(c).uuid);
  return c.json({ ok: true });
});

function playerParam(c: Context<AppEnv>): string {
  const uuid = normUuid(c.req.param("uuid"));
  if (!uuid) throw new ApiError(400, "bad_request", "That isn't a player id.");
  return uuid;
}
