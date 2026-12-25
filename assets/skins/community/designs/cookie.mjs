// Style 12, cookie. One character in twelve outfits: a chocolate-chip cookie. The head never
// changes. It's golden dough baked darker at the rim, which stands up off the face in the outer
// layer, with every chip put where it is by hand. Clothes are cut simply, so the cookie is what
// you look at.

import { cast, ERASE, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

// Dough, crust to crumb, and chocolate.
const DOUGH = ["#8a4c20", "#a9642b", "#c37f3b", "#d6974e", "#e2aa62", "#ecbd7c"].map(parse);
const CRUMB = ["#c98f52", "#f0cf98", "#f9e3b8"].map(parse);
const CHOC = { d: parse("#2a140e"), c: parse("#43231a"), l: parse("#70432f") };
const INK = parse("#2b1712");

function dough(q) {
  if (q.face === "bottom") return DOUGH[1];
  const wide = q.w - 1;
  if (q.face === "top") return DOUGH[q.fx === 0 || q.fx === wide || q.y === 0 ? 2 : 4];
  let v = 3.6 - (q.y / (q.h - 1)) * 0.9;
  if (q.fx === 0 || q.fx === wide) v -= 0.9;
  if (q.face === "left") v -= 0.7;
  if (q.face === "back") v -= 0.3;
  const speck = hash(77, q.part.length, q.x, q.y);
  if (speck > 0.9) v += 1;
  if (speck < 0.08) v -= 1;
  return DOUGH[Math.max(1, Math.min(5, Math.round(v)))];
}
// "l" is a chip's lit corner, "c" the chip, "d" its underside.
const chips = (s, part, layer, face, x, y, rows) => s.stamp(part, layer, face, x, y, rows, CHOC);

function bake(s) {
  for (const part of ["head", "body", "arms", "legs"])
    s.wrap(part, "base", 0, 11, dough, { top: true, bottom: true });
  const crust = (q) => DOUGH[q.y === 0 ? 3 : q.y === 7 ? 1 : 2];
  // The rim, with the corners left off so the face reads round.
  for (const face of ["front", "back", "left", "right"]) {
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => {
        const edge = q.fx === 0 || q.fx === 7;
        const cap = q.y === 0 || q.y === 7;
        if (edge && cap) return null;
        return edge || cap ? crust(q) : null;
      },
      { faces: [face] },
    );
    for (const x of [0, 7])
      for (const y of [0, 7]) s.stamp("head", "base", face, x, y, "k", { k: DOUGH[1] });
  }
  s.stamp(
    "head",
    "outer",
    "top",
    0,
    0,
    ".aaaaaa./a......a/a......a/a......a/a......a/a......a/a......a/.aaaaaa.",
    { a: DOUGH[3] },
  );
  chips(s, "head", "outer", "front", 5, 1, "lc/cd");
  chips(s, "head", "base", "front", 1, 1, "lc");
  chips(s, "head", "outer", "front", 6, 6, "l./dc");
  chips(s, "head", "outer", "right", 1, 2, "lcc/ccd");
  chips(s, "head", "base", "right", 5, 5, "lc/.d");
  chips(s, "head", "base", "right", 2, 6, "c");
  chips(s, "head", "outer", "left", 4, 1, "lc/cc/.d");
  chips(s, "head", "base", "left", 1, 4, "lc/cd");
  chips(s, "head", "base", "left", 5, 6, "cd");
  chips(s, "head", "outer", "back", 1, 1, "lc/cd");
  chips(s, "head", "base", "back", 5, 2, "c/d");
  chips(s, "head", "outer", "back", 3, 4, "lcc/ccd");
  chips(s, "head", "base", "back", 1, 6, "lc");
  chips(s, "head", "outer", "top", 2, 2, "lc/cd");
  chips(s, "head", "base", "top", 5, 4, "lc/.d");
  // The face: two big eyes, toasted cheeks, a smile. No chips near it, so it reads small.
  s.stamp("head", "base", "front", 1, 3, "wk..kw/wk..kw/pm..mp/..mm..", {
    w: [255, 252, 244],
    k: INK,
    p: parse("#e07f52"),
    m: parse("#5a2414"),
  });
  // Chips and cracks on the rest of it, back, arms and legs too.
  chips(s, "body", "outer", "front", 1, 2, "lc/cd");
  chips(s, "body", "outer", "front", 5, 5, "lcc/.cd");
  chips(s, "body", "base", "front", 2, 8, "lc/.d");
  chips(s, "body", "base", "front", 6, 1, "c");
  chips(s, "body", "outer", "back", 4, 1, "lcc/ccd");
  chips(s, "body", "outer", "back", 1, 5, "lc/cd");
  chips(s, "body", "base", "back", 5, 8, "lc/.d");
  chips(s, "body", "base", "left", 1, 4, "lc/cd");
  chips(s, "body", "base", "right", 1, 7, "c/d");
  chips(s, "armR", "outer", "right", 1, 2, "lc/cd");
  chips(s, "armR", "base", "front", 1, 6, "lc/.d");
  chips(s, "armR", "base", "back", 1, 8, "cd");
  chips(s, "armR", "base", "front", 2, 10, "c");
  chips(s, "armL", "outer", "left", 1, 5, "lc/cd");
  chips(s, "armL", "base", "front", 1, 2, "lc/cd");
  chips(s, "armL", "base", "back", 2, 4, "l/d");
  chips(s, "armL", "base", "left", 2, 10, "lc");
  chips(s, "legR", "base", "front", 1, 2, "lc/cd");
  chips(s, "legR", "outer", "right", 1, 6, "lc/cd");
  chips(s, "legR", "base", "back", 1, 4, "lcc/.d.");
  chips(s, "legL", "outer", "front", 1, 6, "lc/cd");
  chips(s, "legL", "base", "left", 1, 2, "lc/.d");
  chips(s, "legL", "base", "back", 1, 8, "lc/cd");
}

/** Cloth: five tones, folds in the same few places, darkest where it tucks under. */
function cloth(color, { shine = 0, soft = 0 } = {}) {
  const [L, C, H] = toLch(parse(color));
  const tones = [-0.13, -0.07, 0, 0.05, 0.1].map((d) =>
    fromLch(Math.min(0.98, Math.max(0.13, L + d * (L < 0.35 && d > 0 ? 1.3 : 1))), C, H - d * 60),
  );
  return (q) => {
    if (q.face === "bottom") return tones[0];
    if (q.face === "top") return tones[3];
    let v = 2.6 - q.y * 0.08;
    if (q.fx === q.w - 1) v -= 0.8;
    if (q.fx === 1) v += 0.7 + shine;
    if (q.face === "left") v -= 0.7;
    if (q.face === "back") v -= 0.25;
    const fold = mod(q.x + q.y * 2, 11);
    if (!soft && q.y > 1 && fold === 3) v -= 1;
    if (!soft && q.y > 1 && fold === 5) v += 0.6;
    if (soft) v += (hash(5, q.x, q.y) - 0.5) * 2;
    return tones[Math.max(0, Math.min(4, Math.round(v)))];
  };
}
const flat = (c) => parse(c);
/** Takes the chips off the outer layer where clothes are about to go. */
const bare = (s, ...parts) => {
  for (const part of parts) s.wrap(part, "outer", 0, 11, ERASE, { top: true, bottom: true });
};
const on = (s, part, y0, y1, m, o) => s.wrap(part, "outer", y0, y1, m, o);
const under = (s, part, y0, y1, m, o) => s.wrap(part, "base", y0, y1, m, o);
const F = (s, rows, pal, y = 0, x = 0, layer = "outer") =>
  s.stamp("body", layer, "front", x, y, rows, pal);
const B = (s, rows, pal, y = 0, x = 0) => s.stamp("body", "outer", "back", x, y, rows, pal);
function shoes(s, color, sole, from = 9, laces) {
  const m = cloth(color);
  under(s, "legs", from, 11, m, { bottom: true });
  on(s, "legs", from, 11, (q) => (q.y === 11 ? flat(sole) : m(q)), { bottom: true });
  if (laces) s.stamp("legs", "outer", "front", 1, from, "ww/ww", { w: flat(laces) });
}
function trousers(s, color, to = 10) {
  const m = cloth(color);
  under(s, "legs", 0, to, m, { top: true });
  under(s, "body", 10, 11, m);
  return m;
}
/** A hat's crown and band; the cookie's face and lower rim stay clear of it. */
function crown(s, m, band, rows = 2) {
  on(s, "head", 0, rows, (q) => (q.y === rows ? band(q) : m(q)), { top: true });
}

const OUTFITS = {
  // Two bites: one out of the top of the head, one out of a shoulder.
  plain(s) {
    const k = { "-": ERASE, i: CRUMB[1], h: CRUMB[2], e: CRUMB[0], k: DOUGH[0], c: CHOC.c };
    s.stamp("head", "outer", "front", 0, 0, "-----/----/---/-", k);
    s.stamp("head", "base", "front", 0, 0, "hhhik/hiik/ikk/k", k);
    s.stamp("head", "outer", "right", 3, 0, "-----/.----/.----/...--", k);
    s.stamp("head", "base", "right", 3, 0, "kihhh/.kihh/.kkii/...kk", k);
    s.stamp("head", "outer", "top", 0, 3, "--/---/----/-----/-----", k);
    s.stamp("head", "base", "top", 0, 3, "kk/iik/hhik/hhhik/hhhik", k);
    s.stamp("armL", "base", "front", 1, 0, "khh/.ki/..k", k);
    s.stamp("armL", "base", "left", 0, 0, "hhhk/hhik/iik./kk..", k);
    s.stamp("armL", "base", "top", 0, 0, ".kih/kihi/.kih/..ki", k);
  },
  suit(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#26262e");
    const k = {
      b: flat("#0e0e14"),
      g: flat("#3c3c48"),
      w: flat("#f7f5f0"),
      v: flat("#d5d3d6"),
      r: flat("#c02f38"),
      R: flat("#8a1c2a"),
      s: flat("#e05058"),
      y: flat("#8a8a98"),
    };
    under(s, "body", 0, 11, flat("#f1efea"), { top: true });
    trousers(s, "#26262e");
    s.stamp("legs", "base", "front", 1, 0, "g/g/g/g/g/g/g/g/g", k);
    on(s, "body", 0, 11, m, { top: true });
    on(s, "arms", 0, 9, m, { top: true });
    under(s, "arms", 0, 9, m);
    on(s, "arms", 10, 10, k.w);
    F(s, "ggwssrgg/bggrRggb/.bgrRgb./..grRg../..brRb../...rR.../...bb...", k);
    F(s, "-", { "-": ERASE }, 0, 3);
    F(s, "ww", { w: k.w }, 0, 2, "base");
    F(s, "wsrw", k, 0, 2);
    F(s, "y/./y", k, 7, 4);
    F(s, "ww", k, 3, 5);
    F(s, "bb..bb", k, 8, 1);
    B(s, "gggggggg", k);
    B(s, "b/b/b/b", k, 8, 4);
    s.stamp("arms", "outer", "right", 1, 8, "y/y", k);
    shoes(s, "#17171d", "#0c0c10", 10);
  },
  tuxedo(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#efece6");
    const k = {
      b: flat("#1a1a22"),
      g: flat("#34343f"),
      w: flat("#fffdf8"),
      v: flat("#cfccd2"),
      r: flat("#cf3040"),
      G: flat("#3f7a42"),
    };
    under(s, "body", 0, 11, flat("#fbf9f4"), { top: true });
    trousers(s, "#1e1e26");
    s.wrap("legs", "base", 0, 9, (q) => (q.face === "right" && q.fx === 2 ? k.g : null));
    on(s, "body", 0, 11, m, { top: true });
    on(s, "arms", 0, 9, (q) => (q.y === 9 ? k.v : m(q)), { top: true });
    under(s, "arms", 0, 9, m);
    on(s, "arms", 10, 11, k.w, { bottom: true });
    F(s, "gwbggbwg/bgbbbbgb/bgwwwwgb/.bgwbgb./.bgwwgb./..bgbb../...bb.../...bb...", k);
    F(s, "bbbbbb/.bbbb.", k, 10, 1, "base");
    F(s, "b/./b", k, 8, 4);
    F(s, "r/G", k, 3, 6);
    B(s, "bbbbbbbb", k);
    B(s, "v/v/v", k, 9, 4);
    s.stamp("legs", "base", "right", 0, 0, "..g.", k);
    shoes(s, "#17171d", "#0c0c10", 10);
    s.stamp("legs", "outer", "front", 1, 10, "g", k);
  },
  hoodie(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#2f9a94");
    const k = {
      d: flat("#1b6467"),
      h: flat("#5cc0b4"),
      w: flat("#f6f1e6"),
      ...{ a: DOUGH[4], e: DOUGH[2], c: CHOC.c },
      z: flat("#24787a"),
    };
    trousers(s, "#44608e");
    under(s, "body", 0, 9, m, { top: true });
    under(s, "arms", 0, 9, m);
    on(s, "body", 0, 11, (q) => (q.y === 11 ? k.d : m(q)), { top: true });
    on(s, "arms", 0, 10, (q) => (q.y === 10 ? k.d : m(q)), { top: true });
    F(s, "hhzddzhh/.dw..wd./..w..w..", k);
    F(s, ".aea./acaae/aaaca/.eae.", k, 3, 1);
    F(s, ".dhhhhd./dhhhhhhd/dd....dd", k, 8);
    B(s, "hhhhhhhh/dhhhhhhd/.dhhhhd./..dddd..", k);
    s.stamp("legs", "base", "front", 0, 5, "hh/.h", { h: flat("#7c98c2") });
    shoes(s, "#f08a3c", "#fbf6ea", 9, "#fbf6ea");
  },
  baker(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#f5f1ea");
    const k = {
      b: flat("#c9c3c0"),
      v: flat("#e2dcd8"),
      w: flat("#ffffff"),
      r: flat("#c93a34"),
      R: flat("#932630"),
      a: flat("#4f83b4"),
      A: flat("#cfe0ee"),
      y: flat("#8a8a92"),
    };
    trousers(s, "#5b5f6e");
    s.wrap("legs", "base", 0, 9, (q) => (mod((q.x >> 1) + (q.y >> 1), 2) ? flat("#747989") : null));
    under(s, "body", 0, 11, m, { top: true });
    under(s, "arms", 0, 9, m, { top: true });
    on(s, "arms", 0, 6, (q) => (q.y === 6 ? k.b : m(q)), { top: true });
    F(s, "y..y/..../y..y", k, 2, 2, "base");
    on(
      s,
      "body",
      4,
      11,
      (q) => (q.fx === 0 || q.fx === 7 ? (q.y > 7 ? k.a : null) : mod(q.fx, 2) ? k.a : k.A),
      { faces: ["front"] },
    );
    on(s, "legs", 0, 5, (q) => (q.y === 5 ? k.a : mod(q.fx, 2) ? k.a : k.A), { faces: ["front"] });
    F(s, "aaaaaa/aAAAAa/aaaaaa", k, 8, 1);
    on(s, "body", 7, 7, k.a, { faces: ["left", "right", "back"] });
    B(s, "aa..aa/.aaaa./.a..a./a....a", k, 6, 1);
    F(s, "rrrrrrrr/.rRrrRr./..rRRr../...rr...", k);
    B(s, "rRrrrrRr/...RR...", k);
    F(s, "w", k, 6, 2);
    F(s, "w", k, 10, 5);
    s.wrap("armL", "outer", 8, 11, (q) => (q.y === 8 ? k.w : cloth("#d8604a")(q)), {
      bottom: true,
    });
    const hat = cloth("#fbf8f2");
    on(s, "head", 0, 1, (q) => (q.y === 1 ? k.b : mod(q.x, 4) === 0 ? k.v : hat(q)), { top: true });
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "vwwvvwwv/wwvwwvww/wvwwwwvw/vwwwwwwv/vwwwwwwv/wvwwwwvw/wwvwwvww/vwwvvwwv",
      k,
    );
    shoes(s, "#3a3a44", "#1c1c24", 9);
  },
  winter(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#2f4a7a");
    const k = {
      d: flat("#1c2c54"),
      h: flat("#5472a8"),
      r: flat("#cf3b3b"),
      R: flat("#962838"),
      w: flat("#fbf4ea"),
      v: flat("#d9cfc8"),
      t: flat("#d9a050"),
      T: flat("#8a5a2c"),
    };
    trousers(s, "#5a4a44");
    under(s, "body", 0, 11, m);
    under(s, "arms", 0, 9, m);
    const fur = cloth("#f2e8d8", { soft: 1 });
    on(s, "body", 0, 11, m, { top: true });
    on(s, "arms", 0, 9, (q) => (q.y > 7 ? fur(q) : m(q)), { top: true });
    on(s, "legs", 0, 4, (q) => (q.y > 3 ? fur(q) : q.face === "front" && q.fx === 3 ? k.d : m(q)));
    F(s, "d/d/d/d/d/d/d/d/d", k, 3, 4);
    F(s, "TttT/..../..../TttT/..../..../TttT", k, 4, 2);
    B(s, "dddddd", k, 7, 1);
    B(s, "d/d/d", k, 9, 4);
    const wool = (q) => (mod(q.x, 4) < 2 ? k.r : k.w);
    on(s, "body", 0, 1, (q) => (q.y ? (mod(q.x, 4) < 2 ? k.R : k.v) : wool(q)), { top: true });
    F(s, "rR/rR/wv/wv/rR/rR/w.", k, 2, 6);
    on(s, "arms", 10, 11, cloth("#cf3b3b"), { bottom: true });
    const hat = cloth("#cf3b3b");
    crown(
      s,
      (q) => (q.face !== "top" && mod(q.x, 4) === 1 ? k.w : hat(q)),
      (q) => (mod(q.x, 2) ? k.w : k.v),
      1,
    );
    s.stamp("head", "outer", "top", 2, 2, ".ww./wwwv/wwvv/.vv.", k);
    shoes(s, "#7a4a2c", "#3a2418", 7);
    on(s, "legs", 7, 7, fur);
  },
  astronaut(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#eceef2");
    const k = {
      g: flat("#8d97a8"),
      G: flat("#5b6578"),
      o: flat("#f0813a"),
      O: flat("#b8522a"),
      w: flat("#ffffff"),
      b: flat("#48b4dc"),
      r: flat("#d8484a"),
      y: flat("#f2c84a"),
      n: flat("#2c3a5e"),
    };
    for (const part of ["body", "arms", "legs"])
      under(s, part, 0, 11, m, { top: true, bottom: true });
    on(s, "body", 0, 11, (q) => (q.y === 0 ? k.g : q.y === 9 ? k.G : m(q)), { top: true });
    on(s, "arms", 0, 8, (q) => (q.y === 2 ? k.o : q.y === 3 ? k.O : q.y === 8 ? k.g : m(q)), {
      top: true,
    });
    on(s, "arms", 9, 11, cloth("#5b6578"), { bottom: true });
    F(s, "GGGGGG/GrybbG/GggnnG/GwwnnG/GGGGGG", k, 3, 1);
    F(s, "oo", k, 1, 5);
    B(s, "gggggggg/gwwwwwwg/gwGGGGwg/gwGbbGwg/gwGGGGwg/gwwwwwwg/gggggggg", k, 1);
    on(s, "legs", 0, 7, (q) =>
      q.y === 4 || q.y === 6
        ? k.g
        : q.y === 5
          ? k.w
          : q.face === "right" && q.fx === 1
            ? k.o
            : null,
    );
    shoes(s, "#5b6578", "#2c3a5e", 8);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front"
          ? q.y === 0 || q.y === 7 || q.fx === 0 || q.fx === 7
            ? (q.y === 0 || q.y === 7) && (q.fx === 0 || q.fx === 7)
              ? k.g
              : k.w
            : ERASE
          : m({ ...q, w: 8 }),
      { top: true },
    );
    s.stamp("head", "outer", "front", 5, 1, "ww", { w: flat("#dff4ff") });
    s.stamp("head", "outer", "right", 2, 2, ".gg./goog/goog/.gg.", k);
    s.stamp("head", "outer", "left", 2, 2, ".gg./goog/goog/.gg.", k);
    s.stamp("head", "outer", "back", 0, 5, "oooooooo/OOOOOOOO", k);
    s.stamp("head", "outer", "top", 3, 0, Array(8).fill("oo").join("/"), k);
  },
  knight(s) {
    bare(s, "body", "arms", "legs");
    const steel = (q) => cloth("#aab4c2", { shine: 1 })(q);
    const k = {
      d: flat("#667086"),
      h: flat("#eef3f8"),
      l: flat("#c8d0dc"),
      y: flat("#e2b44a"),
      Y: flat("#a87828"),
      r: flat("#b83238"),
      R: flat("#7c1f2e"),
      a: DOUGH[4],
      e: DOUGH[2],
      c: CHOC.c,
    };
    const mail = (q) => (mod(q.x + q.y, 2) ? k.d : flat("#8a94a6"));
    for (const part of ["body", "arms", "legs"]) under(s, part, 0, 11, mail, { top: true });
    const red = cloth("#b83238");
    on(
      s,
      "body",
      0,
      11,
      (q) => (q.y === 9 ? k.Y : q.face === "left" || q.face === "right" ? null : red(q)),
      { top: true },
    );
    F(s, Array(9).fill("y......y").join("/"), k);
    F(s, ".aa./acae/aeca/.ee.", k, 3, 2);
    F(s, "yy", k, 9, 3);
    on(s, "legs", 0, 4, (q) => (q.y === 4 ? k.y : red(q)), { faces: ["front", "back"] });
    on(s, "arms", 0, 3, (q) => (q.y === 3 ? k.y : steel(q)), { top: true });
    on(s, "arms", 7, 11, (q) => (q.y === 7 ? k.y : steel(q)), { bottom: true });
    on(s, "legs", 6, 11, (q) => (q.y === 6 ? k.h : q.y === 9 ? k.d : steel(q)), { bottom: true });
    const blue = cloth("#345a9c");
    on(s, "body", 0, 11, (q) => (q.fx === 0 || q.fx === 7 ? k.y : blue(q)), {
      faces: ["back"],
      top: false,
    });
    B(s, ".aa./acae/aeca/.ee.", k, 4, 2);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front"
          ? q.y === 0
            ? k.l
            : q.y === 1
              ? k.y
              : q.fx === 0 || q.fx === 7
                ? k.l
                : q.y === 7
                  ? k.d
                  : ERASE
          : q.y === 1
            ? k.y
            : steel({ ...q, w: 8 }),
      { top: true },
    );
    s.stamp("head", "outer", "top", 3, 0, Array(8).fill("rR").join("/"), k);
    s.stamp("head", "outer", "back", 3, 0, "rR/rR/rR/rR/rR/rR", k);
    for (const f of ["left", "right"]) s.stamp("head", "outer", f, 2, 4, "d.d./.d.d", k);
  },
  wizard(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#5a3c9a");
    const k = {
      d: flat("#38246a"),
      y: flat("#f2cc58"),
      Y: flat("#c08a30"),
      h: flat("#8262c4"),
      b: flat("#6a4028"),
      g: flat("#6ad0c0"),
    };
    const star = (q) => (hash(91, q.part.charCodeAt(0), q.x, q.y) > 0.94 ? k.y : m(q));
    under(s, "body", 0, 11, m, { top: true });
    under(s, "legs", 0, 9, m, { top: true });
    under(s, "arms", 0, 9, m);
    on(s, "body", 0, 11, star, { top: true });
    on(s, "arms", 0, 10, (q) => (q.y === 10 ? k.y : q.y === 9 ? k.d : star(q)), { top: true });
    on(s, "legs", 0, 9, (q) =>
      q.y === 9 ? k.y : q.face === "front" && q.fx === 3 ? k.d : star(q),
    );
    F(s, "yh.yy.hy/.yhhhhy./..yhhy../...yy...".replaceAll(".", "h"), k);
    on(s, "body", 8, 8, k.b);
    F(s, "yY", k, 8, 3);
    F(s, "bb/gb/bb", k, 8, 6);
    B(s, ".yyy./yy.../yy.../yy.../.yyy.", k, 2, 2);
    shoes(s, "#6a4028", "#38241a", 10);
    crown(s, star, () => k.y, 1);
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "dddddddd/dhhhhhhd/dhddddhd/dhdyhdhd/dhdhhdhd/dhddddhd/dhhhhhhd/dddddddd",
      k,
    );
    s.stamp("head", "outer", "front", 3, 0, "yy", k);
    s.stamp("head", "outer", "back", 2, 1, "dhhd/.dhd/..dd", k);
  },
  pirate(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#28406a");
    const k = {
      d: flat("#17264a"),
      r: flat("#c93a3a"),
      w: flat("#f6efe0"),
      y: flat("#ecc04a"),
      Y: flat("#a87828"),
      b: flat("#4a2c1c"),
      n: flat("#1c1820"),
      R: flat("#8c2430"),
      h: flat("#48649a"),
    };
    const stripe = (q) => (mod(q.y, 4) < 2 ? k.r : k.w);
    under(s, "body", 0, 11, stripe, { top: true });
    trousers(s, "#5c4634");
    under(s, "arms", 0, 9, m);
    on(s, "body", 0, 11, (q) => (q.face === "front" && q.fx > 1 && q.fx < 6 ? null : m(q)), {
      top: true,
    });
    on(s, "arms", 0, 9, (q) => (q.y === 7 ? k.y : q.y > 7 ? k.r : m(q)), { top: true });
    on(s, "legs", 0, 5, (q) => (q.y === 5 ? k.y : q.face === "front" && q.fx > 1 ? null : m(q)));
    F(s, "hh....hh/yh....hy/.h....h./yd....dy/.d....d./yd....dy", k);
    on(s, "body", 8, 9, k.b, { faces: ["front"] });
    F(s, "yYYy/y..y".replaceAll(".", "Y"), k, 8, 2);
    s.stamp("body", "outer", "front", 1, 0, "bb/.bb/..bb/...bb/....bb/.....bb", k);
    B(s, "hhhhhhhh", k);
    B(s, "yddddy", k, 7, 1);
    B(s, "d/d/d", k, 9, 4);
    shoes(s, "#33201a", "#1a1010", 6);
    on(s, "legs", 6, 6, flat("#6a4430"));
    s.wrap(
      "head",
      "outer",
      0,
      2,
      (q) =>
        q.y === 0
          ? k.n
          : q.y === 1
            ? q.fx === 0 || q.fx === 7
              ? k.n
              : flat("#2c2630")
            : q.face === "front"
              ? q.fx < 1 || q.fx > 6
                ? k.y
                : null
              : k.y,
      { top: true },
    );
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "yyyyyyyy/ynnnnnny/ynnnnnny/yn.nn.ny/ynnnnnny/ynnnnnny/ynnnnnny/yyyyyyyy".replaceAll(
        ".",
        "n",
      ),
      k,
    );
    s.stamp("head", "outer", "front", 0, 0, "ynnccnny/nyyyyyyn", { ...k, c: DOUGH[4] });
    s.stamp("head", "outer", "front", 4, 2, "n.../nnn./.nnn/..n.", k);
    s.stamp("head", "outer", "front", 5, 3, "nn/nn", k);
  },
  sport(s) {
    bare(s, "body", "arms", "legs");
    const m = cloth("#2f9e58");
    const k = { w: flat("#fbf8ee"), v: flat("#d5d5d0"), d: flat("#1c6a40"), y: flat("#f4cc48") };
    under(s, "body", 0, 11, m, { top: true });
    under(s, "arms", 0, 4, m, { top: true });
    on(s, "body", 0, 9, (q) => (q.face === "left" || q.face === "right" ? k.y : m(q)), {
      top: true,
    });
    on(s, "arms", 0, 4, (q) => (q.y === 4 ? k.y : m(q)), { top: true });
    F(s, ".y....y.", k);
    F(s, "yyyy", k, 0, 2);
    F(s, "w.ww/w..w/w.w./w.ww", k, 3, 2);
    B(s, "y......y/..w.ww../.ww...w./..w..ww./..w.w.../..w.www.", k, 1);
    const sh = cloth("#f4f0e4");
    under(s, "body", 10, 11, sh);
    under(s, "legs", 0, 4, sh, { top: true });
    on(s, "legs", 0, 4, (q) => (q.face === "right" && q.fx === 1 ? k.d : q.y === 4 ? k.v : sh(q)), {
      top: true,
    });
    under(s, "legs", 7, 10, (q) => (q.y === 8 ? k.y : m(q)));
    shoes(s, "#20242e", "#f4cc48", 10);
    on(s, "arms", 9, 9, k.w);
    on(s, "head", 1, 1, (q) => (mod(q.x, 8) < 6 ? k.w : k.d));
    on(s, "head", 0, 0, null);
  },
  pyjamas(s) {
    bare(s, "body", "arms", "legs");
    const k = {
      a: flat("#86b4e2"),
      b: flat("#5a86c4"),
      w: flat("#f6f4ee"),
      d: flat("#3c5c9a"),
      y: flat("#f6d870"),
      p: flat("#f0a0b0"),
      P: flat("#c87088"),
    };
    const base = cloth("#8cb6e4");
    const m = (q) =>
      q.face === "top" || q.face === "bottom" ? k.a : mod(q.x, 3) === 0 ? k.w : base(q);
    under(s, "body", 0, 11, m, { top: true });
    under(s, "arms", 0, 9, m, { top: true });
    under(s, "legs", 0, 10, m, { top: true });
    on(s, "body", 0, 11, (q) => (q.y === 11 ? k.d : m(q)), { top: true });
    on(s, "arms", 0, 9, (q) => (q.y === 9 ? k.d : m(q)), { top: true });
    F(s, "dww..wwd/.dwwwwd./...dd...", { ...k, ".": k.a });
    F(s, "d/w/d/d/w/d/d/w", k, 3, 4);
    F(s, "ddd/yad/ddd".replace("yad", "dyd"), k, 4, 5);
    B(s, ".yyy/yy../yy../.yyy", k, 3, 2);
    on(s, "legs", 0, 8, (q) => (q.y === 8 ? k.d : m(q)));
    shoes(s, "#f0a0b0", "#c87088", 9);
    s.stamp("legs", "outer", "front", 1, 9, "ww", k);
    crown(
      s,
      (q) => (mod(q.x, 4) < 2 ? k.b : k.a),
      () => k.w,
      1,
    );
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "bbaabbaa/baabbaab/aabbaabb/abbaabba/bbaabbaa/baabbaab/aabbaabb/abbaabba",
      k,
    );
    s.stamp("head", "outer", "back", 4, 1, "aabb/.aab/..bb/..yy/..yy", k);
    s.stamp("head", "outer", "left", 6, 1, "bb/ab", k);
  },
};
function draw(s, { who, wear }) {
  who.has("cookie");
  bake(s);
  for (const p of wear) {
    if (!OUTFITS[p.name]) throw new Error(`${s.id}: no outfit "${p.name}"`);
    OUTFITS[p.name](s);
  }
}

const CAST = `
Plain Cookie | c cookie food | cookie | plain
Cookie In A Suit | c cookie food fancy | cookie | suit
Cookie In A Tuxedo | c cookie food fancy | cookie | tuxedo
Cookie In A Hoodie | c cookie food casual | cookie | hoodie
Cookie The Baker | c cookie food work | cookie | baker
Cookie In A Winter Coat | c cookie food winter | cookie | winter
Cookie In Space | c cookie food space | cookie | astronaut
Cookie The Knight | c cookie food knight fantasy | cookie | knight
Cookie The Wizard | c cookie food magic fantasy | cookie | wizard
Cookie The Pirate | c cookie food pirate sea | cookie | pirate
Cookie On Match Day | c cookie food sport | cookie | sport
Cookie In Pyjamas | c cookie food night cosy | cookie | pyjamas
`;

export default cast(CAST, draw);
