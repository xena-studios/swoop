// What every artist shares, and all they share: where each pixel of a skin lives, colour
// arithmetic, seeded randomness, reading a cast list, and writing the PNG. Nothing in here knows
// how to draw a face, hair, cloth or a creature: that's each artist's own (see STYLES.md).

import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------------------------
// PNG: RGBA, 8 bits a channel, no filtering (as in assets/cosmetics/art.mjs).

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  let c = 0xffffffff;
  for (const b of body) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, body, crc]);
}
export function encodePng(rgba, w = 64, h = 64) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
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

// ---------------------------------------------------------------------------------------------
// Seeded randomness.

export function hash(...ns) {
  let h = 0x9e3779b9;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}
export const seedOf = (text) =>
  [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);

// ---------------------------------------------------------------------------------------------
// Colour arithmetic, in OKLCH: lightness 0 to 1, chroma 0 to about 0.3, hue in degrees.

/** "#abc" or "#aabbcc" to [r, g, b]. */
export const parse = (h) =>
  h.length === 4
    ? [1, 2, 3].map((i) => Number.parseInt(h[i] + h[i], 16))
    : [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export function toLch(rgb) {
  const [r, g, b] = rgb.map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const H = (Math.atan2(B, A) * 180) / Math.PI;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (H + 360) % 360];
}
export function fromLch(L, C, H) {
  for (let c = C; ; c -= 0.004) {
    const a = Math.max(0, c) * Math.cos((H * Math.PI) / 180);
    const b = Math.max(0, c) * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (c <= 0 || rgb.every((v) => v > -0.002 && v < 1.002)) {
      return rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, gam(Math.max(0, v))))));
    }
  }
}
export const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const mod = (v, n) => ((v % n) + n) % n;

// ---------------------------------------------------------------------------------------------
// Where the pixels are.

const BOXES = {
  head: { size: [8, 8, 8], base: [0, 0], outer: [32, 0] },
  body: { size: [8, 12, 4], base: [16, 16], outer: [16, 32] },
  armR: { size: [4, 12, 4], base: [40, 16], outer: [40, 32] },
  armL: { size: [4, 12, 4], base: [32, 48], outer: [48, 48] },
  legR: { size: [4, 12, 4], base: [0, 16], outer: [0, 32] },
  legL: { size: [4, 12, 4], base: [16, 48], outer: [0, 48] },
};
export const PARTS = Object.keys(BOXES);
export const PAIRS = { arms: ["armR", "armL"], legs: ["legR", "legL"] };
const ORDER = { right: 0, front: 1, left: 2, back: 3 };
export const OPPOSITE = { right: "left", left: "right", front: "front", back: "back" };
/** Stands for "no pixel here". */
export const ERASE = Symbol("erase");

export class Uv {
  constructor(id, model) {
    this.id = id;
    this.model = model;
    this.seed = seedOf(id);
    this.armW = model === "slim" ? 3 : 4;
  }

  size(part) {
    const [w, h, d] = BOXES[part].size;
    return part.startsWith("arm") ? [this.armW, h, d] : [w, h, d];
  }

  /** Texture index of a face pixel. On top and bottom, y is the depth: 0 back, d-1 front. */
  index(part, layer, face, fx, fy) {
    const [w, h, d] = this.size(part);
    const [u, v] = BOXES[part][layer];
    if (face === "top" || face === "bottom") {
      if (fx < 0 || fy < 0 || fx >= w || fy >= d) return -1;
      return (v + fy) * 64 + u + d + (face === "bottom" ? w : 0) + fx;
    }
    const fw = face === "front" || face === "back" ? w : d;
    if (fx < 0 || fy < 0 || fx >= fw || fy >= h) return -1;
    const off = [0, d, d + w, d + w + d][ORDER[face]];
    return (v + d + fy) * 64 + u + off + fx;
  }

  /** Ribbon x (0 is the front's first column, negative runs back over the right side). */
  spot(part, x) {
    const [w, , d] = this.size(part);
    const r = mod(x + d, 2 * (w + d));
    if (r < d) return ["right", r];
    if (r < d + w) return ["front", r - d];
    if (r < d + w + d) return ["left", r - d - w];
    return ["back", r - d - w - d];
  }
}

// ---------------------------------------------------------------------------------------------
// A sheet of plain coloured pixels.

/**
 * A sheet to draw on. A paint is a colour ([r, g, b]), ERASE, null to leave the pixel, or a
 * function from where the pixel is to any of those. That "where" has:
 *   part, layer, face; fx, y on that face; x along the ribbon round the box; w and h of the
 *   face; m, the row's place from 0 to 1. Pairs ("arms", "legs") are drawn once and mirrored.
 */
export class Sheet extends Uv {
  constructor(id, model) {
    super(id, model);
    this.px = new Array(64 * 64).fill(null);
  }

  put(part, layer, face, fx, y, paint, side = face, sx = fx) {
    const i = this.index(part, layer, face, fx, y);
    if (i < 0) return;
    let p = paint;
    if (typeof p === "function") {
      const [w, h, d] = this.size(part);
      const flat = side === "top" || side === "bottom";
      const x = { right: sx - d, front: sx, left: w + sx, back: sx - d - w }[side] ?? sx;
      const where = {
        part,
        layer,
        face: side,
        fx: sx,
        y,
        x,
        seed: this.seed,
        w: side === "left" || side === "right" ? d : w,
        h: flat ? d : h,
        now: this.px[i],
      };
      while (typeof p === "function") p = p(where);
    }
    if (p == null) return;
    if (p !== ERASE && !(p.length === 3 && p[0] >= 0))
      throw new Error(`${this.id}: bad paint ${p}`);
    this.px[i] = p === ERASE ? null : p;
  }

  /** Paints rows y0 to y1 all the way round a part, and its caps if asked. */
  wrap(parts, layer, y0, y1, paint, { top, bottom, faces } = {}) {
    for (const part of PAIRS[parts] ?? [parts]) {
      const [w, , d] = this.size(part);
      const flip = part.endsWith("L") && PAIRS[parts];
      for (const face of ["right", "front", "left", "back"]) {
        const side = flip ? OPPOSITE[face] : face;
        if (faces && !faces.includes(side)) continue;
        const fw = face === "right" || face === "left" ? d : w;
        for (let y = y0; y <= y1; y++)
          for (let x = 0; x < fw; x++)
            this.put(part, layer, face, x, y, paint, side, flip ? fw - 1 - x : x);
      }
      for (const cap of [top && "top", bottom && "bottom"]) {
        if (!cap) continue;
        for (let z = 0; z < d; z++)
          for (let x = 0; x < w; x++)
            this.put(part, layer, cap, x, z, paint, cap, flip ? w - 1 - x : x);
      }
    }
  }

  /**
   * Hand-placed pixels: rows split by "/", each character looked up in `pal`. "." leaves the
   * pixel, "-" clears it, and rows may run on round the corner. Layer "top" means whichever
   * layer shows there.
   */
  stamp(parts, layer, face, x, y, rows, pal) {
    rows.split("/").forEach((row, j) => {
      [...row].forEach((ch, i) => {
        if (ch === ".") return;
        const paint = ch === "-" ? ERASE : pal[ch];
        if (paint === undefined) throw new Error(`${this.id}: nothing for "${ch}" in "${rows}"`);
        for (const part of PAIRS[parts] ?? [parts]) {
          const [w, , d] = this.size(part);
          const flip = part.endsWith("L") && PAIRS[parts];
          let f = face;
          let fx = flip ? w - 1 - x - i : x + i;
          let side = face;
          let sx = x + i;
          if (face !== "top" && face !== "bottom") {
            const at = { right: -d, front: 0, left: w, back: w + d }[face] + x + i;
            [side, sx] = this.spot(part, at);
            [f, fx] = this.spot(part, flip ? w - 1 - at : at);
          }
          const l =
            layer === "top" ? (this.at(part, "outer", f, fx, y + j) ? "outer" : "base") : layer;
          this.put(part, l, f, fx, y + j, paint, side, sx);
        }
      });
    });
  }

  at(part, layer, face, fx, y) {
    return this.px[this.index(part, layer, face, fx, y)] ?? null;
  }

  /** Goes over every painted pixel: fn(colour, where, neighbours) returns the new colour. */
  retouch(fn) {
    const before = this.px.slice();
    for (const part of PARTS) {
      const [w, h, d] = this.size(part);
      for (const layer of ["base", "outer"]) {
        const at = (x, y) => {
          if (y < 0 || y >= h) return null;
          const [f, fx] = this.spot(part, x);
          return before[this.index(part, layer, f, fx, y)];
        };
        for (let x = -d; x < 2 * w + d; x++) {
          const [face, fx] = this.spot(part, x);
          for (let y = 0; y < h; y++) {
            const i = this.index(part, layer, face, fx, y);
            if (!before[i]) continue;
            const near = (dx, dy) => at(x + dx, y + dy);
            const c = fn(
              before[i],
              {
                part,
                layer,
                face,
                fx,
                y,
                x,
                h,
                w: face === "left" || face === "right" ? d : w,
                seed: this.seed,
              },
              near,
            );
            if (c) this.px[i] = c === ERASE ? null : c;
          }
        }
      }
    }
  }

  rgba() {
    const out = new Uint8Array(64 * 64 * 4);
    this.px.forEach((p, i) => {
      if (p) out.set([...p, 255], i * 4);
    });
    return out;
  }
}

// ---------------------------------------------------------------------------------------------
// Cast lists. An artist writes each character on one line:
//
//   Name | model and tags | who they are | piece; piece; piece
//
// A piece is its name, then colours, then words. What the names and words mean, and how they're
// drawn, is up to the artist.

export class Piece {
  constructor(text) {
    const [name, ...rest] = text.trim().split(/\s+/);
    this.name = name;
    this.colors = rest.filter((w) => w[0] === "#");
    this.words = rest.filter((w) => w[0] !== "#");
    this.said = [...this.words];
    this.used = new Set();
  }
  /** Colour i, or the fallback. */
  c(i, or = "#f4efe6") {
    return this.colors[i] ?? or;
  }
  has(...ws) {
    for (const w of ws) this.used.add(w);
    return ws.some((w) => this.words.includes(w));
  }
  /** The first of these words the piece has. */
  one(ws, or = null) {
    for (const w of ws) this.used.add(w);
    return this.words.find((w) => ws.includes(w)) ?? or;
  }
}

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Reads a cast list. `draw(sheet, { who, wear })` draws one character; `who` and each of `wear`
 * are Pieces. Words nobody looked up are mistakes, and say so.
 */
export function cast(text, draw) {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, kind, who, what = ""] = line.split("|").map((t) => t.trim());
      const [m, ...tags] = kind.split(/\s+/);
      const id = slug(name);
      const model = m === "s" ? "slim" : "classic";
      const paint = () => {
        const s = new Sheet(id, model);
        const w = new Piece(`who ${who}`);
        const wear = what
          .split(";")
          .filter((t) => t.trim())
          .map((t) => new Piece(t));
        draw(s, { who: w, wear });
        for (const p of [w, ...wear]) {
          const odd = p.said.filter((q) => !p.used.has(q));
          if (odd.length) throw new Error(`${name}: ${p.name} doesn't know "${odd.join(" ")}"`);
        }
        return s.rgba();
      };
      return { id, name, model, tags, paint };
    });
}
