// Copies the cosmetics catalog and its pictures into the site (docs/cosmetics.md):
//   assets/cosmetics/catalog.json      -> src/data/cosmetics.json
//   assets/cosmetics/icons, textures/  -> public/store/art/ (served at /store/art/...)
// Both copies are git-ignored; assets/cosmetics is the one source. astro.config.mjs runs this
// before every dev, build and check, and `node scripts/sync-cosmetics.mjs` runs it by hand.
// The pictures come from assets/cosmetics/art.mjs.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(site, "../../../assets/cosmetics");

export function syncCosmetics() {
  const catalog = join(source, "catalog.json");
  if (!existsSync(catalog)) throw new Error(`sync-cosmetics: ${catalog} is missing`);
  mkdirSync(join(site, "src/data"), { recursive: true });
  cpSync(catalog, join(site, "src/data/cosmetics.json"));
  const art = join(site, "public/store/art");
  rmSync(art, { recursive: true, force: true });
  for (const dir of ["icons", "textures"]) cpSync(join(source, dir), join(art, dir), { recursive: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncCosmetics();
  console.log("sync-cosmetics: catalog and art copied");
}
