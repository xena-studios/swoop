// Checks the drawn skins: the files, the alpha rules, the UV coverage, that no two are alike,
// and skins.json. Exits with 1 if anything is wrong.
//
//   node assets/skins/community/check.mjs

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { encodePng, PARTS, Skin } from "./kit.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const problems = [];
const fail = (id, what) => problems.push(`${id}: ${what}`);

/** Reads the PNGs encodePng writes (8-bit RGBA, no filters). Null if a file isn't one. */
function read(file) {
  const b = readFileSync(file);
  if (b.readUInt32BE(16) !== 64 || b.readUInt32BE(20) !== 64 || b[24] !== 8 || b[25] !== 6)
    return null;
  const raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  const px = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) {
    if (raw[y * 257] !== 0) return null;
    px.set(raw.subarray(y * 257 + 1, (y + 1) * 257), y * 256);
  }
  return px;
}

/** Which texture pixels a model uses, by layer. */
function coverage(model) {
  const s = new Skin("coverage", model);
  const used = { base: new Set(), outer: new Set() };
  for (const part of PARTS) {
    const [w, h, d] = s.size(part);
    for (const layer of ["base", "outer"]) {
      for (const face of ["front", "back", "left", "right", "top", "bottom"]) {
        const fw = face === "left" || face === "right" ? d : w;
        const fh = face === "top" || face === "bottom" ? d : h;
        for (let y = 0; y < fh; y++)
          for (let x = 0; x < fw; x++) used[layer].add(s.index(part, layer, face, x, y));
      }
    }
  }
  return used;
}
const COVER = { slim: coverage("slim"), classic: coverage("classic") };

const list = JSON.parse(readFileSync(join(here, "skins.json"), "utf8"));
const seen = { id: new Set(), name: new Set() };
const skins = [];
for (const e of list) {
  const { id, name, model, tags } = e;
  if (Object.keys(e).join() !== "id,name,model,tags") fail(id, "unexpected fields");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(id, "id isn't kebab-case");
  if (typeof name !== "string" || !name.trim() || name.length > 32) fail(id, "bad name");
  if (!COVER[model]) fail(id, `unknown model ${model}`);
  if (!Array.isArray(tags) || tags.length < 1 || tags.length > 5) fail(id, "needs 1 to 5 tags");
  if (tags.some((t) => !/^[a-z0-9-]+$/.test(t)) || new Set(tags).size !== tags.length)
    fail(id, "bad tags");
  for (const f of ["id", "name"]) {
    if (seen[f].has(e[f])) fail(id, `repeated ${f}`);
    seen[f].add(e[f]);
  }
  const px = read(join(here, `${id}.png`));
  if (!px) {
    fail(id, "isn't a 64x64 RGBA PNG");
    continue;
  }
  const { base, outer } = COVER[model];
  const count = { hole: 0, stray: 0, soft: 0 };
  let over = 0;
  for (let i = 0; i < 64 * 64; i++) {
    const a = px[i * 4 + 3];
    if (base.has(i)) count.hole += a !== 255;
    else if (outer.has(i)) {
      count.soft += a !== 0 && a !== 255;
      over += a === 255;
    } else count.stray += a !== 0;
  }
  if (count.hole) fail(id, `${count.hole} base pixels aren't opaque`);
  if (count.stray) fail(id, `${count.stray} unused pixels are painted`);
  if (count.soft) fail(id, `${count.soft} outer pixels are half transparent`);
  if (over < 40) fail(id, "hardly uses the outer layer");
  skins.push({ id, model, px });
}

// The pictures on disk are the ones the code draws, and nothing else is lying about.
for (const file of readdirSync(join(here, "designs"))) {
  const { default: designs } = await import(pathToFileURL(join(here, "designs", file)).href);
  for (const { id, model, draw } of designs) {
    const s = new Skin(id, model);
    draw(s);
    if (!encodePng(s.finish().rgba()).equals(readFileSync(join(here, `${id}.png`))))
      fail(id, "is out of date: run generate.mjs");
  }
}
for (const file of readdirSync(here)) {
  if (file.endsWith(".png") && !seen.id.has(file.slice(0, -4))) fail(file, "isn't in skins.json");
}

// Alike: the share of pixels, seen as the game shows them (outer over base), in nearly the same
// colour; and, to catch recolours, how closely light and dark fall in the same places.
const LAYERS = PARTS.flatMap((part) =>
  ["front", "back", "left", "right", "top"].map((face) => [part, face]),
);
function look({ id, model, px }) {
  const s = new Skin(id, model);
  const out = [];
  for (const [part, face] of LAYERS) {
    for (let y = 0; y < (face === "top" ? s.size(part)[2] : s.size(part)[1]); y++) {
      for (let x = 0; x < (face === "left" || face === "right" ? s.size(part)[2] : 8); x++) {
        const at = (layer) =>
          s.index(
            part,
            layer,
            face,
            Math.min(x, s.size(part)[0] === 3 && face !== "left" && face !== "right" ? 2 : 7),
            y,
          );
        const o = at("outer");
        const b = at("base");
        const i = o >= 0 && px[o * 4 + 3] ? o : b;
        out.push(i < 0 ? null : [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]);
      }
    }
  }
  return out;
}
const looks = skins.map(look);
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const closest = { same: 0, shape: 0 };
for (let i = 0; i < looks.length; i++) {
  for (let j = i + 1; j < looks.length; j++) {
    const pairs = looks[i].map((c, n) => [c, looks[j][n]]).filter(([a, b]) => a && b);
    const same =
      pairs.filter(
        ([a, b]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 40,
      ).length / pairs.length;
    const la = pairs.map(([a]) => lum(a));
    const lb = pairs.map(([, b]) => lum(b));
    const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
    const [ma, mb] = [mean(la), mean(lb)];
    const cov = la.reduce((t, v, n) => t + (v - ma) * (lb[n] - mb), 0);
    const shape =
      cov /
      Math.sqrt(
        la.reduce((t, v) => t + (v - ma) ** 2, 0) * lb.reduce((t, v) => t + (v - mb) ** 2, 0),
      );
    const names = `${skins[i].id} and ${skins[j].id}`;
    if (same > 0.4 || shape > 0.85)
      fail(
        names,
        `are too alike (${Math.round(same * 100)}% the same, ${shape.toFixed(2)} in shape)`,
      );
    if (same > closest.same) Object.assign(closest, { same, sameNames: names });
    if (shape > closest.shape) Object.assign(closest, { shape, shapeNames: names });
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const slim = list.filter((e) => e.model === "slim").length;
console.log(`${list.length} skins (${slim} slim, ${list.length - slim} classic), all good.`);
console.log(
  `Closest in colour: ${closest.sameNames}, ${Math.round(closest.same * 100)}% of pixels.`,
);
console.log(`Closest in light and dark: ${closest.shapeNames}, ${closest.shape.toFixed(2)}.`);
