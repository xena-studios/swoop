// Draws every community skin and the list that goes with them.
//
//   node assets/skins/community/generate.mjs            all of them, and skins.json
//   node assets/skins/community/generate.mjs a-skin …   only these pictures
//
// Nothing here is hand-edited: change a design under designs/ and run it again. It's seeded, so
// the same code always draws the same pixels.

import { readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { encodePng, Skin } from "./kit.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const only = new Set(process.argv.slice(2));
const list = [];
for (const file of readdirSync(join(here, "designs")).sort()) {
  if (!file.endsWith(".mjs")) continue;
  const { default: designs } = await import(pathToFileURL(join(here, "designs", file)).href);
  for (const { id, name, model, tags, draw } of designs) {
    list.push({ id, name, model, tags });
    if (only.size && !only.has(id)) continue;
    const s = new Skin(id, model);
    draw(s);
    writeFileSync(join(here, `${id}.png`), encodePng(s.finish().rgba()));
  }
}
// One line of tags a skin, as Biome formats it.
const json = JSON.stringify(list, null, 2).replace(
  /\[\s+("[^\]]*")\s+\]/g,
  (_, tags) => `[${tags.replace(/\s+/g, " ")}]`,
);
writeFileSync(join(here, "skins.json"), `${json}\n`);
console.log(`${list.length} skins`);
