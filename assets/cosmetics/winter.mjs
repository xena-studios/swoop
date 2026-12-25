// The Winter collection's art, four texels to a model pixel: capes are painted 40 x 64 (their
// back, seen from behind the player), wings 64 x 64 (the left one, its root at the right edge).
// art.mjs turns these into textures and icons. A pixel is [r, g, b], or null where a wing has
// a gap. Seeded, so the same code always paints the same pixels.
//
// To put a picture on a cape instead, leave this file out of it: any 2:1 PNG up to 1024 x 512 in
// Minecraft's cape layout works as the catalog's `texture` (docs/cosmetics.md).

export const CAPE_W = 40;
export const CAPE_H = 64;
export const WING = 64;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const pal = (s) => s.split(" ").map((h) => hex(`#${h}`));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pixel-art gradients: a few flat colours with an ordered 4 x 4 dither where they meet.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);
const step = (p, t, x, y, dither = 0.55) => p[Math.round(clamp(clamp(t) * (p.length - 1) + BAYER[(y & 3) * 4 + (x & 3)] * dither, 0, p.length - 1))];

class Paint {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  put(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
  at(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x];
  }
  fill(f) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.put(x, y, f(x, y, this.at(x, y)));
    return this;
  }
  /** Rows of characters at (x0, y0), a colour for each ('.' is empty). */
  stamp(x0, y0, rows, map) {
    rows.forEach((r, y) => [...r].forEach((c, x) => map[c] && this.put(x0 + x, y0 + y, map[c])));
    return this;
  }
  /** A line with a colour, or a function of how far along it is. */
  line(x0, y0, x1, y1, c) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.put(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, typeof c === "function" ? c(i / n) : c);
    return this;
  }
}

const SNOW = pal("FFFFFF F3F8FD DDE9F5 BBD0E6 93AECC");
const ICE = pal("FFFFFF E2F6FF B5E2F8 7DC2E8 4A97CB 2C6C9F 1A4672");
const NIGHT = pal("0C1130 111842 182255 213070 2E4189 4059A4");
const PINE = pal("8CC59B 5C9C74 3C7A58 285C43 1A4132 102C24");
const LOG = pal("D09A66 A97345 855532 643D24 452818");
const GOLD = pal("FFF7D1 FFE08A FFBF55 E08E33");

/** Stars: single pixels, and a few with a glow. */
function stars(p, seed, n, bottom) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * p.w);
    const y = Math.floor(r() * bottom);
    const big = i % 6 === 0;
    p.put(x, y, big ? hex("#FFFFFF") : mix(p.at(x, y) ?? NIGHT[0], hex("#E8F0FF"), 0.45 + r() * 0.5));
    if (big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.put(x + dx, y + dy, mix(p.at(x + dx, y + dy) ?? NIGHT[0], hex("#BFD2FF"), 0.45));
  }
}
/** Snow on the ground: a soft drift with its light edge and blue shade. */
function drift(p, top, colours = SNOW) {
  p.fill((x, y, c) => {
    const t = top(x);
    if (y < t) return c;
    return y - t < 1 ? colours[0] : step(colours, 0.1 + (y - t) / 26, x, y);
  });
}
/** A pine with snow on its boughs: `x` its trunk, `y` its foot, `h` tall. */
function pine(p, x, y, h, { dark = 0, snow = 1 } = {}) {
  const tiers = Math.max(3, Math.round(h / 5));
  p.line(x, y - 2, x, y, LOG[4]);
  for (let row = 0; row < h - 2; row++) {
    const t = row / (h - 2);
    const tier = (t * tiers) % 1;
    const half = (0.18 + t * 0.82) * h * 0.3 * (0.5 + tier * 0.5);
    for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
      const edge = Math.abs(dx) / Math.max(1, half);
      const lit = dx < 0 ? 0 : 0.28;
      let c = step(PINE, 0.2 + lit + tier * 0.35 + dark, x + dx, row);
      // The start of each tier holds the snow, thicker on the lit side.
      if (snow && tier < 0.34 + (dx < 0 ? 0.12 : 0) && edge > 0.25 - (dx < 0 ? 0.2 : 0) && row > 1) c = SNOW[dx < 0 ? 0 : 2];
      p.put(x + dx, y - h + row + 1, dark > 0.3 ? mix(c, NIGHT[2], 0.45) : c);
    }
  }
  p.put(x, y - h, snow ? SNOW[0] : PINE[1]);
}
/** A snowflake with six arms and side branches. */
function snowflake(p, cx, cy, r, c, shade) {
  for (let a = 0; a < 6; a++) {
    const an = (a * Math.PI) / 3 + Math.PI / 6;
    const dx = Math.cos(an);
    const dy = Math.sin(an);
    if (shade) p.line(cx + 1, cy + 1, cx + dx * r + 1, cy + dy * r + 1, shade);
  }
  for (let a = 0; a < 6; a++) {
    const an = (a * Math.PI) / 3 + Math.PI / 6;
    const dx = Math.cos(an);
    const dy = Math.sin(an);
    p.line(cx, cy, cx + dx * r, cy + dy * r, c);
    if (r < 4) continue;
    for (const at of r > 8 ? [0.45, 0.72] : [0.6])
      for (const s of [-1, 1]) {
        const b = an + (s * Math.PI) / 3;
        const l = r * (at > 0.6 ? 0.26 : 0.36);
        p.line(cx + dx * r * at, cy + dy * r * at, cx + dx * r * at + Math.cos(b) * l, cy + dy * r * at + Math.sin(b) * l, c);
      }
  }
}

const cape = (draw) => () => {
  const p = new Paint(CAPE_W, CAPE_H);
  draw(p);
  return p;
};
export const capes = {
  // Frost on a window: large flakes, and ice creeping in from the edges.
  "cape-frost": cape((p) => {
    p.fill((x, y) => step(ICE.slice(1, 6), 0.12 + (y / 64) * 0.75 + Math.sin(x * 0.35 + y * 0.12) * 0.05, x, y));
    snowflake(p, 13, 17, 11, ICE[0], ICE[4]);
    snowflake(p, 29, 36, 9, ICE[0], ICE[5]);
    snowflake(p, 11, 45, 6, ICE[1], ICE[5]);
    snowflake(p, 32, 11, 4, ICE[1], ICE[4]);
    snowflake(p, 22, 55, 3, ICE[1], null);
    const r = rng(5);
    for (let i = 0; i < 26; i++) p.put(r() * 40, r() * 62, ICE[r() < 0.5 ? 0 : 1]);
    // Ferns of ice up from the hem and in from the sides.
    for (let i = 0; i < 11; i++) {
      const x = i * 4 + r() * 2;
      const h = 4 + r() * 9;
      const lean = (r() - 0.5) * 5;
      p.line(x, 63, x + lean, 63 - h, ICE[0]);
      for (let k = 2; k < h; k += 2) for (const s of [-1, 1]) p.line(x + (lean * k) / h, 63 - k, x + (lean * k) / h + s * (h - k) * 0.4, 63 - k - (h - k) * 0.35, ICE[1]);
    }
    p.fill((x, y, c) => (y > 61 ? ICE[0] : (x === 0 || x === 39) && y % 5 < 3 ? ICE[1] : c));
  }),
  // Snow coming down on a clear night, over hills and a line of far pines.
  "cape-snowfall": cape((p) => {
    p.fill((x, y) => step(NIGHT, (y / 64) * 1.05, x, y));
    stars(p, 3, 16, 30);
    p.fill((x, y, c) => (y > 43 + Math.sin(x * 0.16 + 1) * 3 ? step(pal("36497F 2B3C70 223161"), (y - 42) / 14, x, y) : c));
    for (const [x, y, h] of [[4, 49, 9], [9, 50, 12], [15, 49, 8], [27, 50, 10], [33, 49, 14], [38, 50, 9]]) pine(p, x, y, h, { dark: 0.5 });
    drift(p, (x) => 50 + Math.sin(x * 0.17) * 2.4 + Math.sin(x * 0.41 + 2) * 0.8);
    const r = rng(12);
    // Near flakes are larger; the smallest are half lost in the dark.
    for (let i = 0; i < 54; i++) {
      const x = Math.floor(r() * 40);
      const y = Math.floor(r() * 52);
      if (i < 5) {
        p.stamp(x - 1, y - 1, [".w.", "www", ".w."], { w: SNOW[0] });
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.put(x + dx, y + dy, mix(p.at(x + dx, y + dy) ?? NIGHT[2], SNOW[1], 0.35));
      } else if (i < 16) p.stamp(x, y, ["ww", "wv"], { w: SNOW[0], v: SNOW[2] });
      else p.put(x, y, i % 2 ? SNOW[1] : mix(p.at(x, y) ?? NIGHT[2], SNOW[1], 0.5));
    }
  }),
  // A pine wood at dusk, three trees deep, under snow.
  "cape-evergreen": cape((p) => {
    p.fill((x, y) => step(pal("12284A 1B3C62 28557C 3E7596 6A9DB2 A3C4C9"), y / 40, x, y));
    stars(p, 8, 12, 18);
    p.fill((x, y, c) => (y > 26 + Math.abs(((x + 7) % 26) - 13) * 0.6 ? step(pal("7FA7B8 5F8CA3"), (y - 26) / 14, x, y) : c));
    for (let i = 0; i < 9; i++) pine(p, i * 5 - 1, 41 + (i % 2), 11 + ((i * 7) % 5), { dark: 0.42 });
    drift(p, (x) => 41 + Math.sin(x * 0.2) * 1.5, pal("D5E4EE BBD0E0 9CB8CF"));
    for (const [x, y, h] of [[2, 50, 21], [36, 51, 24], [19, 47, 17]]) pine(p, x, y, h, { dark: 0.12 });
    drift(p, (x) => 50 + Math.sin(x * 0.19 + 3) * 1.6, pal("F3F8FD DDE9F5 BBD0E6"));
    pine(p, 12, 59, 31);
    pine(p, 29, 61, 25);
    drift(p, (x) => 58.5 + Math.sin(x * 0.24 + 1) * 1.5);
  }),
  // The northern lights over a white ridge.
  "cape-aurora": cape((p) => {
    p.fill((x, y) => step(NIGHT.slice(0, 5), y / 60, x, y));
    stars(p, 21, 26, 46);
    const lights = pal("D9FFE9 8FF5C2 4FDDA6 34B4A6 4B86C6 7466CC 8F5CC0");
    // Three curtains, each hanging up from a waving hem: bright and green there, violet above.
    for (const [base, amp, tall, seed, f] of [[23, 5, 21, 1, 0.13], [37, 4, 17, 4, 0.16], [47, 2.5, 11, 9, 0.21]]) {
      const r = rng(seed);
      let ray = 1;
      for (let x = 0; x < 40; x++) {
        if (x % 2 === 0) ray = 0.55 + r() * 0.45;
        const hem = base + Math.sin(x * f + seed) * amp - x * 0.18 + 3;
        const h = tall * ray;
        for (let k = 0; k < h; k++) {
          const t = k / h;
          const y = Math.round(hem - k);
          const strength = (t < 0.08 ? 0.8 : 1 - t) * 0.95;
          const under = p.at(x, y);
          if (under) p.put(x, y, mix(under, step(lights, t * 1.05, x, y), clamp(strength + BAYER[(y & 3) * 4 + (x & 3)] * 0.16)));
        }
      }
    }
    // The ridge: rock with snow on the side the light falls on.
    const ridge = (x) => 50 - Math.max(9 - Math.abs(x - 10) * 0.75, 13 - Math.abs(x - 28) * 0.9, 0) + (x % 5 === 0 ? 1 : 0);
    p.fill((x, y, c) => {
      const t = ridge(x);
      if (y < t) return c;
      const peak = x < 19 ? 10 : 28;
      const lit = x < peak + Math.sin(y * 0.9) * 1.6;
      const snowLine = 5 + ((x * 7) % 4);
      if (y - t < snowLine) return lit ? SNOW[0] : SNOW[3];
      return lit ? hex("#4B5F96") : hex("#2A376B");
    });
    drift(p, (x) => 55 + Math.sin(x * 0.2 + 2) * 1.8, pal("F3F8FD CDEBE6 A9D3DA 86AFCB"));
  }),
  // A knitted jumper, stitch by stitch: each stitch is two texels square.
  "cape-fair-isle": cape((p) => {
    const R = pal("DC5A55 B93A3C 8E272D");
    const W = pal("FFFFFF EFE8DC CDC3B4");
    const G = pal("4F8D6B 2F6A4C 1D4835");
    const star = ["....w.....", "..w.w.w...", "...www....", ".w..w..w..", "wwwwwwwww.", ".w..w..w..", "...www....", "..w.w.w...", "....w.....", ".........."];
    const tree = ["....g.....", "...ggg....", "...ggg....", "..ggggg...", "..ggggg...", ".ggggggg..", "....r....."];
    const yarn = (x, y) => {
      if (y < 2) return y ? R : W;
      if (y < 4) return (x + y) % 2 ? W : R;
      if (y < 5) return R;
      if (y < 15) return star[y - 5][x % 10] === "w" ? W : R;
      if (y < 16) return R;
      if (y < 17) return x % 2 ? W : G;
      if (y < 18) return W;
      if (y < 25) return { g: G, r: R }[tree[y - 18][x % 10]] ?? W;
      if (y < 26) return W;
      if (y < 27) return x % 2 ? W : G;
      if (y < 30) return (x + (y - 27)) % 4 < 1 || (x - (y - 27) + 40) % 4 < 1 ? W : R;
      return x % 2 ? G : W; // the ribbed hem
    };
    p.fill((x, y) => {
      const c = yarn(x >> 1, y >> 1);
      const a = x & 1;
      const b = y & 1;
      return c[a + b === 0 ? 0 : a + b === 2 ? 2 : 1];
    });
  }),
  // Icicles hanging from a snowed-in roof, with a cold night behind.
  "cape-icicle": cape((p) => {
    p.fill((x, y) => step(pal("3E78AE 2C5F95 204A7C 173762 10274A"), y / 58, x, y));
    const r = rng(31);
    for (let i = 0; i < 24; i++) p.put(r() * 40, 24 + r() * 40, i % 3 ? mix(ICE[5], ICE[2], 0.5) : ICE[1]);
    snowflake(p, 9, 54, 3, ICE[3], null);
    snowflake(p, 31, 57, 3, ICE[3], null);
    let x = -1;
    let i = 0;
    while (x < 40) {
      const w = 3 + Math.floor(r() * 3);
      const len = [30, 14, 38, 20, 26, 12, 34, 18][i++ % 8] + Math.floor(r() * 5);
      for (let y = 0; y < len; y++) {
        const half = (w / 2) * (1 - (y / len) ** 1.6) + 0.35;
        const ripple = Math.sin(y * 0.9) * 0.25;
        for (let dx = 0; dx < w; dx++) {
          const q = (dx + 0.5 - w / 2) / Math.max(0.5, half + ripple);
          if (Math.abs(q) > 1) continue;
          const shade = q < -0.35 ? 0 : q < 0.2 ? 0.22 + (y / len) * 0.2 : 0.52 + (y / len) * 0.2;
          p.put(x + dx, 9 + y, step(ICE, shade, x + dx, y, 0.35));
        }
      }
      p.put(x + w / 2 - 0.5, 9 + len, ICE[0]);
      x += w + (i % 3 === 0 ? 1 : 0);
    }
    p.fill((px, y, c) => {
      const edge = 10 + Math.sin(px * 0.45) * 1.8 + Math.sin(px * 1.1 + 1) * 0.9;
      return y < edge ? step(SNOW, y < edge - 2 ? 0.05 + (y / 14) * 0.3 : 0.6, px, y) : c;
    });
  }),
  // Someone's home, with the light on.
  "cape-cabin": cape((p) => {
    p.fill((x, y) => step(NIGHT, y / 50, x, y));
    stars(p, 40, 24, 30);
    // The moon.
    p.fill((x, y, c) => {
      const d = Math.hypot(x + 0.5 - 9, y + 0.5 - 10);
      if (d < 4.6) return Math.hypot(x + 0.5 - 11.5, y + 0.5 - 8.5) < 3.6 ? mix(c, SNOW[2], 0.12) : step(pal("FFFDF0 F4EBCB"), d / 5, x, y);
      return d < 7 ? mix(c, hex("#F4EBCB"), 0.12) : c;
    });
    p.fill((x, y, c) => (y > 37 + Math.sin(x * 0.2 + 4) * 2 ? step(pal("36497F 2B3C70"), (y - 36) / 10, x, y) : c));
    pine(p, 4, 50, 22, { dark: 0.15 });
    pine(p, 37, 47, 17, { dark: 0.3 });
    // Smoke, curling up from the chimney.
    for (const [x, y, s] of [[29, 20, 2], [30, 17, 2], [28, 13, 3], [30, 9, 3], [33, 5, 3]])
      p.fill((px, py, c) => (Math.hypot(px - x, py - y) < s ? mix(c, hex("#C6D0E6"), 0.42 - (20 - y) * 0.016) : c));
    for (let y = 22; y < 32; y++) for (let x = 27; x < 32; x++) p.put(x, y, step(pal("9A8F8A 7A706D 5B5353"), (x - 27) / 5 + ((y >> 1) % 2 ? 0.25 : 0), x, y, 0));
    for (let x = 26; x < 33; x++) p.put(x, 21, SNOW[0]);
    // The walls, log on log.
    for (let y = 36; y < 53; y++)
      for (let x = 10; x < 35; x++) {
        const row = (y - 36) % 4;
        p.put(x, y, row === 3 ? LOG[4] : LOG[row + (x > 26 ? 1 : 0)]);
      }
    for (let y = 36; y < 53; y += 4) for (const x of [9, 35]) p.stamp(x, y, ["l", "m", "l"], { l: LOG[2], m: LOG[0] });
    // Two windows and a door with a wreath.
    for (const x0 of [12, 28]) {
      for (let y = 40; y < 47; y++) for (let x = x0; x < x0 + 6; x++) p.put(x, y, x === x0 || x === x0 + 5 || y === 40 || y === 46 ? LOG[4] : GOLD[(x - x0 + y) % 5 === 0 ? 0 : 1]);
      for (let y = 41; y < 46; y++) p.put(x0 + 2 + (y % 1), y, y === 43 ? LOG[3] : LOG[3]);
      for (let x = x0 + 1; x < x0 + 5; x++) p.put(x, 43, LOG[3]);
      for (let x = x0 - 0; x < x0 + 6; x++) p.put(x, 47, SNOW[0]);
    }
    for (let y = 41; y < 53; y++) for (let x = 20; x < 26; x++) p.put(x, y, x === 20 || x === 25 || y === 41 ? LOG[4] : pal("8E2F31 732428")[x > 22 ? 1 : 0]);
    p.stamp(21, 43, [".gg.", "g..g", "g..g", ".rr."], { g: PINE[1], r: hex("#F2504E") });
    p.put(24, 48, GOLD[1]);
    // The roof, deep in snow, with icicles at the eaves.
    for (let y = 24; y < 37; y++) {
      const half = (y - 23) * 1.28;
      for (let x = Math.round(22.5 - half); x <= Math.round(22.5 + half); x++) {
        const top = y - 24 - Math.max(0, Math.abs(x - 22.5) / 1.28 - 1);
        p.put(x, y, top < 0.8 ? SNOW[0] : step(SNOW, 0.08 + (top / 12) * 0.45 + (x > 23 ? 0.2 : 0), x, y));
      }
    }
    for (let x = 7; x < 39; x++) p.put(x, 37, x % 3 === 0 ? ICE[2] : LOG[4]);
    for (let x = 7; x < 39; x += 3) p.line(x, 37, x, 38 + (x % 2), ICE[1]);
    drift(p, (x) => 53 + Math.sin(x * 0.18 + 2) * 1.2);
    // The light from the windows and the path to the door.
    p.fill((x, y, c) => {
      if (y < 53) return c;
      const lit = Math.max(0, 1 - Math.abs(x - 14.5) / (4 + (y - 53) * 0.6), 1 - Math.abs(x - 30.5) / (4 + (y - 53) * 0.6)) * (1 - (y - 53) / 11);
      return lit > 0.12 ? mix(c, GOLD[2], Math.round(lit * 4) / 9) : c;
    });
    for (let y = 53; y < 64; y++) for (let x = 0; x < 3 + (y - 53) * 0.45; x++) p.put(21 + x - (y - 53) * 0.2 + Math.sin(y * 0.5), y, (x + y) % 3 ? SNOW[3] : SNOW[2]);
  }),
  // A snowy owl's back: rows of soft feathers, barred with grey.
  "cape-snow-owl": cape((p) => {
    const O = pal("FFFFFF FAF6EE EFE8DC DCD2C2 BDB09D");
    const B = pal("8E8272 6C6155 4C443B");
    p.fill(() => O[3]);
    // From the hem up, so each row lies over the one below it.
    for (let row = 9; row >= 0; row--)
      for (let i = -1; i < 6; i++) {
        const cx = i * 8 + (row % 2 ? 4 : 0) + 3.5;
        const top = row * 6.6 - 4;
        for (let y = 0; y < 13; y++)
          for (let dx = -4; dx < 5; dx++) {
            const half = y < 7 ? 4.2 : Math.sqrt(Math.max(0, 1 - ((y - 7) / 5.6) ** 2)) * 4.2;
            if (Math.abs(dx) > half) continue;
            const edge = half - Math.abs(dx) < 0.9 || y > 11;
            let c = O[edge ? (dx < 0 ? 2 : 4) : dx < -1 ? 0 : dx < 2 ? 1 : 2];
            // The bar: a chevron near the tip, darker down the back's middle rows.
            const bar = y - Math.abs(dx) * -0.5;
            if (!edge && bar > 8.2 && bar < 10.4 && (row + i * 2) % 3 !== 0) c = B[dx < 0 ? 0 : 1];
            if (!edge && dx === 0 && y < 9) c = O[3];
            p.put(cx + dx, top + y, c);
          }
      }
  }),
};

// ---------------------------------------------------------------------------------------------
// Wings. An arm goes out and up from the shoulder; three layers of feathers hang from it, the
// long ones first, then the coverts that lie over them.

/** Where the arm is at `t` (0 the hand, 1 the shoulder): a high arch. */
const arm = (t) => [10 * (1 - t) ** 2 + 44 * t * (1 - t) + 62 * t * t, 19 * (1 - t) ** 2 - 12 * t * (1 - t) + 25 * t * t];
/** One feather from (x, y) towards `deg` (180 = out, 90 = down): `paint(along, across)`. */
function feather(p, x, y, deg, len, width, paint, pointed) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  for (let py = 0; py < WING; py++)
    for (let px = 0; px < WING; px++) {
      const rx = px + 0.5 - x;
      const ry = py + 0.5 - y;
      const along = (rx * dx + ry * dy) / len;
      if (along < 0 || along > 1) continue;
      const half = width * (pointed ? (along < 0.3 ? 0.6 + along * 1.33 : (1 - along) / 0.7) : along < 0.7 ? 0.75 + along * 0.36 : Math.sqrt(Math.max(0, 1 - ((along - 0.7) / 0.3) ** 2)));
      const across = (rx * -dy + ry * dx) / Math.max(0.01, half);
      if (Math.abs(across) > 1) continue;
      p.put(px, py, paint(along, across, half));
    }
}
function wing({ paint, pointed = false }) {
  const p = new Paint(WING, WING);
  const layer = (n, from, to, len, width, l) => {
    for (let k = n - 1; k >= 0; k--) {
      const t = k / (n - 1); // 0 at the tip
      const [x, y] = arm(t);
      feather(p, x, y, from + (to - from) * t ** 0.85, len(t), width, (along, across, half) => paint({ along, across, half, k, t, layer: l }), pointed);
    }
  };
  layer(13, 104, 80, (t) => (t < 0.2 ? 39 + t * 30 : 45 - (t - 0.2) * 22), 4, 0);
  layer(12, 112, 82, (t) => 24 - t * 7, 3.7, 1);
  layer(12, 120, 86, (t) => 14 - t * 4, 3.2, 2);
  // The arm itself: a row of small feathers over the leading edge.
  for (let i = 22; i >= 0; i--) {
    const [x, y] = arm(i / 22);
    feather(p, x, y - 2, 128 - i * 1.6, 7, 2.5, (along, across, half) => paint({ along, across, half, k: i, t: i / 22, layer: 3 }), false);
  }
  return p;
}
/** A feather's light: its outer edge catches it, the shaft is a pale line, the far edge is dark. */
const light = (f) => (f.along > 0.93 && f.half > 1 ? 0.62 : f.across > 0.72 ? 0.95 : Math.abs(f.across) < 0.34 / Math.max(0.6, f.half) && f.layer < 2 && f.along < 0.86 ? 0.12 : f.across < -0.45 ? 0.08 : f.across < 0.2 ? 0.28 : 0.5);
const tone = (p, t) => p[Math.round(clamp(t) * (p.length - 1))];

export const wings = {
  // Ice-blue feathers, white at the tips.
  "wings-frost": () => {
    const blue = pal("FFFFFF E4F4FD C3E3F6 9CCBEA 6FA8D2 4C82B0");
    return wing({ paint: (f) => tone(blue, light(f) * 0.85 + [0.18 - f.along * 0.3, 0.1, 0.02, -0.02][f.layer]) });
  },
  // A snowy owl's: white, barred with grey across the long feathers.
  "wings-snow-owl": () => {
    const white = pal("FFFFFF FBF7F0 EFE8DC D9CEBE B3A694 8B7F70");
    const bar = pal("93887A 766B5E 584F45");
    return wing({
      paint: (f) => {
        const l = light(f);
        // Bars across the long feathers, bent down at the middle; one near each covert's tip.
        const at = f.layer ? (f.along - 0.7) * 3 + 0.3 : f.along * 6.5 + (f.k % 2) * 0.5;
        const barred = f.layer < 2 && f.along > (f.layer ? 0.6 : 0.4) && f.along < 0.9 && (at + Math.abs(f.across) * 0.25) % 1 < 0.38 && Math.abs(f.across) < 0.72;
        return barred ? tone(bar, l * 1.1) : tone(white, l * 0.72);
      },
    });
  },
  // The northern lights: pale green at the shoulder, through blue, to violet at the tips.
  "wings-aurora": () => {
    const stops = [pal("F2FFF7 C3FBDD 8BEFBE 55D3A0 2F9F80 1C6B5E"), pal("DDFBFF A5E8F2 6CC9E4 459FD0 2F74A8 1F4C7A"), pal("F0E9FF CBBBFA A48DEB 7D66D2 5A48A8 3A2F78")];
    return wing({
      paint: (f) => {
        const l = light(f);
        const reach = clamp([0.42 + f.along * 0.75, 0.2 + f.along * 0.4, f.along * 0.25, 0][f.layer]);
        const i = Math.min(1, Math.floor(reach * 2));
        const c = mix(tone(stops[i], l), tone(stops[i + 1], l), Math.round((reach * 2 - i) * 5) / 5);
        return f.layer === 0 && f.k % 3 === 1 && Math.abs(f.along - 0.8) < 0.025 && Math.abs(f.across) < 0.4 ? [255, 255, 255] : c;
      },
    });
  },
  // Shards of ice: each one a crystal with a lit face, a shaded face and a white ridge.
  "wings-icebound": () => {
    return wing({
      pointed: true,
      paint: (f) => {
        const ridge = Math.abs(f.across + 0.1) < 0.45 / Math.max(0.7, f.half);
        const facet = Math.floor(f.along * 4 + (f.k % 3) * 0.3) % 2 ? 0.1 : 0;
        if (ridge) return ICE[0];
        return tone(ICE, (f.across < 0 ? 0.14 : 0.52) + facet + [0.12, 0.06, 0, -0.05][f.layer] + (f.across > 0.8 ? 0.22 : 0));
      },
    });
  },
};
