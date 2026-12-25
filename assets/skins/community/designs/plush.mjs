// Style 7, plush. Everything is a sewn toy. Felt has a speckle of fuzz and no shading at all; a
// dashed thread runs along the seams; muzzles, tummies and patches are separate pieces stood off
// the head and body. Eyes are buttons and beads, mouths are thread. People are rag dolls.

import { blend, cast, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

const wool = new Map();
/** A felt: the cloth, its darker fuzz, its lighter fuzz, and the thread it's sewn with. */
function felt(hex) {
  if (!wool.has(hex)) {
    const [L, C, H] = toLch(parse(hex));
    wool.set(hex, {
      a: parse(hex),
      d: fromLch(L - 0.034, C, H - 3),
      l: fromLch(Math.min(0.985, L + 0.026), C * 0.95, H + 3),
      t: L > 0.62 ? fromLch(L - 0.2, C * 0.9 + 0.01, H - 8) : fromLch(L + 0.24, C * 0.75, H + 6),
      s: fromLch(L - 0.13, C, H - 6),
    });
  }
  return wool.get(hex);
}
const THREAD = parse("#3a3036");
const raw = (c) => (typeof c === "string" ? parse(c) : c);

/** Which printed cotton a piece is cut from. Returns 0, 1 or 2: which colour shows here. */
const PRINTS = {
  gingham: (u, y) =>
    (mod(u, 4) < 2) + (mod(y, 4) < 2) === 2 ? 1 : mod(u, 4) < 2 !== mod(y, 4) < 2 ? 3 : 0,
  polka: (u, y) =>
    (mod(u, 4) === 1 && mod(y, 4) === 1) || (mod(u, 4) === 3 && mod(y, 4) === 3) ? 1 : 0,
  ticking: (u) => (mod(u, 3) === 0 ? 1 : 0),
  cord: (u) => (mod(u, 2) ? 3 : 0),
  bands: (_u, y) => (mod(y, 4) < 2 ? 0 : 1),
  calico: (u, y) => {
    const v = mod(u * 5 + y * 8, 23);
    return v === 0 || v === 5 ? 1 : v === 12 ? 2 : 0;
  },
  knit: (u, y) => (mod(y + mod(u, 2), 3) === 0 ? 3 : 0),
  argyle: (u, y) => (mod(u + y, 6) === 0 || mod(u - y, 6) === 0 ? 1 : 0),
  quilt: (u, y) => mod(Math.floor(u / 3) + Math.floor(y / 3), 3),
  zigzag: (u, y) => (mod(y + Math.abs(mod(u, 4) - 2), 4) === 0 ? 1 : 0),
};
function fabric(s, p, k = 0) {
  const w = p.one(Object.keys(PRINTS));
  const c = [p.c(k), p.c(k + 1, "#fff4e4"), p.c(k + 2, p.c(k + 1, "#fff4e4"))];
  const mid = blend(parse(c[0]), parse(c[1]), 0.45);
  return (q) => {
    const n = w ? PRINTS[w](q.x + 48, q.y) : 0;
    return n === 3 ? (w === "gingham" ? mid : felt(c[0]).d) : fuzz(s, c[n])(q);
  };
}
const fuzz = (s, hex) => (q) => {
  const f = felt(hex);
  const h = hash(s.seed, q.x, q.y, q.part.charCodeAt(0), q.face === "top" ? 5 : 1);
  return q.face === "bottom" ? f.s : h > 0.86 ? f.l : h < 0.13 ? f.d : f.a;
};
const thread = (hex) => felt(hex).t;
const dash = (q) => mod(q.x + q.y, 2) === 0;

/** Covers a part in cloth. */
const sew = (s, part, layer, y0, y1, c, o) =>
  s.wrap(part, layer, y0, y1, typeof c === "string" ? fuzz(s, c) : c, o);
const all = { top: true, bottom: true };
/** A row of running stitches round a part. */
const stitch = (s, part, layer, y, c) =>
  s.wrap(part, layer, y, y, (q) => (mod(q.x, 2) ? raw(c) : null));
const on = (s, x, y, rows, pal, face = "front") => s.stamp("body", "outer", face, x, y, rows, pal);
const face = (s, layer, x, y, rows, pal, f = "front") => s.stamp("head", layer, f, x, y, rows, pal);
const colours = (list) =>
  Object.fromEntries(
    Object.entries(list).map(([k, v]) => [k, typeof v === "string" ? felt(v).a : v]),
  );

const EYES = {
  button: "......../.bB..bB./.BT..BT.",
  bead: "......../.k....k./.k....k.",
  big: "bbb..bbb/bTb..bTb/bbb..bbb",
  cross: "t.t..t.t/.t....t./t.t..t.t",
  odd: "bbb...../bTb..k../bbb..k..",
  shut: "......../......../tt....tt",
  happy: "......../.t....t./t.t..t.t",
  googly: "www..www/wkw..wkw/www..www",
  derp: "www..www/kww..wwk/www..www",
  patch: "PPP...../PkP..k../PPP..k..",
  star: ".b....b./bbb..bbb/.b....b.",
  small: "......../......../.k....k.",
  ring: "BBB..BBB/BkB..BkB/BBB..BBB",
  wink: "......../.k....../.k...tt.",
  heart: "b.b..b.b/bbb..bbb/.b....b.",
  worry: ".t....t./t......t/.k....k.",
};
const MOUTHS = {
  smile: "t..t/.tt.",
  w: "t.t./.t.t".replace("t.t./.t.t", ".tt./t..t"),
  flat: "..../.tt.",
  zip: "ztzt/....",
  o: ".tt./.tt.",
  tongue: "tttt/.rr.",
  tooth: "tttt/.ww.",
  none: "....",
  wavy: "t.t./.t.t",
  frown: ".tt./t..t",
  bar: "tttt/....",
  fangs: "tttt/w..w",
};

const EARS = {
  round(s, a, i) {
    face(s, "outer", 0, 2, "aa....aa/bi....ib/aa....aa".replaceAll("b", "a"), { a, i }, "top");
    face(s, "outer", 0, 0, "ai....ia/.a....a.", { a, i });
    for (const f of ["left", "right"])
      face(s, "outer", f === "left" ? 0 : 5, 0, "aaa/.a.", { a }, f);
  },
  huge(s, a, i) {
    face(s, "outer", 0, 2, "aaa..aaa/aaa..aaa/aaa..aaa", { a }, "top");
    face(s, "outer", 0, 0, "aia..aia/aia..aia/.a....a.", { a, i });
    for (const f of ["left", "right"])
      face(s, "outer", f === "left" ? 0 : 3, 0, "aaaaa/aaaaa/aaaaa/.aaa.", { a }, f);
  },
  long(s, a, i) {
    face(
      s,
      "outer",
      0,
      0,
      ".aa..aa./.ai..ia./.ai..ia./.ai..ia./.ai..ia./.aa..aa.",
      { a, i },
      "top",
    );
    face(s, "outer", 1, 0, "aa..aa/ai..ia/ai..ia/ai..ia/.a..a.", { a, i }, "back");
  },
  flop(s, a, i) {
    for (const f of ["left", "right"])
      face(s, "outer", f === "left" ? 1 : 3, 0, "aaaa/aaaa/aiia/aiia/aiia/aiia/.aa.", { a, i }, f);
    face(s, "outer", 0, 3, "aa....aa/aa....aa", { a }, "top");
  },
  point(s, a, i) {
    face(s, "outer", 0, 4, "a......a/aa....aa", { a }, "top");
    face(s, "outer", 0, 0, "ai....ia/a......a", { a, i });
    for (const f of ["left", "right"])
      face(s, "outer", f === "left" ? 0 : 6, 0, f === "left" ? "aa/a." : "aa/.a", { a }, f);
  },
  side(s, a, i) {
    for (const f of ["left", "right"])
      face(s, "outer", f === "left" ? 1 : 3, 2, "aaaa/.ii.", { a, i }, f);
  },
  nub(s, a, i) {
    face(s, "outer", 0, 3, "a......a/i......i", { a, i }, "top");
  },
  fan(s, a, i) {
    for (const f of ["left", "right"])
      face(
        s,
        "outer",
        f === "left" ? 1 : 0,
        1,
        f === "left"
          ? "aaaaaaa/aiiiiia/aiiiiia/aiiiia./aaaaa.."
          : "aaaaaaa/aiiiiia/aiiiiia/.aiiiia/..aaaaa",
        { a, i },
        f,
      );
  },
  none() {},
};
// What each animal is cut from. "m" is the piece that stands off the face.
const TOYS = {
  bear: { ear: "round", m: "pad", tail: "bob" },
  rabbit: { ear: "long", m: "small", tail: "bob" },
  bunny: { ear: "flop", m: "small", tail: "bob" },
  hippo: { ear: "nub", m: "wide", tail: "thin", fat: 1 },
  mouse: { ear: "huge", m: "small", tail: "thin" },
  elephant: { ear: "fan", m: "trunk", tail: "thin" },
  giraffe: { ear: "side", m: "snout", spots: 1, knobs: 1, tail: "thin" },
  lion: { ear: "nub", m: "pad", mane: 1, tail: "tuft" },
  frog: { ear: "none", m: "none", bulge: 1 },
  duck: { ear: "none", m: "bill", wing: 1, tail: "bob", feet: 1 },
  pig: { ear: "point", m: "nose", tail: "curl" },
  cow: { ear: "side", m: "snout", spots: 1, knobs: 1, tail: "tuft" },
  sheep: { ear: "side", m: "none", curl: 1, tail: "bob" },
  fox: { ear: "point", m: "pad", cheeks: 1, tail: "brush" },
  cat: { ear: "point", m: "small", stripes: 1, tail: "thin" },
  dog: { ear: "flop", m: "pad", tail: "thin" },
  owl: { ear: "point", m: "beak", scallop: 1, wing: 1, feet: 1 },
  penguin: { ear: "none", m: "beak", mask: 1, wing: 1, feet: 1 },
  whale: { ear: "none", m: "none", jaw: 1, tail: "fluke", fin: 1 },
  shark: { ear: "none", m: "none", jaw: 1, teeth: 1, dorsal: 1, tail: "fluke", fin: 1 },
  octopus: { ear: "none", m: "none", legs: 1 },
  dino: { ear: "none", m: "snout", spine: 1, tail: "long" },
  dragon: { ear: "nub", m: "snout", spine: 1, bat: 1, tail: "long", knobs: 1 },
  unicorn: { ear: "point", m: "snout", horn: 1, hairy: 1, tail: "hair" },
  sloth: { ear: "none", m: "pad", sloth: 1, claws: 1 },
  koala: { ear: "round", m: "bignose", tail: "bob" },
  axolotl: { ear: "none", m: "none", gills: 1, tail: "long" },
  snail: { ear: "none", m: "none", shell: 1, stalks: 1 },
  bee: { ear: "none", m: "none", bands: 1, stalks: 1, bug: 1 },
  ladybug: { ear: "none", m: "none", dots: 1, stalks: 1 },
  crab: { ear: "none", m: "none", stalks: 1, pincers: 1 },
  turtle: { ear: "none", m: "none", shell: 1 },
  hedgehog: { ear: "nub", m: "pad", quills: 1 },
  monkey: { ear: "side", m: "wide2", heart: 1, tail: "thin" },
  walrus: { ear: "none", m: "pad", tusks: 1, fat: 1, tail: "fluke" },
  llama: { ear: "point", m: "snout", curl: 1, tail: "bob" },
  moose: { ear: "side", m: "wide2", antlers: 1, tail: "bob" },
  raccoon: { ear: "round", m: "small", bandit: 1, tail: "ring" },
  squirrel: { ear: "point", m: "small", tail: "brush" },
  beaver: { ear: "nub", m: "pad", tusks2: 1, tail: "flat" },
  platypus: { ear: "none", m: "bill", tail: "flat", feet: 1 },
  sheepdog: { ear: "flop", m: "pad", fringe: 1, tail: "bob" },
  panda: { ear: "round", m: "small", panda: 1, tail: "bob" },
  goose: { ear: "none", m: "bill", wing: 1, feet: 1, tail: "bob" },
  bat: { ear: "huge", m: "small", bat: 1 },
  anteater: { ear: "nub", m: "trunk", stripe: 1, tail: "brush" },
  tiger: { ear: "round", m: "pad", stripes: 1, cheeks: 1, tail: "ring" },
  chick: { ear: "none", m: "beak", tuft: 1, wing: 1, feet: 1 },
  toadstool: { ear: "none", m: "none", capspots: 1 },
  cactus: { ear: "none", m: "none", prick: 1 },
  moon: { ear: "none", m: "none", crater: 1 },
  star: { ear: "none", m: "none", spark: 1 },
  monster: { ear: "nub", m: "none", shag: 1, knobs: 1 },
  ghost: { ear: "none", m: "none", hem: 1 },
  robot: { ear: "none", m: "none", panel: 1 },
  egg: { ear: "none", m: "none", yolk: 1 },
  cake: { ear: "none", m: "none", icing: 1 },
  bread: { ear: "none", m: "none", crust: 1 },
  sock: { ear: "none", m: "none", sock: 1 },
};
const YARN = {
  plaits: {
    f: "44322344",
    side: 6,
    back: 7,
    down: [
      ["front", 0, "yY/Yy/yY/Yy/rr/yY"],
      ["front", 6, "yY/Yy/yY/Yy/rr/yY"],
    ],
  },
  mop: { f: "43434343", side: 6, back: 7 },
  bunches: { f: "43222234", side: 5, back: 6, puff: 1 },
  bob: { f: "74333347", side: 8, back: 8 },
  long: {
    f: "75322357",
    side: 8,
    back: 8,
    down: [
      ["back", 0, Array(8).fill("yYyYyYyY").join("/")],
      ["front", 0, "y/Y/y/Y/y"],
      ["front", 7, "Y/y/Y/y/Y"],
    ],
  },
  short: { f: "22222222", side: 3, back: 5 },
  curls: { f: "43344334", side: 7, back: 8, loop: 1 },
  tuft: { f: "..3223..", side: 0, back: 2 },
  bun: { f: "33222233", side: 5, back: 6, bun: 1 },
  fringe: { f: "44444444", side: 5, back: 7 },
};

function toy(s, who, name) {
  const T = TOYS[name];
  const [a, b, c] = [who.c(0), who.c(1, "#fff0dc"), who.c(2, "#f0a040")];
  const k = {
    ...colours({ a, b, c }),
    A: felt(a).d,
    B: felt(b).d,
    C: felt(c).d,
    D: felt(a).s,
    t: THREAD,
    w: parse("#fffaf0"),
    r: parse("#e8788a"),
    n: parse("#3a3036"),
    p: parse("#f0a0a8"),
  };
  const fur = who.has("corduroy") ? (q) => (mod(q.x, 2) ? felt(a).d : fuzz(s, a)(q)) : fuzz(s, a);
  for (const q of ["head", "body", "arms", "legs"]) sew(s, q, "base", 0, 11, fur, all);
  s.dress = a;
  // Seams: down the sides of the body, round the wrists and ankles, along the edge of the head.
  const seam = (q) => (dash(q) ? thread(a) : null);
  s.wrap("body", "base", 1, 11, (q) =>
    (q.face === "left" || q.face === "right") && q.fx === 1
      ? seam(q)
      : q.face === "back" && q.fx === 4
        ? seam(q)
        : null,
  );
  s.wrap("arms", "base", 1, 8, (q) => (q.face === "back" && q.fx === 1 ? seam(q) : null));
  s.wrap("legs", "base", 1, 8, (q) => (q.face === "back" && q.fx === 1 ? seam(q) : null));
  s.wrap("head", "base", 0, 7, (q) =>
    q.face === "right" && q.fx === 4 ? seam(q) : q.face === "left" && q.fx === 3 ? seam(q) : null,
  );
  // Tummy, with stitches round it.
  if (!who.has("plain")) {
    s.stamp(
      "body",
      "base",
      "front",
      1,
      1,
      ".tbbt./tbbbbt/bbbbbb/tbbbbt/bbbbbb/tbbbbt/bbbbbb/tbbbbt/.btbb.",
      { b: fuzz(s, b), t: thread(b) },
    );
    for (const [q, y] of [
      ["arms", 10],
      ["legs", 10],
    ]) {
      sew(s, q, "base", y, 11, b, { bottom: true });
      stitch(s, q, "base", y - 1, thread(a));
    }
    if (who.has("pads")) s.stamp("legs", "base", "front", 1, 9, "pp/pp", { p: k.p });
  }
  if (T.fat) {
    sew(s, "body", "outer", 2, 11, (q) =>
      q.face === "back" && q.fx === 4 ? (seam(q) ?? fur(q)) : fur(q),
    );
    on(s, 1, 3, ".tbbt./tbbbbt/bbbbbb/bbbbbb/bbnbbb/tbbbbt/bbbbbb/.tbbt.", {
      b: fuzz(s, b),
      t: thread(b),
      n: felt(b).s,
    });
    sew(s, "legs", "outer", 0, 5, fur);
    sew(s, "arms", "outer", 0, 7, fur, { top: true });
  }
  if (T.spots)
    for (const q of ["body", "arms", "legs", "head"])
      sew(
        s,
        q,
        "base",
        0,
        11,
        (g) =>
          Math.sin(g.x * 1.3 + s.seed) + Math.cos(g.y * 1.1 + g.x * 0.5) > 0.95 &&
          !(g.face === "front" && (q === "head" || q === "body"))
            ? k.c
            : null,
        { top: true },
      );
  if (T.stripes)
    for (const q of ["body", "arms", "legs", "head"])
      sew(s, q, "base", 0, 9, (g) =>
        mod(g.y, 3) === 1 && g.face !== "front" && mod(g.x, 5) < 4 ? k.c : null,
      );
  if (T.stripe)
    for (const q of ["body", "head"])
      sew(s, q, "base", 0, 11, (g) =>
        g.face === "back" && (g.fx === 3 || g.fx === 4) ? k.c : null,
      );
  if (T.bands)
    for (const q of ["body", "arms", "legs"])
      sew(s, q, "base", 0, 11, (g) => (mod(g.y, 4) > 1 ? fuzz(s, c)(g) : fur(g)), all);
  if (T.dots) {
    sew(s, "body", "base", 0, 11, (g) =>
      g.face === "back" &&
      (((g.fx === 1 || g.fx === 6) && mod(g.y, 5) < 2) ||
        g.fx === 3 ||
        (g.fx === 4 && mod(g.y, 5) > 3))
        ? k.t
        : null,
    );
    for (const q of ["head", "arms", "legs"])
      sew(s, q, "base", 0, 11, q === "head" ? (g) => (g.face === "front" ? null : k.t) : k.t, all);
  }
  if (T.curl) {
    const f = (g) => {
      const v = mod(g.x + (g.y >> 1), 3);
      return v === 0 ? felt(a).s : v === 1 ? felt(a).l : k.a;
    };
    sew(
      s,
      "body",
      "outer",
      0,
      11,
      (g) => (g.face === "front" && g.fx > 1 && g.fx < 6 && g.y > 2 ? null : f(g)),
      { top: true },
    );
    sew(s, "arms", "outer", 0, 6, f, { top: true });
    sew(s, "legs", "outer", 0, 5, f);
    sew(s, "head", "outer", 0, 6, (g) => (g.face === "front" ? (g.y < 2 ? f(g) : null) : f(g)), {
      top: true,
    });
    sew(s, "head", "base", 0, 7, (g) => (g.face === "front" ? fuzz(s, b)(g) : null));
  }
  if (T.mask) {
    face(
      s,
      "base",
      0,
      0,
      "......../.bb..bb./bbbbbbbb/bbbbbbbb/bbbbbbbb/bbbbbbbb/.bbbbbb./........",
      k,
    );
  }
  if (T.scallop)
    for (const q of ["body", "head"])
      sew(s, q, "base", 0, 11, (g) =>
        mod(g.x + mod(g.y >> 1, 2) * 2, 4) === 0 ||
        (mod(g.y, 2) === 1 && mod(g.x + mod(g.y >> 1, 2) * 2, 4) === 2)
          ? g.face === "front" && q === "head"
            ? null
            : felt(a).s
          : null,
      );
  if (T.jaw) {
    face(s, "base", 0, 5, "bbbbbbbb/bbbbbbbb/bbbbbbbb", k);
    for (const f of ["left", "right"])
      face(s, "base", 0, 6, f === "left" ? "bbbbb.../bbbbbbb." : "...bbbbb/.bbbbbbb", k, f);
  }
  if (T.teeth) face(s, "outer", 0, 5, "tttttttt/w.w..w.w", k);
  if (T.legs) {
    for (const q of ["legs", "arms"]) {
      sew(s, q, "base", 0, 11, (g) =>
        mod(g.x + 40, 4) === 0 ? felt(a).s : mod(g.x + 40, 4) === 2 && g.y % 2 ? k.b : null,
      );
      sew(s, q, "outer", 8, 11, (g) => (mod(g.x + 40, 4) < 2 ? k.a : null));
    }
    sew(s, "body", "outer", 9, 11, (g) =>
      mod(g.x + 40, 4) < 3 && g.y < 11 + (mod(g.x, 2) ? 1 : 0) ? fur(g) : null,
    );
  }
  if (T.quills) {
    const f = (g) => [k.c, felt(c).l, felt(c).s][mod(g.x * 2 + g.y, 3)];
    sew(
      s,
      "head",
      "outer",
      0,
      7,
      (g) =>
        g.face === "front"
          ? g.y < 1 + mod(g.fx, 2)
            ? f(g)
            : null
          : g.y === 7 && mod(g.x, 2)
            ? null
            : f(g),
      { top: true },
    );
    sew(s, "body", "outer", 0, 10, (g) =>
      g.face === "front" || (g.y === 10 && mod(g.x, 2)) ? null : f(g),
    );
  }
  if (T.mane) {
    const f = (g) => (mod(g.x + g.y, 2) ? k.c : felt(c).s);
    sew(
      s,
      "head",
      "outer",
      0,
      7,
      (g) => (g.face === "front" && g.fx > 0 && g.fx < 7 && g.y > 0 ? null : f(g)),
      { top: true },
    );
    sew(s, "body", "outer", 0, 1, (g) => (g.y && mod(g.x, 2) ? null : f(g)), { top: true });
  }
  if (T.panda) {
    for (const q of ["arms", "legs"]) sew(s, q, "base", 0, 11, c, all);
    sew(s, "body", "base", 0, 3, c, { top: true });
    face(s, "base", 0, 1, ".cc..cc./ccc..ccc/ccc..ccc/cc....cc", k);
  }
  if (T.bandit) {
    face(s, "base", 0, 1, "bbb..bbb/cccccccc/cccccccc/bcc..ccb", k);
  }
  if (T.sloth) face(s, "base", 0, 1, ".bbbbbb./bbbbbbbb/cccbbccc/ccbbbbcc/bbbbbbbb/bbbbbbbb", k);
  if (T.cheeks) face(s, "base", 0, 4, "b......b/bb....bb/bb....bb/bbb..bbb", k);
  if (T.heart) face(s, "base", 0, 1, ".bb..bb./bbbbbbbb/bbbbbbbb/bbbbbbbb/.bbbbbb.", k);
  if (T.crater) {
    for (const q of ["head", "body", "arms", "legs"])
      sew(s, q, "base", 0, 11, (g) =>
        Math.sin(g.x * 1.1 + s.seed) * Math.cos(g.y * 0.9) > 0.72 &&
        !(q === "head" && g.face === "front")
          ? felt(a).s
          : null,
      );
    sew(s, "head", "outer", 0, 7, (g) =>
      g.face === "left" || (g.face === "front" && g.fx === 7) ? fuzz(s, b)(g) : null,
    );
  }
  if (T.spark) {
    sew(s, "head", "outer", 0, 0, (g) => (mod(g.x, 4) < 2 ? k.a : null));
    face(
      s,
      "outer",
      0,
      0,
      "...aa.../..abba../.abbbba./abbbbbba/abbbbbba/.abbbba./..abba../...aa...",
      { ...k, b: felt(a).l },
      "top",
    );
    on(s, 0, 0, "a......a/aa....aa/.a....a.", k);
    for (const q of ["arms", "legs"]) stitch(s, q, "outer", 8, k.b);
  }
  if (T.capspots) {
    const f = (g) => (Math.sin(g.x * 1.2) + Math.cos(g.y * 1.5 + g.x) > 1.05 ? k.w : fuzz(s, c)(g));
    sew(s, "head", "outer", 0, 2, f, { top: true });
    face(
      s,
      "outer",
      0,
      0,
      "cccccccc/cwwccccc/cwwccwcc/cccccccc/ccccwwcc/cwccwwcc/cccccccc/cccwcccc",
      k,
      "top",
    );
    s.wrap("head", "outer", 3, 3, (g) => (mod(g.x, 2) ? felt(b).s : null));
  }
  if (T.prick) {
    for (const q of ["head", "body", "arms", "legs"])
      sew(s, q, "base", 0, 11, (g) =>
        mod(g.x, 3) === 0
          ? felt(a).s
          : mod(g.x, 3) === 1 && mod(g.y + g.x, 4) === 0 && !(q === "head" && g.face === "front")
            ? k.w
            : null,
      );
    face(s, "outer", 2, 2, ".cc./cCCc/cCCc/.cc.", k, "top");
    face(s, "outer", 3, 0, "cc", k);
  }
  if (T.shag) {
    for (const q of ["body", "arms", "legs", "head"])
      sew(s, q, "outer", 0, q === "head" ? 6 : 10, (g) =>
        q === "head" && g.face === "front" && g.y > 0
          ? null
          : mod(g.x * 3 + g.y * 2, 5) < 2
            ? mod(g.y, 2)
              ? felt(a).l
              : felt(a).s
            : null,
      );
  }
  if (T.hem) {
    sew(s, "arms", "outer", 0, 11, (g) => (g.y > 11 - [0, 2, 1][mod(g.x, 3)] ? null : fur(g)), {
      top: true,
    });
    sew(s, "legs", "outer", 0, 11, (g) => (g.y > 11 - [0, 2, 1, 3][mod(g.x, 4)] ? null : fur(g)));
    sew(s, "legs", "base", 8, 11, felt(a).s, { bottom: true });
  }
  if (T.panel) {
    on(s, 1, 2, "tttttt/tbbbbt/tbrcbt/tbbbbt/tccrct/tttttt", k);
    for (const q of ["arms", "legs"]) for (const y of [2, 5, 8]) sew(s, q, "base", y, y, felt(a).s);
    face(s, "outer", 3, 2, "cc/cc", k, "top");
    for (const f of ["left", "right"]) face(s, "outer", 3, 3, "cc/cc", k, f);
  }
  if (T.yolk) {
    sew(s, "body", "base", 0, 11, (g) =>
      g.face === "front" && Math.hypot(g.fx - 3.5, g.y - 5.5) < 3.4 ? fuzz(s, c)(g) : null,
    );
    on(s, 2, 3, "ll/l.", { l: felt(c).l });
    sew(s, "head", "outer", 0, 1, (g) => (g.y && mod(g.x, 3) === 0 ? null : fuzz(s, b)(g)), {
      top: true,
    });
  }
  if (T.icing) {
    sew(
      s,
      "head",
      "outer",
      0,
      3,
      (g) =>
        g.y > [1, 2, 3, 1][mod(g.x, 4)] || (g.face === "front" && g.y > 1) ? null : fuzz(s, c)(g),
      { top: true },
    );
    face(s, "outer", 2, 2, ".rr./rrwr/rrrr/.rr.", k, "top");
    sew(s, "body", "outer", 5, 6, (g) => (g.y === 6 && mod(g.x, 2) ? null : k.c));
    for (const q of ["body", "legs", "arms"])
      sew(s, q, "outer", 0, 1, (g) => (g.y === 1 && mod(g.x, 2) ? null : k.c));
  }
  if (T.crust) {
    for (const q of ["head", "body"])
      sew(
        s,
        q,
        "base",
        0,
        11,
        (g) =>
          (g.face === "front" || g.face === "back") &&
          g.fx > 0 &&
          g.fx < 7 &&
          !(q === "head" && g.y === 0)
            ? fuzz(s, b)(g)
            : fur(g),
        { top: true },
      );
  }
  if (T.sock) {
    sew(s, "head", "outer", 0, 1, (g) => (mod(g.x, 2) ? k.b : felt(b).s), { top: true });
    for (const q of ["arms", "legs"]) sew(s, q, "base", 8, 11, b, all);
    for (const q of ["body", "arms"]) sew(s, q, "base", 3, 5, (g) => (g.y === 4 ? k.c : k.b));
  }
  if (T.gills)
    for (const f of ["left", "right"])
      face(
        s,
        "outer",
        f === "left" ? 0 : 3,
        1,
        f === "left" ? "cc.cc/ccc../.cccc/ccc../cc.cc" : "cc.cc/..ccc/cccc./..ccc/cc.cc",
        k,
        f,
      );
  if (T.shell) {
    on(
      s,
      0,
      1,
      name === "snail"
        ? ".cccccc./cCCCCCCc/cCccccCc/cCcCCcCc/cCcCccCc/cCcCCCCc/cCcccccc/.CCCCCC."
        : ".tctcct./tccCCcct/ccCttCcc/cCtcctCc/cCtcctCc/ccCttCcc/tccCCcct/.tcctct.",
      { ...k, t: felt(c).t },
      "back",
    );
  }
  if (T.stalks) {
    face(s, "outer", 1, 1, "c....c/a....a/a....a/a....a", k, "top");
    face(s, "outer", 1, 0, "a....a", k);
  }
  if (T.pincers) {
    sew(
      s,
      "arms",
      "outer",
      7,
      11,
      (g) => (g.y > 9 && g.face === "front" && (g.fx === 1 || g.fx === 2) ? null : fur(g)),
      { bottom: true },
    );
    on(s, 0, 8, "a......a/.a....a./a......a", k);
  }
  if (T.bug)
    on(
      s,
      0,
      0,
      ".ww..ww./wwwwwwww/wwB..Bww/wwwwwwww/.wB..Bw./.ww..ww.".replaceAll("B", "b"),
      k,
      "back",
    );
  if (T.bat) {
    on(s, 0, 0, "C......C/cC....Cc/ccC..Ccc/ccccCccc/cCcCCcCc/C.C..C.C", k, "back");
    s.stamp("arms", "outer", "back", 0, 0, "cCc/Cc./C..", k);
  }
  if (T.wing)
    sew(
      s,
      "arms",
      "outer",
      0,
      11,
      (g) => (g.y > 10 - mod(g.x, 2) ? null : g.y % 4 === 3 ? felt(a).s : fur(g)),
      { top: true },
    );
  if (T.feet) sew(s, "legs", "base", 9, 11, c, { bottom: true });
  if (T.spine) {
    for (let y = 0; y < 8; y += 2) {
      face(s, "outer", 3, y, "cc/C.", k, "back");
      face(s, "outer", 3, y, "cc/C.", k, "top");
    }
    on(s, 3, 0, "cc/C./cc/C./cc/C./cc/C.", k, "back");
    face(s, "outer", 3, 0, "cc", k);
  }
  if (T.dorsal) {
    on(s, 2, 1, "..aa/.aaa/aaaa/aaaA/..DD", k, "back");
    face(s, "outer", 3, 2, "aa/aa/DD", k, "top");
  }
  if (T.fin) sew(s, "arms", "base", 0, 11, (g) => (g.face === "left" ? fuzz(s, b)(g) : null));
  if (T.horn) {
    face(s, "outer", 3, 4, "cw/cc", k, "top");
    face(s, "outer", 3, 0, "wc/cc", k);
  }
  if (T.hairy) {
    const f = (g) => [k.c, felt(c).l, felt(c).s][mod(g.x + 40, 3)];
    sew(s, "head", "outer", 0, 7, (g) => (g.face === "back" && g.fx > 1 && g.fx < 6 ? f(g) : null));
    face(s, "outer", 2, 0, "cCcC/CcCc/cCcC/CcCc", k, "top");
    on(s, 2, 0, "cCcC/cCcC/cCcC/.Cc.", k, "back");
  }
  if (T.knobs) {
    face(s, "outer", 1, 3, "c....c/C....C", k, "top");
    face(s, "outer", 1, 0, "c....c", k);
  }
  if (T.antlers) {
    const j = colours({ x: c });
    face(s, "outer", 0, 2, "xx....xx/.xx..xx./x.x..x.x", j, "top");
    for (const f of ["left", "right"]) face(s, "outer", 1, 0, "x.x.xx/xxxxx.", j, f);
  }
  if (T.fringe) face(s, "outer", 0, 0, "bBbBbBbB/BbBbBbBb/bBbBbBbB/b.bB.b.b", k);
  if (T.tuft) {
    face(s, "outer", 3, 2, "ac/ca/ac", k, "top");
    face(s, "outer", 3, 0, "ac", k);
  }
  if (T.claws) for (const q of ["arms", "legs"]) s.stamp(q, "base", "front", 0, 10, "w.w/w.w", k);
  // Face.
  const e = who.one(Object.keys(EYES), T.jaw ? "small" : "button");
  const bc = who.c(3, "#3a3036");
  const ek = {
    b: parse(bc),
    B: felt(bc).s,
    T: parse("#fff4e4"),
    k: parse("#241c22"),
    t: T.dots || toLch(parse(a))[0] < 0.42 ? parse("#fff0dc") : THREAD,
    w: parse("#fffaf0"),
    P: felt(c).a,
  };
  face(s, "base", 0, e === "small" || T.bulge ? 1 : 2, T.bulge ? "........" : EYES[e], ek);
  if (T.bulge) {
    face(s, "outer", 0, 0, "aaa..aaa/aka..aka/aaa..aaa", { ...k, k: ek.b });
    face(s, "outer", 0, 4, "aaa..aaa/aaa..aaa/aaa..aaa", k, "top");
  }
  if (e === "small" && !T.bulge) face(s, "base", 0, 4, ".p....p.", k);
  const m = who.one(Object.keys(MOUTHS), "smile");
  const mk = { t: ek.t, w: k.w, r: k.r, z: parse("#c8c0b0") };
  const muzzle = (x, rows, y = 4) => face(s, "outer", x, y, rows, k);
  const flank = (y, rows) => {
    face(s, "outer", 8 - rows.split("/")[0].length, y, rows, k, "right");
    face(s, "outer", 0, y, rows, k, "left");
  };
  if (T.m === "none") face(s, "base", 2, 5, MOUTHS[m], mk);
  if (T.m === "pad") {
    muzzle(2, "bnnb/btbb/bbbb".replace("btbb", "bbbb"));
    face(
      s,
      "outer",
      2,
      5,
      MOUTHS[m]
        .split("/")
        .map((r) => r.padEnd(4, "."))
        .join("/"),
      mk,
    );
  }
  if (T.m === "small") {
    face(s, "base", 3, 5, "pp", k);
    face(s, "base", 2, 6, MOUTHS[m], mk);
  }
  if (T.m === "snout") {
    muzzle(1, ".bbbb./bbbbbb/btbbtb/bbbbbb".replace("btbbtb", "bnbbnb"));
    face(s, "outer", 2, 7, "bttb", k);
  }
  if (T.m === "nose") {
    muzzle(2, "pppp/nppn/pppp");
    face(s, "base", 2, 7, "tttt", k);
  }
  if (T.m === "wide") {
    muzzle(0, "aaaaaaaa/anaaaana/aaaaaaaa/awAAAAwa");
    flank(4, "aaa/aaa/aaa/AAA");
  }
  if (T.m === "wide2") {
    muzzle(1, "bbbbbb/bnbbnb/bbbbbb/bttttb");
  }
  if (T.m === "trunk") {
    muzzle(3, "aa/DD/aa/DD");
    on(s, 3, 0, "aa/DD/aa/pp", k);
    face(s, "base", 1, 6, "t....t", k);
    if (T.ear === "fan") face(s, "outer", 1, 6, "w....w", k);
  }
  if (T.m === "bill") {
    muzzle(1, ".cccc./cccccc/CCCCCC/.cccc.");
  }
  if (T.m === "beak") {
    muzzle(3, "cc/CC", 4);
    face(s, "base", 2, 6, "....", k);
  }
  if (T.m === "bignose") {
    muzzle(3, "nn/nn/nn", 3);
    face(s, "base", 2, 6, MOUTHS[m], mk);
  }
  if (T.tusks) {
    face(s, "outer", 2, 7, "w..w", k);
    on(s, 2, 0, "w..w/w..w", k);
  }
  if (T.tusks2) face(s, "outer", 3, 7, "ww", k);
  if (who.has("cheeks")) face(s, "base", 0, 5, "p......p/p......p", k);
  EARS[T.ear](s, T.panda || T.curl ? (T.panda ? k.c : k.b) : k.a, T.ear === "nub" ? k.A : k.p);
  const tails = {
    bob: [3, 8, "bb/bb"],
    thin: [3, 7, "a./aD/.a/.a/aD"],
    tuft: [3, 6, "aD/a./aD/cc/cC"],
    brush: [2, 4, "aaaa/aaaa/AaaA/aaaa/.bb./.bb."],
    fluke: [1, 8, "..DD../..aa../aa..aa/.aaaa."],
    long: [2, 6, ".aa./.aA./aaA./aA../aa.."],
    curl: [3, 7, "pp/p.p/pp"],
    ring: [2, 5, ".aa./.cc./.aa./.cc./.aa./.cc."],
    flat: [2, 7, ".CC./cCcC/CcCc/cCcC/.cc."],
    hair: [2, 6, "cCcC/cCcC/CcCc/cC.C/c..c"],
  };
  if (T.tail) {
    const [x, y, r] = tails[T.tail];
    on(
      s,
      x,
      y,
      r,
      ["thin", "tuft", "long", "ring", "fluke", "brush"].includes(T.tail)
        ? { ...k, a: k.D, D: felt(a).t }
        : k,
      "back",
    );
  }
}

function doll(s, who, wear) {
  const skin = {
    linen: "#f4dcc0",
    rose: "#f0c4ae",
    honey: "#d8a274",
    cocoa: "#9a6448",
    walnut: "#744a3a",
    mint: "#b8dcc4",
    lilac: "#c8b8e0",
  }[who.one(["linen", "rose", "honey", "cocoa", "walnut", "mint", "lilac"], "linen")];
  for (const q of ["head", "body", "arms", "legs"]) sew(s, q, "base", 0, 11, skin, all);
  s.dress = skin;
  for (const q of ["arms", "legs"]) {
    stitch(s, q, "base", 6, thread(skin));
    s.wrap(q, "base", 9, 9, (g) => (dash(g) ? thread(skin) : null));
  }
  const e = who.one(Object.keys(EYES), "button");
  const bc = who.c(0, "#3a3036");
  const dark = toLch(parse(skin))[0] < 0.5;
  const k = {
    b: parse(bc),
    B: felt(bc).s,
    T: parse("#fff4e4"),
    k: parse("#241c22"),
    t: dark ? parse("#2a1a1c") : THREAD,
    w: parse("#fffaf0"),
    P: parse("#e8788a"),
    r: parse("#e0586a"),
    z: parse("#c8c0b0"),
    p: blend(parse(skin), parse("#e85a6a"), 0.5),
  };
  face(s, "base", 0, 3, EYES[e], k);
  face(s, "base", 3, 5, "rr", { r: blend(parse(skin), parse("#e07040"), 0.65) });
  face(s, "base", 2, 6, MOUTHS[who.one(Object.keys(MOUTHS), "smile")], { ...k });
  face(s, "base", 0, 6, "pp....pp", k);
  if (who.has("freckles"))
    face(s, "base", 0, 5, ".t.t..t.".replace(".t.t..t.", "t.t..t.t"), { t: felt(skin).s });
  const p = wear.find((w) => w.name === "yarn");
  if (!p) return;
  const Y = YARN[p.one(Object.keys(YARN))];
  if (!Y) throw new Error(`${s.id}: no such yarn`);
  const [y, d, l] = [felt(p.c(0)).a, felt(p.c(0)).s, felt(p.c(0)).l];
  const two = p.has("two") ? felt(p.c(1)).a : null;
  // Yarn lies in cords, each lit on one side.
  const cord = (g) =>
    Y.loop
      ? [y, d, l, y][mod(g.x + mod(g.y >> 1, 2) * 2 + mod(g.y, 2) * 2, 4)]
      : mod(g.x + 40, 2)
        ? hash(s.seed, g.x) > 0.6 && two
          ? two
          : mod(g.y, 5) === 2
            ? l
            : y
        : d;
  sew(
    s,
    "head",
    "base",
    0,
    7,
    (g) =>
      g.face === "top"
        ? mod(g.fx, 2)
          ? y
          : d
        : g.face === "back"
          ? g.y < Y.back
            ? cord(g)
            : null
          : g.face === "front"
            ? null
            : g.y < Y.side
              ? cord(g)
              : null,
    { top: true },
  );
  sew(
    s,
    "head",
    "outer",
    0,
    7,
    (g) =>
      g.face === "top"
        ? Math.abs(g.fx - 3.5) < 1 && Y.side
          ? d
          : mod(g.fx + g.y, 3)
            ? y
            : l
        : g.y <
            (g.face === "back" ? Y.back : g.face === "front" ? Number(Y.f[g.fx]) || 0 : Y.side) -
              1 +
              mod(g.x, 2)
          ? cord(g)
          : null,
    { top: true },
  );
  const r = parse(p.c(p.colors.length - 1, "#e0586a"));
  for (const [f, x, rows] of Y.down ?? []) on(s, x, 0, rows, { y, Y: d, r }, f);
  if (Y.puff)
    for (const f of ["left", "right"])
      face(s, "outer", 1, 2, ".rr.../yYyYy./YyYyYy/yYyYyY/.YyYy.", { y, Y: d, r }, f);
  if (Y.bun) face(s, "outer", 2, 1, ".yY./yYyY/YyYy/.yY.", { y: l, Y: d }, "top");
}

const W = {
  yarn() {},
  // Clothes: cut simply, hemmed with thread.
  jumper(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 0, 10, m, { top: true });
    sew(s, "arms", "outer", 0, 8, m, { top: true });
    const c = p.c(1, p.c(0));
    sew(s, "body", "outer", 10, 10, (q) => (mod(q.x, 2) ? raw(c) : felt(p.c(0)).s));
    sew(s, "arms", "outer", 8, 8, (q) => (mod(q.x, 2) ? raw(c) : felt(p.c(0)).s));
    motif(s, p);
  },
  waistcoat(s, p) {
    const m = fabric(s, p);
    sew(
      s,
      "body",
      "outer",
      0,
      9,
      (q) =>
        q.face === "front" && q.fx > 1 && q.fx < 6 - (q.y > 5 ? 1 : 0) + 0 && q.y < 9 ? null : m(q),
      { top: true },
    );
    on(
      s,
      1,
      0,
      Array(9)
        .fill(0)
        .map((_, i) => (i % 2 ? "t....t" : "......"))
        .join("/"),
      { t: thread(p.c(0)) },
    );
    on(s, 1, 6, "B", { B: raw(p.c(p.colors.length - 1)) });
  },
  dungarees(s, p) {
    const m = fabric(s, p);
    const c = p.c(p.colors.length - 1);
    sew(s, "body", "outer", 6, 11, m, { bottom: true });
    sew(s, "legs", "outer", 0, 8, m, { top: true });
    sew(s, "legs", "outer", 8, 8, (q) => (mod(q.x, 2) ? thread(p.c(0)) : m(q)));
    on(s, 1, 0, "m....m/m....m/B....B/mmmmmm/mttttm/mmmmmm", { m, B: raw(c), t: thread(p.c(0)) });
    on(s, 1, 0, "m....m/m....m/.m..m./.m..m./..mm../..mm..", { m }, "back");
    if (p.has("pocket")) on(s, 2, 4, "tttt/tPPt/tPPt", { t: thread(p.c(0)), P: raw(c) });
  },
  dress(s, p) {
    const m = fabric(s, p);
    const c = p.c(p.colors.length - 1);
    sew(s, "body", "outer", 0, 11, m, { top: true });
    sew(s, "arms", "outer", 0, 2, m, { top: true });
    stitch(s, "arms", "outer", 2, c);
    const n = p.has("long") ? 8 : 5;
    sew(s, "legs", "outer", 0, n, m, { top: true });
    s.wrap("legs", "outer", n, n, (q) => (mod(q.x, 2) ? raw(c) : m(q)));
    sew(s, "body", "outer", 7, 7, c);
    on(s, 2, 0, "cc.c".replace("cc.c", "cccc"), { c: raw(c) });
    on(s, 1, 6, "cc..cc/.cccc./cc..cc", { c: raw(c) }, "back");
    motif(s, p);
  },
  apron(s, p) {
    const m = fabric(s, p);
    on(s, 1, 2, ".mmmm./.mmmm./mmmmmm/mmmmmm/mmmmmm/mttttm/mtmmtm/mttttm/mmmmmm/mmmmmm", {
      m,
      t: thread(p.c(0)),
    });
    sew(s, "legs", "outer", 0, 3, m, { faces: ["front"] });
    on(s, 0, 6, "mmm..mmm/..mmmm../..m..m..", { m }, "back");
    motif(s, p);
  },
  cape(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 0, 11, m, { faces: ["back"], top: true });
    sew(s, "legs", "outer", 0, 5, (q) => (q.y === 5 && mod(q.x, 2) ? thread(p.c(0)) : m(q)), {
      faces: ["back"],
    });
    on(s, 0, 0, "mmmmmmmm/.m.BB.m.", { m, B: raw(p.c(p.colors.length - 1)) });
    motif(s, p, "back");
  },
  raincoat(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 0, 11, m, { top: true });
    sew(s, "arms", "outer", 0, 9, m, { top: true });
    sew(s, "legs", "outer", 0, 4, m);
    on(s, 3, 1, "t.../tB../t.../tB../t.../tB../t.../tB..", {
      t: thread(p.c(0)),
      B: raw(p.c(1, "#fff4e4")),
    });
    if (p.has("hood"))
      sew(
        s,
        "head",
        "outer",
        0,
        7,
        (q) => (q.face === "front" ? (q.y < 1 || q.fx === 0 || q.fx === 7 ? m(q) : null) : m(q)),
        { top: true },
      );
  },
  tutu(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 2, 8, m);
    on(s, 1, 0, "m....m/m....m", { m });
    sew(s, "body", "outer", 9, 11, (q) => (mod(q.x + q.y, 2) ? raw(p.c(0)) : felt(p.c(0)).l));
    sew(
      s,
      "legs",
      "outer",
      0,
      2,
      (q) =>
        q.y === 2 && mod(q.x, 2) ? null : mod(q.x + q.y, 2) ? raw(p.c(1, p.c(0))) : felt(p.c(0)).l,
      { top: true },
    );
  },
  pyjamas(s, p) {
    const m = fabric(s, p);
    for (const q of ["body", "arms", "legs"]) sew(s, q, "outer", 0, 9, m, { top: true });
    sew(s, "body", "outer", 10, 11, m);
    on(s, 3, 1, "B/./B/./B/./B", { B: raw(p.c(p.colors.length - 1)) });
    motif(s, p);
  },
  trousers(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 9, 11, m);
    sew(s, "legs", "outer", 0, p.has("short") ? 4 : 9, m, { top: true });
    stitch(s, "legs", "outer", p.has("short") ? 4 : 9, thread(p.c(0)));
  },
  scarf(s, p) {
    const m = fabric(s, p);
    sew(s, "body", "outer", 0, 1, m, { top: true });
    on(s, 5, 2, "mm/mm/mm/mm/f.", { m, f: raw(p.c(1, p.c(0))) });
    on(s, 2, 1, "mmmm", { m }, "back");
  },
  collar(s, p) {
    sew(s, "body", "outer", 0, 0, p.c(0), { top: true });
    on(s, 3, 1, "BB/BB", { B: raw(p.c(1, "#f0c048")) });
  },
  bow(s, p) {
    const k = { a: raw(p.c(0)), b: felt(p.c(0)).s };
    if (p.has("neck")) on(s, 1, 0, "aabbaa/aabbaa/a....a", k);
    else {
      face(s, "outer", 3, 0, "aabaa", k);
      face(s, "outer", 3, 5, "aa.aa/aabaa/aa.aa", k, "top");
    }
  },
  boots(s, p) {
    sew(s, "legs", "outer", p.has("tall") ? 6 : 8, 11, p.c(0), { bottom: true });
    stitch(s, "legs", "outer", p.has("tall") ? 6 : 8, p.c(1, "#fff4e4"));
  },
  socks(s, p) {
    sew(s, "legs", "outer", 7, 11, fabric(s, p), { bottom: true });
  },
  mittens(s, p) {
    sew(s, "arms", "outer", 8, 11, fabric(s, p), { bottom: true });
    stitch(s, "arms", "outer", 8, p.c(1, "#fff4e4"));
  },
  bag(s, p) {
    const m = fabric(s, p);
    on(
      s,
      1,
      2,
      "mmmmmm/mttttm/mmBBmm/tttttt/mmmmmm/mmmmmm/tmtmtm",
      { m, t: thread(p.c(0)), B: raw(p.c(1, "#f0c048")) },
      "back",
    );
    on(s, 1, 0, Array(6).fill("m....m").join("/"), { m: felt(p.c(0)).s });
  },
  // Hats sit on the outer layer.
  cap(s, p) {
    const m = fabric(s, p);
    sew(s, "head", "outer", 0, 1, m, { top: true });
    face(s, "outer", 0, 1, "bbbbbbbb", { b: raw(p.c(1, p.c(0))) });
    face(s, "outer", 3, 3, "BB/BB", { B: raw(p.c(1, "#fff4e4")) }, "top");
  },
  bobble(s, p) {
    const m = fabric(s, p);
    const c = raw(p.c(p.colors.length - 1));
    sew(
      s,
      "head",
      "outer",
      0,
      1,
      (q) => (q.y === 1 ? (mod(q.x, 2) ? c : felt(p.c(p.colors.length - 1)).s) : m(q)),
      { top: true },
    );
    face(
      s,
      "outer",
      2,
      2,
      ".cd./cdcd/dcdc/.dc.",
      { c, d: felt(p.c(p.colors.length - 1)).s },
      "top",
    );
  },
  nightcap(s, p) {
    const m = fabric(s, p);
    sew(s, "head", "outer", 0, 1, (q) => (q.y === 1 ? raw(p.c(p.colors.length - 1)) : m(q)), {
      top: true,
    });
    face(
      s,
      "outer",
      1,
      0,
      "mmmm/mmmm/.mmm/.mmm/.mm./.BB./.BB.",
      { m, B: raw(p.c(p.colors.length - 1)) },
      "left",
    );
  },
  crown(s, p) {
    for (const f of ["front", "left", "right", "back"])
      face(s, "outer", 0, 0, "a.a..a.a/aaaBaaaa", { a: raw(p.c(0)), B: raw(p.c(1, "#e8788a")) }, f);
  },
  party(s, p) {
    const m = fabric(s, p);
    face(
      s,
      "outer",
      1,
      1,
      "mmmmmm/mmmmmm/mmBBmm/mmBBmm/mmmmmm/mmmmmm",
      { m, B: raw(p.c(p.colors.length - 1)) },
      "top",
    );
    face(s, "outer", 1, 0, ".mmmm.", { m });
  },
  straw(s, p) {
    sew(
      s,
      "head",
      "outer",
      0,
      1,
      (q) =>
        q.y === 1 ? raw(p.c(1, "#e0586a")) : mod(q.x + q.y, 2) ? raw(p.c(0)) : felt(p.c(0)).s,
      { top: true },
    );
    s.wrap("head", "outer", 2, 2, (q) =>
      q.face === "front" && q.fx > 0 && q.fx < 7
        ? null
        : mod(q.x, 2)
          ? raw(p.c(0))
          : felt(p.c(0)).s,
    );
  },
  flower(s, p) {
    face(s, "outer", 5, 0, ".a./aba", { a: raw(p.c(0)), b: raw(p.c(1, "#f0c048")) });
    face(s, "outer", 5, 5, ".a./aba/.a.", { a: raw(p.c(0)), b: raw(p.c(1, "#f0c048")) }, "top");
  },
  glasses(s, p) {
    const k = { a: raw(p.c(0)) };
    face(
      s,
      "outer",
      0,
      1,
      "aaa..aaa/a.aaaa.a/a.a..a.a/aaa..aaa".replace("a.aaaa.a/a.a..a.a", "a.a..a.a/a.aaaa.a"),
      k,
    );
    for (const f of ["left", "right"]) face(s, "outer", f === "left" ? 0 : 4, 2, "aaaa", k, f);
  },
  patch(s, p) {
    const m = fabric(s, p);
    const t = thread(p.c(0));
    const r = "tmtm/mmmt/tmmm/mtmt";
    if (p.has("head")) s.stamp("head", "top", "front", 5, 0, "tmt/mmm", { m, t });
    else if (p.has("back")) s.stamp("body", "top", "back", 3, 5, r, { m, t });
    else if (p.has("knee")) s.stamp("legR", "top", "front", 0, 4, r, { m, t });
    else if (p.has("arm")) s.stamp("armL", "top", "front", 0, 3, r, { m, t });
    else s.stamp("body", "top", "front", 4, 6, r, { m, t });
  },
  motif(s, p) {
    motif(s, p);
  },
  buttons(s, p) {
    on(s, 3, 2, "BB/../BB/../BB".replaceAll("BB", "B."), { B: raw(p.c(0)) });
  },
};
const MOTIFS = {
  heart: "a.a/aaa/aaa/.a.",
  star: "..a../aaaaa/.aaa./.a.a.",
  flower: ".a.a./aabaa/.aba./..c..".replace("c", "b"),
  fish: "a.aaa./aaabaa/a.aaa.",
  moon: ".aa/aa./aa./.aa",
  carrot: "..b/aab/aa./a..",
  bolt: ".aa/aa./.aa/aa.",
  sun: "a.a.a/.aaa./aabaa/.aaa./a.a.a",
  tree: "..a../.aaa./aaaaa/..b..",
  cloud: ".aa../aaaaa/aaaaa",
  apple: "..b./aaaa/aaaa/.aa.",
  bee: ".bb../abab./abab.",
  key: ".aa/.aa/.a./.aa",
  anchor: "..a../.aaa./a.a.a/.aaa.",
  mush: ".aa./abaa/aaba/.bb.",
  x: "a.a/.a./a.a",
  egg: ".aa./abba/abba/.aa.",
  bone: "a...a/aaaaa/a...a",
};
function motif(s, p, f = "front") {
  const n = p.one(Object.keys(MOTIFS));
  if (!n) return;
  const rows = MOTIFS[n];
  const w = Math.max(...rows.split("/").map((r) => r.length));
  const c = p.colors.length;
  const lone = p.name === "motif";
  on(
    s,
    Math.floor((8 - w) / 2),
    3,
    rows,
    { a: raw(p.c(lone ? 0 : c - 2 < 1 ? c - 1 : c - 2)), b: raw(p.c(c - 1)) },
    p.has("back") ? "back" : f,
  );
}

function draw(s, { who, wear }) {
  const n = who.one([...Object.keys(TOYS), "doll"]);
  if (!n) throw new Error(`${s.id}: no such toy`);
  if (n === "doll") doll(s, who, wear);
  else toy(s, who, n);
  for (const p of wear) {
    if (!W[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    W[p.name](s, p);
  }
}

const CAST = `
Big Belly Hippo | c animal | hippo #8c9cc0 #f0c8c0 #e88898 button | patch #e8b058 gingham knee; bow #e0586a neck
Patchwork Bear | c animal | bear #b07848 #f0d8b0 #e0a040 odd | patch #5a90b0 #f4ecd8 gingham; patch #d85a5a head; patch #88a860 #f4ecd8 polka back; scarf #d85a5a #f4ecd8 ticking
Market Mouse | c animal food | mouse #b8a8a8 #f8e8e0 bead | apron #e8b048 #fff4e4 gingham; bow #e0586a; bag #8a5a3c
Rag Doll Annabeth | s girl toy | doll #4a78b8 linen button freckles | yarn #d85a30 plaits #4a78b8; dress #4a78b8 #f8f0e0 calico #f0c048; socks #f8f0e0 #d85a5a bands; boots #5a3a30
Elephant In Pyjamas | c animal night | elephant #98a8b8 #f0c0c0 shut | pyjamas #6a88c8 #f8e8a0 polka; nightcap #6a88c8 #f8e8a0
Sock Monster | c monster | sock #60a888 #f0e8d0 #e05a4a derp fangs | patch #f0b048 arm
Lion With No Roar | c animal | lion #e8b858 #fbeac8 #b86030 big flat | waistcoat #5a8a70 #f0e0b0; bow #c84848 neck
Granny Squares | c art | doll cocoa bead | yarn #e8e0d8 bun; jumper #d8607a #f0c050 #50a0a0 quilt; trousers #5a4a6a; glasses #f0c048; mittens #f0c050
Snail Delivery | c animal | snail #e8c898 #fbeed0 #c86a50 googly | scarf #5a88a8 #f0c048; cap #5a88a8 #f0e0b0
Octopus Knitter | c animal sea | octopus #a868a8 #f0c0d8 big | bobble #50a898 #f8e8c0; scarf #50a898 #f8e8c0 bands
Corduroy Rabbit | c animal | rabbit #a88868 #f0e0c8 #e88898 button corduroy | waistcoat #4a7a6a; patch #d87050 #f4ecd8 polka knee
Duck In Wellies | c animal weather | duck #f8e078 #fff8d8 #f09038 bead cheeks | raincoat #e0584a #fff4e4; boots #3a88a0 #f8e8a0
Pocket Dino | c animal | dino #78b070 #f0ecc0 #e89048 small | dungarees #4a70a0 #f0c048 cord pocket
Sea Captain Walrus | c animal sea | walrus #8a7068 #e8d0b8 #a08478 small | cap #f4ecd8 #3a5080; bow #3a5080 neck; pyjamas #f4ecd8 #3a5080 bands anchor
Cow With One Bell | c animal farm | cow #f8f0e8 #f0c0b8 #6a4a40 button | collar #d85048 #f0c048; flower #f0c048 #d85048
Sleepy Sloth | c animal night | sloth #a08870 #e8d8b8 #6a5040 shut | nightcap #7a70b0 #f4ecd8; patch #7a70b0 #f4ecd8 calico
Moon Cushion | c space night | moon #f0e0a0 #c8b878 #b8a060 shut cheeks | cape #4a5088 #f0e0a0 star; scarf #4a5088 #f0e0a0 polka
Strawberry Rag Doll | s girl food | doll #58884a rose button | yarn #d8485a bunches #58a050; dress #e0505a #fff0dc polka #58a050; socks #fff0dc #58a050 ticking; flower #fff4e4 #f0c048
Shark With A Toothache | c animal sea | shark #7090a8 #f0f0ec #e0586a worry | scarf #f0e0d0 #e0586a polka
Unicorn From The Attic | c fantasy | unicorn #f4ece8 #f0d0dc #a890d0 star | patch #e8b058 #fff4e4 gingham; patch #70b0b0 back; bow #a890d0 neck
Frog Fishing | c animal | frog #78a850 #f0ecc0 #e88040 big flat | waistcoat #a88050 #6a4a30; straw #e0c878 #c84848; boots #4a6a58 tall
Bee Overtime | c animal job | bee #f0c040 #fff0c8 #4a3830 worry | bag #8a6a50 #fff4e4; bow #4a3830 neck
Koala Barista | c animal food | koala #a0a0a8 #f0e8e4 button | apron #4a6a58 #f0e0c0 heart; cap #4a6a58 #f0e0c0
Penguin Snow Day | c animal winter | penguin #40506a #f8f4ec #f0a040 bead | bobble #d8505a #f8f4ec; scarf #d8505a #f8f4ec ticking; mittens #d8505a
Cactus Hug | c nature | cactus #6a9a60 #a8c888 #f088a0 bead cheeks | collar #c87848 #e8a868; bow #f088a0
Fox Storyteller | c animal books | fox #d87838 #fbeed8 #5a3a30 bead | cape #3a6a68 #f0d8a0 calico #f0d8a0; glasses #f0d8a0; boots #5a3a30
Tiny Dragon Blanket | c fantasy | dragon #c85860 #f8dca8 #f0a848 big fangs | cape #6888b8 #f4ecd8 #f0c048 quilt; patch #6888b8 head
Giraffe Stretch | c animal | giraffe #f0c870 #fbeed0 #b87840 small | jumper #5888a0 #f4ecd8 zigzag; trousers #4a5a70 short
Pig Pilot | c animal sky | pig #f0a8a8 #f8d0c8 button | waistcoat #8a5a40 #f0e0c0; cap #8a5a40 #f0e0c0; scarf #f4ecd8; glasses #6a4a3a
Hedgehog Tea Cosy | c animal tea | hedgehog #d8b088 #f8ead0 #7a5a48 bead cheeks | jumper #b05868 #f4d8c0 knit cloud
Turtle Slow Mail | c animal job | turtle #88a868 #f0e8b8 #a87848 shut | cap #4a70a0 #f0c048; scarf #4a70a0; bow #4a70a0 neck
Robot In Felt | c robot | robot #98a8b0 #e8e0d0 #e08048 ring bar | patch #f0c048 #e08048 ticking knee; scarf #e08048
Monkey Bars | c animal sport | monkey #8a5a40 #f0d0a8 #e0584a bead | jumper #f0b840 #e0584a bands; trousers #3a5a80 short; cap #e0584a #f0b840
Llama Holiday | c animal | llama #f0e4d0 #d8b898 #e07858 shut | cape #d85a78 #f0c048 #40a0a0 zigzag #f0c048; collar #40a0a0 #f0c048; flower #d85a78
Fried Egg Friend | c food | egg #fbf6ec #f0c8a0 #f8b830 bead cheeks | trousers #6a88a8 #f4ecd8 gingham; boots #d8584a
Birthday Cake Toy | c food | cake #f0c890 #f8e0b8 #f090a8 shut cheeks | party #70b8c8 #fff4e4 polka #f8d860; motif #f8d860 star
Raccoon Tinker | c animal job | raccoon #8a8a94 #f0ece8 #3a3a44 button | dungarees #a86840 #f0c048 pocket; patch #58887a arm; glasses #f0c048
Rag Doll Pirate | c boy sea | doll #3a3036 honey patch tooth | yarn #3a3036 mop; jumper #f4ecd8 #c84048 bands; trousers #3a5080 short; cap #3a3036 #f4ecd8; boots #6a4430 tall
Crab Rave | c animal sea music | crab #e0604a #f8c8a8 big o | glasses #48c0c0; collar #48c0c0 #f8e060; patch #48c0c0 #f8e060 polka
Whale Who Sings | c animal sea music | whale #5880b0 #e8f0f0 #f0a0a8 shut o | bow #f0a0a8 neck; crown #f0c860 #f0a0a8
Moose In A Jumper | c animal winter | moose #7a5440 #d8b898 #e8d0a0 bead | jumper #b84048 #f4ecd8 knit tree #58885a; scarf #58885a
Axolotl Swim Club | c animal sea sport | axolotl #f4b8c0 #fbe4dc #d85a78 small w | trousers #3a90a8 #f4ecd8 ticking short; cap #3a90a8 #f4ecd8; collar #3a90a8
Cat On The Sofa | c animal | cat #d8a068 #f8e8d0 #a86838 shut w | jumper #6a7a50 #e8dcb0 argyle; socks #e8dcb0 #6a7a50 bands
Toadstool Tot | c nature | toadstool #f0e4cc #d8c8a8 #d0483c bead cheeks | dungarees #6a8a58 #f0e4cc cord
Rag Doll Moonlight | s girl night | doll #8878c0 cocoa button | yarn #2f3050 long #f0d880; dress #3a4478 #f0d880 calico #f0d880 long moon; flower #f0d880; boots #2f3050
Shaggy Blue Thing | c monster | monster #4a90b8 #a8d8d8 #f0a840 derp tooth | patch #d8585a #f4ecd8 gingham; bow #f0a840 neck
Shaggy Pink Thing | c monster | monster #e080a8 #f8d0d8 #8860a8 big tongue plain | trousers #58a090 #f8e8c0 polka; collar #8860a8 #f8e060
Three Eyed Thing | c monster | monster #90a848 #e8e8a0 #c86038 googly zip | jumper #705a88 #e8b850 zigzag; patch #c86038 head
Bread Loaf Baby | c food | bread #b87840 #f4dcae bead cheeks | scarf #e8e0d0 #5880a8 gingham; boots #5880a8
Bat Night Light | c animal night | bat #7a6888 #e0c8d8 #a088b8 bead | pyjamas #f0d070 #7a6888 calico; nightcap #f0d070 #7a6888
Grandpa Owl | c animal | owl #987058 #f0dcb8 #e8a040 ring | jumper #58705a #d8c8a0 argyle; glasses #3a3036; bow #a84048 neck
Beaver Carpenter | c animal job | beaver #90603c #e8c898 #5a3c2c button | dungarees #c86848 #f0c048 #f0c048 ticking pocket; cap #f0c048 #c86848
Platypus Pool Party | c animal sea | platypus #488890 #b8dcd0 #e89048 googly | trousers #e8586a #fff0dc #fff0dc calico short; glasses #e8586a; flower #f8e060 #e89048
Llama In Legwarmers | s animal dance | llama #c8a890 #f4e4d0 #806050 wink | tutu #58b0a8 #f8e8c0; socks #e87858 #f8e8c0 bands; bow #e87858
Patchwork Quilt Kid | c boy art | doll #3a3036 linen bead freckles | yarn #a86838 short; pyjamas #5a88b0 #e8b850 #d86058 quilt; bow #d86058 neck
Tiger Bedtime | c animal night | tiger #e89040 #fbeed8 #4a3430 shut | pyjamas #58786a #f0dcb0 ticking moon; nightcap #58786a #f0dcb0
Panda Picnic | c animal food | panda #f8f4ec #f8f4ec #3a3a42 button cheeks | apron #d8505a #f8f4ec gingham; straw #e8d088 #d8505a
Goose With Opinions | c animal farm | goose #f8f8f4 #ece8e0 #e88838 bead | bow #4a80b0 #4a80b0 neck; straw #e0c878 #4a80b0; waistcoat #4a80b0 #f0e0c0 gingham
Anteater Accountant | c animal job | anteater #887888 #e0d0d0 #3a3440 small | jumper #f0ece4; waistcoat #5a4a70 #e0b850 ticking; glasses #3a3440; bow #d8504a neck
Squirrel Stash | c animal autumn | squirrel #b86038 #f8dcb8 #e0a040 bead w | jumper #d8a848 #6a4a38 knit; bag #6a7a48 #e8c878
Sheep Counting | c animal night | sheep #f8f4ec #d8b8a8 #f0a0a8 shut | nightcap #7088c0 #f8f4ec ticking; collar #7088c0 #f0c048
Black Sheep | c animal | sheep #4a4450 #c8a898 #e8586a wink bar | collar #e8586a #f0c048; boots #e8586a; glasses #e8586a
Chick First Day | c animal farm | chick #fbe070 #fff4c0 #f08830 worry | bag #5890b8 #fff4e4; bow #e0586a neck
Rag Doll Sailor | c boy sea | doll #3a70a8 rose button | yarn #e8c878 mop; jumper #f8f4ec #3a70a8 anchor #3a70a8 #3a70a8; trousers #3a5078; cap #f8f4ec #3a70a8; bow #d8484a neck
Rag Doll Gardener | s girl nature | doll #4a7a48 honey button freckles | yarn #7a4a30 plaits #e8b048; jumper #e8b048 #f4ecd8; dungarees #58885a #e8b048 pocket; straw #e8d088 #d8584a; boots #8a5a3c
Ghost With A Plaster | c halloween | ghost #f0f0f4 #e0e0ec #e8a878 bead o | patch #e8a878 #f4d0b0 head; patch #a8b0d8 #f0f0f4 gingham; bow #e88040 neck; motif #e88040 #a8b0d8 heart back
Candy Corn Ghost | c halloween food | ghost #f8d070 #f8f0e0 #e87830 happy | scarf #e87830 #f8f0e0 bands; party #e87830 #f8f0e0 ticking; motif #e87830 #f8f0e0 star back
Star Made Of Yellow | c space | star #f8d048 #fff0b0 #e88848 happy cheeks | cape #5868b0 #f8d048 polka #f8f0e0; boots #e88848
Dog Ate My Homework | c animal school | dog #c89868 #f8ecd8 #7a5038 worry tongue | jumper #3a5a88 #f0c048 x #f0c048; patch #f8f4ec #90a8c0 ticking arm; bag #c84848
Sheepdog Can't See | c animal farm | sheepdog #b8b8c0 #f8f4f0 #7a7a88 small tongue | collar #3a88a0 #f0c048; bag #3a88a0
Purple Hippo In A Tutu | c animal dance | hippo #a888c8 #f0d0dc #e88898 shut | tutu #f0a0b8 #f8d8e0; crown #f0c860 #f0a0b8; boots #f0a0b8
Hippo In The Bath | c animal | hippo #98a090 #e8d8c0 #e88898 happy | bobble #f0b8c8 #f8f4f0 polka; collar #a8d8e8 #f8f4f0; patch #a8d8e8 #f8f4f0 polka knee
Hippo Weightlifter | c animal sport | hippo #b07868 #f0d0b0 #e88898 button | jumper #3a4a68 #f0c048 star #f0c048; trousers #d8504a short; mittens #f0c048
Opera Mouse In Velvet | c animal fancy music | mouse #d8c8b8 #f8ece0 #e8a0a8 bead cheeks | dress #7a3050 #e8c070 #e8c070 calico long; crown #e8c070 #7a3050; glasses #e8c070
Mouse And His Cheese | c animal food | mouse #a0988c #f0e4d4 #e8a0a0 big | dungarees #5a78a0 #f8d048 pocket; motif #f8d048 #d8a030 egg back; cap #f8d048 #d8a030
Sir Whiskers The Third | c animal fancy | cat #8890a0 #f4f0ec #5a6070 odd | waistcoat #8a3848 #e8c070 cord #e8c070; bow #e8c070 neck; crown #e8c070 #8a3848
Rag Doll Clown | c circus | doll #3a70b0 linen cross | yarn #f07830 bunches #f07830; pyjamas #f8f0e0 #e0484a #3a70b0 polka; party #3a70b0 #f8d048 zigzag #e0484a; boots #e0484a tall
Rag Doll Ballerina | s girl dance | doll #6a4a40 walnut button | yarn #3a2830 bun #f0a0b0; tutu #f0a8b8 #fbe0e4; socks #fbe0e4; flower #fff4e4 #f0c048
Rag Doll Witch | s girl halloween | doll #58a050 mint button zip | yarn #6a4a90 long #e88840; dress #3a3048 #e88840 ticking #e88840; party #3a3048 #e88840; socks #e88840 #3a3048 bands; boots #3a3048
Rag Doll Astronaut | s girl space | doll #3a5a90 cocoa bead | yarn #2c2430 curls; pyjamas #e0683a #f0f0ec #f0f0ec bands star; bag #a8b0b8 #e0683a; boots #a8b0b8 #e0683a tall; mittens #a8b0b8
Rag Doll Baker | c boy food | doll #7a5038 walnut big | yarn #3a2828 curls; jumper #f0c8a0; apron #f8f4ec #d8a058 egg; bobble #f8f4ec; trousers #88584a
Rag Doll In Denim | c boy | doll #3a3036 honey button smile | yarn #3a2c30 fringe; jumper #d8584a #f4ecd8 ticking; dungarees #4a6a98 #f0c048 pocket cord; boots #f4ecd8 #d8584a
Rag Doll Honeybee | s girl nature | doll #4a3830 linen bead freckles | yarn #e8c060 bob; dress #f0c040 #4a3830 bands #4a3830 bee; socks #4a3830 #f0c040 bands; flower #fff4e4
Rag Doll Ghost Hunter | s girl halloween | doll #58b0a0 lilac ring freckles | yarn #58b0a0 bob; raincoat #8a7a58 #f4ecd8; bag #5a4a40 #58b0a0; boots #5a4a40 tall
Doll Of The Woods | s fantasy | doll #a86838 mint cross | yarn #4a7840 long #a86838; dress #8a6a48 #c8d890 #c8d890 calico long mush #d8584a; flower #d8584a; boots #5a4030
Two Tone Teddy | c animal | bear #e0a0a0 #f8e8e0 #c07078 cross zip | patch #6a5a70 head; patch #6a5a70 #e0a0a0 bands; patch #6a5a70 knee; mittens #6a5a70; boots #6a5a70
Mint Bear Cub | c animal food | bear #98d0b8 #f8f0e0 #5a3830 big | bow #5a3830 neck; patch #5a3830 #98d0b8 polka; motif #5a3830 heart back; straw #5a3830 #f8f0e0
Bear With A Broken Heart | c animal | bear #6a6070 #c8b8c0 #a84858 worry frown | motif #d84858 #6a6070 heart; patch #a84858 knee; scarf #c8b8c0 #a84858 ticking
Dino Dentist | c animal job | dino #a878b0 #f0dcec #58b8a8 bead tooth | raincoat #f4f4f0 #58b8a8; glasses #58b8a8
Dragon With Cold Feet | c fantasy winter | dragon #58a0a8 #e8f0d8 #e87850 worry | socks #e87850 #f8f0dc bands; bobble #e87850 #f8f0dc; scarf #e87850 #f8f0dc bands
Axolotl At The Disco | c animal music | axolotl #8878c8 #e0d8f4 #f070a0 star | waistcoat #f0c848 #f070a0 polka; trousers #3a3458; boots #f0c848
Snail In A Hurry | c animal sport | snail #a8b878 #f0ecc8 #d8588a worry | jumper #e8e0d0 #d8588a; cap #d8588a; boots #d8588a
Octopus On Drums | c animal sea music | octopus #e07850 #f8d8b8 googly tongue | cap #3a5a78 #f8d8b8; collar #3a5a78 #f0c848; glasses #3a5a78
Ladybird In Spring | c animal nature | ladybug #d84840 #e8a898 #d84840 bead cheeks #f8f0e4 | bow #f8f0e4; scarf #78a860 #f8f0e4 gingham
Elephant Never Forgets | c animal | elephant #b098a8 #f0d8d8 #e88898 bead | dungarees #e0a848 #4a5a80 #4a5a80 gingham pocket; bow #4a5a80
Winter Fox Cub | c animal winter | fox #e8ecf0 #ffffff #a8b8c8 small cheeks | jumper #4a6a98 #f4f4f0 zigzag; bobble #4a6a98 #f4f4f0; mittens #f4f4f0 #4a6a98
Lost Button Rabbit | s animal toy | bunny #d0b8c8 #f8ece8 #a87898 odd | dress #88a888 #f8ece8 gingham; patch #a87898 back; flower #f0c868 #a87898
Hippo Birthday Guest | c animal | hippo #68a098 #f0e0c0 #e88898 star | party #e8586a #f8e8c0 ticking #f8d048; bow #f8d048 neck; patch #e8586a #f8e8c0 gingham back
Mouse In The Moonlight | c animal night | mouse #6a6a88 #d8d4e8 #a090c0 shut | cape #e8d890 #6a6a88 polka #6a6a88; nightcap #e8d890 #6a6a88
Fox And The Turnip | c animal farm | fox #b05a48 #f4e0c8 #4a3030 wink tongue | dungarees #6a8a70 #f0e0b0 ticking pocket; straw #e0c878 #6a8a70; scarf #f0e0b0
`;

export default cast(CAST, draw);
