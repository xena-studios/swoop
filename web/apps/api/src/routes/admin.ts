// Moderation, for the UUIDs in ADMIN_UUIDS: the review queue (skins hidden by reports),
// restoring or removing them, and stopping a player's uploads; and cosmetics.

import { Hono } from "hono";
import { me, requireAdmin } from "../auth.ts";
import type { AppEnv } from "../env.ts";
import { ApiError, auditStatement, readBody } from "../util.ts";
import { cosmeticAdminRoutes } from "./cosmetics.ts";
import { removeSkin, textureUrl } from "./skins.ts";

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
      owner: { uuid: r.owner_uuid, name: r.owner_name },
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

/** { banned: true } stops a player's uploads (browsing and likes still work). */
adminRoutes.post("/players/:uuid/ban", async (c) => {
  const p = me(c);
  const uuid = c.req.param("uuid");
  const body = await readBody(c);
  if (typeof body.banned !== "boolean") {
    throw new ApiError(400, "bad_request", '"banned" must be true or false.');
  }
  const res = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE players SET upload_banned = ? WHERE uuid = ?").bind(
      body.banned ? 1 : 0,
      uuid,
    ),
    auditStatement(c, {
      action: body.banned ? "admin.ban_uploads" : "admin.unban_uploads",
      uuid: p.uuid,
      target: uuid,
    }),
  ]);
  if (!res[0]?.meta.changes) throw new ApiError(404, "not_found", "No such player.");
  return c.json({ ok: true });
});
