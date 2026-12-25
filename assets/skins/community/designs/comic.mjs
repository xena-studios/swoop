// Style 10, comic. Inks with a fat brush. Every piece is laid down as one loud flat colour and
// remembers which piece it is; the brush then goes round wherever two pieces meet or one ends.
// Shade is a field of printed dots, shine is a white tick, and shoes are always too big.

import { cast, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

const INK = parse("#1a1220");
const PAPER = [255, 252, 244];
const dotted = (rgb) => {
  const [L, C, H] = toLch(rgb);
  return fromLch(L * 0.86 - 0.01, Math.min(C, 0.25), H - 6);
};
/** Printed colour: flat, with dots where the light doesn't reach. Pieces with a name get inked. */
function print(rgb, piece) {
  const flat = Object.assign([...rgb], { piece });
  const dot = Object.assign([...dotted(rgb)], { piece });
  return (q) => {
    const shy =
      q.face === "left" || q.face === "bottom"
        ? 2
        : q.face === "back" && q.fx > q.w - 4
          ? 1
          : q.face === "front" && q.fx > q.w - 3 && q.y > 2
            ? 1
            : 0;
    if (!shy) return flat;
    return shy === 2
      ? mod(q.fx + q.y, 2)
        ? flat
        : dot
      : mod(q.fx, 2) === 1 && mod(q.y + (q.fx >> 1), 2) === 0
        ? dot
        : flat;
  };
}
function brush(s) {
  s.retouch((c, q, near) => {
    const gap =
      q.part === "body" &&
      (q.face === "front" || q.face === "back") &&
      q.y > 1 &&
      (q.fx === 0 || q.fx === 7);
    const inseam =
      q.part === "legL" &&
      ((q.face === "front" && q.fx === 0) || (q.face === "back" && q.fx === q.w - 1));
    if ((gap || inseam) && c.piece) return INK;
    if (!c.piece) return null;
    for (const [x, y] of q.layer === "outer"
      ? [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]
      : [[0, 1]]) {
      if (q.y + y < 0 || q.y + y >= q.h) continue;
      const n = near(x, y);
      if (n ? n.piece && n.piece !== c.piece : q.layer === "outer") return INK;
    }
    return null;
  });
}

const H = (s, face, rows, y = 0, x = 0, layer = "outer") =>
  s.stamp("head", layer, face, x, y, rows, s.pen);
const B = (s, face, rows, y = 0, x = 0, layer = "top") =>
  s.stamp("body", layer, face, x, y, rows, s.pen);
const sides = (s, rows, y = 0, x = 0) => {
  H(s, "right", rows, y, x);
  const flip = rows.split("/").map((r) => [...r].reverse().join(""));
  H(s, "left", flip.join("/"), y, 8 - x - flip[0].length);
};

// Faces.
const EYES = {
  close: ".WK..KW./.WK..KW.",
  aside: ".KW..KW./.KW..KW.",
  up: ".WK..KW./.WW..WW.",
  lazy: ".DD..DD./.WK..KW.",
  cross: ".KK..KK./.WK..KW.",
  pie: ".KW..WK./.KK..KK.",
  happy: ".KK..KK./K..KK..K",
  shades: "KKKKKKKK/.KWKKWK.",
  cyclops: "..WWWW../..WKKW..",
  dizzy: ".KW..WK./.WK..KW.",
  wide: "WWK..KWW/WWK..KWW",
  odd: "WWW...../WWK..KW.",
  star: ".YK..KY./.KY..YK.",
  patch: ".KK..KW./.KK..KW.",
  wink: "......KW/KKK...KW",
  bored: "KKK..KKK/.WK..KW.",
};
const BROWS = {
  thick: ".KK..KK.",
  raised: "KK....../....KKK.",
  angry: "KK....KK/.KK..KK.",
  worried: ".KK..KK./K......K",
  mono: ".KKKKKK.",
};
const GRIN = {
  grin: "KWWWWWWK/.KKKKKK.",
  smile: ".K....K./..KKKK..",
  smirk: "....KKK./........",
  open: "..KKKK../..KRRK..",
  tongue: ".KKKKKK./...RR...",
  gap: ".KWKWWK./..KKKK..",
  fangs: ".KKKKKK./..W..W..",
  buck: "..KKKK../...WW...",
  oh: "...KK.../...KK...",
  teeth: ".WKWKWK./.KKKKKK.",
  frown: "..KKKK../.K....K.",
  flat: "..KKKK../........",
  saw: "KWKWKWKW/WKWKWKWK",
  whistle: "....KK../........",
};
function face(s, who, eyes = "close", mouth = "grin", dy = 0) {
  const b = who.one(Object.keys(BROWS));
  const e = who.one(Object.keys(EYES), eyes);
  s.stamp("head", "top", "front", 0, 3 + dy, EYES[e], s.pen);
  if (b) s.stamp("head", "top", "front", 0, (BROWS[b].includes("/") ? 1 : 2) + dy, BROWS[b], s.pen);
  s.stamp("head", "top", "front", 0, 6, GRIN[who.one(Object.keys(GRIN), mouth)], s.pen);
}

const SKIN = {
  peach: "#ffc49c",
  honey: "#eda766",
  bronze: "#c47a42",
  cocoa: "#8c5030",
  umber: "#643626",
};
function person(s, who, tone) {
  const skin = parse(SKIN[tone]);
  s.pen.D = dotted(skin);
  s.pen.s = dotted(skin);
  s.wrap("head", "base", 0, 7, print(skin, "skin"), { top: true, bottom: true });
  s.wrap("body", "base", 0, 11, print(skin, "skin"), { top: true, bottom: true });
  s.wrap("arms", "base", 0, 11, print(skin, "skin"), { top: true, bottom: true });
  s.wrap("legs", "base", 0, 11, print(skin, "skin"), { top: true, bottom: true });
  H(s, "front", "...ss...", 5, 0, "base");
  face(s, who);
  if (who.has("freckles")) H(s, "front", "s......s", 5, 0, "base");
  if (who.has("plaster")) H(s, "front", "PP", 5, 6, "base");
  if (who.has("moustache")) H(s, "front", ".KKKKKK./KK....KK", 5, 0, "base");
  if (who.has("beard"))
    s.wrap("head", "outer", 5, 7, (q) =>
      q.face === "front" && q.y < 7 && q.fx > 0 && q.fx < 7
        ? null
        : q.face === "back" || (q.face !== "front" && (q.face === "right" ? q.fx < 4 : q.fx > 3))
          ? null
          : s.pen.K,
    );
}
// Hair: how low it hangs at the brow, column by column, then beside and behind.
const HAIR = {
  mop: [[4, 3, 3, 2, 3, 2, 3, 4], 5, 6],
  long: [[7, 3, 2, 2, 2, 3, 3, 7], 8, 8, 8],
  tails: [[3, 3, 2, 2, 2, 2, 3, 3], 4, 6],
  quiff: [[2, 2, 2, 2, 3, 3, 3, 4], 4, 5],
  bowl: [[3, 3, 3, 3, 3, 3, 3, 3], 5, 5],
  cloud: [[4, 3, 2, 3, 2, 3, 2, 4], 7, 8],
  spike: [[3, 2, 3, 2, 3, 2, 3, 2], 4, 5],
  crest: [[0, 0, 0, 3, 3, 0, 0, 0], 0, 7],
  buns: [[3, 2, 2, 2, 2, 2, 2, 3], 4, 5],
  bob: [[7, 3, 3, 2, 2, 2, 3, 7], 7, 7],
  fade: [[2, 2, 2, 2, 2, 2, 2, 2], 2, 3],
  braid: [[3, 2, 2, 2, 2, 2, 2, 3], 4, 6],
  swoosh: [[6, 5, 4, 3, 3, 2, 2, 2], 5, 6],
  locs: [[6, 2, 3, 2, 3, 2, 3, 6], 7, 8, 5],
};
function hair(s, p) {
  const n = p.one(Object.keys(HAIR), "mop");
  const [f, side, back, fall] = HAIR[n];
  const tint = parse(p.c(0));
  const tip = p.colors[1] ? parse(p.c(1)) : tint;
  const main = print(tint, "hair");
  const ends = print(tip, "hair");
  const low = (q) =>
    q.face === "front"
      ? f[q.fx]
      : q.face === "back"
        ? n === "crest" && (q.fx < 3 || q.fx > 4)
          ? 0
          : back - (fall ? 0 : mod(q.fx, 2))
        : side - (side > 4 ? mod(q.fx, 2) : 0);
  const wild = (q) => {
    const h = low(q);
    return q.y < h ? (q.y > h - 3 && tip !== tint ? ends : main) : null;
  };
  const cap = n === "crest" ? (q) => (q.fx > 2 && q.fx < 5 ? main : null) : main;
  s.wrap("head", "base", 0, 7, (q) => (q.face === "front" ? null : q.y < low(q) ? main : null));
  s.wrap("head", "base", 0, -1, cap, { top: true });
  s.wrap("head", "outer", 0, 7, wild);
  s.wrap("head", "outer", 0, -1, cap, { top: true });
  if (n !== "crest") {
    H(s, "top", "......../.WW...../.W......", 2);
    H(s, "back", ".W....../.W......", 1, 1);
  }
  if (fall)
    s.wrap("body", "outer", 0, fall - 1, (q) => (q.y < fall - mod(q.fx, 2) ? ends : null), {
      faces: ["back"],
    });
  s.pen.h = tint;
  s.pen.t = tip;
  s.pen.r = p.colors[2] ? parse(p.c(2)) : PAPER;
  if (n === "tails") {
    sides(s, ".KrrK./KhhhhK/KhWhhK/KhhhhK/KthhtK/.KttK./..KK..", 1, 1);
  }
  if (n === "buns") {
    H(s, "top", "KKK..KKK/KhhKKhhK/KhWKKhWK/KKK..KKK", 1);
    sides(s, "KhhK/.KK.", 0, 2);
  }
  if (n === "braid")
    B(s, "back", "..KrrK../..KhhK../..KKKK../..KhhK../..KKKK../..KttK../...KK...", 0, 0, "outer");
}

// Ears, noses and the rest of an animal. a is fur, b the pale bits, c the loud bit, i the inside of an ear.
const EARS = {
  point: (s) => {
    H(s, "front", "KaK..KaK/KKK..KKK");
    H(s, "top", ".K....K./KaK..KaK/KiK..KiK", 5);
    sides(s, "KaK/.K.", 0, 5);
    H(s, "back", ".K....K.");
  },
  round: (s) => {
    H(s, "top", "KKK..KKK/KaaKKaaK/KiiKKiiK/KKK..KKK", 2);
    H(s, "front", "KK....KK");
    sides(s, ".KKKK./KaaaaK/KaiiaK/.KKKK.", 0, 1);
  },
  long: (s) => {
    H(s, "top", "KaaKKaaK/KaaKKaaK/KiaKKaiK/KiaKKaiK/KKK..KKK", 0);
    H(s, "back", "KaaKKaaK/KaaKKaaK/KiaKKaiK/KiaKKaiK/.KK..KK.");
  },
  flop: (s) => {
    sides(s, ".KKKK/KcccK/KcccK/KcccK/KcccK/.KKK.", 0, 2);
    H(s, "top", "cK....Kc/cK....Kc/cK....Kc", 3);
  },
  nub: (s) => {
    H(s, "top", "KK....KK/aK....Ka/KK....KK", 3);
    sides(s, "KaK/.K.", 0, 3);
  },
  flap: (s) => {
    sides(s, "KKKKKK./KaaaaaK/KaiiiaK/KaiiiaK/KaaaaaK/.KKaaK./...KK..", 0, 0);
  },
  horn: (s) => {
    H(s, "top", "KbK..KbK/KbK..KbK/.K....K.", 3);
    H(s, "front", ".K....K.");
    sides(s, "KKKK/KbWK/.KK.", 0, 4);
  },
  comb: (s) => {
    H(s, "top", "...KK.../..KccK../..KccK../..KccK../..KccK../..KccK..", 2);
    H(s, "front", "..KccK../...KK...");
    H(s, "back", "..KccK../...KK...");
  },
  bug: (s) => {
    H(s, "top", ".KK..KK./KWWKKWWK/KWWKKWWK/KKK..KKK", 4);
    sides(s, "KKK/KWK/KKK", 0, 4);
  },
  tuft: (s) => {
    H(s, "top", "..K..K../...KK...", 3);
  },
  mane: (s) => {
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front"
          ? q.fx === 0 || q.fx === 7 || q.y === 0
            ? s.pen[mod(q.fx + q.y, 2) ? "c" : "K"]
            : null
          : (q.face === "right" && q.fx < 2) || (q.face === "left" && q.fx > 5)
            ? null
            : s.pen[mod(q.x * 3 + (q.y >> 1), 5) ? "c" : "K"],
      { top: true },
    );
  },
  spine: (s) => {
    H(s, "top", "...KK.../..KccK../...KK.../..KccK../...KK.../..KccK..", 1);
    H(s, "back", "...KK.../..KccK../...KK.../..KccK../...KK.../..KccK../...KK...");
  },
};
const SNOUT = {
  small: ["........", "..bNNb..", ".bbbbbb.", ".bbbbbb."],
  wide: ["bbbbbbbb", "bNbbbbNb", "bbbbbbbb", "KKKKKKKK"],
  pig: [".bbbbbb.", ".bNbbNb.", ".bbbbbb.", "..KKKK.."],
  bill: ["........", ".oooooo.", "oKKKKKKo", "oooooooo"],
  beak: ["..oooo..", ".oKKKKo.", "..oooo..", "........"],
  long: [".bbbbbb.", ".bNbbNb.", ".bbbbbb.", ".KKKKKK."],
  trunk: ["...aa...", "..DaaD..", "..DDDD..", "..DaaD.."],
  dog: [".bNNNNb.", ".bbNNbb.", "bbbKKbbb", "bKKRRKKb"],
  none: ["........", "........", "........", "........"],
};
const TAILS = {
  thin: "......../....KK../......K./.....K../....K...",
  curl: "......../..KKK.../.K...K../...KK.../...K....",
  puff: "..KKKK../.KbbbbK./.KbbbbK./..KKKK..",
  bushy: "...KK.../..KaaK../.KaaaaK./.KacaaK./.KbbbbK./..KKKK..",
  stub: "...KK.../..KaaK../...KK...",
  fan: ".K.KK.K./KcKccKcK/KccccccK/.KccccK./..KKKK..",
  zag: "...KK.../..KccK../...KccK./..KccK../...KK...",
};
const BEAST = {
  cat: ["point", "small", "bushy"],
  dog: ["flop", "dog", "curl"],
  mouse: ["round", "small", "thin"],
  hippo: ["nub", "wide", "stub"],
  bear: ["nub", "small", "stub"],
  pig: ["point", "pig", "curl"],
  rabbit: ["long", "small", "puff"],
  frog: ["bug", "none"],
  croc: ["bug", "wide", "zag"],
  duck: ["tuft", "bill", "fan"],
  elephant: ["flap", "trunk", "thin"],
  cow: ["horn", "wide", "thin"],
  rooster: ["comb", "beak", "fan"],
  lion: ["mane", "small", "thin"],
  horse: ["spine", "long", "bushy"],
  goat: ["horn", "long", "stub"],
  crow: ["tuft", "beak", "fan"],
  monkey: ["round", "small", "curl"],
  fox: ["point", "small", "bushy"],
  raccoon: ["point", "small", "bushy"],
  rhino: ["nub", "long", "thin"],
  dino: ["spine", "wide", "zag"],
  koala: ["round", "dog", "stub"],
  sheep: ["flop", "small", "puff"],
  furry: ["horn", "none", "zag"],
  blob: [null, "none"],
  fiend: ["horn", "none", "thin"],
  yeti: ["tuft", "small"],
  eyeball: ["tuft", "none"],
  swamp: ["spine", "none", "zag"],
};
function beast(s, who, n) {
  const [ear, nose, tail] = BEAST[n];
  const pen = s.pen;
  pen.a = parse(who.c(0));
  pen.b = parse(who.c(1, "#fff0d8"));
  pen.c = parse(who.c(2, "#e84a4a"));
  pen.i = pen.b;
  pen.D = dotted(pen.a);
  pen.N = INK;
  pen.o = parse("#ffa51e");
  const fur = print(pen.a, "fur");
  const mark = who.one(["tabby", "spotted", "shaggy", "patchy", "pinto"]);
  const coat = (q) =>
    mark === "tabby" && mod(q.y, 3) === 1 && q.face !== "front" && mod(q.x, 4) < 3
      ? pen.c
      : mark === "spotted" && hash(s.seed, q.x >> 1, q.y >> 1, 3) > 0.8
        ? pen.c
        : mark === "shaggy" && mod(q.x * 5 + q.y * 2, 9) === 0
          ? dotted(pen.a)
          : mark === "patchy" && hash(s.seed, (q.x + 8) >> 2, q.y >> 2, 5) > 0.64
            ? pen.c
            : mark === "pinto" && q.fx > 3 && q.y < 5 && q.face !== "left"
              ? pen.c
              : fur;
  for (const part of ["head", "body", "arms", "legs"])
    s.wrap(part, "base", 0, 11, coat, { top: true, bottom: true });
  if (!who.has("plain"))
    s.wrap("body", "base", 2, 10, (q) => (q.fx > 1 && q.fx < 6 ? print(pen.b, "belly") : null), {
      faces: ["front"],
    });
  if (ear) EARS[ear](s);
  if (nose !== "none")
    H(s, "front", SNOUT[nose].join("/"), 4, 0, nose === "small" ? "base" : "outer");
  if (nose === "wide" || nose === "bill")
    sides(
      s,
      nose === "wide"
        ? "bbb/bbb/bbb/KKK"
            .split("/")
            .map((r) => [...r].reverse().join(""))
            .join("/")
        : ".o/.K/.o",
      nose === "wide" ? 4 : 5,
      nose === "wide" ? 5 : 6,
    );
  s.last = () => tail && B(s, "back", TAILS[tail], 6, 0, "outer");
  const high = ["wide", "long", "dog", "pig", "beak", "trunk"].includes(nose);
  if (high) s.brim = 1;
  if (n === "raccoon") H(s, "front", "KKKKKKKK/KKKKKKKK", 3, 0, "base");
  if (n === "furry" || n === "yeti")
    s.wrap("legs", "outer", 6, 9, (q) => (mod(q.x, 3) || q.y < 8 ? print(pen.a, "fringe") : null));
  if (high) {
    const b = who.one(Object.keys(BROWS));
    const e = EYES[who.one(Object.keys(EYES), "close")];
    const tailed = s.last;
    s.last = () => {
      tailed();
      H(s, "front", e, 2, 0, "top");
      if (b && !s.hat) H(s, "front", BROWS[b].split("/")[0], 1, 0, "top");
    };
    const m = who.one(Object.keys(GRIN));
    const jaw = {
      grin: ".KKKKKK./.KWWWWK.",
      teeth: "KKKKKKKK/KWKWKWKW",
      gap: "KKKKKKKK/KWKKKKWK",
      saw: "KWKWKWKW/WKWKWKWK",
      tongue: "KKKKKKKK/...KRRK.",
      frown: ".KKKKKK./K......K",
      smile: "K......K/.KKKKKK.",
    }[m];
    if (jaw && (nose === "wide" || nose === "long")) H(s, "front", jaw, 6, 0, "top");
  } else if (nose === "bill") {
    H(s, "front", EYES[who.one(Object.keys(EYES), "close")], 3, 0, "top");
    const b = who.one(Object.keys(BROWS));
    if (b) H(s, "front", BROWS[b].split("/")[0], 2, 0, "top");
  } else face(s, who, n === "eyeball" ? "cyclops" : "close");
}

// Snacks, and other things with no business having legs. Twenty rows from the crown to the hips.
const THING = {
  burger: {
    rows: "aaaaaaaaaggrrrryyaaa",
    wavy: 1,
    dots: ["b", 0.12, 0, 3],
    pal: "#f0a040 #fff0c0",
  },
  pizza: { rows: "bbbaaaaaaaaaaaaaaaaa", dots: ["r", 0.13, 3, 20, 2], pal: "#ffc838 #c8782c" },
  hotdog: { rows: "rrrrrrrrrrrrrrraaaaa", zig: "y", side: "b", pal: "#d8482c #f0b060" },
  egg: { rows: "aaaaaaaaaaaaaaaaaaaa", yolk: 1, pal: "#fffaf0 #ffb81e" },
  donut: {
    rows: "aaaaaaaaaaaaabbbbbbb",
    wavy: 1,
    dots: ["*", 0.17, 0, 12],
    pal: "#ff7ab8 #d88a48",
  },
  popcorn: { rows: "aaaaaaaawwwwwwwwwwww", stripe: "b", lumps: 1, pal: "#ffeeb0 #e83838" },
  soda: { rows: "wwaaaaaaaaaaaabbbaaa", straw: 1, pal: "#28a8e8 #ffffff" },
  cone: {
    rows: "aaaaaaaaaabbbbbbbbbb",
    wavy: 1,
    waffle: "b",
    dots: ["*", 0.08, 0, 8],
    pal: "#ff9ac0 #e0a050",
  },
  taco: { rows: "gryggaaaaaaaaaaaaaaa", wavy: 1, dots: ["b", 0.1, 6, 20], pal: "#f8c040 #d89020" },
  pickle: { rows: "aaaaaaaaaaaaaaaaaaaa", dots: ["b", 0.16, 0, 20], pal: "#58b038 #9ade60" },
  carrot: { rows: "aaaaaaaaaaaaaaaaaaaa", rings: 1, leaf: 1, pal: "#ff8020 #d85a10" },
  berry: {
    rows: "aaaaaaaaaaaaaaaaaaaa",
    dots: ["b", 0.14, 1, 20],
    leaf: 1,
    pal: "#f03048 #ffe070",
  },
  pineapple: { rows: "aaaaaaaaaaaaaaaaaaaa", waffle: "a", leaf: 2, pal: "#ffc020 #c88010" },
  avocado: { rows: "aaaaaaaaaaaaaaaaaaaa", yolk: 2, pal: "#4a8a38 #8a5030" },
  sushi: {
    rows: "aaaaaabbKKKKbbbbbbbb",
    stripes: 1,
    dots: ["w", 0.0, 0, 1],
    pal: "#ff8a58 #fff8ee",
  },
  cookie: { rows: "aaaaaaaaaaaaaaaaaaaa", dots: ["b", 0.15, 0, 20, 2], pal: "#e0a058 #6a3820" },
  pancake: { rows: "yybbbbbaaabbaaabbaab", wavy: 1, pal: "#d88838 #f8c878" },
  fries: { rows: "yyyyyyyyaaaaaaaaaaaa", comb: 1, pal: "#e83030 #ffffff" },
  milk: { rows: "aaaaaaaawwwbbbbbwwww", wavy: 1, pal: "#ffffff #3a88e8" },
  cheese: { rows: "aaaaaaaaaaaaaaaaaaaa", dots: ["b", 0.12, 0, 20, 2], pal: "#ffd028 #d89a10" },
  banana: { rows: "aaaaaaaaaaaaaaaaaaaa", ridge: 1, tip: 1, pal: "#ffe038 #a87820" },
  broccoli: { rows: "aaaaaaaabbbbbbbbbbbb", lumps: 1, pal: "#38a040 #b0d870" },
  chili: { rows: "ggaaaaaaaaaaaaaaaaaa", wavy: 1, ridge: 1, pal: "#e02820 #ff7050" },
  coconut: { rows: "aaaaaaaaaawwwwaaaaaa", hairy: 1, pal: "#8a5432 #b88050" },
  melon: { rows: "aaaaaaaaaaaaaaaawggg", dots: ["K", 0.1, 5, 15], pal: "#ff5868 #38a848" },
  jam: { rows: "bbbaaaaaaaaawwwwaaaa", check: 3, pal: "#a02868 #ffffff" },
  toast: { rows: "bbaaaaaaaaaaaaaaaabb", frame: "b", pal: "#ffd898 #b06828" },
  mushroom: { rows: "aaaaaaaabbbbbbbbbbbb", dots: ["w", 0.2, 0, 3, 2], pal: "#e83030 #fff0d8" },
  clock: { rows: "bbaaaaaabbccccccccbb", ring: 1, pal: "#f8f8f0 #e84838 #38b0d8" },
  bulb: { rows: "aaaaaaaaaaabbbbbbbbb", rings2: 1, pal: "#fff068 #a0a8b8" },
  boombox: { rows: "aabbbbbbaaaaaaaaaaaa", speakers: 1, pal: "#484860 #f04878" },
  telly: { rows: "baaaaaabbbbbbbbbbbbb", frame: "b", knobs: 1, pal: "#80e0f0 #c86a38" },
  cactus: { rows: "aaaaaaaaaaaaaaaaaaaa", ridge: 1, prick: 1, bloom: 1, pal: "#38a860 #ff6aa8" },
  pencil: { rows: "KKbbaaaaaaaaaaawwrrr", ridge: 1, pal: "#ffc820 #f8d8a8" },
  ghosty: { rows: "aaaaaaaaaaaaaaaaaaaa", pal: "#ffffff #c0d8ff" },
  planet: { rows: "aabbaaaaabbaaaccaaaa", wavy: 1, pal: "#ff8838 #ffd890 #a848c8" },
  ball: { rows: "aaaaaaaaaabbbbbaaaaa", pal: "#202028 #ffffff" },
  cloudy: { rows: "aaaaaaaaaaaaaabbbbbb", lumps: 1, bolt: 1, pal: "#e8f4ff #6a90c8" },
  onion: { rows: "aaaaaaaaaaaaaaaaaaaa", ridge: 1, leaf: 1, pal: "#c868b0 #f0b8e0" },
  cupcake: { rows: "aaaaaaaaabbbbbbbbbbb", wavy: 1, pleat: 1, cherry: 1, pal: "#a0f0e0 #ff8a50" },
};
function thing(s, who, n) {
  const T = THING[n];
  const pal = T.pal.split(" ");
  const pen = s.pen;
  pen.a = parse(who.c(0, pal[0]));
  pen.b = parse(who.c(1, pal[1]));
  pen.c = parse(who.c(2, pal[2] ?? "#8a50d8"));
  pen.D = dotted(pen.a);
  const four = { g: "#5cc030", r: "#d03828", y: "#ffd428", w: "#fffaf0", K: "#1a1220" };
  const named = (l) => ("abc".includes(l) ? pen[l] : parse(four[l]));
  const jolly = ["#ffffff", "#ffe040", "#40c8ff", "#8a50e0", "#50d060"].map(parse);
  const skin = (up) => (q) => {
    const y = q.y + up;
    const wob = T.wavy ? (mod(q.x, 4) < 2 ? 0 : 1) : 0;
    const l = T.rows[Math.max(0, Math.min(19, y - wob))];
    const flat = print(named(l), l);
    if (T.dots) {
      const [d, much, y0, y1, big = 1] = T.dots;
      const gx = big > 1 ? (q.x + 40) >> 1 : q.x;
      const gy = big > 1 ? y >> 1 : y;
      if (
        y >= y0 &&
        y < y1 &&
        l !== "w" &&
        hash(s.seed, gx, gy, 9) < much &&
        !(q.face === "front" && up === 0 && y > 2)
      )
        return d === "*" ? jolly[Math.floor(hash(s.seed, q.x, y, 4) * 5)] : named(d);
    }
    if (T.stripe && up) return print(named(mod(q.x, 4) < 2 ? T.stripe : "w"), "tub");
    if (
      T.waffle &&
      l === T.waffle &&
      (T.waffle === "b" || q.face !== "front" || up) &&
      (mod(q.x + y, 4) === 0 || mod(q.x - y, 4) === 0)
    )
      return dotted(named(l));
    if (T.rings && mod(y, 5) === 3 && mod(q.x, 8) < 5 && (up || q.face !== "front"))
      return dotted(pen.a);
    if (T.ridge && mod(q.x, 4) === 0 && (up || q.face !== "front"))
      return T.prick && mod(y, 3) === 0 ? PAPER : dotted(pen.a);
    if (T.stripes && l === "a" && mod(q.x + y, 4) === 0 && (q.face !== "front" || y < 2))
      return PAPER;
    if (T.comb && !up && mod(q.x, 2) === 0 && (q.face !== "front" || y < 2))
      return dotted(named("y"));
    if (T.pleat && l === "b" && mod(q.x, 2)) return dotted(pen.b);
    if (T.hairy && hash(s.seed, q.x, y, 2) > 0.75 && (up || q.face !== "front"))
      return l === "a" ? pen.b : flat;
    if (
      T.lumps &&
      !up &&
      q.face !== "front" &&
      mod(q.x + (mod(y, 6) > 2 ? 2 : 0), 4) === 0 &&
      mod(y, 3) !== 0
    )
      return dotted(pen.a);
    if (T.check && y < 3 && mod((q.x >> 1) + y, 2)) return named("r");
    if (T.rings2 && l === "b" && mod(y, 2)) return dotted(pen.b);
    if (T.frame && q.face === "front" && (q.fx === 0 || q.fx === 7))
      return print(named(T.frame), "frame");
    if (T.side && up && (q.face === "right" || q.face === "left" || q.face === "back"))
      return print(named(T.side), "bun");
    return flat;
  };
  s.wrap("head", "base", 0, 7, skin(0), { bottom: true });
  s.wrap("head", "base", 0, -1, (q) => skin(0)({ ...q, face: "back", y: 0, x: q.fx + q.y * 3 }), {
    top: true,
  });
  s.wrap("body", "base", 0, 11, skin(8), { top: true, bottom: true });
  const limb = print(parse(who.c(3, n === "ghosty" ? "#ffffff" : "#2a2030")), "limb");
  for (const part of ["arms", "legs"])
    s.wrap(part, "base", 0, 11, limb, { top: true, bottom: true });
  if (T.zig)
    B(
      s,
      "front",
      "...yy.../..yy..../...yy.../....yy../...yy.../..yy..../...yy.../....yy../...yy...",
      0,
      0,
      "base",
    );
  if (T.yolk)
    B(
      s,
      "front",
      "..KKKK../.KbbbbK./KbWbbbbK/KbbbbbbK/KbbbbbbK/KbbbbbbK/.KbbbbK./..KKKK..".replaceAll(
        T.yolk === 2 ? "~" : "~",
        "",
      ),
      2,
      0,
      "base",
    );
  if (T.straw) {
    H(s, "top", "......../......../....KK../...KyyK./...KyyK./....KK..");
  }
  if (T.leaf) {
    pen.g = parse("#3cb848");
    H(s, "top", "g..KK..g/.gKggKg./.KggggK./KggggggK/KggggggK/.KggggK./.gKggKg./g..KK..g");
    for (const f of ["front", "left", "right", "back"])
      H(s, f, T.leaf === 2 ? "gKgggKgg/KgKgK.gK/.K.K..K." : "gKggggKg/K.KggK.K/...KK...");
  }
  if (T.tip) {
    s.wrap("head", "outer", 0, 0, INK, { top: true });
    H(s, "top", "......../......../..bbbb../..bbbb../..bbbb../..bbbb..");
  }
  if (T.speakers) {
    B(s, "front", ".KKKKKK./KKbbbbKK/KbKKKKbK/KbKWWKbK/KbKKKKbK/KKbbbbKK/.KKKKKK.", 3, 0, "base");
    B(s, "back", ".cKyKcK./........", 1, 0, "base");
    H(s, "top", "......../KKKKKKKK/KaaaaaaK/KKKKKKKK", 2);
  }
  if (T.knobs) {
    B(s, "front", ".KKKKKK./.KyKyKK./.KKKKKK./......../.K.K.K../.K.K.K..", 3, 0, "base");
    H(s, "top", "K......K/.K....K./..K..K../...KK...", 2);
  }
  if (T.ring) {
    B(s, "front", "..KKKK../.KWWWWK./.KWKWWK./.KWKKWK./.KWWWWK./..KKKK..", 3, 0, "base");
    H(s, "top", "KKK..KKK/KbbKKbbK/KbbKKbbK/KKK..KKK", 2);
    sides(s, "KbbK/.KK.", 0, 2);
  }
  if (T.bloom || T.cherry) {
    pen.P = pen.b;
    if (T.cherry) pen.P = parse("#f02848");
    H(s, "top", "......../..KPPK../.KPPPPK./.KPYPPK./.KPPPPK./..KPPK../...KK...");
  }
  if (T.bolt)
    B(s, "front", "....KK../...KYK../..KYYK../..KYYYK./...KYK../..KYK.../..KK....", 3, 0, "base");
  if (n === "ball") {
    B(s, "front", "..WWWW../.WWKKWW./.WKWWKW./.WWKKWW./.WKWWKW./.WWKKWW./..WWWW..", 2, 0, "base");
  }
  H(s, "right", "W/W", 1, 1, "base");
  face(s, who);
}

const MARK = {
  star: "...11.../...11.../.111111./..1111../..1..1..",
  bolt: "....11../...11.../..1111../...11.../..11....",
  smile: ".1....1./......../.1....1./..1111..",
  heart: ".11.11../.11111../..111.../...1....",
  dots: ".1..1..1/......../...1..1./......../.1..1..1",
  stripe: "11111111/11111111/......../22222222/22222222",
  check: "11..11../11..11../..11..11/..11..11/11..11../11..11..",
  flame: "...1..../..11.1../..1111../.112211./..1221..",
  boom: ".1.11.1./..1221../.122221./..1221../.1.11.1.",
  fish: ".111..1./1211111./11111.1.",
  bone: ".1....1./.111111./.1....1.",
  moon: "..111.../.11...../.11...../..111...",
  cherry: "...3..../..3.3.../.11.11../.11.11..",
  x: ".1....1./..1..1../...11.../..1..1../.1....1.",
  zig: "1...1.../.1.1.1.1/..1...1.",
  ten: "..1.111./..1.1.1./..1.1.1./..1.111.",
  seven: "..1111../.....1../....1.../...1....",
  eye: "..1111../.122221./.123321./..1111..",
  drop: "...1..../..111.../.11111../..111...",
  note: "...111../...1.1../...1.1../.11.11..",
  crown: ".1.11.1./.111111./.111111.",
  paw: ".1.11.1./......../..1111../..1111..",
  plus: "...11.../.111111./.111111./...11...",
  ring: "..1111../.1....1./.1....1./..1111..",
  tri: "...11.../..1..1../.1....1./.111111.",
};
const mark = (s, p, at, fallback) => {
  const n = p.one(Object.keys(MARK));
  if (!n) return;
  const pen = { 1: parse(p.c(at, fallback)), 2: parse(p.c(at + 1, "#ffffff")), 3: INK };
  const y = p.has("low") ? 6 : 3;
  s.stamp("body", "top", "front", 0, y, MARK[n], pen);
  if (p.has("both")) s.stamp("body", "top", "back", 0, y, MARK[n], pen);
};
const dye = (_s, c, piece) => {
  const t = typeof c === "string" ? parse(c) : c;
  return print(t, piece);
};
const G = {
  hair,
  tee(s, p) {
    const m = dye(s, p.c(0), "tee");
    const m2 = dye(s, p.c(1, p.c(0)), "tee");
    s.wrap("body", "base", 0, 11, (q) => (p.has("hoops") && mod(q.y, 4) > 1 ? m2 : m), {
      top: true,
    });
    const n = p.has("sleeves") ? 9 : p.has("bare") ? 0 : 4;
    s.wrap(
      "arms",
      "base",
      0,
      n,
      (q) => (p.has("hoops") && mod(q.y, 4) > 1 ? m2 : p.has("raglan") ? m2 : m),
      { top: true },
    );
    s.wrap("arms", "base", n, n, INK);
    mark(s, p, 1);
  },
  hoodie(s, p) {
    const m = dye(s, p.c(0), "hoodie");
    const c2 = parse(p.c(1, "#ffffff"));
    s.pen.q = c2;
    s.pen.h = parse(p.c(0));
    s.wrap("body", "outer", 0, 10, m, { top: true });
    s.wrap("arms", "outer", 0, 8, m, { top: true });
    B(s, "front", "..KqqK../..q..q../..q..q..", 0);
    if (p.has("up")) {
      s.wrap(
        "head",
        "outer",
        0,
        7,
        (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : m),
        { top: true },
      );
    } else B(s, "back", ".KKKKKK./.KhhhhK./..KhhK../...KK...", 0);
    if (p.has("pocket")) B(s, "front", ".KKKKKK./.KhhhhK./KhhhhhhK", 7);
    mark(s, p, 1);
    s.stamp("arms", "outer", "right", 1, 1, "W./W./.W", s.pen);
  },
  jacket(s, p) {
    const m = dye(s, p.c(0), "jacket");
    const sl = dye(s, p.c(1, p.c(0)), "sleeve");
    const n = p.has("long") ? 11 : 10;
    s.wrap(
      "body",
      "outer",
      0,
      n,
      (q) =>
        q.face === "front" && q.fx > 2 && q.fx < 5
          ? null
          : p.has("quilted") && mod(q.y, 3) === 2
            ? INK
            : m,
      { top: true },
    );
    s.wrap("arms", "outer", 0, 8, (q) => (p.has("quilted") && mod(q.y, 3) === 2 ? INK : sl), {
      top: true,
    });
    if (p.has("long"))
      s.wrap("legs", "outer", 0, 5, (q) => (q.face === "front" && q.fx > 1 ? null : m));
    if (p.has("studs")) B(s, "front", ".W....W./......../.W....W.", 2);
    s.stamp("arms", "outer", "right", 1, 1, "W./W./.W", s.pen);
    const k = p.one(Object.keys(MARK));
    if (k)
      s.stamp("body", "top", "back", 0, 3, MARK[k], {
        1: parse(p.c(2, "#ffd428")),
        2: PAPER,
        3: INK,
      });
  },
  overalls(s, p) {
    const m = dye(s, p.c(0), "bib");
    s.pen.q = parse(p.c(1, "#ffd428"));
    s.wrap("legs", "base", 0, 9, m, { top: true });
    s.wrap("body", "outer", 6, 11, m);
    s.wrap("body", "outer", 0, 5, (q) =>
      (q.face === "front" && q.y > 2 && q.fx > 0 && q.fx < 7) ||
      ((q.fx === 1 || q.fx === 6) && q.face !== "left" && q.face !== "right")
        ? q.y < 3
          ? INK
          : m
        : null,
    );
    B(s, "front", ".q....q.", 3);
    B(s, "front", "..KKKK../..K..K../..KKKK..", 6);
  },
  vest(s, p) {
    const m = dye(s, p.c(0), "vest");
    s.wrap(
      "body",
      "outer",
      0,
      9,
      (q) => (q.face === "front" && q.y < 3 && q.fx > 2 && q.fx < 5 ? null : m),
      { top: true },
    );
    B(s, "front", "...KK.../...KW.../...KK.../...KW.../...KK...", 3);
    mark(s, p, 1);
  },
  dress(s, p) {
    const m = dye(s, p.c(0), "dress");
    const d = parse(p.c(1, "#ffffff"));
    const f = (q) =>
      p.has("dotty") && mod(q.x, 4) === 1 && mod(q.y, 3) === 1
        ? d
        : p.has("striped") && mod(q.y, 4) === 2
          ? d
          : m;
    s.wrap("body", "base", 0, 11, f, { top: true });
    s.wrap("arms", "base", 0, 3, f, { top: true });
    s.wrap("arms", "base", 3, 3, INK);
    s.wrap("legs", "outer", 0, 6, f, { top: true });
    s.wrap("body", "outer", 6, 7, dye(s, p.c(1, "#ffffff"), "sash"));
    mark(s, p, 1);
  },
  skirt(s, p) {
    const m = dye(s, p.c(0), "skirt");
    const d = parse(p.c(1, "#ffffff"));
    s.wrap(
      "legs",
      "outer",
      0,
      5,
      (q) =>
        p.has("plaid") && (mod(q.x, 4) === 0 || q.y === 3)
          ? d
          : p.has("pleats") && mod(q.x, 2)
            ? dotted(parse(p.c(0)))
            : m,
      { top: true },
    );
    s.wrap("body", "outer", 10, 11, m);
  },
  shorts(s, p) {
    const m = dye(s, p.c(0), "shorts");
    const d = parse(p.c(1, "#ffffff"));
    s.wrap(
      "legs",
      "outer",
      0,
      5,
      (q) =>
        p.has("piped") && q.face === "right" && q.fx === 1
          ? d
          : p.has("dotty") && mod(q.x, 3) === 1 && mod(q.y, 3) === 1
            ? d
            : m,
      { top: true },
    );
    s.wrap("legs", "base", 0, 4, m, { top: true });
    s.wrap("body", "outer", 9, 11, m);
    if (p.has("buttons")) B(s, "front", "..WW.WW.".replace("WW.WW.", "W..W.."), 9);
  },
  jeans(s, p) {
    const m = dye(s, p.c(0), "jeans");
    const d = parse(p.c(1, "#ffffff"));
    const f = (q) =>
      p.has("check") && mod((q.x >> 1) + (q.y >> 1), 2)
        ? d
        : p.has("piped") && q.face === "right" && q.fx === 1
          ? d
          : p.has("camo") && hash(s.seed, q.x >> 1, q.y >> 1, 8) > 0.65
            ? d
            : p.has("pin") && mod(q.x, 2)
              ? dotted(parse(p.c(0)))
              : m;
    s.wrap("legs", "base", 0, 9, f, { top: true });
    s.wrap("body", "base", 11, 11, INK);
    if (p.has("baggy")) s.wrap("legs", "outer", 0, 8, f, { top: true });
    if (p.has("ripped")) s.stamp("legs", "top", "front", 1, 4, "KKK/WWW/KKK", s.pen);
  },
  shoes(s, p) {
    const t = parse(p.c(0, "#ffffff"));
    const m = dye(s, t, "shoe");
    const sole = parse(p.c(1, "#ffffff"));
    s.pen.q = sole;
    const y0 = p.has("high") ? 6 : p.has("boots") ? 5 : 8;
    s.wrap("legs", "outer", y0, 11, (q) => (q.y === 11 ? sole : m), { bottom: true });
    s.wrap("legs", "base", y0, 11, m, { bottom: true });
    s.stamp(
      "legs",
      "outer",
      "front",
      0,
      y0 + 1,
      p.has("boots") ? ".W../.W../KKKK" : p.has("high") ? "KWWK/KWWK/KWWK" : "KWWK",
      s.pen,
    );
    s.stamp("legs", "outer", "right", 1, y0 + 1, p.has("boots") ? "" : "W./.W".slice(0, 2), s.pen);
  },
  label(s, p) {
    const k = p.one(Object.keys(MARK));
    s.stamp("body", "top", "back", 0, 3, MARK[k], {
      1: parse(p.c(0)),
      2: parse(p.c(1, "#ffffff")),
      3: INK,
    });
  },
  limbs(s, p) {
    s.wrap("arms", "base", 0, 11, dye(s, p.c(0), "limb"), { top: true, bottom: true });
    s.wrap("legs", "base", 0, 11, dye(s, p.c(1, p.c(0)), "limb"), { top: true, bottom: true });
  },
  gloves(s, p) {
    const c = parse(p.c(0, "#ffffff"));
    s.wrap("arms", "outer", 8, 11, dye(s, c, "glove"), { bottom: true });
    s.stamp("arms", "outer", "right", 0, 9, "..K./.K.K/....".slice(0, 9), s.pen);
  },
  socks(s, p) {
    const a = dye(s, p.c(0, "#ffffff"), "sock");
    const b = parse(p.c(1, "#e83838"));
    s.wrap("legs", "base", 6, 9, (q) => (q.y === 7 ? b : a));
  },
  belt(s, p) {
    s.pen.q = parse(p.c(1, "#ffd428"));
    s.wrap("body", "outer", 10, 11, dye(s, p.c(0, "#3a2820"), "belt"));
    B(s, "front", "..KqqK../..KqqK..", 10);
  },
  chain(s, p) {
    s.pen.q = parse(p.c(0, "#ffd428"));
    B(s, "front", ".q....q./..q..q../...qq.../..KqqK..", 1);
  },
  tie(s, p) {
    s.pen.q = parse(p.c(0));
    B(s, "front", ".WKKKKW./..KqqK../..KqqK../...KK.../..KqqK../..KqqK../..KqqK../...KK...", 0);
  },
  bowtie(s, p) {
    s.pen.q = parse(p.c(0));
    B(s, "front", "KqKKKKqK/KqqqqqqK/KqKKKKqK", 0);
  },
  scarf(s, p) {
    const m = dye(s, p.c(0), "scarf");
    const d = parse(p.c(1, p.c(0)));
    s.wrap("body", "outer", 0, 2, m, { top: true });
    s.pen.q = parse(p.c(0));
    s.pen.d = d;
    B(s, "back", ".KqqK.../.KddK.../.KqqK.../.KddK.../..KK....", 2, 0, "outer");
  },
  braces(s, p) {
    s.pen.q = parse(p.c(0));
    for (const f of ["front", "back"]) B(s, f, Array(11).fill(".q....q.").join("/"), 0);
  },
  pack(s, p) {
    s.pen.q = parse(p.c(0));
    s.pen.d = parse(p.c(1, "#ffd428"));
    B(
      s,
      "back",
      "KKKKKKKK/KqWqqqqK/KqqqqqqK/KKKKKKKK/KqddddqK/KqddddqK/KqqqqqqK/KKKKKKKK",
      1,
      0,
      "outer",
    );
    B(s, "front", Array(6).fill(".q....q.").join("/"), 0);
  },
  cape(s, p) {
    const m = dye(s, p.c(0), "cape");
    s.wrap("body", "outer", 0, 11, m, { faces: ["back"], top: true });
    s.wrap("legs", "outer", 0, 6, m, { faces: ["back"] });
    s.wrap("body", "outer", 0, 1, m);
    const k = p.one(Object.keys(MARK));
    if (k)
      s.stamp("body", "outer", "back", 0, 4, MARK[k], {
        1: parse(p.c(1, "#ffd428")),
        2: PAPER,
        3: INK,
      });
  },
  pads(s, p) {
    const m = dye(s, p.c(0), "pad");
    s.wrap("arms", "outer", 4, 6, m);
    s.wrap("legs", "outer", 3, 6, m);
    s.stamp("legs", "outer", "front", 1, 4, "W", s.pen);
  },
  coat(s, p) {
    G.jacket(s, p);
  },
  strap(s, p) {
    s.pen.q = parse(p.c(0));
    B(s, "front", "Kq....../KqqK..../.KqqK.../..KqqK../...KqqK./....KqqK/.....KqK", 0);
    B(
      s,
      "back",
      "...KK.../...KK.../...KK.../..KqqK../.KqWqqK./.KqqqqK./..KqqK../.KqqqqK./.KqqqqK./..KKKK..",
      1,
    );
  },
  cap(s, p) {
    const m = dye(s, p.c(0), "cap");
    const b = parse(p.c(1, p.c(0)));
    s.pen.q = b;
    s.wrap("head", "outer", 0, s.brim ?? 2, m, { top: true });
    H(s, p.has("backwards") ? "back" : "front", "KqqqqqqK/KKKKKKKK", (s.brim ?? 2) - 1);
    H(s, "top", "......../.WW...../.W....../...KK.../...KK...");
    if (p.has("propeller"))
      H(s, "top", "yy....../.yy...../..yy..../...KK.../...KK.../....yy../.....yy./......yy");
  },
  beanie(s, p) {
    const m = dye(s, p.c(0), "beanie");
    const f = dye(s, p.c(1, p.c(0)), "beanie");
    s.wrap("head", "outer", 0, s.brim ?? 2, (q) => (q.y > 0 ? f : m), { top: true });
    s.pen.q = parse(p.c(1, "#ffffff"));
    if (p.has("bobble")) H(s, "top", "..KKKK../.KqqqqK./.KqWqqK./.KqqqqK./..KKKK..", 1);
  },
  crown(s, p) {
    s.pen.q = parse(p.c(0, "#ffd428"));
    s.pen.d = parse(p.c(1, "#e83838"));
    for (const f of ["front", "left", "right", "back"])
      H(s, f, s.brim ? "q..qq..q/qdqqqqdq" : "q..qq..q/qqqqqqqq/qdqKKqdq");
    H(s, "top", "KKKKKKKK/K......K/K......K/K......K/K......K/K......K/K......K/KKKKKKKK");
  },
  topper(s, p) {
    const m = dye(s, p.c(0), "topper");
    s.pen.q = parse(p.c(1, "#e83838"));
    s.wrap(
      "head",
      "outer",
      0,
      s.brim ?? 2,
      (q) => (q.y === (s.brim ?? 2) - 1 ? s.pen.q : q.y === (s.brim ?? 2) ? INK : m),
      { top: true },
    );
    H(s, "top", "KKKKKKKK/K......K/K.W....K/K......K/K......K/K......K/K......K/KKKKKKKK");
  },
  phones(s, p) {
    s.pen.q = parse(p.c(0));
    H(s, "top", "KKKKKKKK/qqqqqqqq/KKKKKKKK", 2);
    sides(
      s,
      "KqqK../KqqK../KKKKK./KqqqqK/KqWqqK/KqqqqK/.KKKK.".replaceAll("KqqK..", ".KqqK."),
      0,
      1,
    );
  },
  bow(s, p) {
    s.pen.q = parse(p.c(0));
    H(s, "top", "KK....KK/KqKKKKqK/KqqqqqqK/KqKKKKqK/KK....KK", 2);
    H(s, "front", ".KqKKqK.", 0);
  },
  band(s, p) {
    s.pen.q = parse(p.c(0));
    s.wrap("head", "outer", 1, 2, (q) => (q.y === 1 ? s.pen.q : INK));
    H(s, "back", ".qKq..../q...q...", 3, 2);
  },
  bucket(s, p) {
    const m = dye(s, p.c(0), "bucket");
    const d = parse(p.c(1, "#ffffff"));
    s.wrap("head", "outer", 0, s.brim ?? 2, (q) => (q.y < 2 && mod(q.x, 4) === 1 ? d : m), {
      top: true,
    });
  },
  chef(s, p) {
    s.pen.q = PAPER;
    s.wrap("head", "outer", 0, s.brim ?? 2, dye(s, PAPER, "chef"), { top: true });
    H(s, "top", ".K.KK.K./K..K...K/......../K..K..K./......../.K..K..K/K......./.KK..KK.");
    s.pen.d = parse(p.c(0, "#e83838"));
  },
  specs(s, p) {
    s.pen.q = parse(p.c(0, "#1a1220"));
    H(s, "front", "qqqqqqqq/q..qq..q/q..qq..q/qqq..qqq", 2);
    sides(s, "qqq", 3, 5);
  },
  mask(s, p) {
    s.pen.q = parse(p.c(0));
    H(s, "front", "qqqqqqqq/qWWqqWWq/qWKqqKWq/.qq..qq.", 2);
    sides(s, "qqqqqqqq/qqqqqqqq", 3);
    H(s, "back", "qqqKKqqq/qqKqqKqq/..q..q..", 3);
  },
  nightcap(s, p) {
    const m = dye(s, p.c(0), "nightcap");
    s.pen.q = parse(p.c(1, "#ffffff"));
    s.wrap(
      "head",
      "outer",
      0,
      s.brim ?? 2,
      (q) => (q.y === (s.brim ?? 2) ? s.pen.q : mod(q.x, 4) < 2 ? m : s.pen.q),
      { top: true },
    );
    H(s, "back", "..KqqK../..KqqK../..KKKK../..KWWK../...KK...", 2);
  },
  hardhat(s, p) {
    const m = dye(s, p.c(0), "hat");
    s.wrap("head", "outer", 0, s.brim ?? 2, m, { top: true });
    s.pen.q = dotted(parse(p.c(0)));
    H(s, "top", Array(8).fill("..KqqK..").join("/"));
  },
  flower(s, p) {
    s.pen.q = parse(p.c(0));
    H(s, "top", ".KqqK.../KqqqqK../KqYYqK../KqYYqK../KqqqqK../.KqqK...", 1);
  },
  trophy(s, p) {
    s.pen.q = parse(p.c(0, "#ffd428"));
    B(s, "front", "KKKKKKKK/KqWqqqqK/.KqWqqK./..KqqK../...KK.../..KqqK..", 4, 0, "outer");
  },
};
const ORDER = [
  "limbs",
  "tee",
  "dress",
  "socks",
  "jeans",
  "shorts",
  "skirt",
  "shoes",
  "belt",
  "braces",
  "overalls",
  "tie",
  "bowtie",
  "chain",
  "label",
  "vest",
  "hoodie",
  "jacket",
  "coat",
  "pads",
  "gloves",
  "strap",
  "scarf",
  "cape",
  "pack",
  "trophy",
  "hair",
];
function draw(s, { who, wear }) {
  s.pen = {
    K: INK,
    W: PAPER,
    R: parse("#f03a50"),
    P: parse("#ff9ab0"),
    Y: parse("#ffd820"),
    y: parse("#ffd428"),
    o: parse("#ff9a20"),
  };
  const t = who.one(Object.keys(SKIN));
  const b = who.one(Object.keys(BEAST));
  const n = who.one(Object.keys(THING));
  if (t) person(s, who, t);
  else if (b) beast(s, who, b);
  else if (n) thing(s, who, n);
  else throw new Error(`${s.id}: nobody`);
  s.hat = wear.some((p) =>
    ["cap", "beanie", "topper", "band", "crown", "bucket", "chef", "nightcap", "hardhat"].includes(
      p.name,
    ),
  );
  const rank = (p) => (ORDER.includes(p.name) ? ORDER.indexOf(p.name) : 99);
  for (const p of [...wear].sort((x, y) => rank(x) - rank(y))) {
    if (!G[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    G[p.name](s, p);
  }
  s.last?.();
  brush(s);
}

const CAST = `
Big Shoe Benny | c boy city | bronze thick grin | hair mop #2a1a18; hoodie #ff5a28 #ffe040 star; jeans #3a6ad8 baggy; shoes #ffe040; label #ffe040 smile
Pogo Priya | s girl sport | cocoa up open | hair tails #3a1a4a #3a1a4a #ffe040; tee #28c8b0 #ffffff bolt both; shorts #f03a80; socks; shoes #8a50e0 high
Burger On The Run | c food fun | burger aside open worried | limbs #b8402c; gloves #ffd428; shoes #e83030
Hippo Heavyweight | c animal sport fun | hippo #8a78d8 #e0a8d0 #f05080 lazy | shorts #ffc820 #ffffff piped; gloves #e83030; shoes #ffffff #e83030 high; band #e83030
Alley Cat With A Scheme | c animal city | cat tabby #f08a30 #ffe0b0 #b8501c cross angry teeth | gloves; vest #3a3a50; bowtie #40c080; shoes #6a4030 #2a2030
The Mouse Who Always Wins | s animal tiny fun | mouse #f4eee0 #ffb8c8 #a060d0 happy smile | crown; trophy; shorts #8a48d0; shoes #ffd428
Fernando Fancymouse | c animal fancy | mouse #b8a8c8 #f8e8f0 #e85a8a lazy smirk | topper #3a2050 #e8a0ff; jacket #6a30a8 long; tee #fff8ee sleeves; tie #e83a70; jeans #3a2050 pin; gloves; shoes #2a1a3a #a0a0b0
Rubber Hose Goat | c animal retro music | goat #f4f0e6 #ffffff #8a8680 pie smile plain | overalls #4a4644 #f4f0e6; gloves; shoes #8a8680 #f4f0e6; topper #2a2626 #8a8680
Furry Under The Bridge | c monster fun | furry shaggy #30b8c8 #ffe8b0 #ff6a90 odd fangs | shorts #f05a30 dotty; shoes #8a50d8
Pizza Paulie | c food fun | pizza close tongue thick | limbs #3a78d8; gloves; shoes #38a848; cap #e83030
Trombone Tomas | c boy music | peach oh raised | hair quiff #d8782c; jacket #e83030 #ffd428 note; tee #ffffff; jeans #2a3a78; shoes #2a2030; strap #ffd428
Half Pipe Harriet | c girl sport city | honey tongue raised | hair bob #20b8a0 #a8f0d0; tee #ffd428 #3a3040 zig hoops; jeans #5a4a8a baggy ripped; pads #ff5a7a; shoes #ff5a7a high; cap #ff5a7a backwards
Drumroll Dee | s girl music | umber teeth wide | hair cloud #2a1a28 #f0503c; tee #ffffff #f0503c boom both; jeans #2a2838 ripped; shoes #f0503c high; band #ffd428; gloves #2a2838
Marcus With The Mixtape | c boy music city | cocoa grin bored | hair fade #1c1418; jacket #2878e0 #ffffff note; tee #ffd428; jeans #ffffff piped #2878e0 baggy; shoes #2878e0; phones #ffd428; chain
Kite Trouble Kenji | c boy sky fun | peach oh worried up | hair spike #22202c; tee #ff6a50 #ffffff tri; shorts #2a90d0; socks; shoes #ffd428; pack #38b070 #ffffff
Dodgeball Dolores | c girl sport | bronze teeth angry plaster | hair tails #6a2a18 #6a2a18 #ffffff; tee #f03a3a #ffffff seven raglan both; shorts #ffffff #f03a3a piped; socks #ffffff #f03a3a; shoes #f03a3a; pads #3a3040
Captain Pancake | c boy hero food | cocoa grin thick | hair quiff #1c1418; tee #e88a28 #fff0c0 dots sleeves; cape #ffd428 #a85a18 smile; shorts #a85a18; gloves #ffd428; shoes #a85a18 boots; mask #a85a18
Miss Magnet | s girl hero | peach smirk | hair swoosh #e02848; tee #8890a8 #e02848 bolt sleeves; cape #e02848 #ffffff bolt; skirt #e02848; gloves #e02848; shoes #e02848 #ffffff boots; mask #8890a8
The Yawning Yeti Hunter | c boy winter fun | honey oh lazy freckles | hair mop #c87a30; jacket #48a0e8 quilted; tee #f0f0f0; jeans #6a4a34; shoes #6a4a34 boots; beanie #ff7a30 #ffffff bobble; scarf #ff7a30 #ffffff
Noodle Arm Nadia | c girl sport | honey flat raised | hair braid #4a2818 #4a2818 #30c0a0; tee #30c0a0 #ffffff ring bare; jeans #30305a piped; shoes #ffffff #30c0a0; gloves #f04a6a; band #ffffff
Grandpa Thunder | c boy sport retro | peach wide moustache | hair fade #e8e8f0; tee #ffd428 #e83030 bolt both; shorts #e83030 #ffffff piped; socks; shoes #ffffff #e83030; band #e83030; gloves #3a3040
Lunch Lady Lou | c girl food work | bronze smirk bored | hair buns #8a8898; dress #48c0b8 #ffffff striped; gloves #ffe8a0; shoes #ffffff #48c0b8; specs #c02860
Plumeria The Plumber | c girl work | umber grin thick | hair locs #3a1c18 #e8882c; tee #f08870 #fff0e0 hoops sleeves; overalls #2a9a98 #ffffff; shoes #8a4a28 boots; hardhat #f4f0e8; label #ffffff drop
Homework Ate My Dog | c boy school fun | honey frown worried freckles | hair bowl #8a4a20; vest #389048 #ffffff x; tee #ffffff sleeves; jeans #b88848; shoes #5a3828; pack #e83848
Bubble Gum Betty | s girl retro fun | peach wide smile | hair bob #ff70a8 #ffc0d8; dress #40c8d8 #ffffff dotty; socks #ffffff #ff70a8; shoes #ff70a8; bow #ffd428
Skate Punk Suki | c girl city music | peach gap angry | hair crest #50e060; jacket #2a2430 #2a2430 #50e060 x studs; tee #f04a90; skirt #e83838 #2a2430 plaid; shoes #2a2430 #50e060 boots
Zero Gravity Zane | c boy space | umber oh up | hair cloud #1a1418; hoodie #f4f4f8 #f07030 moon up; jeans #d0d4e0 piped #f07030; pads #f07030; shoes #f07030 #3a3a48 boots; gloves #f07030; pack #a0a8b8 #f07030
Tamale Tuesday Teo | c boy food city | bronze grin | hair swoosh #1c1614; tee #ffffff #38a848 flame; shorts #38a848; shoes #e83838; chef #e83838; scarf #e83838
Loud Shirt Larry | c boy summer fun | honey shades smirk | hair mop #e8c048; jacket #ff5a90 #ff5a90 #40e0c0 smile; tee #40e0c0; shorts #f8e8b0; socks #ffffff #ff5a90; shoes #8a5a30; bucket #f8e8b0 #ff5a90
Detective Raincheck | c girl city mystery | cocoa lazy flat | hair long #2a1a1a; coat #d8b070 long; tee #ffffff; tie #7a3ab0; jeans #4a4058; shoes #2a2030; topper #d8b070 #5a3828
Tippy Toe Tanya | s girl dance fun | umber happy smile | hair buns #1c1418; tee #ff8ac0 sleeves; skirt #ffffff #ff8ac0 pleats; socks #ff8ac0 #ffffff; shoes #ff8ac0; bow #ffffff; label #ffffff heart
Couch Champion Cole | c boy game fun | peach lazy tongue | hair mop #5a3420; hoodie #8a98a8 #38d060 ten pocket; jeans #c84848 check #f0e0d0 baggy; shoes #6ad0f0 #ffffff; phones #38d060
Oversized Olga | c girl fashion winter | peach flat bored | hair bowl #f0d068; jacket #ff9020 #ff9020 #ffffff star quilted; tee #3a3040; jeans #3a3040 baggy; shoes #ffffff #ff9020; beanie #3a3040 #ff9020
Boom Mic Mike | c boy work film | cocoa grin raised beard | tee #3a3a48 #ffffff eye both; jeans #6a88b8 ripped; shoes #ff6030; cap #3a3a48 #ff6030; belt; phones #ff6030; hair fade #1a1418
Pickup Game Paulina | c girl sport | bronze grin thick | hair tails #1c1420 #1c1420 #ff7a20; tee #7a38c8 #ffd428 ten bare both; shorts #7a38c8 #ffd428 piped; socks; shoes #ffd428 #7a38c8 high; band #ffd428
Wizard On Work Experience | c boy magic fun | peach worried oh | hair mop #b04a28; dress #4850c8 #ffd428 star; shoes #8a5a30; topper #4850c8 #ffd428; specs #3a3040; gloves #4850c8; label #ffd428 moon
Witch With A Moped | c girl magic city | honey smirk raised | hair long #7ac040 #3a8038; jacket #3a2848 #3a2848 #7ac040 moon; tee #f08028; skirt #3a2848; shoes #7ac040 boots; hardhat #f08028
Laundry Day Leon | c boy home fun | umber flat lazy | hair locs #241814; tee #b8e0f0 #f04a4a heart; shorts #ffffff #f04a4a dotty; socks #38a0d8 #ffffff; shoes #f0a030; cape #f0e0f8
Tooth Fairy Tough Guy | c boy magic fun | bronze gap mono | hair fade #1c1418; tee #ffb0d8 #ffffff star bare both; skirt #ffffff #ffb0d8 pleats; crown #ffffff #ffb0d8; shoes #8a8a98 #3a3a48 boots; gloves #8a8a98
Pigeon Whisperer Pearl | c girl city animal | cocoa happy smile | hair cloud #d8d8e0; coat #68a070 long; tee #f8e0a0; skirt #a86890; shoes #5a3a48 boots; scarf #f08860 #f8e0a0; flower #f04878
Garage Band Gus | c boy music | peach star teeth | hair long #1c1a24; tee #1c1a24 #f04040 flame; jeans #4a6aa8 ripped; belt #1c1a24 #c0c0d0; shoes #f04040 high; strap #f04040
Stunt Double Stella | s girl film sport | honey grin patch | hair braid #e0a030; jacket #ffffff #e83838 #2850d0 star; tee #2850d0; jeans #ffffff piped #e83838; shoes #e83838 #ffffff boots; gloves #2850d0; hardhat #e83838
Hippo Hip Hop | c animal music | hippo #6a88a8 #c8d0d8 #e85a5a gap shades | jacket #e83060 #ffffff star; tee #ffffff; chain; jeans #2a2a48 baggy; shoes #ffd428; cap #e83060 backwards
Hippo In A Tutu Again | c animal dance fun | hippo #88a0a0 #f0d0c8 #f05080 happy smile | dress #a878e0 #ffe080; shoes #ffe080 #a878e0; flower #ffe080; label #ffe080 heart
Hippo Pool Party | c animal summer fun | hippo #48a8a0 #a8e0c8 #f05080 aside teeth | shorts #ff7038 #ffe048 dotty; scarf #ffe048 #ffffff; bucket #ffffff #ff7038; shoes #ffe048 #ffffff
Mademoiselle Mousette | s animal fancy fashion | mouse #d8b898 #ffe8e0 #e8a030 lazy smile | dress #2a8a68 #ffd890 striped; chain #ffffff; shoes #a04a28 boots; flower #ffb030; label #ffd890 crown
Mouse Of The Cheese Cavalry | c animal fancy retro | mouse #8a7060 #e8c8b8 #e84a4a cross flat | jacket #2860b8 #2860b8 #ffd428 crown studs; tee #ffffff; belt #ffffff; jeans #ffffff piped #ffd428; shoes #1c1824 boots; topper #1c1824 #ffd428; gloves
Rubber Hose Bulldog | c animal retro | dog #d0ccc4 #f4f0e8 #6a6662 pie plain | vest #2a2626 #2a2626; bowtie #8a8680; shorts #8a8680 #f4f0e8 buttons; gloves #f8f8f4; shoes #2a2626 #d0ccc4
Rubber Hose Crow | c animal retro music | crow #2a2626 #f4f0e8 #8a8680 wide plain | bowtie #f4f0e8; shorts #b8b4ac #2a2626 piped; gloves #f8f8f4; shoes #8a8680 #f4f0e8; topper #8a8680 #f4f0e8
Rubber Hose Frog | c animal retro dance | frog #a8a49c #f0ece4 #5a5652 pie grin | tee #f0ece4 #3a3634 hoops; shorts #3a3634; gloves #f8f8f4; shoes #f0ece4 #5a5652; bucket #f0ece4 #3a3634
Rubber Hose Horse | c animal retro music | horse #5a5652 #d8d4cc #2a2626 pie teeth plain | braces #f0ece4; shorts #a8a49c buttons; gloves #f8f8f4; shoes #2a2626 #a8a49c; strap #d8d4cc
Rubber Hose Pig | c animal retro food | pig #dcd8d0 #f8f4ec #8a8680 pie | overalls #7a7670 #f8f4ec; gloves #f8f8f4; shoes #3a3634 #dcd8d0; chef #3a3634
Alley Cat In A Cast | c animal city fun | cat patchy #7a8a68 #e0e8c8 #4a5a40 dizzy frown worried | scarf #ffffff; pads #ffffff; tee #e8e0d0 #e83030 plus bare; shoes #5a4a3a
Crocodile Ice Skater | c animal winter sport | croc #48a838 #d8e878 #ffd428 aside saw | tee #ff78b0 #ffffff heart sleeves; skirt #ffffff #ff78b0 pleats; shoes #ffffff #a0c8e8 high; scarf #ff78b0
Duck Off Duty | c animal nature work | duck #2a9a62 #e8dcc0 #8a5030 bored | jacket #f07a28 #f07a28 #ffffff fish; tee #d8c8a0; jeans #6a4a34; shoes #ff9a20 #ff9a20; beanie #f07a28 #8a5030
Elephant On Tiptoes | c animal dance fun | elephant #98a0c0 #d8c8d8 #f05080 worried | vest #f0a030 #ffffff; shorts #6040a0; shoes #f0a030 #ffffff; bowtie #6040a0
Cow With Opinions | c animal farm fun | cow pinto #f8f4ec #f0a8a8 #2a2228 bored | overalls #d84830 #ffd428; shoes #ffd428 #d84830; flower #ffffff
Rooster Rockstar | c animal music farm | rooster #f0e0c0 #ffffff #e82830 angry | jacket #b82870 #7a3ac8 #ffd428 bolt studs; tee #ffd428; jeans #3a4ac0 ripped; shoes #ffffff #ffd428 high; chain #ffffff
Lion Between Haircuts | c animal fun | lion #f0a838 #ffe8b8 #a84818 lazy oh | hoodie #3890d0 #ffffff paw; jeans #38405a; shoes #a84818
Crow With A Side Hustle | c animal city | crow #383448 #6a6488 #28d0c0 aside | coat #a87838 long; tee #ffffff; tie #28d0c0; shoes #ffd428; topper #a87838 #28d0c0
Monkey See Monkey Skate | c animal sport | monkey #8a5230 #f0c090 #e84a4a tongue wide | tee #a0e040 #3a3040 check; shorts #3a3040; pads #ff7030; shoes #ff7030 #ffffff high; hardhat #ff7030
Fox In Borrowed Shoes | s animal city fun | fox #f06828 #fff0e0 #3a2830 aside smirk | hoodie #58b8a0 #ffffff bone; jeans #3a2830; shoes #e8e048 #3a2830
Raccoon Snack Bandit | c animal food night | raccoon #8a8a98 #e8e4e0 #3a3440 happy grin | overalls #48784a #ffd428; tee #d86838; shoes #d86838; beanie #d86838 #ffd428
Rhino Ballroom | c animal dance fancy | rhino #8a90a0 #c0c4cc #e83860 lazy | jacket #1c1a28 #1c1a28 #e83860 star; tee #ffffff; bowtie #e83860; jeans #1c1a28 piped #e83860; shoes #1c1a28 #ffffff
Dino Door To Door | c animal work fun | dino #38b888 #f0e8a0 #ff7848 happy teeth | tee #ffffff sleeves; tie #ff7848; jeans #6a5040; belt; shoes #6a5040 #ffd428; pack #6a5040 #ff7848
Koala Karate | c animal sport | koala #a0a8b8 #e8e8f0 #e83838 cross | jacket #ffffff; belt #1c1824 #ffffff; jeans #ffffff; band #e83838
Sheep In Wolf Pyjamas | c animal night fun | sheep #f8f0e4 #5a4848 #5a4848 happy smile shaggy | hoodie #6a7488 #ffffff paw up; jeans #6a7488; shoes #f0a0a8
Bear Bakery Owner | c animal food work | bear #9a5c30 #f0cc98 #e84a4a close smile | tee #ffffff sleeves; overalls #f0e0c8 #e83838; chef #e83838; shoes #e83838 #ffffff; scarf #e83838
Rabbit Racer | s animal sport | rabbit #f0b8d0 #ffffff #e84a8a angry buck | tee #38c0f0 #ffffff seven sleeves; belt #ffffff #f04040; jeans #38c0f0 piped #ffffff; gloves; shoes #ffffff #f04040; specs #f04040
Three Eyed Neighbour | c monster fun | eyeball spotted #b060e0 #f0c0ff #60e070 grin | tee #ffd428 #b060e0 smile both; jeans #3a78c8 baggy; shoes #60e070
Swamp Thingamajig | c monster nature | swamp shaggy #5a8a38 #c8d060 #a0e040 odd saw | braces #8a5a30; shorts #8a5a30; shoes #e8a030 #5a3820; flower #ff70a0
Red Fiend In Flip Flops | c monster summer | fiend #e83040 #ff9080 #ffd428 aside fangs | shorts #30c0e0 #ffffff dotty; chain; shoes #ffd428 #ffffff; bucket #ffffff #30c0e0; label #ffd428 flame
Yeti Of The Lost Mittens | c monster winter | yeti shaggy #d8f0ff #a0c8f0 #4a80c0 worried frown | scarf #e84a60 #ffffff; gloves #e84a60; shoes #4a80c0; beanie #e84a60 #ffffff bobble
Blob With A Job | c monster work | blob #60e0a0 #c0ffe0 #38b078 bored flat | tee #78a8f0 #ffffff hoops sleeves; braces #e83868; jeans #c8a068; shoes #6a3a28; specs; label #e83868 drop
Doorstep Monster | s monster fun | furry #a040d8 #f0a8ff #ffd428 happy gap spotted | vest #40d0a0 #ffffff smile; bowtie #ffd428; shoes #ffd428 #40d0a0
Hot Dog Sprinter | c food sport | hotdog wide tongue | limbs #f0b060; band #ffffff; gloves; shoes #ffffff #e83030; label #d8482c seven
Egg With Attitude | c food fun | egg cross smirk angry | limbs #fff0d8; shoes #2a2430 #ffb81e high; chain; label #1a1220 zig
Donut Disturb | c food night | donut lazy flat | limbs #d88a48; gloves #ff7ab8; shoes #8a50e0; nightcap #8a50e0
Popcorn Critic | c food film | popcorn aside frown raised | limbs #ffeeb0; specs; gloves; shoes #e83838
Soda Popper | c food fun | soda dizzy open | limbs #28a8e8; gloves; shoes #ffffff #e83890; label #ffffff bolt
Cone Alone | s food summer | cone #8fe0d0 #e0a050 worried frown | limbs #ff9ac0; gloves; shoes #8a50d8
Taco Tornado | c food fun | taco dizzy grin thick | limbs #f8c040; gloves #e83830; shoes #38a848 high
Pickle In A Pickle | c food fun | pickle worried teeth | limbs #58b038; tie #e83838; gloves; shoes #e83838
Carrot Commuter | c food city work | carrot bored flat | limbs #ff8020; tie #3868d0; gloves; shoes #5a3828; pack #5a3828
Strawberry Slugger | s food sport | berry angry teeth | limbs #38a848; gloves #ffffff; shoes #ffffff #f03048
Pineapple On Holiday | c food summer | pineapple shades smile | limbs #ffc020; scarf #ff70a0 #ffffff; shoes #40c8d8
Avocado Toastmaster | c food fancy | avocado happy grin | limbs #4a8a38; bowtie #e83868; gloves; shoes #2a2430; label #a8d068 ring
Salmon Roll Model | c food fashion | sushi lazy smirk | limbs #fff8ee; gloves #ff8a58; shoes #28242c
Cookie Crumbles | c food fun | cookie patch gap | limbs #e0a058; gloves; shoes #40a8e8; label #6a3820 paw
French Fry Fencer | c food sport | fries #3a68d0 aside smirk | limbs #ffd428; gloves #3a68d0; shoes #ffffff #3a68d0 boots; label #ffffff x
Big Cheese | c food fancy | cheese lazy smirk | limbs #2a3a78; topper #2a3a78 #e83838; gloves; shoes #2a2430; tie #e83838; label #2a2430 crown
Banana Slipping | c food fun | banana dizzy oh worried | limbs #7a4ad0; gloves; shoes #40c8b0; label #a87820 zig
Broccoli Bodybuilder | c food sport | broccoli thick grin | limbs #b0d870; belt #8a4a28; gloves #2a2430; shoes #e83838 high; label #38a040 star
Chili Reception | c food fun | chili cross fangs angry | limbs #e02820; gloves #ffffff; shoes #38a040 boots; label #ffd428 flame
Watermelon Lifeguard | c food summer | melon shades grin | limbs #38a848; chain #ffffff; gloves; shoes #ffffff #38a848
Alarm Clock Panic | c fun home | clock wide oh | limbs #e84838; gloves; shoes #38b0d8
Bright Idea Bulb | c fun tech | bulb up open raised | limbs #a0a8b8; gloves; shoes #fff068 #a0a8b8
Boombox On Legs | c music retro | boombox star teeth | limbs #40d0e0; gloves; shoes #f04878 high; label #40d0e0 note
Telly Addict | c retro film | telly dizzy smile | limbs #c86a38; gloves; shoes #3a3040; label #3a2030 dots
Cactus Hugger | c plants fun | cactus happy smile | limbs #38a860; gloves #ffffff; shoes #e87838; scarf #ffd428
`;

export default cast(CAST, draw);
