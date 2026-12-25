// Checks the drawn skins: the files, the alpha rules, the UV coverage, that no two are alike,
// and skins.json. Exits with 1 if anything is wrong.
//
//   node assets/skins/community/check.mjs

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { AUTHORS, all, STYLES } from "./styles.mjs";
import { PARTS, Uv } from "./uv.mjs";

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

/**
 * The texture pixels a model uses, by layer, and pairs of [outer, base] in one fixed order for
 * comparing skins: the same place on the body has the same number on both models.
 */
function survey(model) {
  const s = new Uv("survey", model);
  const used = { base: new Set(), outer: new Set() };
  const spots = [];
  for (const part of PARTS) {
    const [w, h, d] = s.size(part);
    for (const face of ["front", "back", "left", "right", "top", "bottom"]) {
      const side = face === "left" || face === "right";
      const cap = face === "top" || face === "bottom";
      for (let y = 0; y < (cap ? d : h); y++) {
        for (let x = 0; x < (side ? d : part.startsWith("arm") ? 4 : w); x++) {
          const fx = Math.min(x, (side ? d : w) - 1);
          const pair = ["outer", "base"].map((l) => s.index(part, l, face, fx, y));
          used.outer.add(pair[0]);
          used.base.add(pair[1]);
          if (face !== "bottom") spots.push(pair);
        }
      }
    }
  }
  return { ...used, spots };
}
const MODELS = { slim: survey("slim"), classic: survey("classic") };

const list = JSON.parse(readFileSync(join(here, "skins.json"), "utf8"));
const seen = { id: new Set(), name: new Set() };
const skins = [];
const files = new Map();
for (const e of list) {
  const { id, name, author, model, style, tags } = e;
  if (Object.keys(e).join() !== "id,name,author,model,style,tags") fail(id, "unexpected fields");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(id, "id isn't kebab-case");
  if (typeof name !== "string" || !name.trim() || name.length > 32) fail(id, "bad name");
  if (!MODELS[model]) fail(id, `unknown model ${model}`);
  if (!STYLES.includes(style)) fail(id, `unknown style ${style}`);
  if (!author) fail(id, "has no author");
  else if (!AUTHORS[style]?.includes(author)) fail(id, `${author} doesn't draw ${style}`);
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
  files.set(id, px);
  const { base, outer } = MODELS[model];
  const count = { hole: 0, stray: 0, soft: 0, arm: 0 };
  let over = 0;
  for (let i = 0; i < 64 * 64; i++) {
    const a = px[i * 4 + 3];
    if (base.has(i)) count.hole += a !== 255;
    else if (outer.has(i)) {
      count.soft += a !== 0 && a !== 255;
      over += a === 255;
    } else if (MODELS.classic.base.has(i) || MODELS.classic.outer.has(i)) count.arm += a !== 0;
    else count.stray += a !== 0;
  }
  if (count.hole) fail(id, `${count.hole} base pixels aren't opaque`);
  if (count.arm) fail(id, `slim, but paints ${count.arm} pixels of the fourth arm column`);
  if (count.stray) fail(id, `${count.stray} unused pixels are painted`);
  if (count.soft) fail(id, `${count.soft} outer pixels are half transparent`);
  if (!over) fail(id, "never uses the outer layer");
  skins.push({ id, style, model, px });
}

// How many skins a style has, and how many of them are slim. Most have regular arms, with a few
// slim ones in each of the first ten styles and none in the last two.
const COUNTS = {
  everyday: { skins: 157, slim: [0, 0] },
  cookie: { skins: 12, slim: [0, 0], pens: 1 },
};
const USUAL = { skins: 100, slim: [10, 20] };
for (const style of STYLES) {
  const {
    skins: want,
    slim: [least, most],
  } = COUNTS[style] ?? USUAL;
  const mine = list.filter((e) => e.style === style);
  const slim = mine.filter((e) => e.model === "slim").length;
  if (mine.length !== want) fail(style, `has ${mine.length} skins, not ${want}`);
  if (slim < least || slim > most) fail(style, `has ${slim} slim skins, not ${least} to ${most}`);
}

// Pen names: two words with a space, which no Minecraft account can have, short enough for the
// gallery, and each belonging to one style.
const pens = Object.values(AUTHORS).flat();
for (const pen of pens) {
  if (!/^\S+ \S+$/.test(pen) || pen.length > 24)
    fail(pen, "isn't two words of 24 characters at most");
  if (pens.indexOf(pen) !== pens.lastIndexOf(pen)) fail(pen, "is used twice");
  if (!list.some((e) => e.author === pen)) fail(pen, "has no skins");
}
for (const style of STYLES) {
  const pens = COUNTS[style]?.pens ?? 3;
  if (AUTHORS[style].length !== pens) fail(style, `doesn't have ${pens} pen names`);
}

// The pictures on disk are the ones the code draws, and nothing else is lying about.
for (const { id, paint } of await all()) {
  const px = files.get(id);
  if (!px || Buffer.compare(paint(), px)) fail(id, "is out of date: run generate.mjs");
}
for (const file of readdirSync(here)) {
  if (file.endsWith(".png") && !seen.id.has(file.slice(0, -4))) fail(file, "isn't in skins.json");
}

// Alike, seen as the game shows them (outer over base): the share of places in nearly the same
// colour, and, to catch recolours, how closely light and dark fall in the same places. Half a
// million pairs, so each skin is boiled down once to flat arrays.
const N = MODELS.slim.spots.length;
const looks = skins.map(({ model, px }) => {
  const rgb = new Uint8Array(N * 3);
  const light = new Float32Array(N);
  let mean = 0;
  MODELS[model].spots.forEach(([o, b], n) => {
    const i = (px[o * 4 + 3] ? o : b) * 4;
    rgb.set(px.subarray(i, i + 3), n * 3);
    light[n] = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    mean += light[n] / N;
  });
  let size = 0;
  for (let n = 0; n < N; n++) {
    light[n] -= mean;
    size += light[n] ** 2;
  }
  size = Math.sqrt(size) || 1;
  for (let n = 0; n < N; n++) light[n] /= size;
  return { rgb, light };
});
function sameness(a, b, step) {
  let hit = 0;
  let of = 0;
  for (let n = 0; n < a.length; n += 3 * step, of++) {
    const d = Math.abs(a[n] - b[n]) + Math.abs(a[n + 1] - b[n + 1]) + Math.abs(a[n + 2] - b[n + 2]);
    if (d < 40) hit++;
  }
  return hit / of;
}
const closest = { same: 0, shape: 0 };
for (let i = 0; i < looks.length; i++) {
  for (let j = i + 1; j < looks.length; j++) {
    let shape = 0;
    const [a, b] = [looks[i], looks[j]];
    for (let n = 0; n < N; n++) shape += a.light[n] * b.light[n];
    // A quick look at every seventh place, then a proper one if it's anywhere near.
    let same = sameness(a.rgb, b.rgb, 7);
    if (same > 0.25) same = sameness(a.rgb, b.rgb, 1);
    const names = `${skins[i].id} and ${skins[j].id}`;
    if (same > 0.7 || shape > 0.88 || (same > 0.45 && shape > 0.75))
      fail(names, `too alike (${Math.round(same * 100)}% the same, ${shape.toFixed(2)} in shape)`);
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
console.log(STYLES.map((s) => `${s} ${list.filter((e) => e.style === s).length}`).join(", "));
console.log(`Closest in colour: ${closest.sameNames}, ${Math.round(closest.same * 100)}%.`);
console.log(`Closest in light and dark: ${closest.shapeNames}, ${closest.shape.toFixed(2)}.`);
