// Draws every community skin and the list that goes with them.
//
//   node assets/skins/community/generate.mjs            all of them, and skins.json
//   node assets/skins/community/generate.mjs flat …     only these styles' pictures
//
// Nothing here is hand-edited: change a design under designs/ and run it again. It's seeded, so
// the same code always draws the same pixels. STYLES.md describes the styles.

import { readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { all } from "./styles.mjs";
import { encodePng } from "./uv.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const only = new Set(process.argv.slice(2));
const list = [];
for (const design of await all()) {
  const { id, name, author, model, style, tags } = design;
  list.push({ id, name, author, model, style, tags });
  if (only.size && !only.has(style)) continue;
  writeFileSync(join(here, `${id}.png`), encodePng(design.paint()));
}
// Pictures of skins that are gone.
for (const file of readdirSync(here)) {
  if (file.endsWith(".png") && !list.some((e) => `${e.id}.png` === file))
    unlinkSync(join(here, file));
}
// One line of tags a skin, as Biome formats it.
const json = JSON.stringify(list, null, 2).replace(
  /\[\s+("[^\]]*")\s+\]/g,
  (_, tags) => `[${tags.replace(/\s+/g, " ")}]`,
);
writeFileSync(join(here, "skins.json"), `${json}\n`);
console.log(`${list.length} skins`);
