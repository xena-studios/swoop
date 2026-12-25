// Puts Swoop's own skins (assets/skins/community) in the gallery: their pictures in R2 and their
// rows in D1. They have no uploader: they belong to HOUSE_UUID (src/house.ts), a row with an
// empty name that the API answers as `"owner": null`.
// Pictures go through the Worker's own PNG reader and writer, as in POST /v1/skins.
// Safe to run again: it only adds what isn't there. A skin an admin removed comes back, so add
// it to held.json first.
//
//   node scripts/skins.mjs            what it would do
//   node scripts/skins.mjs --local    do it to `wrangler dev`'s database
//   node scripts/skins.mjs --remote   do it (needs `wrangler login`)

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HOUSE_UUID } from "../src/house.ts";
import { decodeSkinPng, encodePng } from "../src/png.ts";

const api = join(import.meta.dirname, "..");
const assets = join(api, "../../../assets/skins/community");
const read = (name) => JSON.parse(readFileSync(join(assets, name), "utf8"));
const all = read("skins.json");
const held = new Set(read("held.json"));
for (const id of held) {
  if (!all.some((s) => s.id === id)) throw new Error(`held.json: there's no skin called ${id}`);
}
const skins = all.filter((s) => !held.has(s.id));

const where = ["--remote", "--local"].find((w) => process.argv.includes(w));
const out = mkdtempSync(join(tmpdir(), "swoop-skins-"));
const wrangler = (...args) =>
  execFileSync(join(api, "node_modules/.bin/wrangler"), args, { cwd: api, stdio: "inherit" });
const sql = (v) => `'${String(v).replaceAll("'", "''")}'`;
const digest = async (v) => Buffer.from(await crypto.subtle.digest("SHA-256", v));

/** The same id every run, like `newId`'s: `skn_` and 24 base32 characters. */
async function skinId(id) {
  const bytes = await digest(new TextEncoder().encode(`swoop-skin:${id}`));
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  return `skn_${Array.from(bytes.subarray(0, 24), (b) => alphabet[b & 31]).join("")}`;
}

// All shared at the same moment: the gallery then orders them by id, which mixes the styles.
const at = Math.floor(Date.now() / 1000);
const pictures = [];
const rows = [
  `INSERT INTO players (uuid, name, created_at, last_seen) VALUES (${sql(HOUSE_UUID)}, '', ${at}, ${at}) ON CONFLICT DO NOTHING;`,
];
for (const skin of skins) {
  const image = await decodeSkinPng(new Uint8Array(readFileSync(join(assets, `${skin.id}.png`))));
  const png = await encodePng(image);
  const hash = (await digest(png)).toString("hex");
  const file = join(out, `${hash}.png`);
  writeFileSync(file, png);
  pictures.push({ key: `skins/${hash}.png`, file });
  const id = sql(await skinId(skin.id));
  rows.push(
    `INSERT INTO skins (id, hash, owner_uuid, name, model, width, height, created_at) VALUES (${id}, ${sql(hash)}, ${sql(HOUSE_UUID)}, ${sql(skin.name)}, ${sql(skin.model)}, ${image.width}, ${image.height}, ${at}) ON CONFLICT DO NOTHING;`,
    // Only if the skin is there: a player may have shared the same picture first.
    ...skin.tags.map(
      (t) =>
        `INSERT INTO skin_tags (skin_id, tag) SELECT id, ${sql(t)} FROM skins WHERE id = ${id} ON CONFLICT DO NOTHING;`,
    ),
  );
}
const list = join(out, "pictures.json");
writeFileSync(list, JSON.stringify(pictures));
const file = join(out, "skins.sql");
writeFileSync(file, `${rows.join("\n")}\n`);
console.log(`${skins.length} skins, ${held.size} held back`);
if (where) {
  // Pictures first, so no skin is ever listed without one.
  wrangler(
    "r2",
    "bulk",
    "put",
    "swoop-skins",
    where,
    "--filename",
    list,
    "--content-type",
    "image/png",
  );
  wrangler("d1", "execute", "swoop-api", where, "--yes", "--file", file);
} else console.log(`Nothing changed. The SQL: ${file}`);
