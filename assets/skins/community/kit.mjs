// The toolkit the community skins are drawn with. A design (designs/*.mjs) builds one character
// out of these parts and finishes it with its own hand-placed pixels.
//
// How a skin is made:
//   1. Every pixel is a step on a *ramp*, never a loose colour. A ramp runs from light (0) to
//      dark (5) and turns in hue on the way: reds go crimson, greens go teal, creams go orange.
//      Darkening a pixel means moving it along its own ramp.
//   2. A *material* picks the step for a pixel: light from above and a little from the
//      character's right, rounder in the middle of a face than at its edges, darker towards a
//      garment's hem, creased at elbows and knees, with soft clusters instead of noise.
//   3. Box sides are drawn as one ribbon (back, right, front, left), so hair, stripes and hems
//      run round the corners. Limbs are authored once and mirrored.
//   4. The outer layer carries volume (fringes, locks, hoods, cuffs, bags) and casts a one-step
//      shadow on whatever is under its edge.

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

/** Smooth value noise in [-1, 1]. */
function noise(seed, x, y) {
  const s = (t) => t * t * (3 - 2 * t);
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = s(x - xi);
  const fy = s(y - yi);
  const at = (i, j) => hash(seed, xi + i, yi + j);
  const a = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const b = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return (a + (b - a) * fy) * 2 - 1;
}

// ---------------------------------------------------------------------------------------------
// Colour: ramps are built in OKLCH, so a step looks like the same step in every hue.

const parse = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function toLch(rgb) {
  const [r, g, b] = rgb.map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const H = (Math.atan2(B, A) * 180) / Math.PI;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (H + 360) % 360];
}
function fromLch(L, C, H) {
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
const turn = (h, to, by) => {
  const d = ((to - h + 540) % 360) - 180;
  return (h + Math.sign(d) * Math.min(Math.abs(d), by) + 360) % 360;
};
/** Where a hue heads in shadow, and in light. */
const shadowHue = (h) => {
  if (h < 32 || h >= 340) return 10; // reds: crimson
  if (h < 60) return 24; // rusts and browns: brick
  if (h < 112) return 42; // oranges, yellows, creams: burnt orange
  if (h < 200) return 190; // greens: teal
  if (h < 300) return 292; // blues: violet
  return 285; // purples and pinks: blue violet
};
const lightHue = (h) => {
  if (h < 150) return 98;
  if (h < 290) return 205;
  return 20;
};

const rampCache = new Map();
/**
 * Six steps, light to dark, from the material's own colour (step 2).
 * `k` scales the contrast; `sh`/`lh` override the hue the shadows and lights turn to.
 */
export function ramp(hex, { k = 1, sh, lh, turnBy = 6.5 } = {}) {
  const key = [hex, k, sh, lh, turnBy].join();
  const hit = rampCache.get(key);
  if (hit) return hit;
  const [L0, C0, H0] = toLch(parse(hex));
  const grey = C0 < 0.02;
  const out = [];
  for (let i = 0; i < 6; i++) {
    const n = i - 2;
    const L =
      n < 0
        ? L0 + Math.min(-n * (L0 < 0.45 ? 0.062 : 0.05), ((0.99 - L0) * -n) / 2) * k
        : L0 - n * (0.022 + 0.066 * L0) * k;
    const dark = sh ?? (grey ? 285 : shadowHue(H0));
    const H =
      n > 0 ? turn(grey ? dark : H0, dark, turnBy * n) : turn(H0, lh ?? lightHue(H0), -n * 7);
    let C = n > 0 ? C0 * (1 - 0.035 * n) : C0 * (1 + 0.09 * n);
    if (C0 < 0.06 && n > 0) C += (0.06 - C0) * 0.24 * n;
    out.push(fromLch(Math.max(0.09, L), C, H));
  }
  rampCache.set(key, out);
  return out;
}
/** A ramp written out by hand. */
export const steps = (...hexes) => hexes.map(parse);
/** Accepts a ramp or a hex colour. */
export const R = (c) => (typeof c === "string" ? ramp(c) : c);
export const mixRamp = (a, b, t) =>
  R(a).map((c, i) => c.map((v, j) => Math.round(v + (R(b)[i][j] - v) * t)));

/** Skin tones, light to dark. Shadows get redder and richer, not greyer. */
export const TONE = {
  porcelain: steps("#FFF1E6", "#FBE0D0", "#F3C7B2", "#E5A48F", "#CB7F72", "#9C5757"),
  rose: steps("#FDE6D6", "#F8CFB6", "#F1B192", "#E38E73", "#C76A5A", "#954448"),
  peach: steps("#F8D9B8", "#F5BE92", "#F09E6C", "#DE7C4E", "#BD5B3D", "#8A3B31"),
  sand: steps("#F6DDB4", "#EEC390", "#DFA46E", "#C68252", "#A2623F", "#744232"),
  honey: steps("#F1CB94", "#E2AC70", "#CC8D54", "#AE6D40", "#8A5033", "#623529"),
  olive: steps("#E6C795", "#D2AB76", "#B98D5C", "#997046", "#785338", "#55382B"),
  tan: steps("#E2B27E", "#CD935F", "#B37648", "#935A38", "#71412C", "#4F2B23"),
  caramel: steps("#D29C69", "#B97D4D", "#9C623B", "#7D4A2F", "#5F3526", "#41231E"),
  bronze: steps("#BE8456", "#A2683F", "#855032", "#683B28", "#4D2A20", "#351C19"),
  umber: steps("#A56E49", "#895436", "#6D402B", "#543023", "#3F231D", "#2B1717"),
  cocoa: steps("#9C6748", "#815139", "#683F2D", "#503024", "#3C241E", "#2A1817"),
  ebony: steps("#845743", "#6C4334", "#57342B", "#432823", "#321E1D", "#221416"),
};

/** One exact step of a ramp, for hand-placed pixels. */
export const at = (c, i) => ({ r: R(c), i });
/** A hand-placed pixel that shadows and creases leave alone (eyes, metal glints). */
export const pin = (c, i) => ({ r: R(c), i, pinned: true });

// ---------------------------------------------------------------------------------------------
// The skin.

const BOXES = {
  head: { size: [8, 8, 8], base: [0, 0], outer: [32, 0] },
  body: { size: [8, 12, 4], base: [16, 16], outer: [16, 32] },
  armR: { size: [4, 12, 4], base: [40, 16], outer: [40, 32] },
  armL: { size: [4, 12, 4], base: [32, 48], outer: [48, 48] },
  legR: { size: [4, 12, 4], base: [0, 16], outer: [0, 32] },
  legL: { size: [4, 12, 4], base: [16, 48], outer: [0, 48] },
};
export const PARTS = Object.keys(BOXES);
const PAIRS = { arms: ["armR", "armL"], legs: ["legR", "legL"] };
const ORDER = { right: 0, front: 1, left: 2, back: 3 };
const OPPOSITE = { right: "left", left: "right", front: "front", back: "back" };

export class Skin {
  constructor(id, model) {
    this.id = id;
    this.model = model;
    this.seed = seedOf(id);
    this.cells = new Array(64 * 64).fill(null);
    this.armW = model === "slim" ? 3 : 4;
    this.tone = null;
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
    const round = 2 * (w + d);
    const r = (((x + d) % round) + round) % round;
    if (r < d) return ["right", r];
    if (r < d + w) return ["front", r - d];
    if (r < d + w + d) return ["left", r - d - w];
    return ["back", r - d - w - d];
  }

  get(part, layer, x, y) {
    const [face, fx] = this.spot(part, x);
    const i = this.index(part, layer, face, fx, y);
    return i < 0 ? null : this.cells[i];
  }

  /** Asks a material for a pixel and stores it. */
  cell(part, layer, face, fx, y, mat, extra = {}) {
    const i = this.index(part, layer, face, fx, y);
    if (i < 0 || mat == null) return;
    const [w, , d] = this.size(part);
    const fw = face === "front" || face === "back" || face === "top" || face === "bottom" ? w : d;
    // Canonical ribbon position, with the seam at the inner back edge; mirrored on left limbs.
    let x = { right: fx - d, front: fx, left: w + fx, back: fx - d - w }[face] ?? fx;
    const flip = part.endsWith("L") && part !== "body";
    let mx = fx;
    if (flip) {
      const f = OPPOSITE[face] ?? face;
      mx = fw - 1 - fx;
      x = { right: mx - d, front: mx, left: w + mx, back: mx - d - w }[f] ?? mx;
    }
    const c = { part, layer, face, fx, y, fw, x, mx, t: 0, seed: this.seed, ...extra };
    const p = typeof mat === "function" ? mat(c) : Array.isArray(mat) ? cloth(mat)(c) : mat;
    if (p === ERASE) this.cells[i] = null;
    else if (p && !(p.i > -99 && Array.isArray(p.r?.[0])))
      throw new Error(`${this.id}: bad pixel on ${part} ${face} ${fx},${y}`);
    else if (p) this.cells[i] = { ...p, i: Math.max(0, Math.min(p.r.length - 1, Math.round(p.i))) };
  }

  /**
   * Fills rows y0..y1 (inclusive) of a part, all the way round.
   * `top`/`bottom` also fill the caps; `x0`/`x1` limit the ribbon; `faces` limits the sides.
   */
  put(parts, layer, y0, y1, mat, o = {}) {
    for (const part of PAIRS[parts] ?? [parts]) {
      const [w, , d] = this.size(part);
      const m = typeof mat === "string" ? cloth(mat) : mat;
      const flip = part.endsWith("L") && PAIRS[parts];
      for (let x = o.x0 ?? -d - w; x <= (o.x1 ?? w + d - 1); x++) {
        const [face, fx] = this.spot(part, flip ? w - 1 - x : x);
        if (o.faces && !o.faces.includes(flip ? OPPOSITE[face] : face)) continue;
        for (let y = y0; y <= y1; y++) {
          const t = (y - (o.t0 ?? y0)) / Math.max(1, (o.t1 ?? y1) - (o.t0 ?? y0));
          this.cell(part, layer, face, fx, y, m, { t, first: y === y0, last: y === y1 });
        }
      }
      for (const cap of ["top", "bottom"]) {
        if (!o[cap]) continue;
        for (let z = 0; z < d; z++)
          for (let x = 0; x < w; x++) this.cell(part, layer, cap, x, z, m);
      }
    }
    return this;
  }

  /**
   * Places hand-drawn pixels. `rows` are strings (or one string split on spaces); each character
   * looks up `pal`: a material, a ramp, a hex colour, or at(ramp, step). "." leaves the pixel,
   * "-" clears it. x may run past the face's edge: the drawing carries on round the corner.
   */
  stamp(parts, layer, face, x, y, rows, pal) {
    const list = typeof rows === "string" ? rows.trim().split(/\s+/) : rows;
    for (const part of PAIRS[parts] ?? [parts]) {
      const [w, , d] = this.size(part);
      const flip = part.endsWith("L") && PAIRS[parts];
      const start = { right: -d, front: 0, left: w, back: w + d }[face];
      list.forEach((row, j) => {
        [...row].forEach((ch, i) => {
          if (ch === ".") return;
          const m = ch === "-" ? ERASE : pal[ch];
          if (m === undefined) throw new Error(`${this.id}: no palette entry "${ch}"`);
          const mat = typeof m === "string" ? cloth(m) : m === ERASE ? () => ERASE : m;
          const e = { t: j / Math.max(1, list.length - 1) };
          if (face === "top" || face === "bottom") {
            this.cell(part, layer, face, flip ? w - 1 - x - i : x + i, y + j, mat, e);
            return;
          }
          const at = start + x + i;
          const [f, fx] = this.spot(part, flip ? w - 1 - at : at);
          this.cell(part, layer, f, fx, y + j, mat, e);
        });
      });
    }
    return this;
  }

  /** Moves pixels along their ramps: + darker, - lighter. */
  tint(part, layer, x, y, by) {
    const p = this.get(part, layer, x, y);
    if (p && !p.pinned) p.i = Math.max(0, Math.min(p.r.length - 1, p.i + by));
  }

  /** The outer layer's edges shade what is just below (and beside) them. */
  finish() {
    for (const part of PARTS) {
      const [w, h, d] = this.size(part);
      for (let x = 0; x < 2 * (w + d); x++) {
        for (let y = 0; y < h; y++) {
          if (this.get(part, "outer", x, y)) continue;
          const above = y > 0 && this.get(part, "outer", x, y - 1);
          const beside = this.get(part, "outer", x - 1, y);
          if (above || beside) this.tint(part, "base", x, y, 1);
        }
      }
    }
    return this;
  }

  rgba() {
    const out = new Uint8Array(64 * 64 * 4);
    this.cells.forEach((p, i) => {
      if (p) out.set([...p.r[p.i], 255], i * 4);
    });
    return out;
  }
}
/** Clears pixels of the outer layer. */
export const ERASE = Symbol("erase");

// ---------------------------------------------------------------------------------------------
// Materials. A material is (context) => { r: ramp, i: step }.

/** The light on a pixel, in steps: 0 is the material's own colour, + is darker. */
function light(c, { round = 1, fall = 1 } = {}) {
  if (c.face === "top") {
    const edge = c.fx === 0 || c.fx === c.fw - 1 ? 0.35 : -0.35;
    return edge - 0.35;
  }
  if (c.face === "bottom") return 2;
  const n = (c.fx + 0.5) / c.fw - 0.42;
  const side = { front: -0.15, right: 0, left: 0.45, back: 0.1 }[c.face];
  const inner = c.part === "body" && (c.face === "right" || c.face === "left") ? 0.6 : 0;
  return (n * n * 4.6 - 0.45) * round + side + inner + (c.t * 1.5 - 0.6) * fall;
}
const key = (c) => c.seed + PARTS.indexOf(c.part) * 101 + (c.layer === "outer" ? 57 : 0);

/** Creases at elbows, knees and waist: short diagonals, the same on both limbs. */
function crease(c) {
  if (c.face === "top" || c.face === "bottom" || c.face === "back") return 0;
  const d = (c.x + c.y * 2 + (c.seed & 3) + 40) % 5;
  if (c.part.startsWith("arm") && c.y >= 4 && c.y <= 7) return d === 0 ? 0.9 : d === 1 ? -0.5 : 0;
  if (c.part.startsWith("leg") && c.y >= 4 && c.y <= 8) return d === 0 ? 0.8 : d === 1 ? -0.5 : 0;
  if (c.part === "body" && c.y >= 7) return (c.x * 2 + c.y + 40) % 7 === 0 ? 0.7 : 0;
  return 0;
}

const TEX = {
  none: () => 0,
  /** Ribbed knit: raised columns. */
  rib: (c) => (c.x & 1 ? 0.75 : -0.35),
  /** Stocking stitch: soft alternating rows of little Vs. */
  knit: (c) => ((c.x + (c.y >> 1)) & 1 ? 0.35 : -0.25),
  /** Cables: two strands crossing every three rows, in a four-column repeat. */
  cable: (c) => {
    const u = ((c.x % 4) + 4) % 4;
    if (u === 3) return 1.5;
    const cross = c.y % 4;
    return cross === (u === 1 ? 1 : u === 0 ? 0 : 2) ? -1 : cross === 3 ? 0.8 : 0;
  },
  denim: (c) => (hash(key(c), c.x, c.y) < 0.16 ? -0.8 : 0) + ((c.x + c.y) & 1 ? 0.15 : -0.15),
  /** Shine down the lit edge, deep shadows. */
  leather: (c) => (c.fx === 1 && c.y % 5 < 3 ? -1.1 : 0) + (c.fx === c.fw - 1 ? 0.5 : 0),
  satin: (c) => Math.sin(c.x * 1.7 + c.y * 0.55 + (c.seed & 7)) * 0.95,
  /** Short clumps of fur, each lit at the top. */
  fur: (c) => {
    const o = Math.floor(hash(key(c), c.x) * 3);
    return ((c.y + o) % 3) * 0.75 - 0.7;
  },
  pleat: (c) => [-0.9, 0.1, 1.2, 0.4][((c.x % 4) + 4) % 4],
  fold: (c) => [-0.7, -0.1, 0.9][((c.x % 3) + 3) % 3],
  metal: (c) => (c.fx === 1 ? -1.4 : c.fx === c.fw - 1 ? 1 : 0) + (c.y % 6 === 5 ? 0.9 : 0),
  quilt: (c) => (c.y % 3 === 2 ? 1.2 : c.y % 3 === 0 ? -0.7 : 0),
  straw: (c) => ((c.x + c.y) % 3 === 0 ? 0.9 : (c.x - c.y + 30) % 4 === 0 ? -0.8 : 0),
};

/**
 * Cloth (and anything solid). `tex` names a texture, `lift` shifts the whole material (+ darker),
 * `soft` is the strength of its light clusters, `fold` of its creases.
 */
export function cloth(
  color,
  { tex = "none", lift = 0, soft = 0.6, fold = 1, round = 1, fall = 1 } = {},
) {
  const r = R(color);
  const t = typeof tex === "function" ? tex : TEX[tex];
  return (c) => {
    const n = noise(key(c), c.x * 0.62 + 9, c.y * 0.42) * soft;
    return { r, i: 2 + lift + light(c, { round, fall }) + n + t(c) + crease(c) * fold * 0.8 };
  };
}

/** Bare skin: smoother, warmer, with knuckles on the hands. */
export function flesh(tone) {
  return (c) => {
    let i = 1.1 + light(c, { round: 0.9, fall: 0.35 }) + noise(key(c), c.x * 0.5, c.y * 0.5) * 0.45;
    if (c.part.startsWith("arm") && c.y === 11 && c.x & 1) i += 0.7;
    if (c.part === "head" && c.face === "front")
      i = 1 + Math.abs(c.fx - 3.4) * 0.2 + (c.y === 7 ? 0.5 : 0);
    return { r: tone, i };
  };
}

/** Repeats a hand-drawn tile round the ribbon. Characters look up materials; "." is `none`. */
export function tile(rows, pal, { ox = 0, oy = 0, none = null } = {}) {
  const list = typeof rows === "string" ? rows.trim().split(/\s+/) : rows;
  const mats = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, solid(v)]));
  const fallback = none ? solid(none) : () => null;
  const h = list.length;
  return (c) => {
    const row = list[(((c.y - oy) % h) + h) % h];
    const w = row.length;
    return (mats[row[(((c.x - ox) % w) + w) % w]] ?? fallback)(c);
  };
}
const solid = (m) =>
  m === ERASE ? () => ERASE : typeof m === "function" ? m : m.pinned || m.r ? () => m : cloth(m);

/** Stripes: pairs of [material, height], repeating downwards. */
export function stripes(list, { oy = 0, vertical = false } = {}) {
  const run = list.flatMap(([m, n]) => new Array(n).fill(solid(m)));
  return (c) => run[((((vertical ? c.x : c.y) - oy) % run.length) + run.length) % run.length](c);
}
/** Woven plaid: ground, a wide band one step deeper where it crosses, and a thin bright line. */
export function plaid(ground, band, line, { w = 4 } = {}) {
  const [g, b, l] = [ground, band, line].map(R);
  const base = cloth(g, { soft: 0.4, fold: 0.6 });
  const mod = (v) => ((v % w) + w) % w;
  return (c) => {
    const p = base(c);
    const x = mod(c.x);
    const y = mod(c.y);
    if (x === w - 1 && y === w - 1) return { r: l, i: p.i - 1 };
    if (x === w - 1 || y === w - 1) return { r: mixRamp(g, l, 0.62), i: p.i - 0.4 };
    if (x < 2 && y < 2) return { r: b, i: p.i + 0.6 };
    if (x < 2 || y < 2) return { r: mixRamp(g, b, 0.5), i: p.i };
    return p;
  };
}
/** Small marks scattered on a ground: spots, flowers, stars. */
export function sprinkle(ground, marks, { every = 5, seed = 0 } = {}) {
  const base = solid(ground);
  const ms = marks.map(solid);
  return (c) => {
    const row = Math.floor(c.y / 2);
    const on = c.y % 2 === 0 && (((c.x + row * 2 + 40) % every) + every) % every === 0;
    if (!on) return base(c);
    return ms[Math.floor(hash(seed, c.x, c.y) * ms.length)](c);
  };
}

// ---------------------------------------------------------------------------------------------
// Body and face.

/** Lays bare skin everywhere: the start of every person. */
export function person(s, tone) {
  s.tone = tone;
  const m = flesh(tone);
  for (const p of ["head", "body", "arms", "legs"])
    s.put(p, "base", 0, 11, m, { top: true, bottom: true });
  return s;
}

/**
 * The face, five rows from the brow (row 3) to the chin (row 7), drawn by hand per character:
 *   L lash   b brow   w shaded white   W white   D iris, dark   I iris, light   H glint
 *   c blush  m mouth  o lips   n nose shade   f freckle   s light skin   x shadow skin   k pupil
 */
export function face(
  s,
  rows,
  {
    eye = "#5C8A3A",
    lash = "#2A1A1C",
    brow,
    white = "#F4F0E6",
    wt = "#A9D3E8",
    blush = "#F0716A",
    lip = "#C7504E",
    pal = {},
    layer = "base",
  } = {},
) {
  const t = s.tone;
  const e = R(eye);
  const l = R(lash);
  const pink = mixRamp(t, blush, 0.32);
  const lips = mixRamp(t, lip, 0.6);
  s.stamp("head", layer, "front", 0, 3, rows, {
    L: pin(l, 3),
    l: pin(l, 1),
    b: pin(brow ?? lash, 3),
    B: pin(brow ?? lash, 2),
    w: pin(wt, 2),
    W: pin(white, 1),
    D: pin(e, 4),
    I: pin(e, 1),
    J: pin(e, 2),
    k: pin(e, 5),
    H: pin("#FFFFFF", 0),
    c: at(pink, 2),
    C: at(pink, 3),
    m: pin(mixRamp(t, lip, 0.35), 4),
    M: pin(lips, 5),
    o: pin(lips, 3),
    O: pin(lips, 2),
    n: at(t, 2),
    f: at(t, 3),
    s: at(t, 0),
    a: at(t, 1),
    x: at(t, 3),
    X: at(t, 4),
    ...pal,
  });
  return s;
}

// ---------------------------------------------------------------------------------------------
// Hair.

const lens = (v, n) => {
  if (v == null) return new Array(n).fill(0);
  if (typeof v === "number") return new Array(n).fill(v);
  return [...v].map((ch) => Number.parseInt(ch, 16));
};

/** The step of a strand of hair. Strands are columns; each keeps its shade from root to tip. */
function strandStep(s, style, face, fx, y, len, w) {
  const faceId = { front: 1, back: 2, right: 3, left: 4 }[face];
  const sd = s.seed + 977;
  let col = fx;
  if (style === "wavy") col += Math.round(Math.sin(y * 0.95 + faceId) * 0.8);
  const lone = hash(sd, faceId, col) * 2 - 1;
  const lock = hash(sd, faceId, 90 + ((col + 20) >> 1)) * 2 - 1;
  const tip = y / Math.max(3, len - 1);
  const mid = (fx + 0.5) / w - 0.42;
  let v = 1.6 + lone * 0.75 + lock * 0.5 + mid * mid * 3.4;
  v += Math.max(0, tip - 0.45) * 2.3;
  v -= Math.exp(-((y - 1.8) ** 2) / 1.7) * 0.95; // the shine across the crown
  if (y > 8) v -= Math.exp(-((y - 12.5) ** 2) / 3) * 0.7; // and a second one over the back
  if (y === 0) v += 0.35;
  if (style === "curly") {
    v +=
      ((fx + (y >> 1) + faceId) % 3 === 0 ? 1.1 : -0.3) +
      (y % 3 === 2 ? 0.7 : y % 3 === 0 ? -0.5 : 0);
    v -= lone * 0.5;
  }
  if (style === "coily") {
    v = 2 + noise(sd + faceId, fx * 0.85, y * 0.85) * 1.5 + mid * mid * 2 + tip * 0.7;
    if ((fx * 3 + y * 5 + faceId) % 7 === 0) v -= 1.1;
  }
  if (style === "cornrow") v = (fx % 2 ? 3.6 : 1.4) + (y % 2 ? 0.5 : -0.2) + tip * 0.6;
  if (style === "fuzz") v = 2.4 + noise(sd + faceId, fx * 0.9, y * 0.9) * 0.6 + tip * 0.8;
  if (style === "locs") v = (fx % 2 ? 2.9 : 1.2) + (y % 3 === 2 ? 1 : -0.1) + tip * 0.6;
  return v + (face === "left" ? 0.35 : 0) + (face === "back" ? 0.15 : 0);
}

/**
 * Hair, by the length of every column. Strings hold one hex digit a column.
 *   b  base layer on the head:  f fringe (8), r and l sides front to back (8), k back (8)
 *   o  outer layer on the head: the same
 *   body  outer layer on the body: f locks over the chest (8), r l (4, front to back), k back (8)
 *   part  the column the hair falls from;  tips  a second ramp from row `dip` down
 */
export function hair(
  s,
  color,
  {
    style = "straight",
    part = 3,
    b = {},
    o = null,
    body = null,
    tips = null,
    dip = 6,
    streak = null,
    topless = false,
  } = {},
) {
  const r = R(color);
  const pick = (face, fx, y) => {
    if (streak?.at.includes(`${face[0]}${fx}`)) return R(streak.c);
    if (tips && y + (hash(s.seed, fx, 5) < 0.5 ? 1 : 0) > dip) return R(tips);
    return r;
  };
  const draw = (box, layer, face, list, y0) => {
    const w = list.length;
    list.forEach((len, i) => {
      // r reads front to back, but the right side's first texture column is the back.
      const fx = face === "right" ? w - 1 - i : i;
      for (let y = 0; y < len; y++) {
        let v = strandStep(s, style, face, fx, y + y0, len + y0, w);
        if (y === len - 1 && len > 2) v += 0.5;
        s.cell(box, layer, face, fx, y, { r: pick(face, fx, y + y0), i: v });
      }
    });
  };
  const top = (layer) => {
    for (let z = 0; z < 8; z++) {
      for (let x = 0; x < 8; x++) {
        const away = Math.abs(x - part);
        const flow =
          z >= 6
            ? hash(s.seed + 977, 1, x)
            : z === 0
              ? hash(s.seed + 977, 2, x)
              : hash(s.seed, x < part ? 6 : 7, z);
        let v = 1.7 + (flow * 2 - 1) * 0.8 - Math.exp(-((away - 2) ** 2) / 1.6) * 0.7;
        if (away === 0 && z >= 2) v += 1.3;
        if (style === "curly") v += (x + z * 2) % 3 === 0 ? 1 : -0.3;
        if (style === "coily")
          v = 1.8 + noise(s.seed, x * 0.85, z * 0.85) * 1.4 - ((x * 3 + z * 5) % 7 === 0 ? 1 : 0);
        if (style === "cornrow" || style === "locs") v = x % 2 ? 3.4 : 1.4 + (z % 2) * 0.5;
        if (style === "fuzz") v = 2.1 + noise(s.seed, x * 0.9, z * 0.9) * 0.6;
        const streaked = streak && z >= 3 && streak.at.includes(`f${x}`);
        s.cell("head", layer, "top", x, z, { r: streaked ? R(streak.c) : r, i: v });
      }
    }
  };
  if (!topless) top("base");
  const B = { f: "33333333", r: 8, l: 8, k: 8, ...b };
  const sides = [
    ["front", B.f],
    ["right", B.r],
    ["left", B.l],
    ["back", B.k],
  ];
  for (const [f, v] of sides) draw("head", "base", f, lens(v, 8), 0);
  // The skin right under the fringe sits in its shade, and short sides show an ear.
  lens(B.f, 8).forEach((n, x) => {
    if (n > 0 && n < 7) s.tint("head", "base", x, n, 1);
  });
  for (const [f, v] of [
    ["right", B.r],
    ["left", B.l],
  ]) {
    const n = lens(v, 8);
    if (Math.max(n[3], n[4]) <= 4 && s.tone) {
      const c = (i, y) => [f === "right" ? 7 - i : i, y];
      for (const [i, y, step] of [
        [3, 4, 1],
        [4, 4, 0],
        [3, 5, 3],
        [4, 5, 2],
      ]) {
        const [fx, fy] = c(i, y);
        s.cell("head", "base", f, fx, fy, at(s.tone, step));
      }
    }
  }
  // Under the head: hair behind, a shaded chin in front.
  if (lens(B.k, 8)[3] >= 8) {
    for (let z = 0; z < 3; z++)
      for (let x = 0; x < 8; x++) s.cell("head", "base", "bottom", x, z, { r, i: 4 });
  }
  if (o) {
    if (o.top !== false) top("outer");
    for (const [f, v] of [
      ["front", o.f],
      ["right", o.r],
      ["left", o.l],
      ["back", o.k],
    ]) {
      if (v != null) draw("head", "outer", f, lens(v, 8), 0);
    }
  }
  if (body) {
    for (const [f, v, n] of [
      ["front", body.f, 8],
      ["right", body.r, 4],
      ["left", body.l, 4],
      ["back", body.k, 8],
    ]) {
      if (v != null) draw("body", "outer", f, lens(v, n), 8);
    }
  }
  return s;
}

/** A plait: two strands crossing, tied at the end. Two or three pixels wide. */
export function plait(
  s,
  color,
  part,
  layer,
  face,
  x,
  y,
  len,
  { tie = "#B5402E", w = 2, end = 2, mirror = false } = {},
) {
  const r = R(color);
  const two = ["ad", "bc", "da", "cb"];
  const three = ["abd", "dac", "bda", "cad"];
  const pal = { a: at(r, 0), b: at(r, 1), c: at(r, 3), d: at(r, 4) };
  const rows = [];
  for (let i = 0; i < len; i++) {
    const src = (w === 3 ? three : two)[i % 4];
    rows.push(mirror ? [...src].reverse().join("") : src);
  }
  s.stamp(part, layer, face, x, y, rows, pal);
  if (tie)
    s.stamp(part, layer, face, x, y + len, ["tT".padEnd(w, "T")], { t: at(tie, 1), T: at(tie, 3) });
  if (end)
    s.stamp(
      part,
      layer,
      face,
      x,
      y + len + 1,
      (w === 3 ? ["bac", ".c."] : ["ac", "c."]).slice(0, end),
      pal,
    );
  return s;
}

/** A bun or pompom seen from above and behind: a small shaded ball on the outer layer's top. */
export function bun(s, color, x, z, { size = 4, tie = null } = {}) {
  const r = R(color);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const corner = (i === 0 || i === size - 1) && (j === 0 || j === size - 1);
      if (corner && size > 3) {
        if (tie) s.cell("head", "outer", "top", x + i, z + j, at(tie, 2));
        continue;
      }
      const v = (i + j) * 0.55 + ((i * 2 + j) % 3 === 0 ? 1 : 0) - 0.3;
      s.cell("head", "outer", "top", x + i, z + j, { r, i: v });
    }
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// Clothes.

const NECKS = {
  crew: ["...SS..."],
  scoop: ["..SSSS..", "...SS..."],
  wide: [".SSSSSS."],
  v: ["..SSSS..", "...SS..."],
  square: ["..SSSS..", "..SSSS.."],
  high: [],
};

/** A top: shirt, jumper, tee. Sleeve is the number of arm rows it covers (0 for none). */
export function shirt(
  s,
  mat,
  {
    layer = "base",
    sleeve = 11,
    sleeveMat = null,
    neck = "crew",
    from = 0,
    to = 11,
    hem = null,
    cuff = null,
    cuffLayer = "outer",
    trim = null,
    yoke = null,
  } = {},
) {
  const m = solid(mat);
  s.put("body", layer, from, to, m, { top: true, bottom: to === 11 });
  if (yoke) s.put("body", layer, from, 2, yoke, { top: true });
  if (sleeve > 0)
    s.put("arms", layer, 0, sleeve - 1, sleeveMat ? solid(sleeveMat) : m, { top: true });
  if (s.tone && layer === "base") {
    const rows = NECKS[neck] ?? [];
    s.stamp("body", "base", "front", 0, 0, rows, { S: at(s.tone, 2) });
    if (trim) {
      const t = R(trim);
      rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (ch !== "S") return;
          for (const [i, j] of [
            [x - 1, y],
            [x + 1, y],
            [x, y + 1],
          ]) {
            if ((rows[j] ?? "........")[i] !== "S") s.cell("body", "base", "front", i, j, at(t, 2));
          }
        });
      });
    }
  }
  if (hem) s.put("body", layer, to, to, hem);
  if (cuff && sleeve > 0) s.put("arms", cuffLayer, sleeve - 1, sleeve - 1, cuff);
  return s;
}

/** Trousers, leggings or shorts: from the waist to `len` leg rows. */
export function trousers(
  s,
  mat,
  {
    len = 12,
    waist = 10,
    layer = "base",
    cuff = null,
    cuffLayer = "outer",
    cuffRows = 1,
    stripe = null,
  } = {},
) {
  const m = solid(mat);
  if (waist < 12) s.put("body", "base", waist, 11, m, { bottom: true, t0: 8, t1: 14 });
  s.put("legs", layer, 0, len - 1, m, { top: true, bottom: len === 12, t1: 12 });
  // The inner thigh is in shadow.
  for (const y of [0, 1, 2]) {
    s.tint("legR", layer, 3, y, 1);
    s.tint("legL", layer, 0, y, 1);
  }
  if (stripe)
    s.stamp("legs", layer, "right", 1, 0, new Array(len).fill("SS".slice(0, stripe.w ?? 1)), {
      S: stripe.c,
    });
  if (cuff) s.put("legs", cuffLayer, len - cuffRows, len - 1, cuff);
  return s;
}

/** A skirt (or a dress's or coat's lower half): waist rows on the body, then the outer legs. */
export function skirt(
  s,
  mat,
  { waist = 9, len = 5, hem = null, hemRows = 1, layer = "outer", open = null, under = true } = {},
) {
  const m = solid(mat);
  s.put("body", "base", waist, 11, m, { bottom: true, t0: waist, t1: 12 + len });
  s.put("legs", layer, 0, len - 1, m, { t0: waist - 12, t1: len });
  if (under) s.put("legs", "base", 0, Math.max(0, len - 2), m, { top: true, t0: -6, t1: 1 });
  if (hem) s.put("legs", layer, len - hemRows, len - 1, hem);
  if (open) s.stamp("legs", layer, "front", 0, 0, new Array(len).fill(open), {});
  return s;
}

export function socks(s, mat, { top = 6, to = 11, cuff = null } = {}) {
  s.put("legs", "base", top, to, mat, { bottom: true });
  if (cuff) s.put("legs", "outer", top, top, cuff);
  return s;
}

/**
 * Shoes and boots: `h` rows up the leg. `sole` is the bottom row, `toe` a lighter cap, `lace`
 * a zigzag up the front, `cuff` a turned-over top on the outer layer.
 */
export function shoes(
  s,
  mat,
  {
    h = 2,
    sole = null,
    toe = null,
    lace = null,
    cuff = null,
    cuffRows = 1,
    chunky = false,
    strap = null,
  } = {},
) {
  const m = solid(mat);
  const y = 12 - h;
  s.put("legs", "base", y, 11, m, { bottom: true, t0: y - 1 });
  if (chunky) s.put("legs", "outer", Math.max(y, 10), 11, m, { bottom: true });
  const lay = chunky ? "outer" : "base";
  if (toe) s.stamp("legs", lay, "front", 0, 10, ["TTTT", "TTTT"], { T: toe });
  if (sole) s.put("legs", lay, 11, 11, sole, { bottom: true });
  if (lace) {
    const n = Math.max(1, h - 2);
    const rows = [];
    for (let i = 0; i < n; i++) rows.push(i % 2 ? "...." : ".Ll.");
    s.stamp("legs", "base", "front", 0, y + (h > 2 ? 1 : 0), rows, {
      L: at(lace, 1),
      l: at(lace, 2),
    });
  }
  if (strap) s.put("legs", "outer", y, y, strap, { faces: ["front", "right", "left"] });
  if (cuff) s.put("legs", "outer", y, y + cuffRows - 1, cuff);
  return s;
}

/**
 * An open or closed jacket on the outer layer. `gap` is the open columns at the front
 * ("..XXXX.." keeps X clear), `skirt` rows of coat tails over the legs, `edge` a trim down the
 * opening and round the hem, `collar` hand-drawn rows laid over the shoulders.
 */
export function jacket(
  s,
  mat,
  {
    gap = "...XX...",
    to = 11,
    sleeve = 11,
    sleeveMat = null,
    sleeveLayer = "outer",
    tails = 0,
    edge = null,
    hem = null,
    cuff = null,
    collar = null,
    collarC = null,
    pocket = null,
  } = {},
) {
  const m = solid(mat);
  s.put("body", "outer", 0, to, m, { top: true, t1: to + tails });
  const clear = [...gap].map((ch) => (ch === "X" ? "-" : ".")).join("");
  s.stamp("body", "outer", "front", 0, 0, new Array(to + 1).fill(clear), {});
  if (sleeve) {
    s.put("arms", sleeveLayer, 0, sleeve - 1, sleeveMat ? solid(sleeveMat) : m, { top: true });
    if (sleeveLayer === "outer")
      s.put("arms", "base", 0, sleeve - 2, sleeveMat ? solid(sleeveMat) : m, { top: true });
  }
  if (tails) {
    s.put("legs", "outer", 0, tails - 1, m, { t0: -to, t1: tails });
    s.stamp("legR", "outer", "front", 3, 0, new Array(tails).fill("-"), {});
    s.stamp("legL", "outer", "front", 0, 0, new Array(tails).fill("-"), {});
  }
  if (hem) s.put("body", "outer", to, to, hem);
  if (hem) s.stamp("body", "outer", "front", 0, to, [clear], {});
  if (edge) {
    const l = gap.indexOf("X") - 1;
    const rr = gap.lastIndexOf("X") + 1;
    for (let y = 0; y <= to; y++) {
      if (l >= 0) s.cell("body", "outer", "front", l, y, solid(edge), { t: y / to });
      if (rr < 8 && rr > 0) s.cell("body", "outer", "front", rr, y, solid(edge), { t: y / to });
    }
  }
  if (cuff && sleeve) s.put("arms", "outer", sleeve - 1, sleeve - 1, cuff);
  if (pocket) {
    s.stamp("body", "outer", "front", 0, 8, ["Pp....Pp"], { P: at(pocket, 3), p: at(pocket, 4) });
  }
  if (collar)
    s.stamp("body", "outer", "front", 0, 0, collar, {
      C: collarC ?? mat,
      c: at(typeof collarC === "string" ? collarC : "#555555", 3),
      "-": null,
    });
  return s;
}

/** A pulled-up hood with the face showing. `open` is the 8 columns by 8 rows of the front. */
export function hood(s, mat, { lining = null, open = null, neck = true, back = 0 } = {}) {
  const m = solid(mat);
  s.put("head", "outer", 0, 7, m, { top: true });
  const hole = open ?? ["........", ...new Array(7).fill(".------.")];
  s.stamp("head", "outer", "front", 0, 0, hole, {});
  if (lining) {
    s.put("head", "base", 0, 7, cloth(lining, { lift: 1 }), {
      faces: ["right", "left", "back"],
      top: true,
      bottom: true,
    });
  }
  if (neck) {
    s.put("body", "outer", 0, 0, m, { top: true });
    s.stamp("body", "outer", "front", 2, 0, ["----"], {});
  }
  if (back)
    s.stamp("body", "outer", "back", 1, 0, ["HHHHHH", "HHHHHH", ".HHHH."].slice(0, back), { H: m });
  return s;
}

/** A hood lying down the back, with its rim round the neck. */
export function hoodDown(s, mat, { lining = "#333333" } = {}) {
  const l = R(lining);
  s.put("body", "outer", 0, 0, mat, { top: true });
  s.stamp("body", "outer", "front", 0, 0, ["mm----mm", "m......m"], { m: mat });
  s.stamp("body", "outer", "back", 0, 0, ["mLllllLm", "mmLllLmm", ".mmmmmm.", "..mmmm.."], {
    m: mat,
    L: at(l, 3),
    l: at(l, 4),
  });
  return s;
}

/** A band round the waist with a buckle. */
export function belt(s, color, { y = 9, layer = "base", buckle = "#D9B354", w = 2 } = {}) {
  s.put("body", layer, y, y, cloth(color, { tex: "leather", fall: 0 }));
  if (buckle)
    s.stamp("body", layer, "front", 3, y, ["Bb".slice(0, w)], {
      B: pin(buckle, 1),
      b: pin(buckle, 3),
    });
  return s;
}

/** A scarf wound round the neck, its ends hanging at the front. */
export function scarf(
  s,
  mat,
  { end = 5, x = 5, w = 2, fringe = null, rows = 2, chin = false } = {},
) {
  const m = solid(mat);
  s.put("body", "outer", 0, rows - 1, m, { top: true, t0: -1, t1: 2 });
  if (chin) s.put("head", "outer", 7, 7, m);
  if (end) {
    s.stamp("body", "outer", "front", x, rows, new Array(end).fill("m".repeat(w)), { m });
    if (fringe) s.stamp("body", "outer", "front", x, rows + end, ["f".repeat(w)], { f: fringe });
  }
  return s;
}

/** A backpack: pack on the back, straps over the front. */
export function backpack(
  s,
  color,
  { strap = null, pocket = null, x = 1, y = 1, w = 6, h = 9, clasp = "#D9B354" } = {},
) {
  const c = R(color);
  const st = R(strap ?? color);
  const mid = "a".repeat(w - 2);
  const rows = [`.${"h".repeat(w - 2)}.`, `h${mid}b`];
  for (let i = 0; i < h - 3; i++) rows.push(`a${mid}c`);
  rows.push(`b${"c".repeat(w - 2)}d`);
  s.stamp("body", "outer", "back", x, y, rows, {
    h: at(c, 0),
    a: cloth(c, { fold: 0 }),
    b: at(c, 2),
    c: at(c, 3),
    d: at(c, 5),
  });
  if (pocket) {
    const p = R(pocket);
    s.stamp(
      "body",
      "outer",
      "back",
      x + 1,
      y + h - 5,
      ["llll", "pppp", "pppq", "qqqq"].map((r) => r.slice(0, w - 2)),
      { l: at(p, 4), p: at(p, 2), q: at(p, 3) },
    );
    s.stamp("body", "outer", "back", x + 2, y + 2, ["kk"], { k: pin(clasp, 1) });
  }
  s.stamp(
    "body",
    "outer",
    "front",
    0,
    0,
    [".S....S.", ".S....S.", ".S....S.", ".s....s.", ".s....s.", "s......s"],
    { S: at(st, 2), s: at(st, 3) },
  );
  for (const x0 of [1, 6])
    for (let z = 0; z < 4; z++) s.cell("body", "outer", "top", x0, z, at(st, 1));
  return s;
}

/** A bag on a strap that crosses the chest and back, resting on one hip. */
export function satchel(s, color, { strap = null, clasp = "#D9B354", side = "left" } = {}) {
  const c = R(color);
  const st = R(strap ?? color);
  const L = side === "left";
  const line = (f, flip) => {
    for (let y = 0; y < 9; y++) {
      const x = 1 + Math.round(y * 0.7);
      s.stamp("body", "outer", f, flip ? 7 - x : x, y, ["s"], { s: at(st, y < 4 ? 2 : 3) });
    }
  };
  line("front", !L);
  line("back", L);
  s.stamp("body", "outer", side, 0, 7, ["hhhh", "aaab", "akab", "bbbc"], {
    h: at(c, 1),
    a: at(c, 2),
    b: at(c, 3),
    c: at(c, 4),
    k: pin(clasp, 1),
  });
  s.stamp(
    "body",
    "outer",
    "front",
    L ? 6 : 0,
    7,
    L ? ["hh", "aa", "ab", "bb"] : ["hh", "aa", "ba", "bb"],
    { h: at(c, 0), a: at(c, 2), b: at(c, 3) },
  );
  return s;
}

/** An apron with a bib, on the outer layer so it stands off the clothes. */
export function apron(
  s,
  color,
  { bib = 3, len = 4, strap = null, pocket = null, back = true } = {},
) {
  const m = solid(color);
  const st = strap ?? color;
  const rows = [];
  for (let y = 0; y < 12; y++) rows.push(y < bib ? "........" : y < 7 ? ".mmmmmm." : "mmmmmmmm");
  s.stamp("body", "outer", "front", 0, 0, rows, { m });
  s.stamp("body", "outer", "front", 0, 0, new Array(bib).fill(".s....s."), { s: at(st, 2) });
  s.put("legs", "outer", 0, len - 1, m, { faces: ["front"], t0: -10, t1: len });
  if (back) {
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      [
        "..s..s..",
        "..s..s..",
        "...ss...",
        "...ss...",
        "..s..s..",
        ".s....s.",
        "s......s",
        "sssKKsss",
        "...kk...",
      ],
      { s: at(st, 2), K: at(st, 1), k: at(st, 3) },
    );
    for (const f of ["left", "right"])
      s.stamp("body", "outer", f, 0, 7, ["ssss"], { s: at(st, 3) });
  }
  if (pocket)
    s.stamp("body", "outer", "front", 2, 8, ["pppp", "qqqq", "qqqr"], {
      p: at(pocket, 4),
      q: at(pocket, 2),
      r: at(pocket, 3),
    });
  return s;
}

/** A cape down the back, over the shoulders, with a clasp. */
export function cape(
  s,
  mat,
  { len = 9, edge = null, clasp = "#D9B354", shoulders = 2, lining = null } = {},
) {
  const m = solid(mat);
  s.put("body", "outer", 0, 11, m, { faces: ["back"], top: true, t1: 12 + len });
  s.put("body", "outer", 0, 11, m, { faces: ["right", "left"], t1: 12 + len });
  s.stamp("body", "outer", "front", 0, 0, ["mm....mm", "m......m"].slice(0, shoulders), { m });
  if (lining)
    for (const x of [0, 7])
      for (let y = 2; y < 12; y++)
        s.cell("body", "outer", "front", x, y, cloth(lining, { lift: 1 }));
  s.put("legs", "outer", 0, len - 1, m, { faces: ["back"], t0: -12, t1: len });
  if (edge) s.put("legs", "outer", len - 1, len - 1, edge, { faces: ["back"] });
  if (shoulders) s.put("arms", "outer", 0, shoulders - 1, m, { top: true });
  if (edge && shoulders) s.put("arms", "outer", shoulders - 1, shoulders - 1, edge);
  if (clasp)
    s.stamp("body", "outer", "front", 2, 0, ["kccK"], {
      k: pin(clasp, 1),
      K: pin(clasp, 3),
      c: at(clasp, 4),
    });
  return s;
}

/** Gloves or mittens over the hands. */
export function gloves(s, mat, { from = 10, layer = "base", cuff = null } = {}) {
  s.put("arms", layer, from, 11, mat, { bottom: true });
  if (cuff) s.put("arms", "outer", from, from, cuff);
  return s;
}

// ---------------------------------------------------------------------------------------------
// Things on heads.

/** A knitted hat pulled down to `rows`, with a turned-up brim. */
export function beanie(s, mat, { rows = 4, brim = null, brimRows = 2, pom = null } = {}) {
  s.put("head", "outer", 0, rows - 1, mat, { top: true });
  if (brim)
    s.put("head", "outer", rows - brimRows, rows - 1, brim, { t0: rows - brimRows - 1, t1: rows });
  if (pom) bun(s, pom, 2, 2, { size: 4 });
  return s;
}

/** A cap with a peak; `back` turns it round. */
export function cap(
  s,
  color,
  { peak = null, back = false, rows = 3, button = null, panel = null } = {},
) {
  const c = R(color);
  const p = R(peak ?? color);
  s.put(
    "head",
    "outer",
    0,
    rows - 1,
    cloth(c, {
      fold: 0,
      tex: (k) => (k.face !== "top" && k.fx === 4 && k.face !== "front" ? 0.8 : 0),
    }),
    { top: true },
  );
  if (panel) s.stamp("head", "outer", "front", 1, 0, [".pppp.", "pppppp"], { p: panel });
  s.stamp("head", "outer", back ? "back" : "front", 0, rows - 1, ["hppppppq", "qqqqqqqq"], {
    h: at(p, 1),
    p: at(p, 2),
    q: at(p, 4),
  });
  if (back) {
    s.stamp("head", "outer", "front", 2, rows - 2, [".--.", "----"], {});
    s.stamp("head", "outer", "front", 2, rows - 1, ["ssss"], { s: at(p, 4) });
  }
  if (button) s.stamp("head", "outer", "top", 3, 3, ["bb", "bb"], { b: at(button, 1) });
  return s;
}

/** A brimmed hat: crown rows, band, and a brim that sticks out as a full bright ring. */
export function brimHat(s, mat, { crown = 3, band = null, brimMat = null } = {}) {
  s.put("head", "outer", 0, crown, mat, { top: true });
  if (band) s.put("head", "outer", crown - 1, crown - 1, band, { t0: crown - 3, t1: crown });
  s.put("head", "outer", crown, crown, brimMat ?? mat, { t0: crown + 1, t1: crown + 3 });
  return s;
}

/** Headphones: a band over the crown and two cups. */
export function headphones(s, color, { glow = null, pad = "#2B2B33", mic = false } = {}) {
  const c = R(color);
  for (let x = 0; x < 8; x++)
    for (const z of [3, 4]) s.cell("head", "outer", "top", x, z, at(c, z === 3 ? 2 : 1));
  for (const f of ["right", "left"]) {
    s.stamp("head", "outer", f, 2, 0, [".ab.", ".ab.", "cabc", "paap", "pggp", "pbbp", ".pp."], {
      a: at(c, 1),
      b: at(c, 3),
      c: at(c, 2),
      p: at(pad, 3),
      g: glow ? pin(glow, 1) : at(c, 2),
    });
  }
  if (mic)
    s.stamp("head", "outer", "right", 6, 5, ["m.", ".mm", "...M"], { m: at(pad, 2), M: at(c, 0) });
  return s;
}

/** Glasses on the outer layer: two frames, a bridge and arms round the sides. */
export function glasses(
  s,
  color,
  { rows = ["F..FF..F", "F......F", ".ff..ff."], y = 4, lens: lensC = null } = {},
) {
  const c = R(color);
  s.stamp("head", "outer", "front", 0, y, rows, {
    F: pin(c, 2),
    f: pin(c, 4),
    g: pin(lensC ?? "#CFE6EE", 1),
    G: pin(lensC ?? "#CFE6EE", 3),
  });
  s.stamp("head", "outer", "right", 4, y, ["ffff"], { f: at(c, 3) });
  s.stamp("head", "outer", "left", 0, y, ["ffff"], { f: at(c, 3) });
  return s;
}

/** A bandana, mask or snood over the lower face. */
export function mask(s, mat, { y = 5, round = true, layer = "outer" } = {}) {
  s.put("head", layer, y, 7, mat, round ? {} : { faces: ["front"] });
  return s;
}

/** A circlet of flowers and leaves round the head. */
export function flowerCrown(s, leaf, blooms, { y = 1 } = {}) {
  const l = R(leaf);
  s.put("head", "outer", y, y + 1, (c) => {
    const k = (((c.x + 40) % 4) + 4) % 4;
    const b = R(blooms[Math.floor((c.x + 40) / 4) % blooms.length]);
    if (c.y === y)
      return k === 0 ? { r: b, i: 1 } : k === 1 ? { r: b, i: 2 } : { r: l, i: k === 2 ? 1 : 3 };
    return k === 0
      ? { r: b, i: 3 }
      : k === 1
        ? { r: ramp("#F5C542"), i: 1 }
        : k === 3
          ? { r: l, i: 2 }
          : null;
  });
  return s;
}

/** A hijab: wrapped round the face, draped over the shoulders, chest and back. */
export function hijab(
  s,
  mat,
  { front = "56776543", back = "78888887", side = 5, under = null, pin: brooch = null } = {},
) {
  const m = solid(mat);
  s.put("head", "base", 0, 7, m, { top: true, bottom: true });
  s.stamp(
    "head",
    "base",
    "front",
    0,
    2,
    ["..SSSS..", ".SSSSSS.", ".SSSSSS.", ".SSSSSS.", ".SSSSSS.", "..SSSS.."],
    { S: flesh(s.tone) },
  );
  if (under) s.stamp("head", "base", "front", 2, 2, ["uuuu"], { u: at(under, 3) });
  s.put("head", "outer", 0, 7, m, { top: true });
  s.stamp("head", "outer", "front", 0, 1, ["..----..", ...new Array(6).fill(".------.")], {});
  const drape = (f, l) =>
    lens(l, f === "front" || f === "back" ? 8 : 4).forEach((n, x) => {
      for (let y = 0; y < n; y++) {
        const fold = Math.sin((f === "front" ? x * 1.1 - y * 1.3 : x * 1.4 + y * 0.8) + 1) * 0.9;
        const base = m({
          part: "body",
          layer: "outer",
          face: f,
          fx: x,
          y,
          fw: 8,
          x,
          mx: x,
          t: y / 8,
          seed: s.seed,
        });
        if (base)
          s.cell("body", "outer", f, x, y, { ...base, i: base.i + fold + (y === n - 1 ? 0.7 : 0) });
      }
    });
  drape("front", front);
  drape("back", back);
  drape("right", side);
  drape("left", side);
  s.put("body", "outer", 0, 0, m, { top: true });
  if (brooch) s.stamp("body", "outer", "front", 5, 1, ["p"], { p: pin(brooch, 1) });
  return s;
}

/** A small bow of ribbon: two loops and a knot. */
export function bow(s, color, part, layer, face, x, y, { big = false } = {}) {
  const c = R(color);
  s.stamp(part, layer, face, x, y, big ? ["ab.ba", "bcdcb", "c.d.c"] : ["adb", "c.c"], {
    a: at(c, 0),
    b: at(c, 2),
    c: at(c, 3),
    d: at(c, 4),
  });
  return s;
}

/** Ears drawn on a hood's top corners: "cat", "bear", "fox", "bunny" or "mouse". */
export function ears(s, color, inner, kind = "cat") {
  const c = R(color);
  const pal = { e: at(c, 1), E: at(c, 4), i: at(inner, 1), j: at(inner, 3), h: at(c, 0) };
  const shapes = {
    cat: { front: ["he....he", "hiE..eiE", "ejE..ejE"], top: ["ee....ee", "eE....eE"] },
    bear: { front: ["hhe..hhe", "hiE..hiE", "eEE..eEE"], top: ["hhe..hhe", "eeE..eeE"] },
    fox: { front: ["EE....EE", "hiE..hiE", "ejjEEjjE"], top: ["EE....EE", "EE....EE"] },
    bunny: {
      front: [".hiE.hiE", ".hiE.hiE", ".hjE.hjE", ".eE..eE."],
      top: [".hiE.hiE", ".hiE.hiE", ".hiE.hiE", ".hiE.hiE", ".eE..eE."],
    },
    mouse: { front: ["hii..iih", "hjj..jjh", "EEE..EEE"], top: ["hhh..hhh", "hhh..hhh"] },
  }[kind];
  s.stamp("head", "outer", "front", 0, 0, shapes.front, pal);
  s.stamp("head", "outer", "top", 0, 8 - shapes.top.length, shapes.top, pal);
  if (kind !== "bunny") {
    s.stamp("head", "outer", "right", 7, 0, ["e", "E", "E"], pal);
    s.stamp("head", "outer", "left", 0, 0, ["e", "E", "E"], pal);
  }
  return s;
}
