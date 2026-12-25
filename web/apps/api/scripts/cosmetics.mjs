// Puts the catalog's items (assets/cosmetics/catalog.json) on the service: their textures in R2
// and their rows in D1, each with the PayNow product that sells it (assets/cosmetics/paynow.json),
// its price in Coins, and the packs of Coins.
// Textures go through the Worker's own PNG reader and writer, as in POST /v1/admin/cosmetics.
// Safe to run again: it adds what's missing and updates names, products, prices in Coins and sets. Items that
// left the catalog aren't touched; retire those with the admin route.
//
//   node scripts/cosmetics.mjs            what it would do
//   node scripts/cosmetics.mjs --remote   do it (needs `wrangler login`)

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePng, encodePng } from "../src/png.ts";

const api = join(import.meta.dirname, "..");
const assets = join(api, "../../../assets/cosmetics");
const read = (name) => JSON.parse(readFileSync(join(assets, name), "utf8"));
const catalog = read("catalog.json");
const products = read("paynow.json");
// What the admin route takes for capes and wings (src/routes/cosmetics.ts, `textureFits`).
const RULES = {
  maxBytes: 46 * 1024,
  tooBig: "The texture is too big.",
  fits: (w, h) => w === h * 2 && w % 64 === 0 && w <= 1024,
  wrongSize: "Cape and wings textures are 2:1, from 64x32 to 1024x512.",
};
const KINDS = { capes: "cape", wings: "wings", bundles: "bundle" };

const remote = process.argv.includes("--remote");
const out = mkdtempSync(join(tmpdir(), "swoop-cosmetics-"));
const wrangler = (...args) =>
  execFileSync(join(api, "node_modules/.bin/wrangler"), args, { cwd: api, stdio: "inherit" });
const sql = (v) => (v === null ? "NULL" : `'${String(v).replaceAll("'", "''")}'`);
const sha256 = async (bytes) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");

const at = Math.floor(Date.now() / 1000);
const rows = [];
const inside = [];
for (const item of catalog.items) {
  const kind = KINDS[item.category];
  const product = products[item.id];
  if (!kind) throw new Error(`${item.id}: the service has no kind for ${item.category}`);
  if (!product) throw new Error(`${item.id} has no product in paynow.json`);
  let hash = null;
  if (item.texture) {
    const png = await encodePng(
      await decodePng(new Uint8Array(readFileSync(join(assets, item.texture))), RULES),
    );
    hash = await sha256(png);
    const file = join(out, `${hash}.png`);
    writeFileSync(file, png);
    if (remote) {
      wrangler(
        "r2",
        "object",
        "put",
        `swoop-skins/cosmetics/${hash}.png`,
        "--remote",
        "--file",
        file,
        "--content-type",
        "image/png",
      );
    }
  }
  rows.push(
    `INSERT INTO cosmetics (id, kind, name, asset_hash, paynow_product, coins, retired, updated_at)
VALUES (${[item.id, kind, item.name, hash, product].map(sql).join(", ")}, ${Number(item.coins)}, 0, ${at})
ON CONFLICT (id) DO UPDATE SET name = excluded.name, asset_hash = excluded.asset_hash,
  paynow_product = excluded.paynow_product, coins = excluded.coins, updated_at = excluded.updated_at;`,
  );
  if (kind === "bundle") {
    inside.push(`DELETE FROM cosmetic_bundle_items WHERE bundle_id = ${sql(item.id)};`);
    for (const i of item.items) {
      inside.push(
        `INSERT INTO cosmetic_bundle_items (bundle_id, item_id) VALUES (${sql(item.id)}, ${sql(i)});`,
      );
    }
  }
  console.log(`${item.id}  ${kind}  ${product}  ${hash?.slice(0, 12) ?? "-"}`);
}
// The packs of Coins; what a player gets includes the bonus.
for (const pack of catalog.coinPacks) {
  const product = products[pack.id];
  if (!product) throw new Error(`${pack.id} has no product in paynow.json`);
  rows.push(
    `INSERT INTO coin_packs (id, coins, paynow_product)
VALUES (${sql(pack.id)}, ${Number(pack.coins + pack.bonus)}, ${sql(product)})
ON CONFLICT (id) DO UPDATE SET coins = excluded.coins, paynow_product = excluded.paynow_product;`,
  );
  console.log(`${pack.id}  pack  ${product}`);
}
const file = join(out, "cosmetics.sql");
writeFileSync(file, `${[...rows, ...inside].join("\n")}\n`);
if (remote) wrangler("d1", "execute", "swoop-api", "--remote", "--yes", "--file", file);
else console.log(`\nNothing changed. The SQL: ${file}`);
