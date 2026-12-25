// Every picture in the cosmetics store, drawn from code: a 32x32 pixel-art icon for each item in
// catalog.json (later.json's designs are here too, drawn once they move to the catalog), the
// textures the game renders (capes 64x32 in Minecraft's cape layout, wings 64x32 as
// docs/cosmetics.md describes), the Coin and the coin packs, and the plain default skin the
// store's 3D preview wears.
//
//   node assets/cosmetics/art.mjs
//
// Writes icons/*.png and textures/**.png next to this file. Nothing here is hand-edited: change
// a design below and run it again. It's seeded, so the same code always draws the same pixels.
//
// How a picture is made:
//   1. Shapes (ellipses, polygons, rectangles, limbs) are filled with *materials* on a grid.
//      A material is a five-step colour ramp (highlight, light, mid, shadow, deep), plus an
//      optional texture (stone veins, knit, feathers) that nudges the step up or down.
//   2. Each pixel picks its step from the light: one light, from the top left. Pixels on a
//      shape's top or left edge step lighter, pixels on its bottom or right edge darker, and
//      the whole shape darkens a little towards the bottom right.
//   3. Every shape gets a one-pixel outline in a darker version of its own deepest colour.
//   4. Creatures and figures get a soft shadow on the ground.

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(join(here, "catalog.json"), "utf8"));

// ---------------------------------------------------------------------------------------------
// PNG: RGBA, 8 bits a channel, no filtering. Small and dependency-free.

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** img: { w, h, px: Uint8ClampedArray of w*h*4 } */
function encodePng(img) {
  const { w, h, px } = img;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function save(rel, img) {
  const file = join(here, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, encodePng(img));
}

// ---------------------------------------------------------------------------------------------
// Randomness and noise. Every design passes its own seed.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth value noise in about [-1, 1]. */
function noise(seed) {
  const hash = (x, y) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = s(x - xi);
    const fy = s(y - yi);
    const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * fx;
    const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * fx;
    return (a + (b - a) * fy) * 2 - 1;
  };
}
function fbm(seed) {
  const n = [noise(seed), noise(seed + 1), noise(seed + 2)];
  return (x, y) => n[0](x, y) * 0.6 + n[1](x * 2, y * 2) * 0.3 + n[2](x * 4, y * 4) * 0.1;
}

// ---------------------------------------------------------------------------------------------
// Colour.

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const ramp = (...hs) => hs.map(hex);
function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
/** Five steps from a colour function of lightness (0 light .. 1 dark). */
const rampOf = (fn) => [0, 0.25, 0.5, 0.75, 1].map(fn);

// The palettes. Mostly ivory and stone; a few colours for the items that need them.
const P = {
  ivory: ramp("#FFFFFF", "#F3EFE7", "#E3DDD2", "#CFC7B8", "#A8A196"),
  ivoryVein: ramp("#B5AEA3", "#9C958A", "#8F897F", "#7A746A", "#5C564E"),
  stone: ramp("#D6D0C6", "#B9B2A7", "#9A9388", "#7A746A", "#5A554D"),
  slate: ramp("#9AA1AA", "#7A818B", "#5F656E", "#474C54", "#32363C"),
  obsidian: ramp("#6B6359", "#433F3A", "#2E2B28", "#201E1B", "#141311"),
  obsidianVein: ramp("#8F86A3", "#6E6683", "#575069", "#433D52", "#2F2A3B"),
  ink: ramp("#57524B", "#403C37", "#2F2C28", "#22201D", "#161513"),
  gold: ramp("#FFF2C9", "#F4D68C", "#DDB25A", "#B5873A", "#7D5A22"),
  frost: ramp("#FFFFFF", "#E6F2F8", "#C4E0EE", "#93BED8", "#6390B0"),
  rose: ramp("#FFF8F6", "#F8E8E4", "#EED5D0", "#DAB8B2", "#B8918A"),
  travertine: ramp("#F4E9D6", "#E6D5B8", "#D3BD99", "#B89F7A", "#8F7858"),
  amethyst: ramp("#F3DFFF", "#CFA8F4", "#A276DB", "#7650AD", "#4C2F79"),
  teal: ramp("#D9FFF6", "#9DEFE0", "#5CCDBE", "#3A9B95", "#25686A"),
  wool: ramp("#F0A99D", "#D76552", "#B44433", "#8A2E22", "#5C1D15"),
  cream: ramp("#FFFDF8", "#F7F0E1", "#E8DCC4", "#CFBF9F", "#A8977A"),
  leather: ramp("#DDB98F", "#BB9064", "#966C45", "#704F30", "#4B3420"),
  canvas: ramp("#CFC4B0", "#AEA28C", "#8E836E", "#6E6553", "#4E473A"),
  honey: ramp("#FFE7A6", "#FFC861", "#E8A23A", "#B87724", "#7A4C15"),
  black: ramp("#3A3631", "#2A2724", "#1C1A18", "#141311", "#0B0A09"),
  white: ramp("#FFFFFF", "#FFFFFF", "#F3EFE7", "#E3DDD2", "#CFC7B8"),
  blush: ramp("#F6C7C0", "#EFB2AA", "#E39C94", "#CC837B", "#A8665F"),
};
const OUTLINE_DARKEN = 0.55;

// ---------------------------------------------------------------------------------------------
// Materials. `ramp` is the five steps; `tex(x, y)` nudges the step (veins, knit); `color(x, y,
// step)` replaces the ramp for gradients; `flat` fixes the step (eyes); `bare` skips the edge
// light (lines and sparkles); `noOutline` leaves it without an outline.

function mat(ramp, opts = {}) {
  return { ramp, ...opts };
}
/** A vein field: thin wandering lines, the way veins cross a slab of stone. */
function veins(seed, { scale = 0.22, freq = 0.55, width = 0.11, angle = 0.6 } = {}) {
  const f = fbm(seed);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  return (x, y) => {
    const warp = f(x * scale, y * scale) * 5.5;
    const d = Math.abs(Math.sin((x * ca + y * sa) * freq + warp));
    return d < width;
  };
}
/** A stone material: the base ramp with soft mottling and, optionally, veins in another ramp. */
function stoneMat(base, { seed = 1, vein = null, veinOpts, mottle = 0.7, flecks = 0 } = {}) {
  const f = fbm(seed + 100);
  const v = vein ? veins(seed, veinOpts) : null;
  const r = rng(seed + 7);
  const fleckAt = new Map();
  return mat(base, {
    tex: (x, y) => f(x * 0.35, y * 0.35) * mottle,
    color: (x, y, step) => {
      if (v?.(x, y)) return vein[Math.max(0, Math.min(4, Math.round(step)))];
      if (flecks) {
        const k = `${Math.floor(x)},${Math.floor(y)}`;
        if (!fleckAt.has(k)) fleckAt.set(k, r() < flecks);
        if (fleckAt.get(k)) return base[Math.max(0, Math.round(step) - 2)];
      }
      return base[Math.max(0, Math.min(4, Math.round(step)))];
    },
  });
}
/** A gradient material: `at(x, y)` gives a 0..1 position along `stops` (each a ramp). */
function gradientMat(stops, at, opts = {}) {
  return mat(stops[0], {
    ...opts,
    color: (x, y, step) => {
      const t = Math.max(0, Math.min(0.999, at(x, y))) * (stops.length - 1);
      const i = Math.floor(t);
      const s = Math.max(0, Math.min(4, Math.round(step)));
      const base = mix(stops[i][s], stops[i + 1][s], t - i);
      return opts.overlay ? opts.overlay(x, y, step, base) : base;
    },
  });
}
const flat = (h) => mat(ramp(h, h, h, h, h), { flat: 2, bare: true });
const EYE = mat(P.black.map((c) => c), { flat: 3, bare: true });
const GLINT = mat(P.white, { flat: 0, bare: true, noOutline: true });

// ---------------------------------------------------------------------------------------------
// The drawing grid: each cell holds a material and a step nudge.

class Grid {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.m = new Array(w * h).fill(null);
    this.d = new Float32Array(w * h);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  at(x, y) {
    return this.in(x, y) ? this.m[y * this.w + x] : null;
  }
  put(x, y, m, nudge = 0) {
    if (!this.in(x, y)) return this;
    this.m[y * this.w + x] = m;
    this.d[y * this.w + x] = nudge;
    return this;
  }
  nudge(x, y, n) {
    if (this.in(x, y)) this.d[y * this.w + x] += n;
  }
  fill(test, m, nudge) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (!test(x + 0.5, y + 0.5, x, y)) continue;
        this.put(x, y, typeof m === "function" ? m(x, y) : m, typeof nudge === "function" ? nudge(x, y) : (nudge ?? 0));
      }
    return this;
  }
  rect(x, y, w, h, m, nudge) {
    return this.fill((_, __, px, py) => px >= x && px < x + w && py >= y && py < y + h, m, nudge);
  }
  ellipse(cx, cy, rx, ry, m, nudge) {
    return this.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, m, nudge);
  }
  ring(cx, cy, rx, ry, t, m) {
    return this.fill((x, y) => {
      const o = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      const i = ((x - cx) / (rx - t)) ** 2 + ((y - cy) / (ry - t)) ** 2;
      return o <= 1 && i > 1;
    }, m);
  }
  poly(pts, m, nudge) {
    return this.fill((x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }, m, nudge);
  }
  /** A limb: a bar `len` long and `w` wide from (x, y), at `deg` degrees (0 = straight down). */
  limb(x, y, deg, len, w, m) {
    const a = (deg * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = Math.cos(a);
    const nx = dy * (w / 2);
    const ny = -dx * (w / 2);
    const ex = x + dx * len;
    const ey = y + dy * len;
    return this.poly([[x + nx, y + ny], [ex + nx, ey + ny], [ex - nx, ey - ny], [x - nx, y - ny]], m);
  }
  line(x0, y0, x1, y1, m) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), m);
    return this;
  }
  /** Rows of characters, each mapped to a material ('.' and ' ' are empty). */
  stamp(x0, y0, rows, map) {
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (map[ch]) this.put(x0 + x, y0 + y, map[ch]);
      }),
    );
    return this;
  }
  mirrorX() {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w / 2; x++) {
        const i = y * this.w + x;
        const j = y * this.w + (this.w - 1 - x);
        if (this.m[i] && !this.m[j]) {
          this.m[j] = this.m[i];
          this.d[j] = this.d[i];
        }
      }
    return this;
  }
}

// ---------------------------------------------------------------------------------------------
// Rendering a grid to pixels.

function blank(w, h) {
  return { w, h, px: new Uint8ClampedArray(w * h * 4) };
}
function setPx(img, x, y, [r, g, b], a = 255) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.px[i] = r;
  img.px[i + 1] = g;
  img.px[i + 2] = b;
  img.px[i + 3] = a;
}
const alphaAt = (img, x, y) => (x < 0 || y < 0 || x >= img.w || y >= img.h ? 0 : img.px[(y * img.w + x) * 4 + 3]);

/** Shade every cell by the light from the top left, then outline. */
function render(g, { outline = true, light = true, shadow = null, gradient = 0.9 } = {}) {
  const img = blank(g.w, g.h);
  // The bounds of what's drawn, for the overall light gradient.
  let x0 = g.w;
  let y0 = g.h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if (g.at(x, y)) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rw = Math.max(1, (x1 - x0) / 2);
  const rh = Math.max(1, (y1 - y0) / 2);

  if (shadow) {
    const { cx: sx, cy: sy, rx, ry, alpha = 0.22 } = shadow;
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++)
        if (((x + 0.5 - sx) / rx) ** 2 + ((y + 0.5 - sy) / ry) ** 2 <= 1) setPx(img, x, y, [20, 18, 15], Math.round(alpha * 255));
  }

  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const m = g.at(x, y);
      if (!m) continue;
      let step = 2;
      if (m.flat !== undefined) step = m.flat;
      else {
        if (light && !m.bare) {
          const up = g.at(x, y - 1) !== m;
          const left = g.at(x - 1, y) !== m;
          const down = g.at(x, y + 1) !== m;
          const right = g.at(x + 1, y) !== m;
          if (up && left) step -= 1.6;
          else if (up) step -= 1;
          else if (left) step -= 0.6;
          if (down && !up) step += 1.1;
          else if (right && !left) step += 0.7;
          step += (((x - cx) / rw + (y - cy) / rh) / 2) * gradient;
        }
        if (m.tex) step += m.tex(x, y);
        step += g.d[y * g.w + x];
      }
      const s = Math.max(0, Math.min(4, step));
      const c = m.color ? m.color(x, y, s) : m.ramp[Math.round(s)];
      setPx(img, x, y, c);
    }

  if (outline) {
    const out = img.px.slice();
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        if (g.at(x, y)) continue;
        // The neighbour whose colour the outline takes: below and right first, so the outline
        // is darkest where the shape turns away from the light.
        let src = null;
        for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const n = g.at(x + dx, y + dy);
          if (n && !n.noOutline) {
            src = n;
            break;
          }
        }
        if (!src) continue;
        const c = mix(src.outline ?? src.ramp[4], [8, 7, 6], OUTLINE_DARKEN);
        const i = (y * g.w + x) * 4;
        out[i] = c[0];
        out[i + 1] = c[1];
        out[i + 2] = c[2];
        out[i + 3] = 255;
      }
    img.px = out;
  }
  return img;
}

/** Draw `src` onto `dst` at (ox, oy), opaque pixels only. */
function blit(dst, src, ox = 0, oy = 0) {
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      if (src.px[i + 3] === 0) continue;
      const j = ((y + oy) * dst.w + (x + ox)) * 4;
      if (x + ox < 0 || y + oy < 0 || x + ox >= dst.w || y + oy >= dst.h) continue;
      if (src.px[i + 3] < 255 && dst.px[j + 3] === 255) continue; // shadows never cover
      dst.px.set(src.px.subarray(i, i + 4), j);
    }
  return dst;
}
/** Half size: each 2x2 block becomes the average of its opaque pixels (if at least two are). */
function half(src) {
  const img = blank(src.w / 2, src.h / 2);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const cs = [];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * src.w + (x * 2 + dx)) * 4;
        if (src.px[i + 3] === 255) cs.push([src.px[i], src.px[i + 1], src.px[i + 2]]);
      }
      if (cs.length < 2) continue;
      // Prefer the lighter pixels so outlines don't swallow small shapes.
      cs.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]));
      const keep = cs.slice(0, Math.max(2, cs.length - 1));
      setPx(img, x, y, [0, 1, 2].map((k) => Math.round(keep.reduce((s, c) => s + c[k], 0) / keep.length)));
    }
  return img;
}
/** A fresh outline around everything opaque (after scaling). */
function reoutline(img, color = [26, 24, 21]) {
  const out = img.px.slice();
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (alphaAt(img, x, y) === 255) continue;
      if ([[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => alphaAt(img, x + dx, y + dy) === 255)) {
        const i = (y * img.w + x) * 4;
        out.set([...color, 255], i);
      }
    }
  img.px = out;
  return img;
}

// ---------------------------------------------------------------------------------------------
// Capes. A design is a function of a point on the cape's back, (u, v) with u across 0..10 and
// v down 0..16 (the cape's face in Minecraft's texture), returning a material and a nudge. The
// texture samples it pixel for pixel; the icon samples it over a draped shape.

function capeDesigns() {
  const d = {};
  const alabaster = stoneMat(P.ivory, { seed: 11, vein: P.ivoryVein, veinOpts: { width: 0.12 } });
  d["cape-alabaster"] = (u, v) => [alabaster, 0];

  const obs = stoneMat(P.obsidian, { seed: 21, vein: P.obsidianVein, veinOpts: { width: 0.09, freq: 0.45, angle: 1.1 }, mottle: 0.5 });
  d["cape-obsidian"] = (u, v) => [obs, 0];

  const goldV = veins(42, { width: 0.1, freq: 0.5, angle: 0.9 });
  const dark = stoneMat(P.ink, { seed: 43, mottle: 0.5 });
  const gold = mat(P.gold);
  d["cape-vein"] = (u, v) => [goldV(u, v) ? gold : dark, 0];

  const qf = noise(51);
  const quartz = mat(P.rose);
  d["cape-quartz"] = (u, v) => {
    // Facets: diagonal bands at two angles, each a step lighter or darker.
    const a = Math.floor((u * 0.55 + v * 0.3 + qf(u * 0.3, v * 0.3) * 0.8) % 3);
    const b = Math.floor((u * -0.4 + v * 0.45 + 20) % 2);
    return [quartz, (a - 1) * 0.7 + (b ? 0.3 : -0.3)];
  };

  const tf = fbm(61);
  const trav = mat(P.travertine);
  const tr = rng(62);
  const pits = new Set();
  for (let i = 0; i < 9; i++) pits.add(`${Math.floor(tr() * 10)},${Math.floor(tr() * 16)}`);
  d["cape-travertine"] = (u, v) => {
    const band = Math.sin(v * 1.25 + tf(u * 0.3, v * 0.2) * 2.4);
    const pit = pits.has(`${Math.floor(u)},${Math.floor(v)}`);
    return [trav, band * 0.7 + (pit ? 1.6 : 0)];
  };

  const duskV = veins(71, { width: 0.1, freq: 0.5 });
  const plum = rampOf((t) => mix(hex("#9C86C9"), hex("#2B2140"), t));
  const peach = rampOf((t) => mix(hex("#FFD7AE"), hex("#A2533A"), t));
  const rose = rampOf((t) => mix(hex("#E7A6B4"), hex("#6E3550"), t));
  const dusk = gradientMat([plum, rose, peach], (u, v) => v / 16, {
    overlay: (x, y, step, base) => (duskV(x, y) ? mix(base, [255, 236, 214], 0.45) : base),
  });
  d["cape-dusk"] = (u, v) => [dusk, 0];

  const frost = mat(P.frost);
  const fr = rng(81);
  const flakes = Array.from({ length: 4 }, () => [1.5 + fr() * 7, 1.5 + fr() * 13]);
  d["cape-frost"] = (u, v) => {
    const iu = Math.floor(u);
    const iv = Math.floor(v);
    for (const [fx, fy] of flakes) {
      const dx = iu - Math.floor(fx);
      const dy = iv - Math.floor(fy);
      if ((dx === 0 && Math.abs(dy) <= 1) || (dy === 0 && Math.abs(dx) <= 1)) return [frost, -2];
    }
    return [frost, Math.sin(v * 0.5) * 0.4 + (v / 16) * 0.8];
  };

  const pv = veins(91, { width: 0.1 });
  const pf = noise(92);
  const prism = mat(P.white, {
    color: (x, y, step) => {
      const h = (x * 0.035 + y * 0.025 + pf(x * 0.15, y * 0.15) * 0.12 + 2.5) % 1;
      const base = hsl(h, 0.42, 0.8 - step * 0.085);
      return pv(x, y) ? mix(base, [255, 255, 255], 0.55) : base;
    },
  });
  d["cape-prism"] = (u, v) => [prism, 0];
  return { ...d, ...winterCapes(d["cape-frost"]) };
}

/** A cape drawn pixel by pixel: sixteen rows of ten characters, each a material (or a function
 *  of the point, for a gradient sky), with an optional nudge down the cloth. */
function pictureCape(rows, map, nudge = (v) => (v / 16) * 0.4) {
  if (rows.length !== 16 || rows.some((r) => r.length !== 10)) throw new Error("a cape is 10 x 16");
  return (u, v) => {
    const x = Math.max(0, Math.min(9, Math.floor(u)));
    const y = Math.max(0, Math.min(15, Math.floor(v)));
    const m = map[rows[y][x]];
    return [m, m.flat === undefined ? nudge(v) : 0];
  };
}
// The Winter collection.
const W = {
  snow: ramp("#FFFFFF", "#FFFFFF", "#F1F7FC", "#D3E2EF", "#A9C0D6"),
  ice: ramp("#FFFFFF", "#DDF3FD", "#A9DDF5", "#69B4DD", "#3C7FAE"),
  deep: ramp("#4F7FA8", "#33618D", "#234A73", "#193759", "#10243D"),
  night: ramp("#3E4F86", "#2C3A6B", "#1F2A52", "#161E3D", "#0D1229"),
  pine: ramp("#6FA98A", "#45805F", "#2C5F45", "#1E4632", "#122D20"),
  berry: ramp("#EE8A84", "#D2504E", "#AE3336", "#832428", "#57161B"),
  owl: ramp("#FFFFFF", "#FBF8F2", "#EFEAE0", "#D6CFC2", "#AFA698"),
  bar: ramp("#A79C8D", "#857A6C", "#665C51", "#4B433B", "#322C27"),
  log: ramp("#B98A5E", "#95683F", "#744D2D", "#563720", "#382314"),
};
function winterCapes(frost) {
  const snow = mat(W.snow);
  const lit = flat("#FFD27A");
  const glow = flat("#FFF1C2");
  const star = flat("#F4F8FF");
  return {
    "cape-frost": frost,
    // Snow coming down on a clear night, settling at the hem.
    "cape-snowfall": pictureCape(
      [
        "nnnnnnnnnn",
        "nnsnnnnnsn",
        "nnnnnnnnnn",
        "nnnnnsnnnn",
        "snnnnnnnnn",
        "nnnnnnnsnn",
        "nnnsnnnnnn",
        "nnnnnnnnns",
        "nsnnnnsnnn",
        "nnnnnnnnnn",
        "nnnnsnnnsn",
        "snnnnnnnnn",
        "nnnnnnsnnn",
        "nnwwnnnnww",
        "wwwwwnwwww",
        "wwwwwwwwww",
      ],
      { n: mat(W.night), s: star, w: snow },
      (v) => 0.9 - (v / 16) * 1.6,
    ),
    // Snow on the pines.
    "cape-evergreen": pictureCape(
      [
        "dddddddddd",
        "ddddsddddd",
        "dddddddddd",
        "dddddddsdd",
        "ddwddddddd",
        "dwpwdddddd",
        "ddpdddwddd",
        "wwpwwwpwdd",
        "dpppddpddd",
        "wpppwwppwd",
        "pppppdppdd",
        "ddtddwpppw",
        "ddtddppppp",
        "wwwwdddtdd",
        "wwwwwwwtww",
        "wwwwwwwwww",
      ],
      { d: mat(W.deep), s: star, w: snow, p: mat(W.pine), t: mat(W.log) },
      (v) => 0.6 - (v / 16) * 0.9,
    ),
    // The northern lights over a white ridge.
    "cape-aurora": pictureCape(
      [
        "nnnnnnnnnn",
        "nsnnnnnngg",
        "nnnnngggGG",
        "nnnggGGGvv",
        "gggGGGvvvn",
        "GGGGvvvnnn",
        "vvvvnnnngg",
        "nnnnnngggG",
        "snngggGGGv",
        "gggGGGvvvn",
        "GGvvvvnnnn",
        "vvnnnnnwnn",
        "nnnwnnwwwn",
        "nnwwwwwwww",
        "wwwbwwwbbw",
        "wbbbbwbbbb",
      ],
      {
        n: mat(W.night),
        s: star,
        g: flat("#7FE8B5"),
        G: flat("#45C79A"),
        v: flat("#7F6FD0"),
        w: snow,
        b: mat(W.deep),
      },
      (v) => 0.6 - (v / 16) * 0.8,
    ),
    // A knitted jumper's pattern.
    "cape-fair-isle": pictureCape(
      [
        "rrrrrrrrrr",
        "wrwrwrwrwr",
        "rrrrrrrrrr",
        "wwwwwwwwww",
        "pwwpwwpwwp",
        "ppwppwppwp",
        "wwwwwwwwww",
        "rrrrrrrrrr",
        "rrrwrrwrrr",
        "rwrrwwrrwr",
        "rrwwrrwwrr",
        "rwrrwwrrwr",
        "rrrwrrwrrr",
        "rrrrrrrrrr",
        "wwwwwwwwww",
        "rwrwrwrwrw",
      ],
      { r: mat(W.berry), w: snow, p: mat(W.pine) },
    ),
    // Icicles hanging from the shoulders.
    "cape-icicle": pictureCape(
      [
        "wwwwwwwwww",
        "wwwwwwwwww",
        "wiwwiwwiww",
        "iiwiiwiiwi",
        "iibiiiibii",
        "iibiibibib",
        "ibbiibibib",
        "ibbbibbbib",
        "ibbbibbbbb",
        "bbbbibbbbb",
        "bbbbbbbbbb",
        "bbbbbbbsbb",
        "bbsbbbbbbb",
        "bbbbbbbbbb",
        "bbbbbsbbbb",
        "bbbbbbbbbb",
      ],
      { w: snow, i: mat(W.ice), b: mat(W.deep), s: star },
      (v) => (v / 16) * 0.9 - 0.2,
    ),
    // Someone's home.
    "cape-cabin": pictureCape(
      [
        "nnnnnnnnnn",
        "nnsnnnnnnn",
        "nnnnnnnsnn",
        "nnnnnnnnnn",
        "nsnnnnkknn",
        "nnnnnnkknn",
        "nnnnwwwwnn",
        "nnnwwwwwwn",
        "nnwwwwwwww",
        "nnnlllllln",
        "nnnlyyllln",
        "pnnlyglddn",
        "ppnlllhddn",
        "wpwwwwwwww",
        "wwwwwwwwww",
        "wwwwwwwwww",
      ],
      {
        n: mat(W.night),
        s: star,
        k: mat(P.slate),
        w: snow,
        l: mat(W.log),
        y: lit,
        g: glow,
        h: mat(W.log),
        d: mat(P.leather, { flat: 4 }),
        p: mat(W.pine),
      },
      (v) => 0.6 - (v / 16) * 0.8,
    ),
    // A snowy owl's back: white, barred with grey.
    "cape-snow-owl": pictureCape(
      [
        "oooooooooo",
        "oooooooooo",
        "bobooboboo",
        "oboooobooo",
        "oooooooooo",
        "booboboobo",
        "ooooboooob",
        "oooooooooo",
        "bobooboboo",
        "oboooobooo",
        "oooooooooo",
        "booboboobo",
        "ooooboooob",
        "oooooooooo",
        "bobooboboo",
        "oboooobooo",
      ],
      { o: mat(W.owl), b: mat(W.bar) },
    ),
  };
}

/** The cape's texture, 64x32 in Minecraft's layout: the 10x16x1 box from (0, 0). */
function capeTexture(design) {
  const img = blank(64, 32);
  const paint = (x0, y0, w, h, at) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [m, n] = at(x, y);
        const step = Math.max(0, Math.min(4, 2 + (m.tex ? m.tex(x, y) : 0) + n));
        setPx(img, x0 + x, y0 + y, m.color ? m.color(x, y, step) : m.ramp[Math.round(step)]);
      }
  };
  // The outside, seen from behind the player: (1, 1), 10x16.
  paint(1, 1, 10, 16, (x, y) => {
    const [m, n] = design(x + 0.5, y + 0.5);
    return [m, n + (y === 0 ? -0.6 : 0) + (y === 15 ? 0.6 : 0)];
  });
  // The inside, against the player's back (mirrored, as the box's back face is): a step darker.
  paint(12, 1, 10, 16, (x, y) => {
    const [m, n] = design(9.5 - x, y + 0.5);
    return [m, n + 1];
  });
  // The edges: top (1, 0), bottom (11, 0), sides (0, 1) and (11, 1).
  paint(1, 0, 10, 1, (x) => {
    const [m, n] = design(x + 0.5, 0.5);
    return [m, n - 0.5];
  });
  paint(11, 0, 10, 1, (x) => {
    const [m, n] = design(x + 0.5, 15.5);
    return [m, n + 1.2];
  });
  paint(0, 1, 1, 16, (_, y) => {
    const [m, n] = design(0.5, y + 0.5);
    return [m, n + 1];
  });
  paint(11, 1, 1, 16, (_, y) => {
    const [m, n] = design(9.5, y + 0.5);
    return [m, n + 1.4];
  });
  return img;
}

/** The cape's icon: the cape hanging from the shoulders, a little wider at the hem, with soft
 *  folds and a collar. */
function capeIcon(design) {
  const g = new Grid(32, 32);
  const top = 3;
  const bottom = 28;
  const half = (y) => 8 + ((y - top) / (bottom - top)) * 2.6;
  for (let y = top; y <= bottom + 1; y++) {
    const hw = half(y);
    for (let x = 0; x < 32; x++) {
      const cx = x + 0.5 - 16;
      if (Math.abs(cx) > hw) continue;
      // A gently waving hem.
      if (y > bottom - 1 && y + 0.5 > bottom + 0.6 + Math.sin(x * 0.9) * 1.1) continue;
      const u = ((cx + hw) / (hw * 2)) * 10;
      const v = ((y - top) / (bottom - top)) * 16;
      const [m, n] = design(u, v);
      // Folds: soft columns of shadow down the cloth, deeper towards the hem.
      const fold = Math.sin(((cx + hw) / (hw * 2)) * Math.PI * 3.2 + 0.6) * (0.25 + ((y - top) / (bottom - top)) * 0.55);
      g.put(x, y, m, n - fold);
    }
  }
  // The collar: two rows darker, with a clasp at each shoulder.
  for (let x = 0; x < 32; x++) for (const y of [top, top + 1]) if (g.at(x, y)) g.nudge(x, y, y === top ? 0.4 : 1.2);
  const clasp = mat(P.stone);
  g.rect(9, top, 2, 2, clasp).rect(21, top, 2, 2, clasp);
  return render(g, { gradient: 0.7 });
}

// ---------------------------------------------------------------------------------------------
// Wings. One wing is a function of (s, t): s along the span from the root (0) to the tip (1), t
// from the top edge (0) down (1). It returns [material, nudge] or null outside the wing. The
// texture is the left wing at 32x32 (root on the right, by the body); the icon draws the left
// wing and its mirror.

// The wing is a fan of feathers from the shoulder: the outermost points up and out and is the
// longest, the innermost points down and is the shortest.
const WING = { rootT: 0.5, from: -32, to: 72, feathers: 7 };
function wingShape(s, t, design) {
  if (s < 0 || s > 1) return null;
  const dx = s;
  const dy = t - WING.rootT;
  const r = Math.hypot(dx, dy);
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg < WING.from || deg > WING.to) return null;
  const pos = (deg - WING.from) / (WING.to - WING.from); // 0 at the tip, 1 at the bottom
  const k = Math.min(WING.feathers - 1, Math.floor(pos * WING.feathers));
  const fl = pos * WING.feathers - k;
  // Each feather's length, with a rounded end.
  const len = (0.98 - 0.42 * pos ** 1.1) - 0.07 * ((fl - 0.5) * 2) ** 2;
  if (r > len) return null;
  // The leading edge: a gentle arch over the top, not a straight line.
  if (deg < WING.from + 8 && r < 0.25) return null;
  // The coverts: shorter feathers over the root, ending in a scalloped row.
  const covertEnd = len * 0.46 + 0.03 * Math.cos(pos * WING.feathers * 2 * Math.PI);
  const covert = r < covertEnd;
  const seam = covert ? r > covertEnd - 0.05 : fl < 0.13 || r > len - 0.045;
  return design({ s, t, covert, seam, tip: (r - covertEnd) / Math.max(0.01, len - covertEnd), k });
}
function wingDesigns() {
  const d = {};
  const cream = mat(P.cream);
  const stone = mat(P.stone);
  d["wings-feather"] = ({ covert, seam, tip }) => [tip > 0.72 && !covert ? stone : cream, seam ? 1.4 : covert ? -0.5 : 0];

  const slate = stoneMat(P.slate, { seed: 131, vein: P.ivory, veinOpts: { width: 0.09, scale: 0.12, freq: 0.25 } });
  d["wings-slate"] = ({ covert, seam }) => [slate, seam ? 1.3 : covert ? -0.6 : 0];

  const frost = mat(P.frost);
  const white = mat(P.white);
  d["wings-frost"] = ({ covert, seam, tip }) => [tip > 0.8 && !covert ? white : frost, seam ? 1.3 : covert ? -0.4 : tip * 0.6];

  const plum = rampOf((t) => mix(hex("#9C86C9"), hex("#2B2140"), t));
  const peach = rampOf((t) => mix(hex("#FFD7AE"), hex("#A2533A"), t));
  const rose = rampOf((t) => mix(hex("#E7A6B4"), hex("#6E3550"), t));
  const dusk = gradientMat([plum, rose, peach], (x, y) => y / 32);
  d["wings-dusk"] = ({ covert, seam }) => [dusk, seam ? 1.3 : covert ? -0.5 : 0];

  const prism = mat(P.white, {
    color: (x, y, step) => hsl(((x + y) / 80 + 0.5) % 1, 0.42, 0.8 - step * 0.085),
  });
  d["wings-prism"] = ({ covert, seam }) => [prism, seam ? 1.4 : covert ? -0.5 : 0];

  // Winter: a snowy owl's barred feathers.
  const owl = mat(W.owl);
  const bar = mat(W.bar);
  d["wings-snow-owl"] = ({ covert, seam, tip, k }) => {
    const barred = !covert && !seam && Math.floor((tip + (k % 2) * 0.14) * 7) % 3 === 1;
    return [barred ? bar : owl, barred ? 0 : seam ? 1.5 : covert ? -0.5 : tip * 0.3];
  };
  // The northern lights: green at the shoulder, violet at the tips, on a night sky.
  const lights = [ramp("#D8FFE9", "#9DF2C8", "#5FD9A6", "#36AC83", "#1F7560"), ramp("#CDF3F7", "#86D3E6", "#519FCB", "#3773A3", "#234D75"), ramp("#E0D6FF", "#AF9BEE", "#7F6BD0", "#5B49A5", "#3B2F74")];
  const aurora = gradientMat(lights, () => 0);
  const byReach = [0, 0.2, 0.4, 0.6, 0.8, 1].map((r) => ({ ...aurora, color: gradientMat(lights, () => r).color, ramp: lights[Math.min(2, Math.floor(r * 3))] }));
  d["wings-aurora"] = ({ covert, seam, tip }) => {
    const r = covert ? 0 : Math.min(5, 1 + Math.floor(Math.max(0, tip) * 5));
    return [byReach[r], seam ? 1.5 : covert ? -0.6 : -0.2];
  };
  // Shards of ice: each feather a crystal, one face lit and one in shade.
  const ice = mat(W.ice);
  d["wings-icebound"] = ({ covert, seam, tip, k }) => {
    if (seam) return [white, 0];
    return [ice, covert ? 1.2 - (k % 2) * 0.8 : (k % 2 ? -0.6 : 0.7) + tip * 0.9 - 0.3];
  };
  return d;
}
function wingTexture(design) {
  const img = blank(64, 32);
  for (const [ox, inside] of [[0, false], [32, true]])
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        // Root on the right of the outside face; the inside face is its mirror.
        const s = inside ? (x + 0.5) / 32 : (31.5 - x) / 32;
        const r = wingShape(s, (y + 0.5) / 32, design);
        if (!r) continue;
        const [m, n] = r;
        const step = Math.max(0, Math.min(4, 2 + n + (inside ? 0.8 : 0) + (m.tex ? m.tex(x, y) : 0)));
        setPx(img, ox + x, y, m.color ? m.color(ox + x, y, step) : m.ramp[Math.round(step)]);
      }
  return img;
}
function wingIcon(design) {
  const g = new Grid(32, 32);
  const W = 15;
  const H = 19;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const r = wingShape((W - 0.5 - x) / W, (y + 0.5) / H, design);
      if (!r) continue;
      // Sample patterns at texture scale so the icon matches the texture.
      g.put(x + 1, y + 6, r[0], r[1]);
    }
  g.mirrorX();
  return render(g, { gradient: 0.6 });
}

// ---------------------------------------------------------------------------------------------
// Pets: little creatures, sitting on a shadow.

const SHADOW = { cx: 16, cy: 29.5, rx: 9, ry: 1.6 };

function eyes(g, x1, x2, y, size = 2) {
  for (const x of [x1, x2]) {
    g.rect(x, y, size, size, EYE);
    g.put(x, y, GLINT);
  }
}
const pets = {
  "pet-pebble"() {
    const g = new Grid(32, 32);
    const stone = stoneMat(P.ivory, { seed: 201, vein: P.ivoryVein, veinOpts: { width: 0.13, scale: 0.3 } });
    const foot = mat(P.stone);
    g.ellipse(12, 27.5, 2.6, 1.8, foot).ellipse(20, 27.5, 2.6, 1.8, foot);
    g.ellipse(16, 19, 10.5, 8.6, stone);
    eyes(g, 12, 18, 18);
    g.rect(10, 21, 2, 1, mat(P.blush, { flat: 1, bare: true })).rect(20, 21, 2, 1, mat(P.blush, { flat: 1, bare: true }));
    g.rect(15, 21, 2, 1, mat(P.ivoryVein, { flat: 3, bare: true }));
    return render(g, { shadow: SHADOW });
  },
  "pet-moth"() {
    const g = new Grid(32, 32);
    const wing = stoneMat(P.ivory, { seed: 221, vein: P.ivoryVein, veinOpts: { width: 0.14, scale: 0.35, freq: 0.8 } });
    const wing2 = stoneMat(P.stone, { seed: 222, vein: P.ivoryVein, veinOpts: { width: 0.14, scale: 0.35 } });
    const body = mat(P.ink);
    const fuzz = mat(P.cream);
    g.ellipse(9.5, 22, 5, 4.2, wing2).ellipse(22.5, 22, 5, 4.2, wing2);
    g.ellipse(9, 14, 7.5, 6.5, wing).ellipse(23, 14, 7.5, 6.5, wing);
    // Spots on the wings.
    g.ellipse(7, 13, 1.5, 1.5, mat(P.ivoryVein)).ellipse(25, 13, 1.5, 1.5, mat(P.ivoryVein));
    g.ellipse(16, 18, 2.6, 8, body);
    g.ellipse(16, 11, 3.2, 2.8, fuzz);
    g.line(15, 8, 12, 4, mat(P.ink, { bare: true })).line(17, 8, 20, 4, mat(P.ink, { bare: true }));
    g.put(15, 11, EYE).put(17, 11, EYE);
    return render(g, { shadow: { ...SHADOW, rx: 6 } });
  },
  "pet-fox"() {
    const g = new Grid(32, 32);
    const fur = mat(P.white, { ramp: ramp("#FFFFFF", "#F4F6F8", "#DCE4EA", "#B9C6D0", "#8A9AA8") });
    const inner = mat(P.frost, { flat: 2, bare: true });
    const nose = mat(P.black, { flat: 2, bare: true });
    // The tail curls round from the right.
    g.ellipse(24, 23, 5, 4.5, fur);
    g.ellipse(26.5, 20, 2.5, 2.6, mat(P.frost));
    // Body, sitting.
    g.ellipse(16, 23, 7, 6.2, fur);
    g.rect(12, 26, 3, 3, fur).rect(17, 26, 3, 3, fur);
    // Head and ears.
    g.poly([[8, 4], [13, 9], [8, 12]], fur).poly([[24, 4], [19, 9], [24, 12]], fur);
    g.poly([[9, 6.5], [11.5, 9.5], [9, 10.5]], inner).poly([[23, 6.5], [20.5, 9.5], [23, 10.5]], inner);
    g.ellipse(16, 13, 8, 5.8, fur);
    // A pale muzzle and dark nose.
    g.ellipse(16, 16, 3.4, 2.2, mat(P.white, { flat: 1 }));
    g.rect(15, 15, 2, 1, nose);
    eyes(g, 11, 19, 12);
    return render(g, { shadow: SHADOW });
  },
  "pet-owl"() {
    const g = new Grid(32, 32);
    const body = stoneMat(P.stone, { seed: 241, mottle: 0.6 });
    const chest = stoneMat(P.cream, { seed: 242, mottle: 0.9 });
    const wing = mat(P.canvas);
    const beak = mat(P.honey);
    const feet = mat(P.honey);
    g.rect(12, 27, 3, 2, feet).rect(17, 27, 3, 2, feet);
    g.poly([[7, 4], [12, 9], [8, 11]], body).poly([[25, 4], [20, 9], [24, 11]], body);
    g.ellipse(16, 17, 9, 11, body);
    g.ellipse(16, 21, 5.5, 6.5, chest);
    // Chest markings: small dark chevrons.
    for (const [x, y] of [[14, 19], [18, 19], [16, 22], [14, 24], [18, 24]]) g.put(x, y, mat(P.canvas, { flat: 3, bare: true }));
    g.ellipse(8.5, 19, 2.6, 6.5, wing).ellipse(23.5, 19, 2.6, 6.5, wing);
    // Big eyes in pale discs.
    const disc = mat(P.white);
    g.ellipse(12, 12, 3.6, 3.6, disc).ellipse(20, 12, 3.6, 3.6, disc);
    g.rect(11, 11, 2, 2, EYE).rect(19, 11, 2, 2, EYE);
    g.put(11, 11, GLINT).put(19, 11, GLINT);
    g.poly([[15, 14], [17, 14], [16, 17]], beak);
    return render(g, { shadow: SHADOW });
  },
  "pet-geode"() {
    const g = new Grid(32, 32);
    const rock = stoneMat(P.stone, { seed: 251, mottle: 1, flecks: 0.06 });
    const crystal = (deg) =>
      gradientMat([P.amethyst, P.teal], (x, y) => (x + (deg > 0 ? 6 : 0)) / 32, {});
    g.ellipse(12, 27.5, 2.6, 1.8, mat(P.slate)).ellipse(20, 27.5, 2.6, 1.8, mat(P.slate));
    // Crystals out of its back.
    g.poly([[9, 15], [10, 5], [13, 3], [14, 14]], crystal(-1));
    g.poly([[14, 13], [16, 1], [19, 4], [19, 13]], crystal(0));
    g.poly([[19, 14], [22, 6], [25, 8], [23, 16]], crystal(1));
    for (const [x, y] of [[11, 6], [16, 3], [22, 8]]) g.put(x, y, GLINT);
    g.ellipse(16, 21, 10, 7.5, rock);
    eyes(g, 12, 18, 20);
    return render(g, { shadow: SHADOW });
  },
};

// ---------------------------------------------------------------------------------------------
// Hats, seen from the front and a little above.

const hats = {
  "hat-beanie"() {
    const g = new Grid(32, 32);
    const knit = mat(P.frost, { tex: (x, y) => ((x + (y >> 1)) % 2 ? 0.35 : -0.15) });
    const rib = mat(P.frost, { tex: (x) => (x % 2 ? 0.6 : -0.3) });
    const pom = mat(P.white, { tex: (x, y) => ((x * 7 + y * 3) % 5 === 0 ? 0.6 : 0) });
    g.fill((x, y) => y < 22 && ((x - 16) / 11) ** 2 + ((y - 22) / 13) ** 2 <= 1, knit);
    g.rect(4, 20, 24, 6, rib);
    g.ellipse(16, 8, 4, 3.6, pom);
    return render(g, { gradient: 0.8 });
  },
  "hat-crown"() {
    const g = new Grid(32, 32);
    const quartz = mat(P.ivory, { tex: (x, y) => ((x + y) % 4 === 0 ? -0.5 : 0) });
    const gem = mat(P.rose);
    const clear = mat(P.frost);
    g.poly([[4, 25], [4, 10], [9, 16], [12, 8], [16, 15], [20, 8], [23, 16], [28, 10], [28, 25]], quartz);
    g.rect(4, 21, 24, 4, mat(P.ivory, { tex: () => 0.5 }));
    g.ellipse(16, 23, 2.2, 1.8, gem).ellipse(9, 23, 1.6, 1.6, clear).ellipse(23, 23, 1.6, 1.6, clear);
    for (const [x, y] of [[4, 10], [12, 8], [20, 8], [28, 10]]) g.ellipse(x, y, 1.7, 1.7, gem);
    return render(g);
  },
  "hat-halo"() {
    const g = new Grid(32, 32);
    const glow = mat(P.gold, { ramp: ramp("#FFFBEA", "#FFF0BF", "#F8DB8A", "#E2B862", "#A98235") });
    g.ring(16, 16, 13, 6, 3.2, glow);
    const spark = mat(P.white, { flat: 0, bare: true, noOutline: true });
    for (const [x, y] of [[4, 6], [27, 5], [26, 26], [6, 25]]) g.put(x, y, spark).put(x - 1, y, spark).put(x + 1, y, spark).put(x, y - 1, spark).put(x, y + 1, spark);
    return render(g);
  },
  "hat-laurel"() {
    const g = new Grid(32, 32);
    // Two branches curving up from a tie at the bottom, leaves in pairs along them, the way a
    // laurel wreath is carved on a statue.
    const leaf = stoneMat(P.ivory, { seed: 271, mottle: 0.5 });
    const stem = mat(P.ivoryVein, { bare: true });
    const ribbon = mat(P.stone);
    const R = 11;
    const at = (side, deg) => {
      const a = (deg * Math.PI) / 180;
      return [16 + side * R * Math.sin(a), 15.5 + R * Math.cos(a)];
    };
    for (const side of [-1, 1]) {
      for (let deg = 18; deg <= 150; deg += 4) {
        const [x, y] = at(side, deg);
        g.put(Math.round(x - 0.5), Math.round(y - 0.5), stem);
      }
      for (let i = 0; i < 6; i++) {
        const deg = 28 + i * 22;
        const [x, y] = at(side, deg);
        // Tangent along the branch (towards the top) and the outward normal.
        const a = (deg * Math.PI) / 180;
        const tx = side * Math.cos(a);
        const ty = -Math.sin(a);
        for (const out of [1, -1]) {
          const nx = side * Math.sin(a) * out;
          const ny = Math.cos(a) * out;
          const bx = x + nx * 1.2;
          const by = y + ny * 1.2;
          const ex = bx + tx * 3 + nx * 2.6;
          const ey = by + ty * 3 + ny * 2.6;
          const mx = (bx + ex) / 2;
          const my = (by + ey) / 2;
          const w = 1.5;
          g.poly([[bx, by], [mx + ty * w, my - tx * w], [ex, ey], [mx - ty * w, my + tx * w]], leaf, out > 0 ? 0 : 0.5);
        }
      }
    }
    g.ellipse(16, 27, 2.2, 1.7, ribbon);
    g.poly([[15, 27.5], [12, 31], [14.5, 31], [16, 28.5]], ribbon).poly([[17, 27.5], [20, 31], [17.5, 31], [16, 28.5]], ribbon);
    return render(g);
  },
  "hat-headphones"() {
    const g = new Grid(32, 32);
    const band = mat(P.ink);
    const cup = mat(P.ink);
    const pad = stoneMat(P.ivory, { seed: 281, vein: P.ivoryVein });
    g.ring(16, 18, 13, 14, 3, band);
    g.fill((x, y) => y > 18, null);
    g.rect(2, 16, 7, 12, cup).rect(23, 16, 7, 12, cup);
    g.rect(7, 18, 3, 8, pad).rect(22, 18, 3, 8, pad);
    g.rect(3, 19, 1, 6, mat(P.stone, { flat: 1, bare: true })).rect(28, 19, 1, 6, mat(P.stone, { flat: 3, bare: true }));
    // Clear any band pixels below the cups' tops.
    for (let y = 19; y < 32; y++) for (let x = 10; x < 22; x++) g.put(x, y, null);
    return render(g);
  },
};

// ---------------------------------------------------------------------------------------------
// Bodywear: the torso, front on.

function torso(g, m, { sleeves = true, neck = mat(P.ivory) } = {}) {
  g.poly([[9, 6], [23, 6], [24, 28], [8, 28]], m);
  if (sleeves) g.poly([[9, 6], [4, 9], [3, 17], [8, 17]], m).poly([[23, 6], [28, 9], [29, 17], [24, 17]], m);
  return g;
}
const bodywear = {
  "body-scarf"() {
    const g = new Grid(32, 32);
    const red = mat(P.wool, { tex: (x, y) => ((x + y) % 2 ? 0.25 : -0.1) });
    const cream = mat(P.cream, { tex: (x, y) => ((x + y) % 2 ? 0.25 : -0.1) });
    const stripe = (x, y) => (Math.floor(y / 3) % 2 ? cream : red);
    // The loop round the neck, then two tails, one over the other.
    g.ellipse(16, 9, 11, 5.2, red);
    g.ellipse(16, 8, 6, 2.4, null);
    g.poly([[17, 11], [23, 11], [24, 26], [18, 26]], stripe);
    g.poly([[10, 11], [16, 11], [14, 24], [8, 23]], stripe);
    // Fringe.
    for (let x = 18; x <= 24; x += 2) g.rect(x, 26, 1, 3, cream);
    for (let x = 8; x <= 14; x += 2) g.rect(x, 24 - Math.round((x - 8) / 6), 1, 3, cream);
    return render(g);
  },
  "body-vest"() {
    const g = new Grid(32, 32);
    const vest = mat(P.leather);
    const shirt = mat(P.cream);
    torso(g, shirt, { sleeves: true });
    g.poly([[9, 6], [14, 6], [16, 16], [16, 28], [8, 28]], vest).poly([[23, 6], [18, 6], [16, 16], [16, 28], [24, 28]], vest);
    g.rect(16, 16, 1, 12, mat(P.leather, { flat: 4, bare: true }));
    for (const y of [18, 22, 26]) g.put(14, y, mat(P.stone, { flat: 1, bare: true }));
    g.rect(18, 20, 4, 4, mat(P.leather, { tex: () => 0.6 }));
    g.rect(8, 26, 16, 2, mat(P.leather, { tex: () => 0.8 }));
    return render(g);
  },
  "body-hoodie"() {
    const g = new Grid(32, 32);
    const cloth = stoneMat(P.stone, { seed: 301, vein: P.ivoryVein, veinOpts: { width: 0.06 }, mottle: 0.3 });
    const dark = mat(P.stone, { tex: () => 1.2 });
    // The hood behind the neck, then the body.
    g.ellipse(16, 7, 8, 4.5, dark);
    torso(g, cloth);
    g.ellipse(16, 6.5, 4, 2, mat(P.ink));
    g.rect(11, 20, 10, 5, mat(P.stone, { tex: () => 0.7 }));
    g.rect(14, 9, 1, 5, mat(P.cream, { bare: true })).rect(18, 9, 1, 5, mat(P.cream, { bare: true }));
    g.rect(8, 26, 16, 2, mat(P.stone, { tex: () => 0.6 }));
    return render(g);
  },
  "body-pauldrons"() {
    const g = new Grid(32, 32);
    const plate = stoneMat(P.slate, { seed: 311, vein: P.ivory, veinOpts: { width: 0.1, scale: 0.3 } });
    const strap = mat(P.leather);
    torso(g, mat(P.ink), { sleeves: false });
    g.poly([[10, 6], [24, 26], [21, 28], [8, 9]], strap);
    for (const side of [-1, 1]) {
      const cx = 16 + side * 10;
      g.fill((x, y) => y < 13 && ((x - cx) / 7) ** 2 + ((y - 13) / 8) ** 2 <= 1, plate);
      g.fill((x, y) => y >= 13 && y < 16 && ((x - cx) / 6) ** 2 + ((y - 13) / 4.5) ** 2 <= 1, plate, 0.6);
    }
    g.rect(15, 17, 3, 3, mat(P.gold));
    return render(g);
  },
};

// ---------------------------------------------------------------------------------------------
// Emotes: a small blocky figure in swoop and stone, in the pose the emote ends on.

const FIG = {
  head: stoneMat(P.ivory, { seed: 401, mottle: 0.4 }),
  shirt: mat(P.stone),
  arm: stoneMat(P.ivory, { seed: 402, mottle: 0.3 }),
  legs: mat(P.ink),
};
const FX = mat(P.stone, { flat: 1, bare: true, noOutline: true });
function face(g, x, y) {
  g.rect(x + 1, y + 3, 2, 2, EYE).rect(x + 5, y + 3, 2, 2, EYE);
}
function standing(g, { armL, armR } = {}) {
  g.rect(12, 20, 4, 8, FIG.legs).rect(16, 20, 4, 8, FIG.legs);
  g.rect(12, 12, 8, 8, FIG.shirt);
  g.limb(10.5, 12.5, armL ?? 0, 8, 3, FIG.arm);
  g.limb(21.5, 12.5, armR ?? 0, 8, 3, FIG.arm);
  g.rect(12, 4, 8, 8, FIG.head);
  face(g, 12, 4);
}
const emotes = {
  "emote-wave"() {
    const g = new Grid(32, 32);
    standing(g, { armR: 160 });
    g.line(26, 3, 28, 5, FX).line(27, 9, 29, 9, FX);
    return render(g, { shadow: SHADOW });
  },
  "emote-cheer"() {
    const g = new Grid(32, 32);
    standing(g, { armL: -150, armR: 150 });
    for (const [x, y] of [[4, 4], [27, 4]]) g.put(x, y, FX).put(x - 1, y, FX).put(x + 1, y, FX).put(x, y - 1, FX).put(x, y + 1, FX);
    return render(g, { shadow: SHADOW });
  },
  "emote-bow"() {
    // From the side, facing right: legs straight, the body folded forward from the hips.
    const g = new Grid(32, 32);
    g.rect(9, 19, 4, 9, FIG.legs);
    // The body leans forward from the hips, the head lower than the shoulders.
    g.poly([[8, 19], [13, 20], [22, 14], [19, 10]], FIG.shirt);
    g.rect(20, 12, 8, 8, FIG.head);
    g.rect(25, 17, 2, 1, EYE);
    // The arm hangs straight down from the shoulder.
    g.rect(18, 13, 3, 9, FIG.arm);
    g.line(14, 5, 15, 7, FX).line(18, 4, 18, 6, FX).line(22, 5, 21, 7, FX);
    return render(g, { shadow: { ...SHADOW, cx: 17 } });
  },
  "emote-sit"() {
    // From the side, sitting on a block of stone, facing right.
    const g = new Grid(32, 32);
    const block = stoneMat(P.ivory, { seed: 411, vein: P.ivoryVein });
    g.rect(5, 19, 11, 10, block);
    g.rect(14, 16, 11, 4, FIG.legs);
    g.rect(21, 20, 4, 8, FIG.legs);
    g.rect(10, 7, 5, 10, FIG.shirt);
    g.limb(12.5, 8.5, -25, 8, 3, FIG.arm);
    g.rect(9, 0, 8, 8, FIG.head);
    g.rect(14, 3, 2, 2, EYE);
    return render(g, { shadow: { ...SHADOW, cx: 15, rx: 12 } });
  },
  "emote-statue"() {
    // Standing still on a plinth, all in swoop: one arm across, a hand at the chin.
    const g = new Grid(32, 32);
    const m = stoneMat(P.ivory, { seed: 421, vein: P.ivoryVein, veinOpts: { width: 0.12, scale: 0.3 } });
    const plinth = stoneMat(P.stone, { seed: 422, vein: P.ivoryVein });
    g.rect(7, 26, 18, 3, plinth).rect(8, 25, 16, 1, plinth, -0.5).rect(6, 29, 20, 2, plinth, 0.5);
    g.rect(12, 18, 4, 7, m).rect(16, 18, 4, 7, m);
    g.rect(12, 10, 8, 8, m);
    g.limb(10.5, 10.5, 0, 8, 3, m);
    g.limb(21.5, 10.5, -10, 5, 3, m);
    g.limb(21, 15, -150, 6, 3, m);
    g.rect(12, 2, 8, 8, m);
    g.rect(13, 6, 2, 1, mat(P.ivoryVein, { flat: 2, bare: true })).rect(17, 6, 2, 1, mat(P.ivoryVein, { flat: 2, bare: true }));
    return render(g);
  },
};

// ---------------------------------------------------------------------------------------------
// Bundles: their items at half size on a 2x2 grid (three items: two over one; two: side by side, centred).

function bundleIcon(memberIcons) {
  const img = blank(32, 32);
  const smalls = memberIcons.map((m) => reoutline(half(m)));
  const spots =
    smalls.length >= 4
      ? [[0, 0], [16, 0], [0, 16], [16, 16]]
      : smalls.length === 2
        ? [[0, 8], [16, 8]]
        : [[0, 1], [16, 1], [8, 15]];
  smalls.slice(0, 4).forEach((s, i) => blit(img, s, spots[i][0], spots[i][1]));
  return img;
}

// ---------------------------------------------------------------------------------------------
// The Coin: the bird engraved on a round face. And the packs: stacks of coins.

// The 8x8 bird, as on the in-game badge (swoop-common, BadgeIcon.java): the 16x16 mark is too
// fine for a coin this small.
const SMALL_MARK = [
  "......##",
  ".######.",
  "##......",
  "######..",
  "..######",
  ".....##.",
  ".#####..",
  "##......",
];
function coinIcon() {
  const g = new Grid(18, 18);
  const face = mat(P.ivory);
  const cut = mat(P.stone, { flat: 3, bare: true });
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const inside = ((x + 0.5 - 8) / 8) ** 2 + ((y + 0.5 - 8) / 8) ** 2 <= 1;
      if (!inside) continue;
      g.put(x + 1, y + 1, SMALL_MARK[y - 4]?.[x - 4] === "#" ? cut : face);
    }
  return render(g);
}
function coinStack(g, cx, base, n, face, edge) {
  for (let i = 0; i < n; i++) {
    const y = base - i * 2;
    g.ellipse(cx, y + 1, 5.5, 2.4, edge);
    g.ellipse(cx, y, 5.5, 2.4, face);
  }
}
function coinPackIcon(n) {
  const g = new Grid(32, 32);
  const face = mat(P.ivory);
  const edge = mat(P.stone, { tex: () => 0.6 });
  const stacks = {
    1: [[16, 22, 4]],
    2: [[12, 24, 4], [20, 22, 6]],
    3: [[9, 25, 3], [16, 22, 6], [23, 25, 4]],
    4: [[8, 26, 4], [16, 26, 8], [24, 26, 5], [12, 28, 2]],
  }[n];
  for (const [cx, base, h] of stacks) coinStack(g, cx, base, h, face, edge);
  // The mark, small, on the top coin of the tallest stack.
  const [cx, base, h] = stacks.reduce((a, b) => (b[2] > a[2] ? b : a));
  const top = base - (h - 1) * 2;
  g.rect(cx - 1, top - 1, 3, 2, mat(P.stone, { flat: 3, bare: true }));
  return render(g, { shadow: { cx: 16, cy: 29.5, rx: 13, ry: 1.6 } });
}

// ---------------------------------------------------------------------------------------------
// The default skin for the 3D preview: a plain swoop mannequin, 64x64, Minecraft's layout.

function defaultSkin() {
  const img = blank(64, 64);
  const f = fbm(501);
  const shade = (ramp, x, y, step) => ramp[Math.max(0, Math.min(4, Math.round(step + f(x * 0.4, y * 0.4) * 0.5)))];
  /** A box at (u, v), w x h x d, each face filled with `ramp` at a step (light from above). */
  const box = (u, v, w, h, d, ramp) => {
    const faces = [
      [u + d, v, w, d, 1], // top
      [u + d + w, v, w, d, 3], // bottom
      [u, v + d, d, h, 2.4], // right
      [u + d, v + d, w, h, 2], // front
      [u + d + w, v + d, d, h, 2.4], // left
      [u + d + w + d, v + d, w, h, 2.6], // back
    ];
    for (const [x0, y0, fw, fh, step] of faces)
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) setPx(img, x0 + x, y0 + y, shade(ramp, x0 + x, y0 + y, step + (fh > 4 ? (y / fh) * 0.6 : 0)));
  };
  box(0, 0, 8, 8, 8, P.ivory); // head
  box(16, 16, 8, 12, 4, P.stone); // body
  box(40, 16, 4, 12, 4, P.ivory); // right arm
  box(32, 48, 4, 12, 4, P.ivory); // left arm
  box(0, 16, 4, 12, 4, P.slate); // right leg
  box(16, 48, 4, 12, 4, P.slate); // left leg
  // A quiet face: two dark eyes.
  for (const x of [9, 10, 13, 14]) setPx(img, x, 12, x === 9 || x === 13 ? P.ivory[0] : P.ink[2]);
  // Sleeves: the top third of each arm in the shirt's stone.
  for (const [u, v] of [[40, 16], [32, 48]])
    for (let y = v + 4; y < v + 8; y++) for (let x = u; x < u + 16; x++) setPx(img, x, y, shade(P.stone, x, y, 2.2));
  return img;
}

// ---------------------------------------------------------------------------------------------
// Draw everything the catalog names.

const capes = capeDesigns();
const wings = wingDesigns();
const drawers = { ...pets, ...hats, ...bodywear, ...emotes };
const icons = new Map();
let count = 0;

for (const item of catalog.items.filter((i) => i.category !== "bundles")) {
  let icon;
  if (item.category === "capes") {
    const design = capes[item.id];
    if (!design) throw new Error(`no cape design for ${item.id}`);
    icon = capeIcon(design);
    save(item.texture, capeTexture(design));
    count++;
  } else if (item.category === "wings") {
    const design = wings[item.id];
    if (!design) throw new Error(`no wing design for ${item.id}`);
    icon = wingIcon(design);
    save(item.texture, wingTexture(design));
    count++;
  } else {
    if (!drawers[item.id]) throw new Error(`no drawing for ${item.id}`);
    icon = drawers[item.id]();
  }
  icons.set(item.id, icon);
  save(item.icon, icon);
  count++;
}
for (const item of catalog.items.filter((i) => i.category === "bundles")) {
  save(item.icon, bundleIcon(item.items.map((id) => icons.get(id))));
  count++;
}
save("icons/coin.png", coinIcon());
catalog.coinPacks.forEach((p, i) => save(`icons/${p.id}.png`, coinPackIcon(i + 1)));
save("textures/skin-default.png", defaultSkin());
count += 2 + catalog.coinPacks.length;
console.log(`art: ${count} pictures`);
