// Style 9, neon. Draws with light on the dark. A figure starts as one deep colour sinking into
// another from head to foot; everything else is lines of light, and when they're all down each
// one spills a halo on the pixels beside it. No folds, no outlines, no daylight.

import { blend, cast, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

const HOT = [255, 255, 255];
/** A lit pixel. "Dim" light is a panel lit from behind, and casts no halo. */
const lamp = (rgb, power = 1) => Object.assign([...rgb], { power });
/** How far down the figure a pixel is, 0 to 1. */
const depth = (q) => {
  const at = q.part === "head" ? 0 : q.part.startsWith("leg") ? 20 : 8;
  return (at + (q.face === "top" ? 0 : q.face === "bottom" ? q.h : q.y)) / 31;
};
function dark(s) {
  return (q) => {
    const t = depth(q);
    const c = blend(s.deep[0], s.deep[1], t);
    const turn =
      q.face === "left" || q.face === "bottom"
        ? 0.78
        : q.face === "back"
          ? 0.88
          : q.face === "right"
            ? 0.94
            : 1;
    return c.map((v) => Math.round(v * turn));
  };
}
/** Light spills on whatever is beside it. */
function halo(s) {
  s.retouch((c, _q, near) => {
    if (c.power !== undefined) return null;
    let [r, g, b, n] = [0, 0, 0, 0];
    for (const [x, y, w] of [
      [0, -1, 1],
      [0, 1, 1],
      [-1, 0, 1],
      [1, 0, 1],
      [-1, -1, 0.4],
      [1, 1, 0.4],
      [1, -1, 0.4],
      [-1, 1, 0.4],
    ]) {
      const l = near(x, y);
      if (l?.power) {
        const k = w * l.power;
        r += l[0] * k;
        g += l[1] * k;
        b += l[2] * k;
        n += k;
      }
    }
    if (!n) return null;
    return blend(
      c,
      [r / n, g / n, b / n].map(Math.round),
      c.skin ? Math.min(0.2, 0.08 * n) : Math.min(0.42, 0.15 * n),
    );
  });
}

// Light drawings. 1 and 2 are the two lights, 0 is white-hot, 3 and 4 are the lights turned low.
const FRONT = {
  circuit:
    "1......1/1..22..1/11..2.11/.1..2.1./.1.222.1/.1.2...1/11.2.111/1..2.1../1.22.1../1.2..11./1.2...1./..2...1.",
  chevron:
    "1......1/11....11/.11..11./..1111../2..11..2/22....22/.22..22./..2222../...22.../1......1/11....11/.11..11.",
  ribs: "...00.../.11..11./1..00..1/.11..11./1..00..1/.11..11./1..00..1/.22..22./2..00..2/.22..22./...00.../...00...",
  ring: "......../..1111../.1....1./1..22..1/1.2..2.1/1.2..2.1/1..22..1/.1....1./..1111../......../.2.22.2./........",
  wave: "......../11....../..1....1/...1..1./....11../22....../..2....2/...2..2./....22../11....../..1....1/...1111.",
  stars:
    "0....1../.1....../..1...0./...1.1../....0.../...1.1../..1...1./.2.....0/0....2../..2.2.../...0..../..2.2...",
  grid: "1.1.1.1./......../1.1.1.1./......../2.2.2.2./22222222/2.2.2.2./22222222/2.2.2.2./22222222/2.2.2.2./22222222",
  eq: "......../......../......1./..1...1./..1...1./1.1.1.1./1.1.1.1./1.1.2.1./2.1.2.2./2.2.2.2./2.2.2.2./........",
  pulse:
    "......../......../......../...0..../..1.1.../..1.1.../111..1.1/.....11./......1./......../22222222/........",
  heart:
    "......../......../.11.11../1..1..1./1.....1./1..2..1./.1.2.1../..1.1.../...1..../......../..222.../........",
  zip: "11....11/.1.00.1./..1001../...00.../...22.../...00.../...22.../...00.../...22.../...00.../...22.../...00...",
  sash: "1......./11....../211...../.211..../..211.../...211../....211./.....211/......21/.......2/......../........",
  hex: "..11..../.1..1.../1....1../1....12./.1..1..2/..11...2/.2..2..2/2....22./2....2../.2..2.../..22..../........",
  bolt: "......../....11../...11.../..11..../.1111.../...111../..11..../.11...../.1....../......../22222222/........",
  eye: "......../......../..1111../.1....1./1..00..1/1.0220.1/1..00..1/.1....1./..1111../......../...22.../...22...",
  bars: "......../11111111/......../......../22222222/......../......../11111111/......../......../22222222/........",
  arrow:
    "...11.../..1111../.11..11./11....11/......../...22.../..2222../.22..22./22....22/......../......../........",
  koi: "......../..11..../.1111..2/.1.11.22/.111112./..1111../...11.../..2..1../.22...../..2...../......../........",
  moon: "......../...111../..11..../.11...0./.11...../.11...../.11....0/..11..1./...111../......../.0....../........",
  root: "...11.../...11.../..1111../.1.11.1./1..11..1/..1.21../.1.22.1./1..22..1/..2..2../.2....2./2......2/........",
  tent: "1.1..1.1/1.1..1.1/.1.11.1./.1.11.1./1.1..1.1/1.2..2.1/2.2..2.2/.2.22.2./.2.22.2./2.2..2.2/2.2..2.2/........",
  scale:
    "1..11..1/.11..11./......../.11..11./1..11..1/......../2..22..2/.22..22./......../.22..22./2..22..2/........",
  spot: "......../.1....0./......../...2..../0.....1./......../..1..2../......../.2....1./....0.../......../.1...2..",
  cassette:
    "......../11111111/1......1/1.22.2.1/12..2221/1.22.2.1/1......1/1.3333.1/11111111/......../......../........",
  die: "......../.111111./.1....1./.12..21./.1....1./.1.22.1./.1....1./.12..21./.1....1./.111111./......../........",
  maze: "11111.11/1...1.1./1.1.1.1./1.1...1./1.11111./1.....1./22222.2./2...2.2./2.2.2.2./2.2...2./2.22222./2.......",
  cross:
    "......../...11.../...11.../...11.../.111111./.111111./...11.../...11.../...11.../......../.2.22.2./........",
  flower:
    "......../..11.11./.1..1..1/.1..0..1/..10001./.1..0..1/.1..1..1/..11.11./....2.../..2.2.../...22.../....2...",
  collar:
    "11111111/.222222./..1111../......../......../......../......../......../......../......../......../........",
  belt: "......../......../......../......../......../......../......../11111111/1..00..1/11111111/......../........",
  vee: "1......1/.1....1./.1....1./..1..1../..1..1../...11.../...11.../2..11..2/.2....2./..2..2../...22.../........",
  tiger:
    "......../111..111/..1..1../......../222..222/..2..2../......../111..111/..1..1../......../222..222/..2..2..",
  panel:
    "33333333/31111113/3......3/3.4444.3/3.4224.3/3.4224.3/3.4444.3/3......3/31111113/33333333/......../........",
  fish: "......../......../1...11../11.1..1./.11.0.1./11.1..1./1...11../......../..2...../.....2../......../........",
  crystal:
    "......../...11.../..1221../.12..21./12....21/1222.221/.12..21./.12..21./..1221../..1221../...11.../........".replace(
      "1222.221",
      "12222221",
    ),
  drip: "11111111/1.11.1.1/1.1..1.1/..1..1../..1...../..0..0../......../22222222/.2.22.2./.2..2.../....2.../....0...",
  city: "......../....1.../....1.../.1.111../.1.1.1.1/111.1111/1.1.1.11/12121211/11111111/......../2.22.222/.2..2.2.",
  none: "",
};
const BACK = {
  spine:
    "...00.../..1..1../...00.../..1..1../...00.../..1..1../...00.../..2..2../...00.../..2..2../...00.../...22...",
  wings:
    "1......1/11....11/1.1..1.1/1..11..1/1.1..1.1/11....11/.2....2./.22..22./..2222../...22.../......../........",
  target:
    "......../..1111../.1....1./1..22..1/1.2002.1/1.2002.1/1..22..1/.1....1./..1111../......../......../........",
  stripe:
    "...11.../...11.../...11.../...11.../...22.../...22.../...22.../...22.../...11.../...11.../...11.../...11...",
  pack: "......../.111111./.1....1./.1.22.1./.1.22.1./.1....1./.111111./..0..0../..2..2../......../......../........",
  cape: "1......1/1......1/1......1/1......1/1......1/1......1/1......1/1......1/1......1/1......1/1......1/22222222",
  x: "1......1/11....11/.11..11./..1111../...22.../..1111../.11..11./11....11/1......1/......../......../........",
  comet:
    "......../.....00./....000./....11../...11.../...1..../..12..../..2...../.2....../.2....../2......./........",
  shell:
    "..1111../.1.22.1./1.2..2.1/12.11.21/12.11.21/1.2..2.1/1.2..2.1/.1.22.1./..1111../......../......../........",
  fin: "...1..../...11.../...121../...1221./...1221./...121../...11.../...1..../......../......../......../........",
  ladder:
    "..1..1../..1111../..1..1../..1111../..2..2../..2222../..2..2../..2222../..1..1../..1111../..1..1../..1111..",
  dots: "0..1..0./......../.1..2..1/......../2..0..2./......../.1..1..0/......../0..2..1./......../.2..0..2/........",
  none: "",
  flame:
    "......../...1..../..11.1../..111.../.112111./.122211./.12022../..2002../...22.../......../......../........",
  number:
    "......../.111.11./...1.1../...1.1../.111.11./.1.....1/.1.....1/.111.11./......../.222222./......../........",
  grid: FRONT.grid,
  wave: FRONT.wave,
  stars: FRONT.stars,
  circuit: FRONT.circuit,
  maze: FRONT.maze,
  scale: FRONT.scale,
  tent: FRONT.tent,
};
// Sleeves and legs run right round: right side, front, left side, back, 16 columns, or a rule.
const LIMB = {
  stripe: (q) => (q.face === "right" && q.fx === 1 ? 1 : 0),
  twin: (q) => (q.face === "right" && (q.fx === 0 || q.fx === 3) ? 1 : 0),
  rings: (q) => (mod(q.y, 4) === 1 ? 1 : 0),
  bands: (q) => (q.y === 3 ? 1 : q.y === 5 ? 2 : q.y === 9 ? 1 : 0),
  spiral: (q) => (mod(q.x + q.y * 2, 16) < 2 ? (q.y > 5 ? 2 : 1) : 0),
  bolt: (q) =>
    q.face === "right" &&
    [
      "..1.",
      ".1..",
      "111.",
      "..1.",
      ".1..",
      "1...",
      "....",
      "..2.",
      ".2..",
      "222.",
      "..2.",
      ".2..",
    ][q.y][q.fx] !== "."
      ? q.y > 6
        ? 2
        : 1
      : 0,
  cuff: (q) => (q.y === 8 ? 1 : q.y === 10 ? 2 : 0),
  dots: (q) => (mod(q.x, 4) === 1 && mod(q.y, 3) === 1 ? (mod(q.y, 2) ? 1 : 2) : 0),
  circuit: (q) =>
    q.face === "back" || q.face === "left"
      ? 0
      : [".1.", ".1.", ".11", "..1", "..1", ".21", ".2.", "22.", "2..", "2..", "2..", "..."][q.y][
            Math.min(2, q.fx)
          ] === "."
        ? 0
        : q.y > 5
          ? 2
          : 1,
  scale: (q) =>
    mod(q.y, 3) === 0
      ? mod(q.x, 4) < 2
        ? 1
        : 0
      : mod(q.y, 3) === 1
        ? mod(q.x, 4) > 1
          ? 2
          : 0
        : 0,
  bone: (q) =>
    q.face === "front" && q.fx === 1 && q.y !== 5
      ? 1
      : q.face === "front" && (q.y === 0 || q.y === 4 || q.y === 6 || q.y === 10)
        ? 1
        : 0,
  knee: (q) =>
    q.face === "front" && q.y > 3 && q.y < 7 && (q.y !== 5 || q.fx === 0 || q.fx > 1) ? 1 : 0,
  sole: (q) => (q.y === 11 ? 1 : 0),
  boot: (q) =>
    q.y === 7 ? 1 : q.y === 11 ? 2 : q.y > 7 && q.face === "front" && q.fx === 1 ? 2 : 0,
  edge: (q) => (q.face === "front" && q.fx === 0 ? 1 : q.face === "back" && q.fx === 0 ? 2 : 0),
  tiger: (q) => (mod(q.y, 3) === 1 && q.face !== "left" && mod(q.x, 5) < 3 ? 1 : 0),
  check: (q) => (mod((q.x >> 1) + (q.y >> 1), 2) === 0 ? 3 : 0),
  fade: (q) => (q.y > 7 ? (q.y > 9 ? 1 : 3) : 0),
  chevron: (q) => (mod(q.y + Math.abs(q.fx - 1), 5) === 0 ? (q.y > 5 ? 2 : 1) : 0),
  fin: (q) =>
    q.face === "right" && q.fx > 0 && mod(q.y, 2) === 0 && q.fx < 4 - (q.y >> 2) ? 1 : 0,
  glove: (q) => (q.y === 7 ? 1 : q.y > 7 ? 3 : 0),
  full: (q) => (q.y < 1 ? 1 : 3),
  none: () => 0,
  spots: (q) => (hash(q.seed, q.x, q.y, 7) > 0.86 ? 1 : 0),
};
// Faces made of light: rows 2 to 7 of the front of the head.
const LOOK = {
  bar: "......../.111111./......../......../......../........",
  visor: "11111111/10000001/11111111/......../......../........",
  rings: "......../.11..11./1..11..1/1..11..1/.11..11./........",
  slits: "......../11....11/.11..11./......../......../..2222..",
  dots: "......../......../.11..11./.11..11./......../...22...",
  smile: "......../.1....1./.1....1./......../2......2/.222222.",
  cyclops: "..1111../.1....1./.1.00.1./.1....1./..1111../........",
  xeyes: "1.1..1.1/.1....1./1.1..1.1/......../......../..2222..",
  scan: "11111111/......../22222222/......../11111111/........",
  wide: "111..111/101..101/111..111/......../......../...2....",
  sleepy: "......../......../111..111/......../......../...22...",
  angry: "11....11/.11..11./..1..1../......../2.2.2.2./.2.2.2.2",
  hearts: "11.1.11./1111111./.11.11../..1...1./......../..222...".replace(
    "11.1.11./1111111./.11.11../..1...1.",
    "1.1..1.1/111..111/.1....1./........",
  ),
  eq: "......../......1./.1.1..1./.1.1.11./11.1.11./11111111",
  happy: "......../.1....1./1.1..1.1/......../..2..2../...22...",
  grid: "1.1.1.1./.1.1.1.1/1.1.1.1./.1.1.1.1/......../........",
  mono: "......../....111./.11.1.1./....111./......../...22...",
  tears: ".11..11./.11..11./......../..2....2/..2....2/........",
  static: "1.11.1.1/.1.1.11./11.1.1.1/.2.22.2./2.2..2.2/.22.2.2.",
  cross: "...11.../...11.../11111111/...11.../...11.../...11...",
  spiral: ".11111../1.....1./1.111.1./1.1.1.1./1.1...1./1..111..",
};
// Creatures: rows 0 to 7 of the face, what's on the head, and what trails behind.
const LIFE = {
  cat: {
    f: "......../......../.11..11./1..11..1/.11..11./...22.../2..00..2/.2....2.",
    ear: "point",
    tail: "curl",
  },
  fox: {
    f: "......../......../11....11/.11..11./..1..1../2......2/.2.00.2./..2222..",
    ear: "point",
    tail: "brush",
  },
  wolf: {
    f: "......../.1....1./11....11/.00..00./......../2..00..2/22....22/.2.22.2.",
    ear: "point",
    tail: "brush",
  },
  rabbit: {
    f: "......../......../.11..11./.10..01./......../...00.../..2222../...22...",
    ear: "long",
    tail: "puff",
  },
  mouse: {
    f: "......../......../......../.11..11./.10..01./2......2/..2002../...22...",
    ear: "round",
    tail: "thin",
  },
  hippo: {
    f: "......../......../.00..00./......../......../......../......../........",
    ear: "nub",
    snout: "33333333/30333303/33333333/3......3",
  },
  deer: {
    f: "...22.../..2..2../......../01....10/11....11/......../...00.../..2..2..",
    ear: "side",
    horn: 1,
    tail: "puff",
  },
  owl: {
    f: "1......1/.1....1./.11..11./1001100./1001100./.11..11./...22.../...22...".replaceAll(
      "1001100.",
      "10011001",
    ),
    ear: "point",
    wing: 1,
  },
  moth: {
    f: "......../......../111..111/101..101/111..111/......../..2..2../........",
    horn: 2,
    wing: 1,
  },
  bat: {
    f: "......../......../1......1/.01..10./......../...11.../..0..0../........",
    ear: "round",
    wing: 2,
  },
  jelly: { f: "33333333/3......3/......../.0....0./.1....1./......../...22.../........", bell: 1 },
  angler: {
    f: "......../......../.00..00./.00..00./......../10101010/......../01010101",
    lure: 1,
    tail: "fin",
  },
  octopus: {
    f: "......../..1..1../......../00....00/10....01/......../......../2.2..2.2",
    dome: 1,
  },
  manta: {
    f: "1......1/.1....1./......../0......0/......../......../..2222../.2....2.",
    horn: 3,
    tail: "thin",
  },
  shark: {
    f: "......../......../......../01....10/......../2......2/.202020./........",
    tail: "fin",
    fin: 1,
  },
  whale: {
    f: "......../0.1.0.1./.1.0.1.0/......../10....01/......../22222222/.2.2.2.2",
    tail: "fluke",
  },
  crab: { f: "......../......../......../......../.1.11.1./1.2..2.1/..2222../........", horn: 4 },
  seahorse: {
    f: "......../..1..1../......../.00..00./.01..10./......../...22.../...22...",
    crest: 1,
    tail: "curl",
  },
  koi: {
    f: "..111.../.11111../..11..../......../00....00/......../...22.../........",
    whisk: 1,
    tail: "fluke",
  },
  lionfish: {
    f: "11.11.11/......../22.22.22/0......0/11.11.11/......../..0000../........",
    crest: 1,
    tail: "fin",
  },
  snake: {
    f: "......../..1..1../.1....1./10....01/11....11/......../..2222../...00...",
    tail: "curl",
    scale: 1,
  },
  beetle: {
    f: "......../......../......../001..100/11....11/......../..2..2../.2....2.",
    horn: 5,
    wing: 3,
  },
  firefly: {
    f: "......../......../......../.00..00./.00..00./......../...11.../........",
    horn: 2,
    tailglow: 1,
  },
  frog: { f: "00....00/01....10/......../......../......../1......1/.111111./........", dome: 2 },
  turtle: {
    f: "......../..1..1../.1....1./.00..00./......../......../..2222../........",
    shell: 1,
  },
  dragon: {
    f: "......../1......1/.1....1./.00..00./......../...22.../2.0..0.2/.222222.",
    horn: 1,
    crest: 1,
    tail: "curl",
  },
  axolotl: {
    f: "......../......../......../0......0/......../......../..1..1../...11...",
    gill: 1,
    tail: "fin",
  },
  panda: {
    f: "......../......../.33..33./3003300./.33..33./...00.../..2222../........".replace(
      "3003300.",
      "30033003",
    ),
    ear: "round",
  },
  squid: { f: "......../...11.../......../000..000/010..010/......../......../2.2.2.2.", dome: 3 },
  robot: { f: "11111111/1......1/1.00.0.1/1......1/11111111/......../.2.22.2./........", horn: 6 },
  skull: {
    f: ".111111./1......1/1.00.0.1/1.0..0.1/1......1/.1.11.1./.1.1.1../..1.1.1.".replace(
      "1.00.0.1/1.0..0.1",
      "100..001/100..001",
    ),
  },
  planet: { f: "..3333../.333333./33333333/00333300/11111111/33333333/.333333./..3333.." },
  ghost: { f: ".111111./1......1/1.0..0.1/1.0..0.1/1......1/1..22..1/1..22..1/1......1", hem: 1 },
};
const paints = (s) => ({
  0: lamp(HOT, 1),
  1: lamp(s.a, 1),
  2: lamp(s.b, 1),
  3: lamp(blend(s.a, s.deep[0], 0.5), 0),
  4: lamp(blend(s.b, s.deep[1], 0.5), 0),
});
const line = (s, part, layer, face, rows, y = 0, x = 0) =>
  rows && s.stamp(part, layer, face, x, y, rows, s.pen);
const rule = (s, part, fn, y0 = 0, layer = "base") =>
  s.wrap(part, layer, y0, 11, (q) => {
    const v = fn(q);
    return v ? s.pen[v] : null;
  });
const shell = (s, part, y0, y1, o, k = 1.5) =>
  s.wrap(
    part,
    "outer",
    y0,
    y1,
    (q) => dark(s)(q).map((v) => Math.min(255, Math.round(v * k + 6))),
    o,
  );
const HEAD = (s, face, rows, y = 0, x = 0, layer = "outer") =>
  line(s, "head", layer, face, rows, y, x);

function ears(s, kind) {
  if (kind === "point") {
    HEAD(s, "front", "1......1/11....11");
    HEAD(s, "top", "11....11/1.1..1.1", 5);
    for (const f of ["left", "right"])
      HEAD(s, f, f === "left" ? "11/1." : "11/.1", 0, f === "left" ? 0 : 6);
  }
  if (kind === "round") {
    HEAD(s, "front", "111..111/1.1..1.1");
    HEAD(s, "top", "111..111/1.1..1.1/111..111", 3);
    for (const f of ["left", "right"]) HEAD(s, f, "111/1.1/.1.", 0, f === "left" ? 0 : 5);
  }
  if (kind === "long") {
    HEAD(s, "top", ".11..11./.1....1./.1....1./.2....2./.1....1./.11..11.", 1);
    HEAD(s, "back", ".11..11./.12..21./.12..21./.1....1.");
  }
  if (kind === "nub") {
    HEAD(s, "top", "11....11", 3);
    for (const f of ["left", "right"]) HEAD(s, f, "11/1.", 0, 3);
  }
  if (kind === "side")
    for (const f of ["left", "right"])
      HEAD(s, f, f === "left" ? "111./..11" : ".111/11..", 2, f === "left" ? 0 : 4);
}
function life(s, n) {
  const L = LIFE[n];
  HEAD(s, "front", L.f, 0, 0, "base");
  // Nobody should be dull from behind: a small mark on the back of the head, by family.
  if (!L.crest && L.dome !== 1)
    HEAD(
      s,
      "back",
      L.ear === "nub"
        ? "......../......../..1111../.1.00.1./..1111.."
        : L.ear === "round"
          ? "......../......../...11.../..1221../...11..."
          : L.ear === "long"
            ? ""
            : L.ear
              ? "......../...11.../......../..2222../......../...11..."
              : L.bell
                ? "......../......../......../......../.1.11.1./......../..2..2.."
                : "......../......../..1..1../.1.22.1./..1..1..",
      0,
      0,
      "base",
    );
  if (L.ear) ears(s, L.ear);
  if (L.snout) {
    shell(s, "head", 4, 7, { faces: ["front"] });
    s.wrap("head", "outer", 4, 7, (q) =>
      (q.face === "right" && q.fx > 4) || (q.face === "left" && q.fx < 3) ? s.pen[3] : null,
    );
    HEAD(s, "front", L.snout, 4);
    shell(s, "body", 3, 11);
    line(
      s,
      "body",
      "outer",
      "front",
      "..1111../.133331./13333331/13333331/13332331/13333331/.133331./..1111..",
      3,
    );
  }
  if (L.bell) {
    s.wrap("head", "outer", 0, 2, s.pen[3], { top: true });
    s.wrap("head", "outer", 3, 3, (q) => (mod(q.x, 3) ? s.pen[1] : null));
    HEAD(s, "top", "..1111../.1....1./1..22..1/1.2..2.1/1.2..2.1/1..22..1/.1....1./..1111..");
    for (const q of ["body", "legs"])
      s.wrap(q, "outer", 0, 11, (c) =>
        mod(c.x + 40, 4) === 1 && c.y < 11 - mod(c.x, 3) && mod(c.y + (c.x >> 2), 5)
          ? s.pen[mod(c.x, 8) > 3 ? 2 : 1]
          : null,
      );
  }
  if (L.lure) {
    HEAD(s, "top", "...1..../...1..../...1..../...1....", 3);
    HEAD(s, "front", "...00.../...00...");
  }
  if (L.dome) {
    HEAD(
      s,
      "top",
      {
        1: ".1....1./1......1/...22.../..2..2../..2..2../...22.../1......1/.1....1.",
        2: "......../......../.1.22.1./......../00....00/01....10/00....00/........",
        3: "...11.../...11.../..1111../..1..1../.1.22.1./.1....1./1......1/1......1",
      }[L.dome],
    );
    if (L.dome === 1)
      HEAD(s, "back", ".1....1./1..22..1/1.2..2.1/1..22..1/.1....1./......../2.2..2.2");
    if (L.dome === 2)
      for (const f of ["left", "right"]) HEAD(s, f, "111/1.1/111", 0, f === "left" ? 0 : 5);
  }
  if (L.horn) {
    const [t, f] = {
      1: ["1......1/11....11/.1....1./.11..11.", ".1....1."],
      2: ["1......1/.1....1./..1..1../..1..1..", "..1..1.."],
      3: ["1......1/1......1/.1....1.", "1......1"],
      4: ["......../......../.0....0./.1....1.", ".0....0./.1....1./.1....1./.1....1."],
      5: ["...11.../...11.../..1..1../..1..1..", "..1..1../...11.../...11..."],
      6: ["......../...00.../...11.../...11...", "...11..."],
    }[L.horn];
    HEAD(s, "top", t, 3);
    HEAD(s, "front", f);
    if (L.horn === 4) {
      s.wrap("arms", "outer", 7, 11, (q) =>
        q.y === 7 || (q.y > 8 && (q.fx === 0 || q.fx === q.w - 1)) ? s.pen[1] : null,
      );
    }
  }
  if (L.crest) {
    HEAD(s, "top", "...1..../...1..../...11.../...1..../...11.../...1....", 1);
    HEAD(s, "back", "...1..../..11..../...1..../..11..../...1..../..11..../...1..../..11....");
  }
  if (L.gill)
    for (const f of ["left", "right"])
      HEAD(
        s,
        f,
        f === "left" ? "1.1../.11../1111./.11../1.1.1" : "..1.1/..11./.1111/..11./1.1.1",
        1,
        f === "left" ? 0 : 3,
      );
  if (L.whisk) HEAD(s, "front", "2......2/2......2", 6);
  if (L.wing)
    line(
      s,
      "body",
      "outer",
      "back",
      {
        1: "11....11/1.1..1.1/1.21121./12.11.21/1..11..1/.1.22.1./.12..21./11....11/1......1",
        2: "1......1/11....11/1.1111.1/1..11..1/1.1111.1/11.11.11/1......1",
        3: ".111111./1..22..1/1.1221.1/1.1221.1/1..22..1/1.1221.1/1..22..1/.111111.",
      }[L.wing],
    );
  if (L.shell) line(s, "body", "outer", "back", BACK.shell);
  if (L.fin) line(s, "body", "outer", "back", BACK.fin);
  if (L.hem)
    for (const q of ["arms", "legs"])
      s.wrap(q, "outer", 9, 11, (c) => (c.y === 9 + mod(c.x, 3) ? s.pen[1] : null));
  if (L.tailglow) {
    s.wrap("legs", "base", 5, 11, (c) => (c.y > 6 ? s.pen[2] : s.pen[4]));
    line(s, "body", "outer", "back", "..1..1../.1.11.1./.1.11.1./1..11..1/1..11..1/.1....1.");
  }
  if (L.scale)
    for (const q of ["body", "arms", "legs"])
      rule(s, q, (c) => (mod(c.y, 3) === 0 && mod(c.x + c.y, 4) < 2 ? 3 : 0));
  if (L.tail)
    line(
      s,
      "body",
      "outer",
      "back",
      {
        curl: "...11.../...1..../...1..../...11.../....1.../.1..1.../..11....",
        brush: "...11.../..1111../..1..1../..1..1../..2222../...22...",
        puff: "..1111../..1001../..1111..",
        thin: "...1..../...1..../....1.../....1.../...1..../...2....",
        fin: "1......1/11....11/.11..11./..1111../...11...",
        fluke: "...11.../...11.../..1111../11.11.11/1......1",
      }[L.tail],
      5,
    );
}

const HEADS = {
  hood: (s) => {
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front" && q.y > 0 && q.fx > 0 && q.fx < 7
          ? null
          : dark(s)(q)
              .map((v) => Math.min(255, v * 1.5 + 5))
              .map(Math.round),
      { top: true },
    );
    HEAD(s, "front", "11111111/1......1/1......1/1......1/1......1/1......1/1......1/1......1");
    HEAD(s, "back", "......../...22.../..2..2../...22...");
    shell(s, "body", 0, 1, { top: true });
  },
  helmet: (s) => {
    shell(s, "head", 0, 1, { top: true });
    s.wrap("head", "outer", 2, 7, (q) =>
      q.face === "front" ? null : dark(s)(q).map((v) => Math.min(255, Math.round(v * 1.5 + 5))),
    );
    HEAD(s, "top", "...11.../...11.../...11.../...11.../...22.../...22.../...22.../...22...");
    HEAD(s, "back", "...22.../...22.../...22.../......../.111111./......../.1.11.1.");
    for (const f of ["left", "right"])
      HEAD(s, f, "..1111../.1....1./.1.00.1./.1....1./..1111..", 2);
  },
  phones: (s) => {
    HEAD(s, "top", "11111111/11111111", 3);
    for (const f of ["left", "right"])
      HEAD(s, f, "..1111../..1111../.122221./.120021./.120021./.122221./..1111..");
  },
  mohawk: (s) => {
    HEAD(s, "top", Array(8).fill("...11...").join("/"));
    HEAD(s, "front", "...11.../...11...");
    HEAD(s, "back", "...11.../...11.../...22.../...22.../...2....");
  },
  crown: (s) => {
    for (const f of ["front", "left", "right", "back"]) HEAD(s, f, "1..11..1/11.11.11/22222222");
  },
  antenna: (s) => {
    HEAD(s, "top", "......../..0..0../..1..1../..1..1..", 1);
    HEAD(s, "front", "..1..1..");
    HEAD(s, "right", "..11/..11", 3, 2);
    HEAD(s, "left", "11../11..", 3, 2);
  },
  halo: (s) => {
    HEAD(s, "top", "..1111../.1....1./1......1/1......1/1......1/1......1/.1....1./..1111..");
  },
  cap: (s) => {
    shell(s, "head", 0, 1, { top: true }, 1.9);
    HEAD(s, "front", "...00.../..1111../11111111");
    for (const f of ["left", "right", "back"]) HEAD(s, f, "2......2/11111111");
  },
  horns: (s) => {
    HEAD(s, "front", "1......1/11....11");
    HEAD(s, "top", "1......1/11....11/.1....1.", 4);
    for (const f of ["left", "right"])
      HEAD(s, f, f === "left" ? "11./.1." : ".11/.1.", 0, f === "left" ? 0 : 5);
  },
  cube: (s) => {
    for (const f of ["front", "left", "right", "back"])
      s.wrap("head", "outer", 0, 7, (q) =>
        q.face === f && (q.y === 0 || q.y === 7 || q.fx === 0 || q.fx === 7) ? s.pen[1] : null,
      );
    HEAD(s, "top", "11111111/1......1/1......1/1..22..1/1..22..1/1......1/1......1/11111111");
  },
  fire: (s) => {
    s.wrap(
      "head",
      "outer",
      0,
      5,
      (q) =>
        q.face === "front" && q.y > 1
          ? null
          : q.y > 1 + mod(q.x * 3, 5)
            ? null
            : s.pen[q.y > 1 ? 2 : q.y ? 1 : 0],
      { top: true },
    );
  },
  bubble: (s) => {
    s.wrap("head", "outer", 0, 7, (q) =>
      q.y === 0 || q.y === 7
        ? q.fx > 0 && q.fx < 7
          ? s.pen[1]
          : null
        : q.fx === 0 && q.face !== "back"
          ? s.pen[1]
          : null,
    );
    HEAD(s, "front", "00/0.", 1, 5);
    HEAD(s, "top", "......../.111111./.1....1./.1....1./.1....1./.1....1./.111111./........");
  },
  cat: (s) => ears(s, "point"),
  bunny: (s) => ears(s, "long"),
  bear: (s) => ears(s, "round"),
};
// Hair is fibre: dark strands with some of them lit.
const FIBRE = {
  long: ["43222234", 8, 8, 7],
  bob: ["54333345", 8, 8, 0],
  short: ["32222223", 3, 5, 0],
  swoop: ["65432112", 6, 7, 0],
  twin: ["43222234", 6, 6, 9, 1],
  spikes: ["42314232", 4, 6, 0, 0, 1],
  buns: ["33222233", 5, 6, 0, 0, 2],
  curtain: ["75311357", 7, 8, 2],
  braid: ["32222223", 6, 7, 8, 2],
  locs: ["43434343", 7, 8, 3],
  crop: ["22222222", 2, 4, 0],
  afro: ["33333333", 6, 8, 0, 0, 1],
};
function hair(s, p) {
  const [f, side, back, fall, kind, top] = FIBRE[p.one(Object.keys(FIBRE))] ?? [];
  if (!f) throw new Error(`${s.id}: no such hair`);
  const [L, C, H] = toLch(p.colors[0] ? parse(p.c(0)) : s.a);
  const shade = [fromLch(0.36, Math.min(C, 0.14), H), fromLch(0.46, Math.min(C, 0.17), H)];
  const lit = lamp(fromLch(L, C, H), 0.6);
  const tip = lamp(p.colors[1] ? parse(p.c(1)) : s.b, 0.6);
  const strand = (q, y, n) =>
    mod(q.x + 40, 3) === 0 ? (y > n - 3 ? tip : lit) : shade[mod(q.x, 2)];
  const fn = (q) => {
    if (q.face === "top") return mod(q.fx, 3) === 0 ? lit : shade[mod(q.fx + q.y, 2)];
    const n = q.face === "front" ? Number(f[q.fx]) : q.face === "back" ? back : side;
    return q.y < n ? strand(q, q.y, fall ? 20 : n) : null;
  };
  s.wrap("head", "base", 0, 7, fn, { top: true });
  s.wrap("head", "outer", 0, 7, fn, { top: true });
  if (fall)
    s.wrap("body", "outer", 0, fall - 1, (q) =>
      q.face === "back" &&
      (kind === 1 ? q.fx < 2 || q.fx > 5 : kind === 2 ? q.fx === 3 || q.fx === 4 : true) &&
      q.y < fall - mod(q.x * 3, 2)
        ? strand(q, q.y, fall)
        : q.face === "front" && !kind && fall > 4 && (q.fx === 0 || q.fx === 7) && q.y < 5
          ? strand(q, q.y, 5)
          : null,
    );
  if (kind === 1)
    for (const x of [0, 6])
      s.stamp("body", "outer", "front", x, 0, "tt/sl/ls/sl/ls/st", { t: tip, s: shade[0], l: lit });
  if (top === 2) {
    HEAD(s, "top", "......../11....11/12....21/11....11", 1);
    for (const g of ["left", "right"]) HEAD(s, g, "111/.1.", 0, 3);
  }
}
const TONE = {
  fair: "#e8b8a8",
  tan: "#b87c60",
  brown: "#8a5644",
  deep: "#5e3c38",
  teal: "#4a9a9a",
  violet: "#8a70c0",
  blue: "#5a7ac8",
};
function person(s, who, tone) {
  // Skin is only ever seen by the light around it.
  const flesh = (c) => Object.assign([...c], { skin: true });
  const skin = flesh(blend(parse(TONE[tone]), s.deep[0], 0.14));
  const shy = flesh(blend(skin, s.deep[0], 0.36));
  const rim = flesh(blend(skin, s.a, 0.45));
  s.wrap(
    "head",
    "base",
    0,
    7,
    (q) =>
      q.face === "front"
        ? q.fx === 0
          ? rim
          : q.fx > 5 || q.y === 7
            ? shy
            : skin
        : q.face === "right"
          ? q.fx > 5
            ? rim
            : shy
          : shy,
    { bottom: true },
  );
  s.wrap("arms", "base", 10, 11, (q) => (q.fx === 0 ? rim : shy), { bottom: true });
  const k = {
    ...s.pen,
    K: [18, 14, 30],
    m: blend(skin, parse("#c03a60"), 0.5),
    s: shy,
    w: [235, 235, 250],
  };
  const e = who.one(
    ["glow", "calm", "shades", "visor", "wink", "tired", "fierce", "cyber", "goggles", "stare"],
    "glow",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      glow: "KKK..KKK/.10..01.",
      calm: "......../KKK..KKK/.1....1.",
      shades: "11111111/KKKKKKKK/.KK..KK.",
      visor: "11111111/10000001/11111111",
      wink: "KKK...../.10..KKK",
      tired: "......../KKK..KKK/.K1..1K.",
      fierce: "KK....KK/.KK..KK./.01..10.",
      cyber: "KKK.1111/.w1.1001/....1111",
      goggles: ".11..11./10011001/.11..11.",
      stare: ".ww..ww./.w1..1w.",
    }[e],
    k,
  );
  s.stamp(
    "head",
    "base",
    "front",
    2,
    6,
    { smile: "m..m/.mm.", flat: ".mm.", grin: "mwwm", smirk: "..mm", mask: "", gum: ".22./.22." }[
      who.one(["smile", "flat", "grin", "smirk", "mask", "gum"], "flat")
    ],
    k,
  );
  if (who.has("mask")) {
    s.stamp("head", "outer", "front", 0, 5, "33333333/3.2222.3/33333333", s.pen);
    for (const f of ["left", "right"])
      HEAD(s, f, f === "left" ? "333/3../333" : "333/..3/333", 5, f === "left" ? 0 : 5);
  }
  if (who.has("tattoo")) s.stamp("head", "base", "front", 6, 5, "1/1", s.pen);
  if (who.has("cheeks")) s.stamp("head", "base", "front", 0, 6, "2......2", s.pen);
}

const G = {
  hair,
  front(s, p) {
    for (const n of Object.keys(FRONT))
      if (p.has(n)) line(s, "body", p.has("raised") ? "outer" : "base", "front", FRONT[n]);
  },
  back(s, p) {
    for (const n of Object.keys(BACK)) if (p.has(n)) line(s, "body", "outer", "back", BACK[n]);
  },
  arms(s, p) {
    for (const n of Object.keys(LIMB)) if (p.has(n)) rule(s, "arms", LIMB[n]);
  },
  legs(s, p) {
    for (const n of Object.keys(LIMB)) if (p.has(n)) rule(s, "legs", LIMB[n]);
  },
  one(s, p) {
    for (const n of Object.keys(LIMB))
      if (p.has(n)) rule(s, p.has("leg") ? "legL" : "armL", LIMB[n]);
  },
  on(s, p) {
    for (const n of Object.keys(HEADS)) if (p.has(n)) HEADS[n](s);
  },
  // Things worn: a slightly lighter dark, edged in light.
  jacket(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : null;
    const m = (q) => {
      const d = dark(s)(q).map((v) => Math.min(255, Math.round(v * 1.35 + 4)));
      return tint ? blend(d, tint, 0.62) : d;
    };
    const n = p.has("crop") ? 6 : p.has("long") ? 11 : 9;
    s.wrap(
      "body",
      "outer",
      0,
      n,
      (q) =>
        q.face === "front" && q.fx > 2 && q.fx < 5
          ? null
          : q.y === n
            ? s.pen[1]
            : q.face === "front" && (q.fx === 2 || q.fx === 5)
              ? s.pen[1]
              : m(q),
      { top: true },
    );
    s.wrap("arms", "outer", 0, 9, (q) => (q.y === 9 ? s.pen[1] : m(q)), { top: true });
    if (p.has("long"))
      s.wrap("legs", "outer", 0, 6, (q) =>
        q.face === "front" && q.fx > 1 ? null : q.y === 6 ? s.pen[1] : m(q),
      );
  },
  vest(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : s.a;
    s.wrap(
      "body",
      "outer",
      0,
      8,
      (q) =>
        q.y === 8
          ? s.pen[2]
          : q.face === "front" && (q.fx === 3 || q.fx === 4)
            ? q.y % 2
              ? s.pen[2]
              : null
            : mod(q.y, 3) === 2
              ? dark(s)(q)
              : blend(dark(s)(q), tint, 0.5),
      { top: true },
    );
  },
  skirt(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : s.b;
    const n = p.has("long") ? 8 : 5;
    s.wrap(
      "legs",
      "outer",
      0,
      n,
      (q) =>
        q.y === n
          ? s.pen[2]
          : mod(q.x + 40, 3) === 0
            ? blend(dark(s)(q), tint, 0.65)
            : blend(dark(s)(q), tint, 0.35),
      { top: true },
    );
    s.wrap("body", "outer", 9, 11, (q) => (q.y === 9 ? s.pen[2] : blend(dark(s)(q), tint, 0.45)));
  },
  cape(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : s.a;
    s.wrap(
      "body",
      "outer",
      0,
      11,
      (q) => (q.fx === 0 || q.fx === 7 ? s.pen[1] : blend(dark(s)(q), tint, 0.4)),
      { faces: ["back"], top: true },
    );
    s.wrap("legs", "outer", 0, 7, (q) => (q.y === 7 ? s.pen[2] : blend(dark(s)(q), tint, 0.3)), {
      faces: ["back"],
    });
    line(s, "body", "outer", "front", "11....11/.1....1.");
  },
  pads(s, p) {
    shell(s, "arms", 0, 2, { top: true }, 1.9);
    s.wrap("arms", "outer", 3, 3, s.pen[1]);
    if (p.has("knee")) {
      shell(s, "legs", 4, 6, {}, 1.9);
      s.wrap("legs", "outer", 5, 5, s.pen[2]);
    }
  },
  boots(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : s.a;
    const y = p.has("tall") ? 5 : 8;
    s.wrap(
      "legs",
      "outer",
      y,
      11,
      (q) => (q.y === y ? s.pen[1] : q.y === 11 ? s.pen[2] : blend(dark(s)(q), tint, 0.35)),
      { bottom: true },
    );
  },
  scarf(s) {
    s.wrap("body", "outer", 0, 1, (q) => (q.y ? s.pen[1] : s.pen[3]), { top: true });
    line(s, "body", "outer", "back", "...33.../...13.../...31.../...13.../...1....", 2);
  },
  gloves(s, p) {
    const tint = p.colors[0] ? parse(p.c(0)) : s.b;
    s.wrap("arms", "outer", 8, 11, (q) => (q.y === 8 ? s.pen[2] : blend(dark(s)(q), tint, 0.45)), {
      bottom: true,
    });
  },
  pack(s) {
    line(
      s,
      "body",
      "outer",
      "back",
      "33333333/31111113/31....13/31.00.13/31.00.13/31....13/31111113/33333333/.2....2.",
      1,
    );
    line(s, "body", "outer", "front", Array(8).fill(".3....3.").join("/"));
  },
  lamps(s) {
    line(s, "body", "outer", "front", "0......0");
    s.wrap("arms", "outer", 0, 0, (q) => (q.face === "front" && q.fx === 1 ? s.pen[0] : null));
  },
};
const ORDER = [
  "front",
  "arms",
  "legs",
  "one",
  "vest",
  "skirt",
  "boots",
  "jacket",
  "cape",
  "pads",
  "gloves",
  "back",
  "scarf",
  "pack",
  "lamps",
  "hair",
  "on",
];
function draw(s, { who, wear }) {
  s.a = parse(who.c(0, "#30e0ff"));
  s.b = parse(who.c(1, "#ff40b0"));
  const sink = (rgb, L) => {
    const [, C, H] = toLch(rgb);
    return fromLch(L, Math.min(0.13, C * 0.75), H);
  };
  s.deep = [
    who.colors[2] ? parse(who.c(2)) : sink(s.b, 0.24),
    who.colors[3] ? parse(who.c(3)) : sink(s.a, 0.17),
  ];
  s.pen = paints(s);
  for (const q of ["head", "body", "arms", "legs"])
    s.wrap(q, "base", 0, 11, dark(s), { top: true, bottom: true });
  const n = who.one(Object.keys(LIFE));
  const t = who.one(Object.keys(TONE));
  if (n) life(s, n);
  else if (t) person(s, who, t);
  else HEAD(s, "front", LOOK[who.one(Object.keys(LOOK), "bar")], 2, 0, "base");
  for (const p of [...wear].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))) {
    if (!G[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    G[p.name](s, p);
  }
  halo(s);
}

const CAST = `
Midnight Courier | c boy city night | brown #30e0ff #ff4a9a shades flat | hair swoop; jacket #2a4a8a; front vee; back comet; arms cuff; legs stripe; boots; pack
Lantern Jelly | c animal sea | jelly #60e0ff #c070ff #2a3a8a #101a4a | front spot; arms spots; back dots
Hippo Hologram | c animal | hippo #ff60c0 #50f0e0 #4a2a78 #1c1448 | arms cuff; legs boot; back dots
Player Two | c girl game | fair #ff5a7a #ffe04a cyber smirk | hair twin #ff5a7a #ffe04a; front pulse; jacket #6a2a5a crop; skirt #ff5a7a; legs bands; on phones; boots
Deep Angler | c animal sea | angler #a0ff70 #40d0c0 #104a50 #081c2c | front spot; arms spots; legs fin; back spine
Vending Unit Nine | c robot city | scan #ff9030 #40c8ff #5a2a28 #241020 | front panel; arms bands; legs boot; back grid; on antenna
Orion Walker | c space night | dots #ffffff #70a0ff #2a2a6a #100e30 | front stars; back stars; arms dots; legs dots; on hood
Neon Mouse In A Tie | c animal fancy city | mouse #ffb0e0 #ff4060 #4a2a5a #201430 | front zip; jacket #6a3a7a; legs stripe; boots; gloves #ffb0e0
Circuit Cat | c animal | cat #50ffb0 #a060ff #1a4a4a #1a1444 | front circuit; arms cuff; legs circuit; back ladder
Tide Dancer | s girl sea dance | deep #30f0d0 #5a80ff glow smile cheeks | hair long #30f0d0 #5a80ff; front wave; skirt #30a0c0 long; arms spiral; back wave; legs sole
Rooftop Runner | c boy city sport | tan #ffd040 #ff5a30 #4a2438 #1a1024 fierce flat | hair spikes #ffd040 #ff5a30; vest #ff5a30; front none; arms twin; legs bolt; boots #ffd040 tall
Arcade Attendant | s girl game | brown #ff60e0 #60ffd0 #3a1a58 #140e30 glow grin | hair buns #ff60e0; front die; jacket #7a2a8a crop; arms cuff; legs check; boots #60ffd0
Noodle Stand Kid | c boy food city | fair #ff8a30 #40e0c0 #4a2030 #181428 calm smile | hair crop #ff8a30; front wave; arms fade; legs twin; vest #c04a20; on cap
Laser Harpist | s girl music | deep #b070ff #ffe070 #2a1858 #100c2c calm smile | hair braid #b070ff #ffe070; front bars; skirt #7040c0 long; arms fin; back stripe
Subway Signalkeeper | c boy city | brown #40ff80 #ff4040 #1a3a38 #0c1620 tired flat | hair locs #40ff80 #ff4040; front bars; jacket #1a5a48 long; back x; legs stripe; boots
Vinyl Spinner | c boy music | deep #ff50a0 #40b0ff #38184a #0e1030 shades smirk | hair afro #ff50a0; front ring; back target; arms rings; legs edge; on phones; boots #40b0ff
Hothouse Botanist | s girl plants | tan #70ff70 #ff80c0 #1a4430 #0c1c24 glow smile | hair bob #70ff70 #ff80c0; front flower; arms spiral; legs boot; back flame; skirt #2a8a50
Rain City Detective | c boy city night | fair #5a90ff #ffe080 #22305a #0c1028 tired flat | hair short #5a90ff; jacket #2c4478 long; front zip; back stripe; legs none; boots #5a90ff; scarf
Signal Tower Operator | c girl tech | brown #ff4040 #ffffff #4a1a24 #180c18 calm mask | hair curtain #ff4040 #ffffff; front eq; arms twin; legs knee; on antenna; back ladder
Prism Skater | c girl sport | fair #40ffe0 #ff60ff #20405a #2a1048 wink grin | hair twin #40ffe0 #ff60ff; front chevron; pads knee; arms chevron; legs none; boots #ff60ff; back x
Synth Choir Boy | c boy music | tan #ffa0ff #80a0ff #4a3070 #181438 calm smile | hair curtain #ffa0ff #80a0ff; front eq; cape #a050c0; arms dots; legs sole
Storm Chaser Vera | c girl weather | fair #e0f040 #5080ff #2a3868 #0e1230 goggles flat | hair swoop #e0f040 #5080ff; front bolt; jacket #3a4a80; back wave; arms cuff; legs bolt; boots #e0f040
Holo Tailor | c boy fashion | deep #ffd0a0 #ff5080 #4a2a3a #1c1024 glow smirk | hair crop #ffd0a0; jacket #8a3050; front zip; back x; legs stripe; gloves #ffd0a0; boots
Night Bus Driver | c boy city work | brown #ffb030 #60d0ff #2a2a50 #100e20 tired smile | hair short #ffb030; on cap; vest #3a5080; front none; arms bands; legs twin; back number
Firefly Catcher | s girl nature night | tan #d0ff50 #50d090 #1c3c40 #0a1420 glow smile cheeks | hair long #50d090 #d0ff50; front spot; skirt #307a60; arms spots; legs sole; back dots
Data Diver | c boy tech sea | teal #30ffff #3060ff #0c3a5a #081030 visor mask | front hex; arms scale; legs fin; back shell; on mohawk
Rhythm Fencer | s girl sport | fair #ff3060 #ffc0d0 #48182c #180a18 fierce flat | hair braid #ff3060 #ffc0d0; front sash; arms chevron; one full; legs edge; back stripe; boots tall
Midnight Baker | c boy food night | deep #ffe0a0 #ff7050 #44283c #160e20 calm grin cheeks | hair locs #ffe0a0; front heart; on cap; arms fade; legs dots; back dots; vest #8a5a40
Aurora Weaver | c girl sky | brown #50ffa0 #b060ff #143c50 #1a0e3c glow smile | hair long #50ffa0 #b060ff; front wave; skirt #6040a0 long; arms fade; back wave; cape #207060
Backstage Rigger | c girl music work | deep #ff9030 #a0ff60 #402a24 #161216 tired smirk | hair afro #ff9030; front collar; jacket #5a4a2a; arms glove; legs knee; back number; boots #a0ff60
Comet Mechanic | c girl space work | tan #ff6040 #50e0ff #32304e #12101e goggles grin | hair bob #ff6040; front tent; arms glove; legs boot; back comet; pads; gloves #50e0ff
Static Poet | c boy city art | fair #d0d0ff #ff70a0 #2e2e48 #0e0e1a tired flat | hair curtain #d0d0ff #8080c0; front eq; jacket #6a3a7a long; scarf; legs sole; back target
Karaoke Champion | c boy music fun | brown #ffe030 #ff40c0 #4c1c50 #1a0c2c wink grin | hair swoop #ffe030; jacket #a02a80; front flower; back stars; arms cuff; legs dots; boots #ffe030
Moon Pool Swimmer | s girl sea sport | brown #a0f0ff #5070ff #1c3a70 #0a1238 goggles smile | hair buns #a0f0ff; front collar; arms fin; legs fade; back fin
Lighthouse Hacker | c girl tech sea | fair #ffff90 #30a0c0 #1a3850 #0a1222 cyber flat | hair short #ffff90 #30a0c0; front eye; jacket #245a6a; back circuit; legs edge; boots
Drone Shepherd | c boy tech animal | tan #90ffb0 #ffb060 #24403a #0e161c calm smile | hair short #90ffb0; on hood; front cassette; arms cuff; legs twin; back target; scarf
Ember Street Dancer | c girl dance | deep #ff6a20 #ffe060 #4c1e1a #1a0a14 glow grin | hair twin #ff6a20 #ffe060; front vee; jacket #8a2c18 crop; arms spiral; legs tiger; boots #ff6a20
Constellation Tailor | s girl space fashion | deep #f0e0ff #a080ff #30205c #0e0a26 calm smile | hair curtain #f0e0ff #a080ff; front stars; skirt #4a3090 long; arms dots; back stars; cape #38287a
Violet Hour Barista | c girl food | tan #c080ff #ffb080 #38244e #140e1e shades smile | hair bob #c080ff #ffb080; vest #6a4a8a; front collar; arms bands; legs stripe; back dots
Turbine Climber | c boy work sky | brown #60ffff #ffffff #1c4458 #0a1826 fierce mask | hair crop #60ffff; pads knee; front cross; arms rings; legs bands; back ladder; on helmet
Bubblegum Bassist | c girl music | fair #ff70b0 #70ffff #50205a #1a1038 wink gum | hair spikes #ff70b0 #70ffff; front sash; jacket #a03070 crop; legs check; back flame; boots #70ffff
Harbour Welder | c boy work sea | deep #ffc040 #30c0ff #243848 #0c121c goggles flat | hair crop #ffc040; front drip; gloves #ffc040; jacket #3a4a50; legs fade; back flame; boots tall
Sleepwalker In Lights | c neutral night | violet #8090ff #ffe0a0 #28245c #0e0c28 calm flat | hair long #8090ff; front moon; arms edge; legs sole; back dots; cape #38388a
Blue Alien Exchange Student | c boy space school | blue #60ff90 #ffd050 #1c3860 #0e1230 stare smile | on antenna mohawk; front die; jacket #2a6a60; pack; legs stripe; boots #ffd050
Teal Alien Pop Idol | s girl space music | teal #ff80ff #a0ff60 #1c3c58 #240e40 wink grin cheeks | hair twin #ff80ff #a0ff60; front heart; skirt #a040a0; arms cuff; legs bands; back wings
Violet Alien Taxi Driver | c boy space city | violet #ffe040 #ff7040 #3a2458 #140e24 shades smirk | hair crop #ffe040; on cap; front grid; arms check; legs check; vest #705020; back number
Neon Knitter | c girl craft | brown #ff9070 #80e0ff #482838 #18101e calm smile | hair braid #ff9070; front chevron; arms chevron; legs none; scarf; skirt #a04a50; back grid; boots #80e0ff
Turnstile Jumper | c girl city sport | tan #b0ff30 #ff30a0 #30382c #12101c fierce smirk | hair locs #b0ff30 #ff30a0; front arrow; jacket #4a6a20 crop; arms bolt; legs twin; back x; boots #ff30a0
Pixel Gardener | c boy plants game | fair #80ff50 #ffb0d0 #243c2c #0e141a glow smile | hair curtain #80ff50; front root; arms spots; legs circuit; back maze; boots #80ff50
Ghost In The Wires | c monster tech | ghost #c0fff0 #60a0ff #1c3c4c #0a1220 | front none; arms circuit; back circuit
Snooze Mode | c robot fun | sleepy #a0a0ff #60ffc0 #26264e #0e0e22 | front bars; arms rings; legs sole; back stripe; on cap
Smile Machine | c robot fun | smile #ffe040 #ff8050 #42302c #181018 | front panel; arms glove; legs rings; on antenna; back dots
Cube Head | c robot game | cyclops #40ffa0 #ffff60 #143c38 #0a141c | on cube; front maze; arms edge; legs edge; back maze
Broken Television | c robot | static #e0e0ff #ff5070 #30303a #0e0e14 | on antenna; front eq; arms circuit; legs circuit; back grid
Heartbeat Engine | c robot | hearts #ff4080 #ffd0e0 #48142e #180818 | front pulse; arms twin; legs knee; on helmet; back target; pads
Hypno Bot | c robot | spiral #ff60ff #60ffff #381c54 #0e1230 | front ring; arms spiral; legs spiral; back target; on phones
Sentry Of The Server Room | c robot tech | visor #30ff60 #30ff60 #12302a #060e10 | front hex; arms scale; legs boot; on helmet; back ladder; pads knee
Weeping Billboard | c robot city | tears #50b0ff #ff60a0 #1c2c5a #0c0c26 | front drip; arms fade; legs fade; back wave; on halo
Disco Diplomat | c robot dance fancy | grid #ffffff #ffa0ff #443458 #161022 | front grid; jacket #7a5a9a long; arms cuff; back stars; legs sole; on halo
Angry Toaster | c robot fun food | angry #ff5030 #ffc040 #4a201c #180a0e | front bars; arms glove; legs bands; on fire; back ladder
Crosswalk Guardian | c robot city | cross #ffffff #ff8020 #38383c #101014 | front arrow; vest #c05a10; arms rings; legs rings; on cap; back stripe
Equalizer Knight | c robot music | eq #60ff60 #ff4060 #1c3828 #160a18 | front ribs; pads knee; arms bone; legs bone; cape #7a2038; on crown
Neon King Of Nowhere | c boy fantasy | brown #ffd860 #a040ff #381c50 #120a22 glow smirk | hair locs #ffd860; on crown; cape #6a24a0; front crystal; arms cuff; legs boot; gloves #ffd860
Neon Queen Of Somewhere | s girl fantasy | tan #ff90e0 #ffe890 #4c2050 #1a0c2a calm smile | hair long #ff90e0 #ffe890; on crown; skirt #b04090 long; front heart; arms spiral; cape #8a3080
Fire Hydrant Imp | c monster city fun | happy #ff4030 #ffb040 #501a1c #1c0a10 | on horns; front flower; arms tiger; legs tiger; back flame
Skyline Giant | c monster city | mono #ffe890 #60a0ff #1e2c58 #0c0e24 | front city; arms dots; legs edge; back stars; on antenna
Hollow Moon Man | c space | planet #fff0c0 #90a0ff #30305a #0e0e24 | front moon; arms spots; legs spots; back dots; cape #40407a
Tiny Ringed Planet | c space fun | planet #ff9060 #60ffd0 #50263c #18102a | front ring; arms rings; legs dots; back comet; on halo
Night Skeleton | c monster night | skull #f0fff0 #a060ff #26223c #0c0a16 | front ribs; arms bone; legs bone; back spine
Black Hole Tourist | c space fun | rings #ffa040 #ff50ff #28143c #06040c | front ring; pack; arms bands; legs bands; on bubble; boots
Lynx Of The Big Dipper | c animal space | cat #ffffff #60c0ff #1c2c60 #0a0c28 | front stars; arms dots; legs stripe; back stars
Fox On The Night Train | c animal city | fox #ff8a30 #ffe0a0 #4c2424 #1a0e1c | jacket #7a3a20; front zip; arms cuff; legs twin; scarf; boots
Wolf Of Wall Lights | c animal city night | wolf #50a0ff #e0f0ff #1c2c54 #0a0e22 | front chevron; arms tiger; legs tiger; pads; back spine
Rabbit Rave | c animal dance music | rabbit #ff50ff #50ff90 #401c5c #0e1a30 | front eq; arms rings; legs bands; on phones; back target
Fat Cat Fluorescent | c animal fun | cat #ffa040 #ff50a0 #50283a #1c0e24 | front die; arms tiger; legs tiger; scarf; back stripe; on crown
Hippo Of The Night Shift | c animal fun work | hippo #60c0ff #ffe040 #24386a #0e122e | arms stripe; legs stripe; on cap; back number; boots #ffe040
Hippo Prima Ballerina | s animal dance fun | hippo #ffa0d0 #ffffff #6a3468 #2a1440 | skirt #ff80c0; arms spiral; legs spiral; back wings; on halo
Mouse With A Jetpack | c animal space fun | mouse #60ffff #ff7030 #1c3c58 #0c1026 | front collar; pack; arms cuff; legs fade; pads knee
Mouse Baroness | s animal fancy | mouse #e0a0ff #ffe080 #402458 #180e2a | skirt #8a50b0 long; front flower; on crown; arms glove; back scale; cape #6a3a9a
Stag Of Glass | c animal nature | deer #70ffd0 #d0a0ff #1c4048 #100e2a | front crystal; arms edge; legs edge; back spine
Satellite Owl | c animal space | owl #ffd060 #60d0ff #38304c #100e24 | front scale; arms scale; legs sole; on antenna
Lamplight Moth | c animal night | moth #fff080 #ff8060 #44303c #180e1c | front tiger; arms fin; legs stripe
Bat Disc Jockey | c animal music night | bat #c050ff #50ffb0 #2c1848 #0c0a1c | front cassette; arms fin; legs bands; on phones
Neon Octopus Drummer | c animal sea music | octopus #ff6050 #ffd060 #54202e #1a0c2c | front spot; arms dots; legs scale; back dots
Manta Ray Pilot | c animal sea sky | manta #70a0ff #70ffe0 #1a2c60 #0a0c2c | front vee; arms fin; legs fade; back wings; scarf
Shark After Dark | c animal sea | shark #60e0c0 #ff5060 #1c4454 #0a1426 | front ribs; arms edge; legs fade
Whale Song Radio | c animal sea music | whale #80b0ff #ffb0ff #203068 #0c0c30 | front wave; arms bands; legs none; back wave
Crab Traffic Cop | c animal sea fun | crab #ff5a30 #ffe860 #561c20 #1c0c1a | vest #d0a020; front none; legs boot; on cap; back shell
Seahorse Cavalier | c animal sea fancy | seahorse #ffb040 #ff60a0 #4a2848 #160e30 | jacket #8a3a60; front collar; legs scale; arms cuff; boots
Koi Koi | c animal sea | koi #ff6a50 #ffffff #1c3a5c #0c1434 | front koi; arms scale; legs scale; back scale
Lionfish Glam | c animal sea fashion | lionfish #ff4080 #ffc0a0 #4c1838 #180a28 | front tiger; arms tiger; legs tiger; back fin
Snake Eyes | c animal game | snake #90ff30 #ffff80 #223c1e #0c1414 | front die; back scale; arms none; legs none
Beetle Limousine | c animal fancy city | beetle #60ff90 #c060ff #183a3a #1c0c30 | front zip; arms cuff; legs edge; boots #c060ff
Firefly With A Day Job | c animal work fun | firefly #d0ff40 #ffe840 #2c3c28 #10141a | front collar; arms stripe; jacket #48582c; legs none
Frog On A Power Line | c animal fun | frog #50ff50 #fff060 #18401e #0a1616 | front pulse; arms bolt; legs bolt; back flame
Turtle Express | c animal sport | turtle #50ffb0 #ffb040 #1a4440 #0c1822 | front arrow; arms chevron; legs boot; scarf
Dragon Lantern | c animal fantasy | dragon #ff5040 #ffd850 #561a24 #1c0a1a | front scale; arms scale; legs scale; back scale
Axolotl Aquanaut | c animal sea space | axolotl #ff90c0 #70f0ff #482a5c #101a3c | on bubble; front collar; arms glove; legs boot; pack
Panda After Hours | c animal night fun | panda #e0e0ff #ff60b0 #34344c #101018 | front heart; arms glove; legs fade; back target; jacket #505074
Squid Ink Calligrapher | c animal sea art | squid #b0a0ff #50ffd0 #2a2458 #0a1028 | front eye; arms fade; legs dots; back maze
`;

export default cast(CAST, draw);
