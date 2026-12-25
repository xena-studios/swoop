// Style 11, everyday. Draws the person you'd actually play as. Clean seven-step ramps that turn
// cool in the shade and warm in the light, rounded like a cylinder, with a few long creases and no
// grain. Hair is combed strand by strand, and clothes come in layers: what's on top casts a
// shadow on what's under it.

import { cast, ERASE, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

// Light -------------------------------------------------------------------------------------

const STEPS = [-0.2, -0.135, -0.07, 0, 0.05, 0.095, 0.135];
/** Seven tones of one colour, dark to light. Shade leans to blue, light leans to yellow. */
function ramp(color) {
  const [L, C, H] = toLch(typeof color === "string" ? parse(color) : color);
  const lean = (to, by) => H + (mod(to - H + 180, 360) - 180) * by;
  return STEPS.map((d, i) => {
    const low = L < 0.35 ? 0.62 : 1;
    const l = Math.min(
      0.975,
      Math.max(0.1, L + d * (d < 0 ? low : L > 0.86 ? 0.6 : L < 0.38 ? 1.45 : 1)),
    );
    return fromLch(
      l,
      C * (i < 3 ? 1.08 : 1 - (i - 3) * 0.05) + (i < 3 ? 0.006 : 0),
      d < 0 ? lean(275, -d * 0.55) : lean(85, d * 1.1),
    );
  });
}
const step = (v) => Math.max(0, Math.min(6, Math.round(v)));
const COLUMNS = { 8: [-0.8, 0, 0.35, 0.5, 0.35, 0.1, -0.3, -1], 4: [-0.25, 0.55, 0.1, -0.85] };

/** Long creases, a few to a part, always in the same places for the same skin. */
function crease(q, much) {
  let v = 0;
  for (let k = 0; k < much; k++) {
    const r = (n) => hash(q.seed, q.part.charCodeAt(0), k, n);
    const x0 = Math.floor(r(1) * (q.part === "body" ? 24 : 16)) - 4;
    const y0 = (q.part === "body" ? 3 : 2) + Math.floor(r(2) * 7);
    const dx = q.x - x0;
    const len = 3 + Math.floor(r(3) * 2);
    if (dx < 0 || dx >= len) continue;
    const y = y0 + (r(4) > 0.5 ? dx >> 1 : -(dx >> 1));
    if (q.y === y) v -= 1.1;
    if (q.y === y - 1) v += 0.7;
  }
  return v;
}
const WEAVE = {
  plain: (q) => crease(q, 4),
  denim: (q) =>
    crease(q, 3) +
    (hash(q.seed, q.x, q.y, 1) > 0.72 ? 0.75 : 0) -
    (hash(q.seed, q.x, q.y, 2) > 0.8 ? 0.6 : 0),
  knit: (q) =>
    (mod(q.x + (q.y >> 1), 2) ? -0.45 : 0.35) + (q.y > 9 ? (mod(q.x, 2) ? -0.6 : 0.3) : 0),
  cable: (q) => (mod(q.x, 4) === 0 ? -1.1 : mod(q.x + q.y, 4) === 1 ? 0.9 : 0),
  leather: (q) => crease(q, 5) * 1.2 + (mod(q.x, 4) === 1 && q.y > 0 && q.y < 5 ? 1.7 : -0.4),
  puffy: (q) => [1.2, 0.3, -1.5][mod(q.y, 3)] + (hash(q.seed, q.x >> 1, q.y, 3) > 0.75 ? 0.6 : 0),
  fleece: (q) => (hash(q.seed, q.x, q.y, 4) - 0.5) * 2.4,
  satin: (q) => Math.sin(q.x * 1.15 + q.y * 0.35) * 1.15,
  steel: (q) => (q.y % 4 === 0 ? 1.4 : q.y % 4 === 3 ? -1.4 : 0) + (q.fx === 1 ? 1 : 0),
  fur: (q) => (hash(q.seed, q.x, (q.y + mod(q.x, 2)) >> 1, 5) - 0.5) * 2.2,
};
/** How lit a place is, 0 to 6, before it's rounded. */
function lit(q, weave = "plain") {
  if (q.face === "top")
    return 4.3 - (q.y === 0 ? 0.8 : 0) + (hash(q.seed, q.fx, q.y, 6) > 0.7 ? 0.5 : 0);
  if (q.face === "bottom") return 1;
  const round = COLUMNS[q.w]?.[q.fx] ?? 0;
  const side = { front: 0, right: -0.1, left: -0.75, back: -0.35 }[q.face];
  return (
    3.25 +
    0.8 -
    (1.7 * q.y) / 11 +
    round * (q.part === "head" ? 0.6 : 1) +
    side +
    WEAVE[weave](q) +
    (hash(q.seed, q.x, 7) - 0.5) * 0.6
  );
}
const PATTERN = {
  stripes: (q) => (mod(q.y, 4) === 1 || mod(q.y, 4) === 2 ? 1 : 0),
  pinstripe: (q) => (mod(q.x, 3) === 0 ? 1 : 0),
  thin: (q) => (mod(q.y, 3) === 1 ? 1 : 0),
  plaid: (q) =>
    mod(q.x, 4) === 0 && mod(q.y, 4) === 0 ? 2 : mod(q.x, 4) === 0 || mod(q.y, 4) === 0 ? 1 : 0,
  check: (q) => (mod((q.x >> 1) + (q.y >> 1), 2) ? 1 : 0),
  fairisle: (q) =>
    q.y === 2 || q.y === 8
      ? mod(q.x, 2)
        ? 1
        : 0
      : q.y === 4 || q.y === 6
        ? mod(q.x, 4) === 1
          ? 2
          : 0
        : q.y === 5
          ? mod(q.x, 4) === 3
            ? 0
            : 1
          : 0,
  argyle: (q) => {
    const a = Math.abs(mod(q.x, 6) - 3) + Math.abs(mod(q.y, 6) - 3);
    return a < 2 ? 1 : a === 3 ? 2 : 0;
  },
  dots: (q) =>
    mod(q.x, 4) === 1 && mod(q.y, 4) === 1 ? 1 : mod(q.x, 4) === 3 && mod(q.y, 4) === 3 ? 1 : 0,
  blots: (q) => (hash(q.seed, (q.x + 40) >> 1, q.y >> 1, 11) > 0.68 ? 1 : 0),
  camo: (q) => {
    const h = hash(q.seed, (q.x + 40 + (q.y >> 1)) >> 1, q.y >> 1, 12);
    return h > 0.72 ? 1 : h < 0.25 ? 2 : 0;
  },
  tiedye: (q) => mod(Math.floor(Math.hypot(q.x - 4, q.y - 5) / 1.7), 3),
  block: (q) => (q.y < 4 ? 1 : 0),
  band: (q) => (q.y > 3 && q.y < 7 ? 1 : 0),
  fade: (q) => (q.y + (mod(q.x, 2) ? 1 : 0) > 7 ? 1 : 0),
  halves: (q) => (q.x > 3 && q.x < 14 ? 1 : 0),
  daisies: (q) => {
    const [a, b] = [mod(q.x, 5), mod(q.y + (q.x > 3 ? 2 : 0), 5)];
    return a === 2 && b === 2 ? 2 : Math.abs(a - 2) + Math.abs(b - 2) === 1 ? 1 : 0;
  },
  stars: (q) => (hash(q.seed, q.x, q.y, 13) > 0.9 ? 1 : 0),
  scales: (q) => (mod(q.y, 2) === 0 ? (mod(q.x, 4) < 2 ? 1 : 0) : mod(q.x, 4) > 1 ? 1 : 0),
};
/** A garment's cloth: its colours, its weave and its pattern, from the piece's own words. */
function cloth(p, { weave = "plain", from = 0, plain = false, or = "#f1ede6" } = {}) {
  const w = p.one(Object.keys(WEAVE), weave);
  const pat = p.one(Object.keys(PATTERN));
  const ramps = [0, 1, 2].map((i) => ramp(p.c(from + i, p.c(from, or))));
  return (q) =>
    ramps[pat && !plain && q.face !== "top" && q.face !== "bottom" ? PATTERN[pat](q) : 0][
      step(lit(q, w))
    ];
}
const tint = (color, weave) => {
  const r = ramp(color);
  return (q) => r[step(lit(q, weave))];
};
const shades = (color, n) => {
  const r = ramp(color);
  return r[n];
};
/** Three tones of a colour under three letters, for drawing by hand. */
const inks = (color, a, b, c) => {
  const r = ramp(color);
  return { [a]: r[1], [b]: r[3], [c]: r[5] };
};

const near = (q) => (q.face === "right" ? 7 - q.fx : q.fx); // steps back from the face, on the head's sides
const box = (s, part, y0, y1, paint, o) => s.wrap(part, "outer", y0, y1, paint, o);
const under = (s, part, y0, y1, paint, o) => s.wrap(part, "base", y0, y1, paint, o);
const mirror = (rows) =>
  rows
    .split("/")
    .map((r) => [...r].reverse().join(""))
    .join("/");
const temples = (s, rows, y, x, pal) => {
  s.stamp("head", "outer", "right", x, y, rows, pal);
  const m = mirror(rows);
  s.stamp("head", "outer", "left", 8 - x - m.split("/")[0].length, y, m, pal);
};

// People --------------------------------------------------------------------------------------

const SKIN = {
  porcelain: "#f6d5c4",
  fair: "#efbf9f",
  olive: "#d8a478",
  tan: "#c68a5c",
  caramel: "#a96c42",
  brown: "#82502f",
  deep: "#5d3722",
  ebony: "#432819",
  mint: "#9fd0a4",
  lilac: "#b9a2dc",
  ash: "#b9bcc8",
  sky: "#8fbfe0",
  coral: "#e08a78",
};
const EYES = {
  soft: ["......../.WI..IW./.WJ..JW."],
  small: ["......../......../.WI..IW."],
  lashes: [".K....K./.KI..IK./.WJ..JW."],
  tall: [".KK..KK./.WI..IW./.WJ..JW."],
  aside: ["......../.IW..IW./.JW..JW."],
  sleepy: ["......../.KK..KK./.WI..IW."],
  closed: ["......../......../.KK..KK."],
  happy: ["......../.KK..KK./K..KK..K"],
  dots: ["......../.K....K./.K....K."],
  stern: [".KK..KK./..I..I../.WJ..JW."],
  wink: ["......KK/.WI...../.WJ..KK."],
  bright: ["......../WII..IIW/WIJ..JIW"],
  down: ["......../.ss..ss./.KI..IK."],
  round: [".WW..WW./.WI..IW./.ss..ss."],
};
const MOUTH = {
  none: "",
  smile: ".m..m./..mm..",
  line: "..mm..",
  smirk: "...mm./......",
  open: "..rr../..rr..",
  grin: ".mWWm.",
  cat: ".m..m./..mm..",
  pout: "..rr..",
  frown: "..mm../.m..m.",
  tongue: ".mmmm./...r..",
};
const BEARD = {
  stubble: "s......s/ss.ss.ss/ssssssss",
  full: "h......h/hhhhhhhh/hhhhhhhh",
  goatee: "......../..h..h../..hhhh..",
  moustache: "..hhhh../.h....h.",
  chops: "h......h/hh....hh/hh....hh",
};
function person(s, who, tone) {
  const color = parse(SKIN[tone]);
  const r = ramp(color);
  s.skin = r;
  const flesh = (q) => {
    if (q.part === "head") {
      if (q.face === "front")
        return r[
          q.y === 7
            ? 2
            : q.fx === 0
              ? 3
              : q.fx === 7
                ? 2
                : q.y === 6 && (q.fx === 2 || q.fx === 5)
                  ? 4
                  : q.y < 3
                    ? 3
                    : q.fx === 3 && q.y > 2
                      ? 4
                      : 3
        ];
      return r[q.face === "bottom" ? 1 : q.face === "back" ? (q.y > 5 ? 2 : 3) : q.y > 5 ? 2 : 3];
    }
    return r[step(lit(q) - WEAVE.plain(q) * 0.7)];
  };
  for (const part of ["head", "body", "arms", "legs"])
    under(s, part, 0, 11, flesh, { top: true, bottom: true });
  const iris = ramp(who.c(0, "#5a3a22"));
  const mark = (c) => Object.assign([...c], { still: true });
  const dark = toLch(color)[0] < 0.5;
  const blush = ramp(fromLch(toLch(color)[0] - 0.02, toLch(color)[1] + 0.06, 18));
  const pen = {
    W: mark(dark ? [238, 232, 226] : [252, 250, 248]),
    I: mark(iris[1]),
    J: mark(iris[4]),
    K: mark(shades("#33222a", 2)),
    s: mark(r[2]),
    m: mark(ramp(fromLch(toLch(color)[0] - 0.17, 0.09, 22))[3]),
    r: mark(ramp("#a8424a")[3]),
    b: mark(blush[3]),
    n: mark(r[2]),
  };
  s.eyes = pen;
  const e = who.one(Object.keys(EYES), "soft");
  if (who.colors[1]) pen.L = mark(ramp(who.c(1))[1]);
  s.stamp("head", "base", "front", 3, 5, ".n", pen);
  s.stamp("head", "base", "front", 0, 3, EYES[e][0], pen);
  if (who.colors[1]) s.stamp("head", "base", "front", 5, 4, "L./L.", pen);
  if (who.has("blush")) s.stamp("head", "base", "front", 0, 6, ".b....b.", pen);
  if (who.has("freckles")) s.stamp("head", "base", "front", 0, 6, "s.s..s.s", pen);
  if (who.has("plaster"))
    s.stamp("head", "base", "front", 5, 6, "PQP".slice(0, 3), {
      P: mark([240, 214, 178]),
      Q: mark([250, 236, 214]),
    });
  if (who.has("paint")) s.stamp("head", "base", "front", 0, 6, "p......p", { p: mark(iris[3]) });
  const m = who.one(Object.keys(MOUTH), "none");
  if (MOUTH[m]) s.stamp("head", "base", "front", 1, 6, MOUTH[m], pen);
  s.beard = who.one(Object.keys(BEARD));
  if (who.has("pointed"))
    temples(
      s,
      "rrr..../.rrrr../..sss.."
        .split("/")
        .map((x) => x.slice(0, 6))
        .join("/"),
      3,
      1,
      { r: r[4], s: r[2] },
    );
  if (who.has("vampire")) s.stamp("head", "base", "front", 2, 7, "W..W", pen);
}

// Hair. How low each lock hangs: across the brow, back along the sides, across the back, and
// then how far it falls behind the shoulders and in front of them.
const HAIR = {
  tousled: ["43232334", "55544566", "66767667", 0, 0],
  fringe: ["33444433", "55556666", "76677667", 0, 0],
  swept: ["54433222", "65445566", "66776676", 0, 0],
  curtains: ["65322356", "66555666", "76767767", 0, 0],
  crop: ["22222222", "43334444", "44454445", 0, 0],
  buzz: ["11111111", "32222333", "33333333", 0, 0],
  undercut: ["22333443", "32222222", "33344333", 0, 0],
  fade: ["22222222", "21111111", "22222222", 0, 0],
  bowl: ["44444444", "44555555", "66666666", 0, 0],
  shag: ["54343345", "77667778", "88888888", 3, 2],
  mullet: ["32332323", "44445678", "88888888", 5, 0],
  curls: ["43433434", "56565666", "67676767", 0, 0],
  afro: ["32222223", "55667777", "88888888", 0, 0],
  locs: ["52332325", "76787878", "88888888", 6, 4],
  twists: ["23232323", "34345454", "56565656", 0, 0],
  cornrows: ["11111111", "33344455", "77777777", 5, 0],
  waves: ["63322336", "88777888", "88888888", 9, 5],
  long: ["63222336", "88888888", "88888888", 11, 6],
  bluntlong: ["43333334", "88888888", "88888888", 10, 7],
  bob: ["73333337", "88877777", "88888888", 0, 0],
  bobswept: ["75433227", "88777777", "88888888", 0, 0],
  pixie: ["54433223", "65455566", "66677666", 0, 0],
  ponytail: ["43222234", "54444555", "66666666", 8, 0, "pony"],
  highpony: ["33322333", "43333333", "44444444", 9, 0, "pony"],
  twintails: ["43322334", "65444444", "55555555", 0, 7, "twin"],
  buns: ["43222234", "54444444", "55566555", 0, 0, "buns"],
  topknot: ["22222222", "33333333", "44444444", 0, 0, "knot"],
  braid: ["53222235", "65555666", "77777777", 0, 8, "braid"],
  braids: ["42222224", "64444555", "66666666", 0, 9, "plaits"],
  halfup: ["62222226", "76667888", "88888888", 7, 3, "half"],
  hime: ["73333337", "88888888", "88888888", 11, 0],
  messybun: ["53232235", "65454455", "55656565", 0, 0, "knot"],
  sidepart: ["22233445", "44444555", "55666655", 0, 0],
  slick: ["11111111", "32233344", "66666666", 0, 0],
  spiky: ["42413142", "53636464", "68686868", 0, 0],
  wolfcut: ["53433435", "76566788", "88888888", 5, 3],
  ringlets: ["52323325", "78787878", "88888888", 6, 6, "ring"],
  bald: null,
  balding: ["00000000", "00033344", "55555555", 0, 0],
};
function comb(s, p) {
  const base = ramp(p.c(0, "#4a2f22"));
  const tips = ramp(p.c(1, p.c(0, "#4a2f22")));
  const streak = p.colors[2] ? ramp(p.c(2)) : null;
  const split = p.has("split");
  const tight = p.words.some((w) => ["afro", "curls", "ringlets", "twists"].includes(w));
  const rows = p.words.includes("cornrows");
  s.lock = base;
  return (q, y, end, dim = 0) => {
    const x = q.x + 40;
    const slant = q.face === "top" ? 0 : (y + 1) >> 2;
    const col = x + slant;
    let v =
      3 - dim + (hash(s.seed, col >> 1, 21) - 0.5) * 1.5 + (hash(s.seed, col, 22) - 0.5) * 1.5;
    if (q.face === "top") {
      v = 3.6 + (hash(s.seed, q.fx, 23) - 0.5) * 2.4 + (q.y > 4 ? 0.5 : 0) - (q.y === 0 ? 0.7 : 0);
      if (rows) v = mod(q.fx, 2) ? 4.4 : 1;
      if (tight) v = 3.2 + (hash(s.seed, q.fx, q.y, 24) - 0.5) * 3.4;
    } else {
      if (y === 1 || (y === 2 && hash(s.seed, col, 25) > 0.45)) v += 1.25;
      if (end - y < 2) v -= 0.8;
      if (y > 5) v -= 0.35;
      v += { front: 0.2, right: 0, left: -0.6, back: -0.2 }[q.face];
      if (tight) v = 3 - dim + (hash(s.seed, x, y, 24) - 0.5) * 3.6 - y * 0.1;
      if (rows) v = (mod(x, 2) ? 4.2 : 1) - (mod(y, 2) ? 0.6 : 0) - dim;
    }
    const r =
      split &&
      (q.face === "front"
        ? q.fx > 3
        : q.face === "back"
          ? q.fx < 4
          : q.face === "top"
            ? q.fx > 3
            : q.face === "left")
        ? tips
        : streak && (hash(s.seed, col >> 1, 26) > 0.8 || (q.face === "front" && q.fx === 1))
          ? streak
          : !split && end - y < 3 + mod(col, 2) && end > 4
            ? tips
            : base;
    return r[step(v)];
  };
}
function hair(s, p) {
  const n = p.one(Object.keys(HAIR), "tousled");
  const H = HAIR[n];
  const lock = comb(s, p);
  if (!H) return;
  const [f, side, back, behind, before, extra] = H;
  const low = (q) =>
    Number(
      q.face === "front"
        ? f[p.has("flip") ? 7 - q.fx : q.fx]
        : q.face === "back"
          ? back[q.fx]
          : side[near(q)],
    );
  const bare = n === "balding";
  under(
    s,
    "head",
    0,
    7,
    (q) => (q.y < low(q) - (q.face === "front" ? 1 : 0) ? lock(q, q.y, 12, 1) : null),
    bare ? {} : { top: true },
  );
  if (n !== "buzz" && n !== "slick")
    box(
      s,
      "head",
      0,
      7,
      (q) =>
        q.face === "top"
          ? hash(s.seed, q.fx, q.y, 27) > 0.12
            ? lock(q, 0, 12)
            : null
          : q.y < low(q)
            ? lock(q, q.y, behind && q.face === "back" ? 14 : low(q))
            : null,
      bare ? {} : { top: true },
    );
  const tie = ramp(p.colors[2] ?? "#2c2a33");
  const pal = { t: tie[3], T: tie[5] };
  const drape = (a, b, face, len) =>
    box(
      s,
      "body",
      0,
      len - 1,
      (q) =>
        q.fx >= a && q.fx <= b && q.y < len - mod(q.fx * 3 + (s.seed & 1), 3)
          ? lock(q, q.y + 6, len + 6)
          : null,
      { faces: [face] },
    );
  if (extra === "pony") {
    drape(2, 5, "back", behind);
    s.stamp("head", "outer", "back", 2, n === "highpony" ? 1 : 3, ".tT./.tt.", pal);
    box(
      s,
      "head",
      n === "highpony" ? 3 : 5,
      7,
      (q) => (q.fx > 1 && q.fx < 6 ? lock(q, q.y, 14) : null),
      { faces: ["back"] },
    );
  } else if (behind) drape(0, 7, "back", behind);
  if (extra === "twin" || extra === "plaits") {
    for (const x of [0, 6])
      box(
        s,
        "body",
        0,
        before - 1,
        (q) =>
          q.fx === x || q.fx === x + 1
            ? extra === "plaits" && mod(q.y, 2)
              ? s.lock[q.fx === x ? 1 : 4]
              : q.y === before - 2 && extra === "plaits"
                ? tie[4]
                : lock(q, q.y + 5, before + 5)
            : null,
        { faces: ["front"] },
      );
    temples(
      s,
      extra === "twin" ? ".tt./hhhh/hhhh/.hh." : ".hh./.hh./.tt.",
      extra === "twin" ? 2 : 5,
      2,
      { ...pal, h: (q) => lock(q, q.y, 12) },
    );
  } else if (extra === "braid") {
    box(
      s,
      "body",
      0,
      before - 1,
      (q) =>
        q.fx > 4 && q.fx < 7
          ? q.y === before - 2
            ? tie[4]
            : s.lock[mod(q.y + q.fx, 2) ? 2 : 5]
          : null,
      { faces: ["front"] },
    );
  } else if (before)
    for (const [a, b] of [
      [0, 1],
      [6, 7],
    ])
      drape(a, b, "front", before);
  if (extra === "buns") {
    s.stamp("head", "outer", "top", 0, 2, "hh....hh/hhh..hhh/hhh..hhh/hh....hh", {
      h: (q) => s.lock[2 + Math.floor(hash(s.seed, q.fx, q.y, 28) * 4)],
    });
    temples(s, "hhhh/.tt.", 0, 2, { ...pal, h: s.lock[4] });
  }
  if (extra === "knot") {
    s.stamp("head", "outer", "top", 2, 1, ".dd./dlhd/dhhd/.tt.", {
      ...pal,
      h: s.lock[4],
      l: s.lock[6],
      d: s.lock[1],
    });
    s.stamp("head", "outer", "back", 2, 0, "dhhd/.tT.", { ...pal, h: s.lock[4], d: s.lock[1] });
  }
  if (extra === "half") s.stamp("head", "outer", "back", 1, 2, "tT..Tt/.tttt./tt..tt", pal);
}
function beard(s) {
  if (!s.beard) return;
  const k = { s: s.skin[1], h: (q) => (s.lock ?? s.skin)[2 + (mod(q.fx, 2) ? 1 : 0)] };
  const full = s.beard === "full" || s.beard === "chops";
  s.stamp(
    "head",
    full ? "outer" : "base",
    "front",
    0,
    s.beard === "moustache" ? 5 : 5,
    BEARD[s.beard],
    k,
  );
  if (full || s.beard === "stubble")
    s.wrap(
      "head",
      full ? "outer" : "base",
      5,
      7,
      (q) =>
        near(q) < 3 - (7 - q.y) * 0
          ? full
            ? (s.lock ?? s.skin)[mod(q.x, 2) ? 2 : 3]
            : s.skin[1]
          : null,
      { faces: ["left", "right"] },
    );
  if (full) s.stamp("head", "base", "front", 3, 6, "mm", s.eyes);
  if (full) s.stamp("head", "outer", "front", 3, 6, "--", {});
}

// Animals: fur over everything, a paler muzzle, belly and paws, ears and a tail. ---------------
const FACE = {
  fox: ["point", "bbb..bbb/bbbNNbbb/.bbbbbb.", "bush"],
  cat: ["point", "......../..bNNb../..bmmb..", "long"],
  wolf: ["point", "b..bb..b/bbbNNbbb/bbbmmbbb", "bush"],
  bear: ["round", "..bbbb../..bNNb../..bmmb..", "stub"],
  panda: ["round", "..bbbb../..bNNb../..bmmb..", "stub"],
  bunny: ["tall", "......../...NN.../..bmmb..", "stub"],
  frog: ["bulge", "......../......../mmmmmmmm", null],
  axolotl: ["frill", "......../......../..mmmm..", "fin"],
  cow: ["droop", "bbbbbbbb/bNbbbbNb/bbmmmmbb", "long"],
  deer: ["antler", "..bbbb../..bNNb../..bbbb..", "stub"],
  duck: [null, "......../.oooooo./.OOOOOO.", null],
  raccoon: ["point", "......../.bbNNbb./.bbmmbb.", "ring"],
  otter: ["round", "..bbbb../.bbNNbb./.bbmmbb.", "long"],
  penguin: [null, "bb.oo.bb/bb.OO.bb/bbbbbbbb", null],
  capybara: ["round", ".bbbbbb./.bNbbNb./.bbbbbb.", null],
  hippo: ["round", "bbbbbbbb/bNbbbbNb/bbbbbbbb", "stub"],
  mouse: ["big", "......../..bNNb../..bbbb..", "long"],
  dog: ["droop", "..bbbb../..bNNb../..brrb..", "long"],
  owl: ["tuft", "bb.oo.bb/bbb.bbbb/bbbbbbbb", null],
  dragon: ["horns", "......../.N.bb.N./mmmmmmmm", "spike"],
};
function animal(s, who, n) {
  const [ear, muzzle, tail] = FACE[n];
  const fur = ramp(who.c(0));
  const pale = ramp(who.c(1, "#f4e8d8"));
  const mark = ramp(who.c(2, who.c(0)));
  s.skin = fur;
  s.lock = mark;
  const kind = who.one(["smooth", "shaggy"], "shaggy") === "smooth" ? "plain" : "fur";
  const pat = who.one(["patched", "tabby", "socks", "spotted"]);
  const coat = (q) => {
    const socks =
      (q.part.startsWith("arm") || q.part.startsWith("leg")) &&
      q.y > 8 &&
      (pat === "socks" || n === "fox" || n === "panda");
    const own = n === "panda" && (q.part.startsWith("arm") || q.part.startsWith("leg"));
    const r =
      socks || own
        ? mark
        : pat === "patched" &&
            hash(s.seed, (q.x + 40) >> 2, (q.y + (q.part === "head" ? 0 : 9)) >> 2, 31) > 0.62
          ? mark
          : pat === "tabby" && mod(q.y, 3) === 1 && mod(q.x, 5) < 3 && q.face !== "front"
            ? mark
            : pat === "spotted" && hash(s.seed, q.x, q.y, 32) > 0.87
              ? mark
              : fur;
    return r[step(lit(q, kind))];
  };
  for (const part of ["head", "body", "arms", "legs"])
    under(s, part, 0, 11, coat, { top: true, bottom: true });
  under(s, "body", 1, 11, (q) => (q.fx > 1 && q.fx < 6 ? pale[step(lit(q, kind))] : null), {
    faces: ["front"],
  });
  const still = (c) => Object.assign([...c], { still: true });
  const eye = ramp(who.c(3, "#2a1a14"));
  const pen = {
    b: (q) => still(pale[q.y === 7 ? 3 : q.y === 5 ? 5 : 4]),
    N: still(ramp("#33222a")[2]),
    m: still(ramp("#5a3038")[2]),
    o: still(ramp("#f0a030")[4]),
    O: still(ramp("#f0a030")[1]),
    r: still(ramp("#e07a88")[3]),
    W: still([250, 248, 244]),
    I: still(eye[1]),
    J: still(eye[4]),
    K: still(ramp("#33222a")[1]),
    s: still(fur[1]),
    k: (q) => still(mark[step(3 - (q.y > 4 ? 1 : 0))]),
  };
  if (n === "raccoon") s.stamp("head", "base", "front", 0, 3, "kkkkkkkk/kkk..kkk", pen);
  if (n === "panda") s.stamp("head", "base", "front", 0, 3, ".kk..kk./kkk..kkk/.kk..kk.", pen);
  if (n === "owl" || n === "penguin")
    s.stamp("head", "base", "front", 0, 2, ".bb..bb./bbbbbbbb/bbbbbbbb", pen);
  s.stamp("head", "base", "front", 0, 3, EYES[who.one(Object.keys(EYES), "soft")][0], pen);
  s.eyes = pen;
  const low = n === "cow" || n === "hippo" || n === "capybara";
  s.stamp(
    "head",
    low || ["bear", "wolf", "dog", "fox", "duck", "deer"].includes(n) ? "outer" : "base",
    "front",
    0,
    5,
    muzzle,
    pen,
  );
  if (who.has("blush")) s.stamp("head", "base", "front", 0, 5, "r......r", pen);
  const e = {
    f: fur[4],
    d: fur[1],
    h: fur[5],
    i: pale[3],
    k: mark[2],
    K: mark[4],
    ...inks("#e8a0a8", "p", "P", "q"),
  };
  const T = (rows, y = 0, x = 0) => s.stamp("head", "outer", "top", x, y, rows, e);
  const F = (rows, y = 0) => s.stamp("head", "outer", "front", 0, y, rows, e);
  if (ear === "point") {
    F("fd....df/fPd..dPf");
    T("dd....dd/fkd..dkf/fhd..dhf", 5);
    temples(s, "dff/.ff", 0, 5, e);
  }
  if (ear === "round") {
    T(`${"dkkd.dkk".slice(0, 0)}dkk..kkd/kKK..KKk/kkk..kkk`, 3);
    temples(s, ".kkk./kKPPk/.kkk.", 0, 2, e);
    F("kk....kk");
  }
  if (ear === "tall") {
    T("dfd..dfd/fPf..fPf/fPf..fPf/fPf..fPf/dfd..dfd", 1);
    s.stamp("head", "outer", "back", 0, 0, "dfd..dfd/fhf..fhf/dfd..dfd", e);
  }
  if (ear === "bulge") {
    T("ff....ff/hff..ffh/ff....ff", 4);
    F("fff..fff/f.f..f.f");
    temples(s, "fff/fhf/fff", 0, 5, e);
  }
  if (ear === "frill") temples(s, "k.k../Kkk../.Kkk./Kkkk./.kk../k....", 0, 1, e);
  if (ear === "droop") temples(s, ".dkk./dkKkd/kkKkk/kkkkk/.kkk.", 0, 1, e);
  if (ear === "antler") {
    const w = inks("#8a6240", "x", "y", "z");
    s.stamp("head", "outer", "top", 0, 1, "z......z/yz.zz.zy/.yy..yy./..x..x../..x..x..", w);
    s.stamp("head", "outer", "front", 0, 0, "..x..x..", w);
    temples(s, "dffd./.dfPf".slice(0, 11), 2, 1, e);
  }
  if (ear === "big") {
    T(`${"dfff.fff".slice(0, 0)}dff..ffd/fPP..PPf/fPP..PPf/dff..ffd`, 2);
    temples(s, "dfffd/fPPPf/fPPPf/dfffd", 0, 1, e);
  }
  if (ear === "tuft") {
    F("k......k/kk....kk");
    T("k......k/kk....kk", 6);
  }
  if (ear === "horns") {
    const w = inks("#e8dcc0", "x", "y", "z");
    T("........");
    s.stamp("head", "outer", "top", 0, 1, "z......z/yz....zy/.y....y./.x....x.", w);
    s.stamp("head", "outer", "back", 3, 0, "kK/.k/kK/.k/kK/.k/kK", e);
  }
  s.tail = () => {
    const t = {
      bush: ".ff./ffff/fhff/iiii/.ii.",
      long: ".f../.ff./..f./.ff./.f..",
      stub: ".ii./iiii/.ii.",
      fin: "k..k/kKKk/.kk./.kk.",
      ring: ".kk./ffff/kkkk/ffff/.kk.",
      spike: ".kk./.fk./.ff./.fk./..f.",
    }[tail];
    if (t) s.stamp("body", "outer", "back", 2, 7, t, { ...e, i: pale[4] });
  };
}
/** Not quite people: a body of one stuff with a face. */
function being(s, who, n) {
  const stuff = ramp(who.c(0));
  const second = ramp(who.c(1, who.c(0)));
  s.skin = stuff;
  const still = (c) => Object.assign([...c], { still: true });
  const body = {
    skeleton: (q) => (q.part === "head" ? stuff[step(lit(q) * 0.9 + 0.4)] : second[step(lit(q))]),
    ghost: (q) => stuff[step(lit(q) - (q.part.startsWith("leg") && q.y > 7 ? 1 : 0))],
    jelly: (q) =>
      hash(s.seed, q.x, q.y, 41) > 0.93
        ? stuff[6]
        : stuff[step(lit(q) + (q.fx === 1 && q.y < 3 ? 2 : 0))],
    droid: (q) => (mod(q.y, 6) === 5 ? second[1] : stuff[step(lit(q, "steel") * 0.8 + 0.6)]),
    pumpkin: (q) =>
      q.part === "head"
        ? stuff[step(lit(q) + (mod(q.x, 3) === 0 ? -1.6 : 0.4))]
        : second[step(lit(q, "fur"))],
    snowman: (q) => stuff[step(lit(q) + 0.5)],
    scarecrow: (q) =>
      q.part === "head" ? stuff[step(lit(q, "knit"))] : second[step(lit(q, "fur"))],
  }[n];
  for (const part of ["head", "body", "arms", "legs"])
    under(s, part, 0, 11, body, { top: true, bottom: true });
  const pen = {
    K: still(ramp("#2a2230")[1]),
    k: still(ramp("#2a2230")[3]),
    g: still(ramp(who.c(2, "#ffd060"))[5]),
    G: still(ramp(who.c(2, "#ffd060"))[3]),
    o: still(ramp("#f08a30")[4]),
    W: still([255, 255, 255]),
    l: still(stuff[6]),
    d: still(stuff[1]),
  };
  s.eyes = pen;
  s.stamp(
    "head",
    "base",
    "front",
    0,
    2,
    {
      skeleton: "......../.KKK.KKK/.KgK.KgK/...KK.../......../KWKWKWKW"
        .replaceAll(".KKK.KKK", ".KK..KK.")
        .replaceAll(".KgK.KgK", ".Kg..gK."),
      ghost: "......../.KK..KK./.KW..WK./......../...KK.../...KK...",
      jelly: "......../.KW..WK./.KK..KK./......../..K..K../...KK...",
      droid: "kkkkkkkk/kgg..ggk/kGG..GGk/kkkkkkkk/......../..dddd.."
        .replace("kgg..ggk", "kggkkggk")
        .replace("kGG..GGk", "kGGkkGGk"),
      pumpkin: "KK....KK/.gK..Kg./......../K..KK..K/gKgggKgg/.gggggg.",
      snowman: "......../.K....K./...oo.../...oo.../K......K/.K.KK.K.",
      scarecrow: "......../.KK..KK./.KK..KK./...oo.../.K.K.K../..K.K.K.",
    }[n],
    pen,
  );
  if (n === "skeleton") {
    const b = { b: stuff[4], c: stuff[2] };
    s.stamp(
      "body",
      "base",
      "front",
      0,
      0,
      "bbbbbbbb/...bb.../.bbbbbb./...bb.../.bbbbbb./...bb.../..bbbb../...bb.../...bb.../.bbbbbb./.bb..bb.",
      b,
    );
    s.stamp(
      "body",
      "base",
      "back",
      0,
      0,
      "bbbbbbbb/...bb.../.bbbbbb./...bb.../.bbbbbb./...bb.../..bbbb../...bb.../...bb.../.bbbbbb.",
      b,
    );
    for (const l of ["arms", "legs"])
      under(s, l, 0, 11, (q) =>
        q.fx === 1 || q.fx === 2 || q.y === 5 || q.y > 9 ? stuff[step(lit(q))] : null,
      );
  }
  if (n === "jelly")
    s.wrap("head", "outer", 0, 7, (q) => (q.y < 1 + mod(q.x * 3, 4) ? stuff[q.y ? 3 : 5] : null), {
      top: true,
    });
  if (n === "ghost")
    s.wrap("legs", "outer", 8, 11, (q) => (q.y < 10 + mod(q.x, 2) ? stuff[4] : null));
  if (n === "pumpkin") {
    s.stamp("head", "outer", "top", 2, 2, ".gd./.dg./gdgg/.g..", {
      g: ramp("#5a8a3a")[4],
      d: ramp("#5a8a3a")[1],
    });
  }
  if (n === "droid") {
    s.stamp("head", "outer", "top", 3, 3, "gg/gg", pen);
    temples(s, "ddd/dld/ddd", 2, 2, pen);
    s.stamp("body", "base", "front", 2, 3, "kkkk/kgGk/kGgk/kkkk", pen);
  }
  if (n === "scarecrow")
    for (const l of ["arms", "legs"])
      s.wrap(l, "outer", 9, 11, (q) =>
        q.y < 10 + mod(q.x * 2, 3) ? ramp("#e0b850")[mod(q.x, 2) ? 3 : 5] : null,
      );
}

// Clothes -------------------------------------------------------------------------------------

// Small pictures for chests and backs, six or so across.
const ART = {
  moon: "..11./.11../.11../..11.",
  star: "..1../11111/.111./.1.1.",
  heart: "11.11/11111/.111./..1..",
  flower: ".1.1./11211/.121./..3..",
  mushroom: ".111./11211/..2../..2..",
  cat: "1...1/11111/12121/.111.",
  wave: ".11../1..1./...11/22222",
  peak: "..1../.121./11111",
  sun: "1.1.1/.111./11111/.111./1.1.1",
  leaf: "...11/.111./.111./1....",
  bolt: "..11./.11../.1111/..11./.11..",
  cherry: "..3../.3.3./11.11/11.11",
  bear: "11.11/11111/12121/.111.",
  planet: "..11./.1111/22222/1111./.11..",
  skull: ".111./12121/.111./.1.1.",
  fish: ".11.1/11111/.11.1",
  cloud: ".11../11111/11111",
  eight: ".111./.1.1./.111./.1.1./.111.",
  three: "111/..1/.11/..1/111",
  nine: "111/1.1/111/..1/111",
  key: ".11../.1.1./.11../.1.../.11..",
  ghost: ".111./12121/11111/1.1.1",
  cactus: "..1../1.1.1/11111/..1..",
  pawprint: "1.1.1/...../.111./.111.",
  frog: "1...1/12.21/11111/.111.",
  strawberry: ".333./11111/12121/.111.",
  record: ".111./11211/12121/11211/.111.",
  wing: "1...1/11.11/11.11/.1.1.",
  dino: "...11/1..12/11111/.1.1.",
  snow: "1.1.1/.111./11111/.111./1.1.1",
  bars: "11111/...../22222/...../33333",
  box: "11111/1...1/1...1/11111",
};
function art(s, p, at, { face = "front", y = 3, layer = "top" } = {}) {
  const n = p.one(Object.keys(ART));
  if (!n) return;
  const pen = {
    1: ramp(p.c(at, "#f1ede6"))[4],
    2: ramp(p.c(at + 1, "#33303a"))[3],
    3: ramp(p.c(at + 2, "#5a9a50"))[3],
  };
  const w = ART[n].split("/")[0].length;
  s.stamp(
    "body",
    layer,
    face,
    p.has("chest") ? 5 : (8 - w) >> 1,
    y,
    p.has("chest") ? "1/1" : ART[n],
    pen,
  );
  if (p.has("behind")) s.stamp("body", layer, "back", (8 - w) >> 1, y, ART[n], pen);
}
const _knee = (s, part, y) => box(s, part, y, y, null);
const sleeves = (s, _p, m, to, layer = "base", cuff) =>
  s.wrap("arms", layer, 0, to, (q) => (cuff && q.y >= to ? cuff(q) : m(q)), { top: true });
const collar = (s, rows, pal, layer = "outer") => s.stamp("body", layer, "front", 0, 0, rows, pal);
const G = {
  hair,
  beard,
  // Next to the skin.
  tee(s, p) {
    const m = cloth(p);
    under(s, "body", 0, 11, m, { top: true });
    if (!p.has("sleeveless")) {
      sleeves(s, p, m, 4, "base");
      s.wrap("arms", "outer", 0, 4, m, { top: true });
      s.wrap("arms", "outer", 4, 4, p.has("ringer") ? tint(p.c(1)) : tint(p.c(0)));
    }
    if (p.has("ringer"))
      s.stamp("body", "base", "front", 2, 0, "1ss1/.11.", { 1: shades(p.c(1), 3), s: s.skin[2] });
    else s.stamp("body", "base", "front", 3, 0, "ss", { s: s.skin[2] });
    art(s, p, 1);
  },
  longsleeve(s, p) {
    const m = cloth(p);
    under(s, "body", 0, 11, m, { top: true });
    sleeves(s, p, m, 9);
    if (p.has("cuffs")) s.wrap("arms", "base", 9, 9, tint(p.c(1)));
    s.stamp("body", "base", "front", 3, 0, "ss", { s: s.skin[2] });
    art(s, p, 1);
  },
  turtleneck(s, p) {
    const m = cloth(p, { weave: "knit" });
    under(s, "body", 0, 11, m, { top: true });
    sleeves(s, p, m, 9);
    box(s, "body", 0, 0, tint(p.c(0), "knit"), { top: true });
  },
  shirt(s, p) {
    const m = cloth(p);
    const c = tint(p.c(0));
    under(s, "body", 0, 11, m, { top: true });
    sleeves(s, p, m, p.has("rolled") ? 6 : 9);
    if (p.has("rolled")) s.wrap("arms", "outer", 5, 6, c);
    const k = { w: shades(p.c(0), 5), d: shades(p.c(0), 1), s: s.skin[2], b: shades(p.c(0), 2) };
    s.stamp("body", "base", "front", 3, 1, ".b/../.b/../.b/../.b", k);
    collar(
      s,
      p.has("open") ? "ww....ww/.ww..ww.".replace("ww....ww", ".ww..ww.") : ".wwddww./..w..w..",
      k,
    );
    s.stamp("body", "base", "front", 3, 0, p.has("open") ? "ss/ss" : "ss", k);
  },
  flannel(s, p) {
    p.words.push("plaid");
    p.has("plaid");
    const m = cloth(p);
    const open = p.has("open");
    box(
      s,
      "body",
      0,
      11,
      (q) => (open && q.face === "front" && q.fx > 2 && q.fx < 5 ? null : m(q)),
      { top: true },
    );
    s.wrap("arms", "outer", 0, p.has("rolled") ? 5 : 9, m, { top: true });
    const k = { w: shades(p.c(0), 5), d: shades(p.c(0), 1) };
    collar(s, ".ww..ww./.dw..wd.", k);
    if (!open) s.stamp("body", "outer", "front", 4, 2, "d/./d/./d/./d", k);
  },
  sweater(s, p) {
    const m = cloth(p, { weave: "knit" });
    const t = tint(p.has("trim") ? p.c(1) : p.c(0), "knit");
    box(s, "body", 0, 11, (q) => (q.y > 9 ? t(q) : m(q)), { top: true });
    s.wrap("arms", "outer", 0, 10, (q) => (q.y > 8 ? t(q) : m(q)), { top: true });
    s.stamp("body", "outer", "front", 2, 0, "tsst/.tt.", {
      t: t({ face: "front", fx: 3, w: 8, x: 3, y: 0, part: "body", seed: s.seed }),
      s: s.skin[2],
    });
    art(s, p, 1);
  },
  polo(s, p) {
    const m = cloth(p);
    under(s, "body", 0, 11, m, { top: true });
    sleeves(s, p, m, 4);
    s.wrap("arms", "outer", 0, 4, m, { top: true });
    s.wrap("arms", "outer", 4, 4, tint(p.c(1)));
    collar(s, ".wwsww../..w.w...".replace(".wwsww..", ".ww..ww.").replace("..w.w...", "...db..."), {
      w: shades(p.c(1), 4),
      d: shades(p.c(0), 1),
      b: shades(p.c(1), 4),
    });
  },
  // Over that.
  hoodie(s, p) {
    const m = cloth(p);
    const c = p.c(0);
    const r = ramp(c);
    const two = p.colors[1] ? ramp(p.c(1)) : r;
    const zip = p.has("zip");
    const short = p.has("sleeveless");
    box(
      s,
      "body",
      0,
      11,
      (q) =>
        zip && q.face === "front" && (q.fx === 3 || q.fx === 4) && q.y < (p.has("open") ? 12 : 4)
          ? null
          : q.y > 10
            ? r[1]
            : m(q),
      { top: true },
    );
    if (!short) s.wrap("arms", "outer", 0, 10, (q) => (q.y > 9 ? r[1] : m(q)), { top: true });
    const k = {
      d: r[1],
      h: r[5],
      l: r[4],
      b: r[2],
      w: two[5],
      v: two[3],
      z: [214, 216, 222],
      D: r[0],
    };
    if (p.has("up")) {
      box(
        s,
        "head",
        0,
        7,
        (q) =>
          q.face === "front"
            ? q.y === 0
              ? r[5]
              : q.fx === 0 || q.fx === 7
                ? r[q.y > 5 ? 2 : 3]
                : q.y === 1
                  ? r[1]
                  : null
            : r[step(lit(q))],
        { top: true },
      );
      s.stamp("head", "outer", "back", 3, 1, "d./.d/d./.d/d.", k);
      collar(s, "dbbddbbd", k);
    } else {
      collar(s, "hhd..dhh/.dl..ld.", k);
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        0,
        `${"hllllllh/dlhllhld/.dllllld".slice(0, 26)}/..dbbd..`,
        k,
      );
      s.stamp("body", "outer", "back", 7, 2, "d", k);
      box(
        s,
        "head",
        7,
        7,
        (q) => (near(q) > 3 || q.face === "back" ? r[q.face === "back" ? 4 : 3] : null),
        { faces: ["left", "right", "back"] },
      );
    }
    if (zip)
      s.stamp(
        "body",
        "outer",
        "front",
        2,
        1,
        Array(p.has("open") ? 10 : 11)
          .fill(p.has("open") ? "z..z" : ".zd.")
          .join("/")
          .replace(/^(\.zd\.\/){3}/, "z..z/z..z/.zd./"),
        k,
      );
    else s.stamp("body", "outer", "front", 2, 1, "w..w/w..w/v..v", k);
    if (!p.has("open"))
      s.stamp("body", "outer", "front", 0, 8, zip ? "..d..d../.d....d." : ".dhhhhd./dhllllhd", k);
    art(s, p, 1, { y: 4 });
    if (p.has("stripe"))
      s.wrap("arms", "outer", 1, 9, (q) =>
        q.face === "right" && (q.fx === 1 || q.fx === 2) ? two[4] : null,
      );
  },
  jacket(s, p) {
    // varsity, bomber, denim, moto, puffer, blazer, plain
    const kind = p.one(
      ["varsity", "bomber", "jean", "moto", "puffer", "blazer", "track", "rain"],
      "bomber",
    );
    const weave =
      { jean: "denim", moto: "leather", puffer: "puffy", bomber: "satin", rain: "leather" }[kind] ??
      "plain";
    const m = cloth(p, { weave });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    const arm = kind === "varsity" ? tint(p.c(1)) : m;
    const crop =
      kind === "moto" || kind === "jean" || p.has("cropped") ? 8 : kind === "blazer" ? 11 : 10;
    const shut = p.has("shut");
    const gap =
      kind === "blazer" ? (q) => q.fx > 2 && q.fx < 5 && q.y < 6 : (q) => q.fx > 2 && q.fx < 5;
    const rib = (kind === "varsity" || kind === "bomber") && !p.has("cropped");
    box(
      s,
      "body",
      0,
      crop,
      (q) =>
        q.face === "front" && !shut && gap(q)
          ? null
          : rib && q.y === crop
            ? t[mod(q.x, 2) ? 3 : 1]
            : m(q),
      { top: true },
    );
    s.wrap(
      "arms",
      "outer",
      0,
      9,
      (q) =>
        q.y === 9 ? (rib ? t[mod(q.x, 2) ? 3 : 1] : kind === "blazer" ? r[1] : r[2]) : arm(q),
      { top: true },
    );
    const k = {
      h: r[6],
      l: r[4],
      d: r[1],
      D: r[0],
      t: t[4],
      T: t[2],
      z: [206, 208, 216],
      y: ramp("#d8a848")[4],
    };
    if (kind !== "jean" && kind !== "moto" && kind !== "puffer")
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        2,
        kind === "blazer"
          ? "......../...d..../...d..../...d..../...d..../...d..../...d..../..dhd..../..d.d..."
          : "dddddddd/hhhhhhhh",
        k,
      );
    if (kind === "varsity") {
      collar(s, ".tT..Tt./..t..t../.....d..".slice(0, 26), k);
      s.stamp(
        "body",
        "outer",
        "front",
        2,
        3,
        "t..t/...../t..t/...../t..t".replaceAll(".....", "...."),
        k,
      );
    }
    if (kind === "bomber" || kind === "track") {
      collar(s, ".TT..TT.", k);
      s.stamp(
        "body",
        "outer",
        "front",
        2,
        1,
        Array(crop - 1)
          .fill(shut ? ".zd." : "z..z")
          .join("/"),
        k,
      );
      s.stamp("body", "outer", "front", 1, 7, "d....d", k);
      if (kind === "track")
        s.wrap("arms", "outer", 0, 8, (q) =>
          q.face === "right" && q.fx === 1 ? t[5] : q.face === "right" && q.fx === 2 ? t[3] : null,
        );
    }
    if (kind === "jean") {
      collar(s, "hhl..lhh/.hd..dh.", k);
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        3,
        "ddd..ddd/.y....y./d.d..d.d/d.d..d.d/d.d..d.d/dyd..dyd",
        k,
      );
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        2,
        "dddddddd/.d....d./.d....d./.d....d./.d....d./.d....d./dddddddd",
        k,
      );
    }
    if (kind === "moto") {
      collar(s, "hhD..Dhh/.hhDDhh./..hD.D..", k);
      s.stamp("body", "outer", "front", 1, 4, "z...../.z..../zz..zz/......", k);
      s.stamp("body", "outer", "back", 0, 3, "dddddddd", k);
      s.wrap("arms", "outer", 8, 8, (q) => (q.face === "right" && q.fx < 2 ? k.z : null));
    }
    if (kind === "puffer") {
      box(
        s,
        "body",
        0,
        0,
        (q) => (q.face === "front" && (q.fx === 3 || q.fx === 4) && !shut ? null : r[5]),
        { top: true },
      );
      if (shut) s.stamp("body", "outer", "front", 3, 1, Array(9).fill("z").join("/"), k);
    }
    if (kind === "blazer") {
      collar(
        s,
        "hld..dlh/.hld.dl./..hlddh./...hd..."
          .replace("/..hlddh.", "/..hl.dh")
          .replace("..hl.dh", "..hl.lh."),
        k,
      );
      s.stamp("body", "outer", "front", 4, 7, "y/./y", k);
      s.stamp("body", "outer", "front", 1, 8, "dd..dd", k);
    }
    if (kind === "rain") {
      collar(s, "hh....hh".replace("hh....hh", "hhd..dhh"), k);
      s.stamp(
        "body",
        "outer",
        "front",
        2,
        2,
        "y..y/...../y..y/...../y..y".replaceAll(".....", "...."),
        k,
      );
    }
    art(s, p, 2, { face: "back", y: 3 });
    if (p.has("sherpa")) {
      box(
        s,
        "body",
        0,
        1,
        (q) =>
          q.face === "front" && q.fx > 2 && q.fx < 5
            ? null
            : ramp("#efe2c8")[step(lit(q, "fleece"))],
        { top: true },
      );
      s.wrap("arms", "outer", 9, 9, tint("#efe2c8", "fleece"));
    }
  },
  cardigan(s, p) {
    const m = cloth(p, { weave: "knit" });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    box(
      s,
      "body",
      0,
      11,
      (q) =>
        q.face === "front" && q.fx > 2 && q.fx < 5
          ? null
          : q.face === "front" && (q.fx === 2 || q.fx === 5)
            ? t[q.y % 3 === 2 ? 6 : 2]
            : q.y > 10
              ? r[1]
              : m(q),
      { top: true },
    );
    s.wrap("arms", "outer", 0, 10, (q) => (q.y > 9 ? t[mod(q.x, 2) ? 2 : 3] : m(q)), { top: true });
    if (p.has("long"))
      s.wrap("legs", "outer", 0, 4, (q) =>
        q.face === "front" && q.fx > 1 ? null : q.y === 4 ? r[1] : m(q),
      );
    art(s, p, 2, { face: "back" });
  },
  coat(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    const len = p.has("long") ? 8 : 4;
    const shut = p.has("shut");
    box(
      s,
      "body",
      0,
      11,
      (q) => (q.face === "front" && !shut && q.fx > 2 && q.fx < 5 ? null : m(q)),
      { top: true },
    );
    s.wrap("arms", "outer", 0, 10, (q) => (q.y === 9 ? r[1] : m(q)), { top: true });
    s.wrap("legs", "outer", 0, len, (q) =>
      q.face === "front" && q.fx > (shut ? 2 : 1) ? null : q.y === len ? r[1] : m(q),
    );
    const k = {
      h: r[6],
      l: r[4],
      d: r[1],
      y: ramp(p.c(1, "#4a3a30"))[3],
      Y: ramp(p.c(1, "#4a3a30"))[5],
    };
    collar(s, "hhd..dhh/.hhddhh./..hd.d..", k);
    s.stamp("body", "outer", "back", 1, 6, "hhhhhh/YddddY/....../..d.../..d.../..d...", {
      ...k,
      Y: k.y,
    });
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      4,
      shut ? ".y..y./....../.y..y./....../.y..y." : "y....y/....../y....y/....../y....y",
      k,
    );
    if (p.has("belted")) {
      box(s, "body", 8, 8, (q) =>
        q.face === "front" && (q.fx === 3 || q.fx === 4) ? k.Y : ramp(p.c(1, "#4a3a30"))[3],
      );
    }
    if (p.has("furred")) {
      box(
        s,
        "body",
        0,
        1,
        (q) =>
          q.face === "front" && q.fx > 2 && q.fx < 5 ? null : ramp(p.c(1))[step(lit(q, "fleece"))],
        { top: true },
      );
      s.wrap("arms", "outer", 10, 10, tint(p.c(1), "fleece"));
      s.wrap("legs", "outer", len, len, (q) =>
        q.face === "front" && q.fx > 1 ? null : ramp(p.c(1))[step(lit(q, "fleece"))],
      );
    }
    if (p.has("toggles"))
      s.stamp("body", "outer", "front", 2, 3, "Y--Y/..../Y--Y/..../Y--Y".replaceAll("-", "Y"), k);
  },
  vest(s, p) {
    const m = cloth(p, { weave: p.has("quilt") ? "puffy" : "plain" });
    const r = ramp(p.c(0));
    const open = p.has("open");
    box(
      s,
      "body",
      0,
      10,
      (q) =>
        q.face === "front" && (open ? q.fx > 2 && q.fx < 5 : q.fx > 2 && q.fx < 5 && q.y < 3)
          ? null
          : m(q),
      { top: true },
    );
    s.stamp("body", "outer", "front", 1, 0, p.has("knitted") ? "" : "", {});
    const k = { d: r[1], h: r[5], y: ramp(p.c(1, "#d8a848"))[4] };
    if (!open) s.stamp("body", "outer", "front", 2, 2, "d..d/.dd./.y../..../.y../..../.y..", k);
    else s.stamp("body", "outer", "front", 1, 4, "h....h/dd..dd/dd..dd", k);
    if (p.has("pockets")) s.stamp("body", "outer", "front", 0, 6, ".hh..hh./.dd..dd./.dd..dd.", k);
    art(s, p, 2, { face: "back" });
  },
  slipover(s, p) {
    const m = cloth(p, { weave: "knit" });
    const t = ramp(p.c(1, p.c(0)));
    box(s, "body", 0, 11, (q) => (q.y > 9 ? t[mod(q.x, 2) ? 2 : 4] : m(q)), { top: true });
    s.stamp("body", "outer", "front", 1, 0, "t----t/.t--t./..tt..", { t: t[4], "-": ERASE });
  },
  overalls(s, p) {
    const m = cloth(p, { weave: "denim" });
    const r = ramp(p.c(0));
    under(s, "legs", 0, 10, m, { top: true });
    if (p.has("cuffed")) s.wrap("legs", "outer", 8, 9, tint(p.c(1), "denim"));
    under(s, "body", 9, 11, m);
    box(s, "body", 4, 11, (q) =>
      q.y < 7 && (q.face === "left" || q.face === "right")
        ? null
        : q.face === "front" && (q.fx < 1 || q.fx > 6) && q.y < 7
          ? null
          : m(q),
    );
    const k = { s: r[4], d: r[1], y: ramp("#d8b050")[4], h: r[5] };
    s.stamp("body", "outer", "front", 0, 0, ".s....s./.s....s./.s....s./.y....y.", k);
    s.stamp("body", "outer", "back", 0, 0, ".s....s./.s....s./..s..s../..ssss..", k);
    s.stamp("body", "outer", "front", 2, 6, "dhhd/d..d/dddd", k);
    art(s, p, 1, { y: 5 });
  },
  dress(s, p) {
    const m = cloth(p, { weave: p.has("silky") ? "satin" : "plain" });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    const long = p.has("long") ? 9 : 5;
    under(s, "body", 0, 11, m, { top: true });
    if (!p.has("pinafore")) sleeves(s, p, m, p.has("sleeves") ? 9 : 3);
    else
      for (const f of ["front", "back"])
        s.stamp("body", "base", f, 0, 0, "w.wwww.w/w.wwww.w/w.wwww.w", {
          w: shades(p.c(2, "#f4f0e8"), 4),
        });
    if (p.has("puffed"))
      s.wrap("arms", "outer", 0, 3, (q) => (q.y === 3 ? t[3] : m(q)), { top: true });
    box(s, "body", 7, 11, (q) => (q.y === 7 ? t[q.fx === 3 && q.face === "front" ? 5 : 3] : m(q)));
    s.wrap(
      "legs",
      "outer",
      0,
      long,
      (q) => (q.y === long ? t[mod(q.x, 2) ? 5 : 3] : pleat(m, r, q)),
      { top: true },
    );
    under(s, "legs", 0, Math.min(3, long), m);
    if (p.has("collar"))
      collar(s, ".www.www/..w..w..".replace(".www.www", ".ww..ww."), { w: t[5] });
    if (p.has("sash"))
      s.stamp("body", "outer", "back", 1, 6, "tt..tt/tttttt/tt..tt/.t..t.", { t: t[4] });
    art(s, p, 2, { y: 2 });
  },
  robe(s, p) {
    const m = cloth(p, { weave: "satin" });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#d8b050"));
    box(
      s,
      "body",
      0,
      11,
      (q) => (q.face === "front" && (q.fx === 3 || q.fx === 4) ? t[mod(q.y, 3) ? 3 : 5] : m(q)),
      { top: true },
    );
    s.wrap("arms", "outer", 0, 10, (q) => (q.y > 9 ? t[4] : m(q)), { top: true });
    s.wrap("legs", "outer", 0, 9, (q) => (q.y === 9 ? t[4] : m(q)));
    under(s, "body", 0, 11, m, { top: true });
    under(s, "legs", 0, 9, tint(p.c(0)));
    box(s, "body", 7, 7, (q) => t[q.face === "front" && q.fx > 2 && q.fx < 5 ? 5 : 2]);
    s.stamp("body", "outer", "front", 1, 0, "h....h/.h..h.", { h: r[6] });
    art(s, p, 2, { face: "back", y: 3 });
  },
  wrapover(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    const t = ramp(p.c(1));
    box(s, "body", 0, 11, m, { top: true });
    s.wrap("arms", "outer", 0, 8, (q) => (q.y === 8 ? t[3] : m(q)), { top: true });
    s.wrap("legs", "outer", 0, 7, (q) =>
      q.y === 7 ? t[3] : q.face === "front" && q.fx === 3 ? r[1] : m(q),
    );
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      0,
      "tsst../.tt.t./..tt../...tt./...tt.".replace("tsst..", "t.ss.t"),
      { t: t[4], s: s.skin[2] },
    );
    box(s, "body", 6, 8, (q) => t[q.y === 7 ? 4 : 2]);
    s.stamp("body", "outer", "back", 2, 5, "tttt/dttd/dttd/tttt/.tt.", { t: t[5], d: t[1] });
  },
  apron(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    box(s, "body", 2, 11, (q) =>
      q.face === "front"
        ? q.fx < 1 || q.fx > 6
          ? q.y > 6
            ? m(q)
            : null
          : m(q)
        : (q.face !== "back" && q.y > 6) || (q.face === "back" && q.y === 7)
          ? m(q)
          : null,
    );
    s.wrap("legs", "outer", 0, 5, m, { faces: ["front"] });
    s.stamp("body", "outer", "front", 1, 0, "h....h/h....h", { h: r[5] });
    s.stamp("body", "outer", "front", 1, 8, "dhhhhd/d.dd.d/dddddd", { h: r[5], d: r[1] });
    s.stamp("body", "outer", "back", 2, 6, "h..h/.hh./h..h/h..h", { h: r[5] });
    art(s, p, 1, { y: 3 });
  },
  plate(s, p) {
    const m = tint(p.c(0), "steel");
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#c8a048"));
    box(s, "body", 0, 9, (q) => (q.y === 9 ? t[3] : m(q)), { top: true });
    s.wrap("arms", "outer", 0, 3, (q) => (q.y === 3 ? t[4] : m(q)), { top: true });
    s.wrap("arms", "outer", 7, 10, (q) => (q.y === 7 ? t[4] : m(q)));
    s.wrap("legs", "outer", 4, 11, (q) => (q.y === 4 ? t[4] : m(q)), { bottom: true });
    s.stamp("body", "outer", "front", 0, 1, ".h....h./.hh..hh./.dhhhhd./..dhhd../...dd...", {
      h: r[6],
      d: r[1],
    });
    under(s, "arms", 0, 10, tint(p.c(2, "#4a4a58"), "cable"));
    under(s, "legs", 0, 11, tint(p.c(2, "#4a4a58"), "cable"), { top: true });
    under(s, "body", 9, 11, tint(p.c(2, "#4a4a58"), "cable"));
    art(s, p, 1, { y: 4 });
  },
  cape(s, p) {
    const m = cloth(p, { weave: "satin" });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    box(s, "body", 0, 11, (q) => (q.fx === 0 || q.fx === 7 ? r[1] : m(q)), {
      faces: ["back"],
      top: true,
    });
    s.wrap("legs", "outer", 0, 9, (q) => (q.y === 9 ? t[3] : m(q)), { faces: ["back"] });
    s.wrap("arms", "outer", 0, 2, (q) => m(q), { faces: ["back", "right"], top: true });
    s.stamp("body", "outer", "front", 0, 0, "hhd..dhh/hd....dh/..t..t..".replace("/..t..t..", ""), {
      h: r[4],
      d: r[1],
      t: t[4],
    });
    s.stamp("body", "outer", "front", 3, 0, "tT", { t: t[5], T: t[3] });
    art(s, p, 1, { face: "back", y: 4 });
  },
  suit(s, p) {
    // one piece: space, work, racing, onesie
    const m = cloth(p, { weave: p.has("cosy") ? "fleece" : "plain" });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#d8dce4"));
    const k = {
      d: r[1],
      h: r[5],
      t: t[4],
      T: t[2],
      a: ramp(p.c(2, "#e05040"))[4],
      b: ramp("#4aa8e0")[4],
    };
    under(s, "body", 0, 11, m, { top: true });
    under(s, "arms", 0, 10, m, { top: true });
    under(s, "legs", 0, 11, m, { top: true, bottom: true });
    box(s, "body", 0, 11, (q) => (q.y === 8 && !p.has("cosy") ? t[2] : m(q)), { top: true });
    s.wrap(
      "arms",
      "outer",
      0,
      9,
      (q) => (q.y === 9 || (p.has("space") && q.y === 4) ? t[3] : m(q)),
      { top: true },
    );
    if (p.has("space")) {
      box(s, "body", 0, 0, t[5], { top: true });
      s.stamp("body", "outer", "front", 1, 3, "TTTTTT/TabtbT/TttaaT/TTTTTT", k);
      s.stamp("body", "outer", "back", 1, 1, "tttttt/tTTTTt/tTttTt/tTTTTt/tttttt/tTTTTt/tttttt", k);
      s.wrap("legs", "outer", 4, 6, (q) => t[q.y === 5 ? 5 : 3]);
    }
    if (p.has("work")) {
      s.stamp("body", "outer", "front", 3, 0, "dt/d./dt/d./dt/d./dt", k);
      s.stamp("body", "outer", "front", 1, 3, "hh..hh/dd..dd/dd..dd", k);
    }
    if (p.has("race")) {
      s.wrap("body", "outer", 3, 4, (q) => t[q.y === 3 ? 5 : 3]);
      s.wrap("arms", "outer", 1, 8, (q) =>
        q.face === "right" && q.fx < 3 && q.fx > 0 ? t[4] : null,
      );
      s.stamp("body", "outer", "front", 5, 1, "aa", k);
    }
    if (p.has("cosy")) {
      box(s, "body", 3, 11, (q) => (q.fx > 1 && q.fx < 6 ? t[step(lit(q, "fleece"))] : null), {
        faces: ["front"],
      });
      s.stamp("body", "outer", "front", 3, 1, "a", k);
    }
    art(s, p, 2, { face: "back" });
  },
  // Below the belt.
  jeans(s, p) {
    const kind = p.one(["cargo", "joggers", "slacks", "baggy", "skinny"]);
    const m = cloth(p, {
      weave: kind === "joggers" || kind === "slacks" || kind === "cargo" ? "plain" : "denim",
    });
    const r = ramp(p.c(0));
    under(s, "legs", 0, 10, m, { top: true });
    under(s, "body", 10, 11, m);
    const k = { d: r[1], h: r[5], l: r[6], s: s.skin[3], S: s.skin[2], D: r[0] };
    if (kind === "baggy") s.wrap("legs", "outer", 0, 9, (q) => (q.y === 9 ? r[1] : m(q)));
    if (kind === "cargo") {
      s.wrap("legs", "outer", 4, 7, (q) =>
        q.face === "right"
          ? q.y === 4
            ? r[5]
            : q.y === 7 || q.fx === 0 || q.fx === 3
              ? r[1]
              : r[3]
          : null,
      );
      s.stamp("legs", "base", "front", 0, 6, "dddd", k);
    }
    if (kind === "joggers") {
      s.wrap("legs", "base", 9, 10, (q) => r[mod(q.x, 2) ? 1 : 2]);
      if (p.has("piped"))
        s.wrap("legs", "base", 0, 9, (q) =>
          q.face === "right" && q.fx === 2 ? shades(p.c(1), 4) : null,
        );
      s.stamp("body", "base", "front", 3, 10, "w./.w", { w: [236, 236, 236] });
    }
    if (kind === "slacks") s.stamp("legs", "base", "front", 1, 0, "h/h/h/h/h/h/h/h/h/h", k);
    if (p.has("ripped")) {
      s.stamp("legR", "base", "front", 0, 4, "lSSl/.ss./lssl", k);
      s.stamp("legL", "base", "front", 1, 6, "lSl/.s.", k);
    }
    if (p.has("cuffed")) s.wrap("legs", "outer", 8, 9, (q) => r[q.y === 8 ? 6 : 5]);
    if (p.has("patched")) {
      s.stamp(
        "legR",
        "base",
        "front",
        0,
        5,
        "pppp/pPPp/pppp",
        inks(p.c(1, "#c86a50"), "x", "p", "P"),
      );
    }
  },
  shorts(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    under(s, "legs", 0, 5, m, { top: true });
    under(s, "body", 10, 11, m);
    s.wrap("legs", "outer", 0, 5, (q) =>
      q.y === 5
        ? p.has("trim")
          ? shades(p.c(1), 4)
          : r[1]
        : p.has("piped") && q.face === "right" && q.fx === 1
          ? shades(p.c(1), 4)
          : m(q),
    );
  },
  skirt(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    const n = p.has("long") ? 8 : 4;
    box(s, "body", 9, 11, (q) => (q.y === 9 ? r[1] : m(q)));
    under(s, "legs", 0, 3, m, { top: true });
    s.wrap(
      "legs",
      "outer",
      0,
      n,
      (q) => (q.y === n ? (p.has("trim") ? shades(p.c(1), 5) : r[1]) : pleat(m, r, q)),
      { top: true },
    );
  },
  tights(s, p) {
    under(s, "legs", 0, 11, cloth(p), { top: true });
  },
  socks(s, p) {
    const m = cloth(p, { weave: "knit" });
    const y = p.has("high") ? 5 : 8;
    under(s, "legs", y, 10, (q) => (q.y === y && p.colors[1] ? shades(p.c(1), 4) : m(q)));
  },
  warmers(s, p) {
    s.wrap("legs", "outer", 6, 10, cloth(p, { weave: "knit" }));
  },
  shoes(s, p) {
    const kind = p.one(["high", "boots", "tall", "loafers", "wellies"]);
    const y = { high: 8, boots: 7, tall: 5, wellies: 6 }[kind] ?? 9;
    const m = tint(
      p.c(0),
      kind === "boots" || kind === "tall" || kind === "wellies" ? "leather" : "plain",
    );
    const r = ramp(p.c(0));
    const sole = ramp(p.c(1, "#f0eee8"));
    const a = ramp(p.c(2, p.c(1, "#f0eee8")));
    under(s, "legs", y, 11, m, { bottom: true });
    s.wrap("legs", "outer", y, 11, (q) => (q.y === 11 ? sole[q.face === "front" ? 5 : 3] : m(q)), {
      bottom: true,
    });
    s.wrap("legs", "outer", 11, 10, sole[1], { bottom: true });
    const work = kind && kind !== "high" && !p.colors[2];
    const k = { w: a[5], v: work ? r[5] : a[3], d: r[1], h: r[6] };
    if (!kind || kind === "high") {
      s.stamp("legs", "outer", "front", 1, y, kind ? "wv/vw/wv" : "wv/vw", k);
      s.stamp("legs", "outer", "right", 1, y, kind ? ".v/v./.." : ".v/v.", k);
    }
    if (kind === "boots" || kind === "tall") {
      s.stamp(
        "legs",
        "outer",
        "front",
        1,
        y,
        Array(10 - y)
          .fill(0)
          .map((_, i) => (i % 2 ? "dd" : "vv"))
          .join("/"),
        k,
      );
    }
    if (kind === "wellies" || kind === "tall")
      s.wrap("legs", "outer", y, y, kind === "tall" ? r[5] : a[4]);
  },
  belt(s, p) {
    const r = ramp(p.c(0, "#5a3a28"));
    box(s, "body", 10, 10, (q) =>
      q.face === "front" && (q.fx === 3 || q.fx === 4)
        ? shades(p.c(1, "#d8b050"), q.fx === 3 ? 5 : 3)
        : r[3],
    );
    if (p.has("pouch")) s.stamp("body", "outer", "front", 6, 9, "hh/dd/dd", { h: r[5], d: r[2] });
    if (p.has("chains")) s.stamp("body", "outer", "front", 0, 11, "zz", { z: [200, 204, 214] });
    if (p.has("chains"))
      s.stamp("legR", "outer", "right", 1, 0, "z..z/.zz.".replace("z..z", "z.z"), {
        z: [200, 204, 214],
      });
  },
  // Round the neck and hands.
  tie(s, p) {
    const r = ramp(p.c(0));
    s.stamp("body", "top", "front", 3, 0, p.has("bow") ? "" : "dh/h./hd/hd/hd/hd/.d", {
      h: r[4],
      d: r[2],
    });
    if (p.has("bow"))
      s.stamp("body", "outer", "front", 2, 0, "hddh/hh.h".replace("/hh.h", "/h..h"), {
        h: r[4],
        d: r[1],
      });
  },
  ribbon(s, p) {
    const r = ramp(p.c(0));
    s.stamp("body", "outer", "front", 1, 1, "hh..hh/hhddhh/.h..h./.h..h.", { h: r[4], d: r[1] });
  },
  scarf(s, p) {
    const m = cloth(p, { weave: "knit" });
    box(s, "body", 0, 1, m, { top: true });
    box(s, "head", 7, 7, (q) => (q.face === "front" && !p.has("snug") ? null : m({ ...q, w: 8 })));
    s.stamp(
      "body",
      "outer",
      p.has("back") ? "back" : "front",
      1,
      2,
      "ab/ab/ba/ab/ff".slice(0, 14),
      { a: shades(p.c(0), 5), b: shades(p.c(1, p.c(0)), 2), f: shades(p.c(1, p.c(0)), 4) },
    );
  },
  bandana(s, p) {
    const r = ramp(p.c(0));
    s.stamp("body", "outer", "front", 0, 0, "hhhhhhhh/.hdhhdh./..hddh../...hh...", {
      h: r[4],
      d: r[1],
    });
    s.stamp("body", "outer", "back", 0, 0, "dhhddhhd/...hh...", { h: r[3], d: r[1] });
  },
  necklace(s, p) {
    const r = ramp(p.c(0, "#d8b050"));
    s.stamp(
      "body",
      "top",
      "front",
      2,
      1,
      p.has("beads") ? "h..h/.dh." : p.has("heavy") ? "h..h/h..h/.hh./.hd." : "d..d/.dd./.h..",
      { h: r[5], d: r[3] },
    );
  },
  gloves(s, p) {
    const m = tint(p.c(0));
    const r = ramp(p.c(0));
    s.wrap(
      "arms",
      "outer",
      p.has("short") ? 9 : 8,
      p.has("fingerless") ? 10 : 11,
      (q) => (q.y === 8 ? r[5] : m(q)),
      p.has("fingerless") ? {} : { bottom: true },
    );
  },
  watch(s, p) {
    s.wrap("armL", "outer", 9, 9, (q) =>
      q.face === "left" && (q.fx === 1 || q.fx === 2)
        ? shades(p.c(1, "#e8ecf0"), 5)
        : shades(p.c(0), 2),
    );
  },
  bands(s, p) {
    s.wrap("armR", "outer", 8, 9, (q) =>
      shades(p.c(q.y === 8 ? 0 : 1, p.c(0)), mod(q.x, 2) ? 3 : 5),
    );
  },
  strap(s, p) {
    const r = ramp(p.c(0));
    s.stamp(
      "body",
      "outer",
      "front",
      0,
      0,
      "hd....../.hd...../..hd..../...hd.../....hd../.....hd./......hd",
      { h: r[4], d: r[2] },
    );
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      "......hd/.....hd./....hd../...hd.../..hd..../.hd...../hd......",
      { h: r[4], d: r[2] },
    );
    s.stamp("body", "outer", "left", 0, 7, "hhhh/dyyd/d..d/dddd".replace("d..d", "dhhd"), {
      h: r[4],
      d: r[1],
      y: ramp("#d8b050")[4],
    });
  },
  backpack(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#e8c050"));
    box(
      s,
      "body",
      1,
      10,
      (q) => (q.fx === 0 || q.fx === 7 || q.y === 1 || q.y === 10 ? r[1] : m(q)),
      { faces: ["back"] },
    );
    s.stamp("body", "outer", "back", 2, 2, "hhhh/..../....", { h: r[5] });
    s.stamp("body", "outer", "back", 1, 6, "tttttt/dTTTTd/dTTTTd", { t: t[5], T: t[3], d: r[1] });
    s.stamp("body", "outer", "front", 1, 0, Array(7).fill("h....h").join("/"), { h: r[4] });
    box(s, "body", 0, 6, (q) => (q.y === 6 ? r[3] : null), { faces: ["left", "right"] });
    art(s, p, 2, { face: "back", y: 2 });
  },
  wings(s, p) {
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      1,
      p.has("bat")
        ? "d......d/hd....dh/hhd..dhh/hhhddhhh/h.hddh.h/h..dd..h/...dd..."
        : p.has("fairy")
          ? "tth..htt/thhddhht/thhddhht/.hhddhh./.thddht./thh..hht/tt....tt"
          : "hh....hh/lhh..hhl/llhddhll/lthddhtl/.lhddhl./.th..ht./.t....t.",
      { h: r[5], l: r[3], d: r[1], t: t[4] },
    );
  },
  tail(s, p) {
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, p.c(0)));
    s.last.push(() =>
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        6,
        p.has("thin") ? "..d./.dd./.d../.dd./..dt/..tt" : ".hd./hhhd/hhhd/hthd/.tt.",
        { h: r[4], d: r[2], t: t[5] },
      ),
    );
  },
  pads(s, p) {
    const r = ramp(p.c(0));
    s.wrap("legs", "outer", 4, 6, (q) => (q.face === "front" ? r[q.y === 4 ? 6 : 4] : r[1]));
    s.wrap("arms", "outer", 5, 6, (q) => r[q.y === 5 ? 4 : 2]);
  },
  tights2() {},
  // On the head.
  cap(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    const b = ramp(p.c(1, p.c(0)));
    box(s, "head", 0, 2, (q) => (q.y === 2 ? r[1] : m(q)), { top: true });
    s.stamp("head", "outer", p.has("backwards") ? "back" : "front", 0, 2, "hbbbbbbd/......./", {
      h: b[5],
      b: b[4],
      d: b[2],
    });
    s.stamp("head", "outer", p.has("backwards") ? "back" : "front", 1, 3, "dddddd", { d: b[1] });
    s.stamp("head", "outer", "top", 0, 0, "......../...dd...".replace("\\", ""), { d: r[5] });
    if (p.has("backwards")) s.stamp("head", "outer", "front", 2, 1, ".dd./d..d", { d: r[1] });
    const e = p.one(Object.keys(ART));
    if (e) s.stamp("head", "outer", "front", 3, 0, "ww/ww", { w: shades(p.c(2, "#f1ede6"), 5) });
  },
  beanie(s, p) {
    const m = cloth(p, { weave: "knit" });
    const b = ramp(p.c(1, p.c(0)));
    box(
      s,
      "head",
      0,
      3,
      (q) => (q.y > 1 ? (q.y === 3 && q.face === "front" ? null : b[mod(q.x, 2) ? 2 : 4]) : m(q)),
      { top: true },
    );
    if (p.has("bobble"))
      s.stamp("head", "outer", "top", 2, 2, ".hh./hlhd/hhdd/.dd.", { h: b[5], l: b[6], d: b[3] });
  },
  bucket(s, p) {
    const m = cloth(p);
    const r = ramp(p.c(0));
    box(s, "head", 0, 3, (q) => (q.y === 3 ? r[1] : q.y === 2 ? r[5] : m(q)), { top: true });
  },
  headphones(s, p) {
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#3a3a46"));
    const k = { h: r[5], b: r[3], d: r[1], t: t[2], T: t[4] };
    if (p.has("neck")) {
      box(s, "body", 0, 0, r[3], { faces: ["left", "right", "back"], top: true });
      s.stamp("body", "outer", "front", 0, 0, "hbd..dbh/btd..dtb/.d....d.", k);
      return;
    }
    s.stamp("head", "outer", "top", 0, 3, "bhhhhhhb/dbbbbbbd", k);
    temples(s, "..bd../..hb../.tttt./tThbdt/tThbdt/.tttt.", 0, 1, k);
    if (p.has("mic")) s.stamp("head", "outer", "front", 0, 6, "ttT", k);
    if (p.has("ears")) {
      s.stamp("head", "outer", "top", 0, 2, "hh....hh", k);
      s.stamp("head", "outer", "top", 0, 5, "hh....hh", k);
      s.stamp("head", "outer", "front", 0, 0, "hb....bh", k);
    }
  },
  glasses(s, p) {
    const r = ramp(p.c(0, "#2c2a33"));
    const g = p.has("dark") ? ramp(p.c(1, "#2c2a33")) : null;
    const k = { f: r[2], g: g?.[2], G: g?.[5] };
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      4,
      g
        ? "ffffffff/fGgffGgf/.ggf.gg.".replace(".ggf.gg.", ".gg..gg.")
        : p.has("round")
          ? "f..ff..f/f......f/.ff..ff."
          : "f..ff..f/f......f/fff..fff",
      k,
    );
    temples(s, "fff", 4, 5, k);
  },
  goggles(s, p) {
    const r = ramp(p.c(0, "#6a4a34"));
    const g = ramp(p.c(1, "#58b8d8"));
    const y = p.has("on") ? 3 : 0;
    box(s, "head", y + 1, y + 1, r[3]);
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      y,
      ".mm..mm./mGgmmGgm/mgGmmgGm/.mm..mm.".slice(0, p.has("on") ? 35 : 35),
      { m: ramp("#b8a068")[3], g: g[3], G: g[6] },
    );
  },
  band(s, p) {
    const r = ramp(p.c(0));
    box(s, "head", 1, 1, (q) => (p.colors[1] && mod(q.x, 2) ? shades(p.c(1), 4) : r[4]));
    if (p.has("knot")) s.stamp("head", "outer", "back", 3, 2, "hd/hd/h.", { h: r[4], d: r[2] });
  },
  bow(s, p) {
    const r = ramp(p.c(0));
    if (p.has("side")) {
      s.stamp("head", "outer", "right", 3, 0, "h.h/hdh/h.h", { h: r[4], d: r[1] });
      return;
    }
    s.stamp("head", "outer", "top", 0, 3, ".hh..hh./.hhddhh./.hh..hh.", { h: r[4], d: r[1] });
    s.stamp("head", "outer", "back", 1, 1, "hh..hh/hhddhh/hh..hh/.h..h.", { h: r[4], d: r[1] });
  },
  clips(s, p) {
    s.stamp("head", "outer", "front", 5, 1, "ab./.ab", {
      a: shades(p.c(0), 5),
      b: shades(p.c(1, p.c(0)), 4),
    });
    s.stamp("head", "outer", "left", 1, 2, "a", { a: shades(p.c(0), 5) });
  },
  flowers(s, p) {
    const k = { a: shades(p.c(0), 5), b: shades(p.c(1, "#f4d060"), 4), g: shades("#5a9a50", 2) };
    box(s, "head", 0, 1, (q) => [q.y ? k.g : k.a, k.a, k.b, q.y ? k.a : k.g][mod(q.x + q.y, 4)]);
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "agabgaba/b......g/a......a/g......b/b......a/a......g/g......a/abgaabga",
      k,
    );
  },
  crown(s, p) {
    const r = ramp(p.c(0, "#e8b838"));
    const g = ramp(p.c(1, "#d04050"));
    box(s, "head", 0, 1, (q) =>
      q.y === 0
        ? mod(q.x, 4) < 2
          ? r[6]
          : null
        : q.fx === 3 || q.fx === 4
          ? g[4]
          : r[mod(q.x, 2) ? 3 : 4],
    );
  },
  circlet(s, p) {
    const r = ramp(p.c(0, "#d8dce8"));
    box(s, "head", 2, 2, r[4]);
    s.stamp("head", "outer", "front", 3, 1, "gg/gG", {
      g: shades(p.c(1), 5),
      G: shades(p.c(1), 3),
    });
  },
  halo(s, p) {
    const r = ramp(p.c(0, "#ffe070"));
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      ".hhhhhh./h......h/h......h/h......h/h......h/h......h/h......h/.hhhhhh.",
      { h: r[5] },
    );
  },
  horns(s, p) {
    const r = ramp(p.c(0, "#e8dcc8"));
    const k = { h: r[5], b: r[3], d: r[1] };
    s.stamp("head", "outer", "top", 0, 3, "h......h/bh....hb/.b....b.", k);
    s.stamp("head", "outer", "front", 0, 0, ".b....b./.d....d.", k);
    temples(s, "hb./.bd", 0, 4, k);
  },
  ears(s, p) {
    const r = ramp(p.c(0));
    const i = ramp(p.c(1, "#e8a0a8"));
    const k = { f: r[4], d: r[1], h: r[5], i: i[4] };
    if (p.has("bunny")) {
      s.stamp("head", "outer", "top", 0, 1, ".ff..ff./.fi..if./.fi..if./.fi..if./.ff..ff.", k);
      s.stamp("head", "outer", "back", 0, 0, ".ff..ff./.hf..fh./.dd..dd.", k);
      return;
    }
    s.stamp("head", "outer", "top", 0, 4, "dd....dd/fhd..dhf/fff..fff", k);
    s.stamp("head", "outer", "front", 0, 0, "fif..fif/di....id".replace("di....id", "d......d"), k);
    temples(s, "dff/.df", 0, 5, k);
  },
  hat(s, p) {
    const kind = p.one(
      ["witch", "straw", "chef", "top", "beret", "hard", "ranger", "santa", "party"],
      "straw",
    );
    const m = cloth(p, {
      weave: { straw: "knit", beret: "plain", hard: "satin", santa: "fleece" }[kind] ?? "plain",
    });
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#5a3a28"));
    const n = {
      witch: 3,
      straw: 2,
      chef: 2,
      top: 3,
      beret: 1,
      hard: 2,
      ranger: 2,
      santa: 2,
      party: 0,
    }[kind];
    box(
      s,
      "head",
      0,
      n,
      (q) =>
        kind === "beret"
          ? m(q)
          : kind === "santa"
            ? q.y > 0
              ? t[step(lit(q, "fleece") + 1)]
              : m(q)
            : kind === "chef"
              ? q.y === 2
                ? r[2]
                : r[mod(q.x, 2) ? 4 : 5]
              : q.y === n
                ? r[kind === "hard" ? 5 : 1]
                : q.y === n - 1
                  ? t[3]
                  : m(q),
      { top: kind !== "party" },
    );
    if (kind === "witch" || kind === "top" || kind === "ranger" || kind === "straw")
      s.stamp(
        "head",
        "outer",
        "top",
        0,
        0,
        "dddddddd/d.hhhh.d/dhhllhhd/dhl..lhd/dhl..lhd/dhhllhhd/d.hhhh.d/dddddddd".replaceAll(
          ".",
          "m",
        ),
        { d: r[1], h: r[3], l: r[5], m: r[2] },
      );
    if (kind === "santa")
      s.stamp("head", "outer", "back", 2, 1, ".hh./.hhd/..hd/.ww./.ww.", {
        h: r[4],
        d: r[2],
        w: t[5],
      });
    if (kind === "party")
      s.stamp("head", "outer", "top", 2, 2, "abab/bwwa/awwb/baba", {
        a: r[4],
        b: t[4],
        w: [250, 250, 250],
      });
    if (kind === "beret") s.stamp("head", "outer", "top", 3, 3, "dd", { d: r[1] });
    if (kind === "hard")
      s.stamp("head", "outer", "top", 3, 0, Array(8).fill("hd").join("/"), { h: r[6], d: r[2] });
  },
  helmet(s, p) {
    const m = tint(p.c(0), "steel");
    const r = ramp(p.c(0));
    const t = ramp(p.c(1, "#c8a048"));
    if (p.has("space")) {
      box(
        s,
        "head",
        0,
        7,
        (q) =>
          q.face === "front"
            ? q.fx === 0 || q.fx === 7 || q.y === 0 || q.y === 7
              ? r[5]
              : null
            : r[step(lit(q) + 0.6)],
        { top: true },
      );
      s.stamp("head", "outer", "front", 5, 1, "gg/.g", { g: [244, 250, 255] });
      temples(s, "tt/tt", 3, 3, { t: t[4] });
      return;
    }
    box(
      s,
      "head",
      0,
      7,
      (q) =>
        q.face === "front"
          ? q.y < 2
            ? m(q)
            : q.y === 2
              ? t[4]
              : p.has("visor") && q.y > 4
                ? mod(q.fx, 2)
                  ? r[1]
                  : r[4]
                : q.fx === 0 || q.fx === 7
                  ? r[3]
                  : q.y < 5 && (q.fx === 3 || q.fx === 4) && p.has("nose")
                    ? r[4]
                    : null
          : m(q),
      { top: true },
    );
    if (p.has("plume")) {
      s.stamp("head", "outer", "top", 3, 0, Array(8).fill("hd").join("/"), { h: t[5], d: t[2] });
      s.stamp("head", "outer", "back", 3, 0, Array(7).fill("hd").join("/"), { h: t[5], d: t[2] });
    }
  },
  mask(s, p) {
    const r = ramp(p.c(0, "#e8ecf0"));
    s.stamp("head", "outer", "front", 0, 5, "hhhhhhhh/lllllllb/.bbbbbb.", {
      h: r[5],
      l: r[4],
      b: r[2],
    });
    temples(s, "...lll/....ll", 5, 2, { l: r[3] });
    art2(s, p);
  },
  pods(s, p) {
    temples(s, "w/w", 4, 4, { w: shades(p.c(0, "#f4f4f8"), 5) });
  },
  earring(s, p) {
    temples(s, "e", 6, 4, { e: shades(p.c(0, "#e8c050"), 5) });
  },
  veil(s, p) {
    const m = cloth(p, { weave: "satin" });
    const r = ramp(p.c(0));
    box(
      s,
      "head",
      0,
      7,
      (q) =>
        q.face === "front" ? (q.y < 2 ? m(q) : q.fx === 0 || q.fx === 7 ? r[2] : null) : m(q),
      { top: true },
    );
    box(
      s,
      "body",
      0,
      2,
      (q) => (q.face === "front" && q.y === 2 && (q.fx < 2 || q.fx > 5) ? null : m(q)),
      { top: true },
    );
    s.stamp("head", "base", "front", 0, 7, "dddddddd", { d: r[2] });
  },
};
function pleat(m, r, q) {
  const k = mod(q.x, 3);
  return k === 0 ? r[1] : k === 1 ? r[step(lit(q) + 0.8)] : m(q);
}
function art2(s, p) {
  if (p.has("fangs")) s.stamp("head", "outer", "front", 2, 6, "w..w", { w: [250, 250, 250] });
  if (p.has("smiley"))
    s.stamp("head", "outer", "front", 2, 6, "k..k/.kk.", { k: shades(p.c(1, "#33303a"), 2) });
}

const ORDER = [
  "tights",
  "socks",
  "longsleeve",
  "turtleneck",
  "tee",
  "shirt",
  "polo",
  "jeans",
  "shorts",
  "skirt",
  "dress",
  "tie",
  "necklace",
  "suit",
  "plate",
  "shoes",
  "warmers",
  "belt",
  "overalls",
  "slipover",
  "vest",
  "sweater",
  "wrapover",
  "robe",
  "apron",
  "hoodie",
  "flannel",
  "cardigan",
  "jacket",
  "coat",
  "ribbon",
  "cape",
  "gloves",
  "watch",
  "bands",
  "pads",
  "strap",
  "backpack",
  "bandana",
  "scarf",
  "wings",
  "tail",
  "hair",
  "beard",
  "pods",
  "earring",
  "mask",
  "glasses",
  "band",
  "clips",
];
/** What's on top darkens what it hangs over. */
function settle(s) {
  s.retouch((c, q) => {
    if (q.layer !== "base" || c.still || q.y === 0) return null;
    if (s.at(q.part, "outer", q.face, q.fx, q.y) || !s.at(q.part, "outer", q.face, q.fx, q.y - 1))
      return null;
    const [L, C, H] = toLch(c);
    return fromLch(L * 0.86, C * 1.05, H - 4);
  });
}
function draw(s, { who, wear }) {
  s.last = [];
  const t = who.one(Object.keys(SKIN));
  const a = who.one(Object.keys(FACE));
  const b = who.one(["skeleton", "ghost", "jelly", "droid", "pumpkin", "snowman", "scarecrow"]);
  if (t) person(s, who, t);
  else if (a) animal(s, who, a);
  else if (b) being(s, who, b);
  else throw new Error(`${s.id}: nobody`);
  const rank = (p) => {
    const i = ORDER.indexOf(p.name);
    return i < 0 ? 99 : i;
  };
  // The hood goes over the hair, so a hoodie that's up is put on last.
  const all = [...wear].sort((x, y) => rank(x) - rank(y));
  const hood = all.filter((p) => p.name === "hoodie" && p.words.includes("up"));
  const hat = all.findIndex((p) => rank(p) >= rank({ name: "pods" }));
  const order = all.filter((p) => !hood.includes(p));
  if (hood.length)
    order.splice(
      hat < 0
        ? order.length
        : Math.max(
            0,
            order.findIndex((p) => rank(p) >= rank({ name: "pods" })) +
              (order.some((p) => rank(p) >= rank({ name: "pods" })) ? 0 : order.length + 1),
          ),
      0,
      ...hood,
    );
  if (s.beard && !wear.some((p) => p.name === "beard"))
    order.splice(order.findIndex((p) => p.name === "hair") + 1, 0, { name: "beard" });
  for (const p of order) {
    if (!G[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    G[p.name](s, p);
  }
  s.tail?.();
  for (const f of s.last) f();
  settle(s);
}

const CAST = `
Quinn Off The Clock | c boy casual | fair #4a7a9a soft | hair tousled #6a4228; hoodie #5a7a68 #f1ede6; jeans #3a4a68; shoes #f1ede6 #f1ede6 #5a7a68
Rainy Day Imogen | c girl casual rain | porcelain #5a8a6a lashes blush | hair waves #8a4a2c; jacket rain #e8b83c; sweater #f1ede6 stripes #3a5878; jeans #3a5878 skinny; shoes #c84a3a #f1ede6 wellies
Tobi And The Headphones | c boy music streetwear | brown #3a2418 soft | hair twists #1e1614; hoodie #e8e4dc #2c2a33 #f0b040 record; jeans #4a4a54 cargo; shoes #38a090 #f1ede6 high; headphones #38a090
Saturday Market Lina | c girl casual food | olive #6a4a2a soft smile | hair bob #2c1e1c; overalls #6a86a8 cuffed #a8bcd0; tee #f0c878 stripes #f1ede6; shoes #8a5a3c; strap #a87848; band #c85a4a knot
Marlow The Barista | c man work food | tan #4a3020 small full | hair undercut #2a1c18; shirt #f1ede6 rolled; apron #4a5a4c #d8c8a0 leaf; jeans #33343e; shoes #5a3a28 boots
Varsity Captain Noor | c girl school sport | caramel #5a3a22 tall | hair ponytail #241a1a; jacket varsity #7a2838 #f0e4cc #f0e4cc star; tee #f1ede6; jeans #6a88b0 ripped; shoes #f1ede6 #f1ede6 #7a2838
Fox In A Flannel | c animal casual | fox #d8703a #f6ead8 #3a2824 | flannel #a83a34 #2c2a33 #e0b878 open; tee #f1ede6; jeans #4a5a78; shoes #6a4a34 boots; beanie #3a5a4a
Sir Emeric The Steady | c man fantasy knight | fair #5a7a9a stern stubble | hair swept #b08a50; plate #b4bcc8 #c8a048; cape #3a5a9a #c8a048
Winter Break Haneul | c girl winter | porcelain #5a3a2a lashes blush | hair hime #1e1a22; coat #c8a888 #6a4a34 shut toggles; tights #3a3440; shoes #6a4a34 boots; scarf #a83a44 #f1ede6; beanie #a83a44 #f1ede6 bobble
Late Night Coder Ola | c girl tech casual | deep #3a2418 sleepy | hair afro #1e1614; hoodie #6a5a9a #9ae0c8 zip open; tee #2c2a33 #9ae0c8 ghost; jeans #2c2a33 joggers; shoes #e8e4f0; glasses #e8c050 round
Theo Between Classes | c boy school casual | porcelain #4a6a4a aside freckles | hair curls #b8602c; cardigan #3a4a6a #c8a860; shirt #f1ede6 open; jeans #b89a70 slacks; shoes #6a3a28 loafers; strap #7a5a3c
Amara In The Garden | c woman nature garden | deep #3a2418 lashes smile | hair locs #2a1c1a #a85a34; dress #e8d8a8 #d87848 daisies puffed; shoes #6a4a30 boots; hat straw #d8b878 #d87848; necklace #f1ede6 beads
Skater Ruiz | c boy sport streetwear | olive #3a2a1c small smirk | hair shag #2a1e1a; flannel #3a6a7a #1e2a34 #d8d0c0 open; tee #1e2028 #e8a030 skull; jeans #b8a888 baggy; shoes #1e2028 #f1ede6 high; beanie #c86a34
Pastel Hoodie Mika | c girl casual cosy | porcelain #a86ac0 bright blush | hair twintails #f0b0c8 #b8a0e8 #f1ede6; hoodie #d8c8f0 #f0a0c0 heart; skirt #f1ede6 trim #f0a0c0; tights #8a7aa8; shoes #f0a0c0
Uncle Barnaby | c man casual | fair #5a7a8a small full | hair balding #a89c90; sweater #7a4a34 cable; shirt #e8ecf0; jeans #5a5448 slacks; shoes #4a3428 loafers; glasses #4a3428
Priya At The Library | c woman books casual | caramel #4a2a1a soft | hair braid #1c1618; cardigan #8a3a4a #e0c090 long; turtleneck #e8dcc4; skirt #4a4640 plaid #7a7264 #a89878; tights #2c2a33; shoes #3a2820 loafers; glasses #33222a round
Alpine Guide Matteo | c man winter mountain | tan #4a7a8a stern stubble | hair swept #4a3424; jacket puffer #d8602c shut; jeans #3a3e48 cargo; shoes #6a4a34 boots; beanie #2a4a5a #d8602c; gloves #2c2a33; backpack #2a4a5a #e8b840
Koi Pond Yuna | c girl fashion calm | fair #4a3a2a lashes | hair hime #1a181e; wrapover #e8eef0 #c84a34 blots; shoes #c84a34 loafers; clips #c84a34 #f1ede6
Beach Day Kaimana | c boy summer sea | caramel #3a2a1a happy grin | hair curls #2a1c18 #b07a3c; shirt #2a9aa8 daisies #f1ede6 #f0c040 open rolled; shorts #f0e0b8; shoes #c8885a loafers; necklace #f1ede6 beads
Moto Night Vesna | c woman city rebel | porcelain #6a8a9a aside smirk | hair pixie #1c1a22 #5a6ac8; jacket moto #22222a; tee #f1ede6; jeans #22222a ripped skinny; shoes #22222a #4a4a54 boots; belt #22222a #d0d4e0 chains; gloves #22222a fingerless
Denim On Denim Joss | c boy casual | tan #3a2418 soft smile | hair fade #1c1614; jacket jean #4a6a94; tee #f0d8a0; jeans #7a9ac0 cuffed; shoes #c88a50 boots
Highland Rosie | c girl nature farm | fair #5a8a4a tall freckles | hair braids #d06a2c; sweater #4a7a5a fairisle #f1ede6 #e8b850; skirt #8a6a4a plaid #4a3a2a #c8a878; socks #f1ede6 high; shoes #5a3a28 boots
Orchid House Emi | c woman nature calm | olive #4a3a2a down | hair messybun #3a2820; shirt #c890c8 rolled; overalls #6a7a5a; shoes #5a6a4a wellies; gloves #d8b888 short
Courtside Malik | c boy sport | ebony #2a1a14 tall | hair cornrows #1a1416; tee #e8702c #f1ede6 nine sleeveless behind; longsleeve #f1ede6; shorts #e8702c #f1ede6 piped; socks #f1ede6 high; shoes #f1ede6 #2c2a33 #e8702c high; band #f1ede6
Thrifted Blazer Ines | c woman fashion city | tan #5a3a24 lashes line | hair curtains #6a4228 #a87848; jacket blazer #8a7a5a pinstripe #a8987a; turtleneck #2c2a33; jeans #2c2a33 slacks; shoes #4a2a20 loafers; earring #e8c050
Snow Day Oskar | c boy winter | porcelain #4a7aa8 bright blush smile | hair bowl #e8d090; hat ranger #a83a34 #e8dcc8; jacket puffer #3a7ab0; sweater #e8dcc8; jeans #6a7280 cargo; shoes #3a3a44 boots; gloves #a83a34; scarf #e8b840 #a83a34
Rooftop Garden Femi | c man nature city | ebony #2a1a14 happy smile full | hair crop #1a1416; tee #6a8a4a #f0d8a0 cactus; jeans #8a7458 cargo; shoes #4a5a3a wellies; hat straw #e0c88a #4a5a3a; gloves #c89a60 short
Midnight Radio Selma | c girl music night | caramel #7a5ac0 sleepy | hair bobswept #2a2440 #5a4aa0; hoodie #2a2e48 #f0d880 moon; jeans #5a5470 joggers piped #f0d880; shoes #f0d880; headphones #f0d880 #2a2e48 neck
Corner Store Eddie | c boy food city | tan #3a2418 soft smile stubble | hair slick #1e1818; polo #c84038 #f1ede6; apron #3a5a7a; jeans #3a3a44; shoes #f1ede6 #c84038; watch #2c2a33
Bookshop Cat Person | c neutral books animal | olive #6a8a4a round | hair wolfcut #5a5a68 #a0a0b0; sweater #c8885a #f1ede6 cat; jeans #4a4440; shoes #8a4a34 boots; glasses #6a4a34 round; ears #5a5a68
Lemon Grove Sofia | c girl summer food | olive #4a6a3a lashes smile | hair halfup #4a2c20 #4a2c20 #f0d040; dress #f0e070 #f1ede6 collar sash; shoes #f1ede6 loafers; bow #f0d040
Uptown Tailor Cedric | c man fashion fancy | deep #3a2418 small moustache | hair waves #2a1e1c; jacket blazer #4a5a8a; vest #c8a868; shirt #f1ede6; tie #8a2a3a; jeans #4a5a8a slacks; shoes #3a2420 loafers
Track Star Leilani | c girl sport | caramel #3a2a1c tall | hair highpony #2a1c1a #2a1c1a #40c8b0; jacket track #1e7a78 #f1ede6 shut; jeans #1e7a78 joggers piped #f1ede6; shoes #f07858 #f1ede6
Campfire Stories Wes | c boy camping night | fair #5a4a2a soft grin freckles | hair tousled #c08a48; jacket jean #6a5a44 #6a5a44 sherpa; tee #7a3a34; jeans #44546a; shoes #7a5434 boots; bandana #c8502c
Pottery Class Bea | c woman art | porcelain #6a5a4a soft smile | hair topknot #a89a90; longsleeve #c86a4a; apron #d8c8b0 box #a87a58; jeans #5a7a8a cuffed; shoes #e8dcc8 loafers; glasses #c86a4a
Tea House Ren | c boy calm fashion | fair #3a4a3a closed | hair curtains #28242a; wrapover #4a6a5a #d8c8a0; shoes #2c2a33 loafers; necklace #a8d0b0 beads
City Cyclist Marguerite | c woman sport city | porcelain #4a6a8a tall smile | hair bob #a83a2c; jacket track #e8e040 #2c2a33 shut; shorts #2c2a33; tights #3a3a48; shoes #e8e040 #2c2a33; helmet #f1ede6 #e8e040; strap #2c2a33
Neighbourhood Grandma Oya | c woman cosy | brown #4a2a1a happy smile | hair buns #d8d4d8; cardigan #8a6ab0 #f0d890; dress #c8a8d8 #8a6ab0 dots; tights #a88a70; shoes #5a3a5a loafers; glasses #d8b050; necklace #f1ede6 beads
Garage Mechanic Tova | c woman work | fair #5a8a8a small smirk | hair topknot #d8a850; suit #3a5a8a work; belt #6a4a34 pouch; shoes #3a2c28 boots; band #c84038 knot; gloves #6a6a74
Desert Photographer Idris | c man travel | caramel #4a3018 aside full | hair curls #1e1816; shirt #d8c098 rolled; vest #8a7a50 open pockets; jeans #a08a60 cargo; shoes #7a5a38 boots; bandana #a84a34; strap #2c2a33
Rainbow Sweater Pip | c neutral casual | fair #5a8ac0 bright | hair pixie #f0d048 #f08070; sweater #f07868 tiedye #f0d060 #58b8b0; jeans #f1ede6; shoes #58b8b0 #f1ede6 #f07868 high
Concert Ticket Zuzana | c girl music streetwear | porcelain #5a4a8a lashes | hair long #28202c #c84a8a split; tee #28262e #f1ede6 bolt; longsleeve #c84a8a thin #28262e; skirt #28262e plaid #c84a8a #6a4a7a; tights #3a3440; shoes #28262e #5a5a64 boots; necklace #c8ccd8
Boat Mechanic Anders | c man sea work | fair #4a7aa0 stern full | hair shag #c8a868; sweater #28405a #f1ede6 thin; jeans #7a6a50; shoes #e8b030 #3a3a44 wellies; beanie #c84a34
Flower Market Colette | c woman nature fashion | porcelain #6a8a5a lashes blush | hair waves #e0b870 #f0d8a8; dress #7a9a80 #f1ede6 sleeves long; apron #f1ede6 #e08090 flower; shoes #8a6a4a loafers; flowers #f0a0b0 #f0d060
Oversized Tee Kwame | c boy streetwear casual | ebony #2a1a14 aside | hair afro #1a1416; tee #58a088 #f0e8d0 sun; longsleeve #f0e8d0; jeans #e8dcc0 baggy; shoes #e08040 #f0e8d0; necklace #d8dce8 heavy
Grunge Revival Astrid | c girl music rebel | porcelain #5a7a6a down pout | hair wolfcut #d8c078 #7a5a3c; flannel #5a6a3a #28281e #a89a50 open; tee #d8d0c0; jeans #5a7090 ripped; shoes #3a2024 boots; necklace #28281e
Night Market Hao | c boy food night | fair #4a3020 wink grin | hair spiky #2a2226 #c84a3a; jacket bomber #1e4a44 #d8a848 #d8a848 fish; tee #f1ede6; jeans #2c2a33 joggers; shoes #d8a848 #f1ede6
Mountain Rescue Freya | c woman winter work | fair #4a8aa0 stern | hair braid #e8d8a0; suit #d84a30 #f0e8d8 race; belt #2c2a33 pouch; shoes #2c2a33 boots; pads #2c2a33; goggles #2c2a33 #f0a040; gloves #2c2a33
Library Card Dmitri | c man books | porcelain #6a7a8a sleepy goatee | hair swept #8a8484; coat #3a3a48 #1e1e28 long; turtleneck #8a3a34; jeans #55555f slacks; shoes #2a2020 loafers; scarf #8a8070 #5a5248
Sunset Roller Tasha | c girl sport retro | brown #4a2a1a wink smile | hair afro #3a2220 #a8582c; jacket bomber #f09048 #8a3a78 cropped; tee #f8e0a0 #8a3a78 sun; jeans #8a3a78 skinny; shoes #f1ede6 #f09048 #f09048 high; pads #58b0c0; band #f8e0a0
Sheepskin Coat Milo | c boy winter fashion | tan #3a5a4a soft | hair curtains #7a5030; coat #a87048 #f0e4cc furred; sweater #5a6a8a; jeans #33343e; shoes #4a3024 boots
Art School Wren | c neutral art | porcelain #8a6a3a round blush | hair bluntlong #3aa090 #205a68; overalls #f1ede6 blots #e87050 #4a90c8; longsleeve #28262e thin #f1ede6; shoes #28262e boots; clips #e87050 #f0c840
Pizza Night Luca | c boy food casual | olive #4a3020 happy tongue | hair curls #3a2620; hoodie #c83a30 #f0d070 up; jeans #6a7a8a joggers; shoes #f1ede6 #c83a30; gloves #f1ede6 fingerless
First Violin Seo Yeon | c girl music fancy | porcelain #4a3428 closed | hair ponytail #2a2024 #2a2024 #8a2a4a; dress #2a2432 #8a2a4a sleeves long silky; shoes #1e1a22 loafers; necklace #f1ede6 beads
Harbour Watch Tomasz | c man sea | fair #5a7a8a stern moustache | hair crop #6a5a50; coat #2a3a54 #d8b050 shut; jeans #e8e4dc slacks; shoes #1e1e26 boots; cap #f1ede6 #1e1e26 key #d8b050; gloves #f1ede6
Weekend Hiker Nala | c woman nature travel | deep #3a2418 tall smile | hair braids #1e1618 #1e1618 #e8a040; tee #e8a040; vest #4a5a6a quilt; shorts #7a6a4a; socks #c8c0b0 high; shoes #6a4028 boots; backpack #a84a30 #e8c860; bucket #7a6a4a
Vinyl Hunter Otis | c man music retro | brown #3a2418 soft smirk goatee | hair twists #1e1618; jacket track #8a4a28 #f0d8a0; tee #f0d8a0 stripes #c86a34; jeans #5a4a6a; shoes #f0d8a0 #8a4a28; glasses #c86a34 dark #5a2a1a
Cafe Window Ingrid | c woman casual calm | porcelain #5a8aa8 aside | hair messybun #d8b070; turtleneck #a8b8a0; coat #e0d4c0 #8a7a68 long; jeans #7a90a8; shoes #a88860 boots; earring #d8dce8
Cherry Soda Dolly | c girl retro food | fair #7a3a2a lashes pout | hair bluntlong #c83848; dress #f1ede6 #c83848 dots collar; cardigan #c83848; socks #f1ede6; shoes #c83848 loafers; bow #f1ede6 side
Stargazer Emil | c boy space night | porcelain #6a6ac0 round | hair tousled #3a3a50; sweater #1e2a50 stars #f0e8a0; jeans #8a7a68; shoes #5a4a6a high; backpack #6a5aa0 #f0e8a0 planet; glasses #a0a0b0 round
Street Dancer Rio | c girl dance streetwear | tan #4a3a1a grin tall | hair highpony #2a1e20 #e050a0 #f0e040; hoodie #f0e040 #2c2a33 zip open; tee #2c2a33; jeans #58606c camo #3a4048 #8a94a0 cargo; shoes #e050a0 #f1ede6 high; pods
Farmhand Silas | c man farm work | tan #5a7a4a small stubble smile | hair mullet #b88848; overalls #4a5a7a; shirt #c8604a plaid #f0dcc0 rolled; shoes #5a4030 boots; hat straw #d0a868 #7a3a2a
Reading Nook Juniper | c girl books cosy | fair #7a5a3a sleepy blush | hair braids #a85a38 #a85a38 #7a9a6a; cardigan #b8c8a0 cable long; dress #f0e4d0 #a87858; tights #c8a888; shoes #7a5a48 loafers; glasses #a87858 round
Retro Gamer Dex | c boy game retro | porcelain #4a9a6a tall smirk | hair fringe #4a4a5a #58c0a8; tee #f1ede6 ringer #c84a58 #c84a58 dino; jeans #4a6090 cuffed; shoes #c84a58 #f1ede6 high; headphones #58c0a8 mic
Tartan Scarf Fiona | c woman winter | porcelain #5a8a78 lashes line | hair waves #a04024; coat #2e4a44 #d8b050 long belted; jeans #3a3040; shoes #5a3024 boots; scarf #b84038 plaid #f0e0c0 #2e4a44 back; hat beret #b84038
Gallery Opening Kofi | c man art fashion | ebony #2a1a14 stern | hair locs #1e181a; turtleneck #d8a030; coat #6a2a34 #3a1a24; jeans #2c2a33 slacks; shoes #d8d0c8 #2c2a33 loafers; glasses #d8b050 round; watch #6a4a34
Soft Goth Philippa | c girl gothic fashion | porcelain #7a6aa8 lashes pout | hair hime #2a2434 #6a4a8a; dress #28242e #a89ac0 puffed collar; tights #4a4458 thin #28242e; shoes #1e1a22 #4a4458 boots; necklace #c0c4d0; bow #6a4a8a
Dawn Swimmer Tane | c boy sea sport | caramel #3a5a5a tall | hair slick #1e1a1c; tee #28607a #f0a050 wave; shorts #f0a050 trim #f1ede6; shoes #d8c8a0 loafers; goggles #28607a #90e0f0; necklace #f1ede6
Paper Route Hattie | c girl work retro | brown #4a3020 bright grin plaster | hair buns #2a1c1c; vest #c86a40 pockets; shirt #f0e0c0 rolled; shorts #6a5a4a; socks #c86a40 high; shoes #3a2a28 high; cap #6a5a4a; strap #d8b878
Ceramic Blue Mei Lin | c woman fashion fancy | porcelain #2a4a7a lashes | hair topknot #201c24; dress #f1f2f6 #2a5aa0 daisies long silky sleeves; shoes #2a5aa0 loafers; earring #2a5aa0; flowers #6a9ad8 #f1ede6
Basement Drummer Cass | c neutral music | fair #8a5a3a small line | hair undercut #e07a3a; tee #3a3440 #f0c040 skull sleeveless; flannel #8a8a94 #3a3440 rolled open; jeans #3a3440 ripped; shoes #f0c040 #3a3440 high; bands #c84a3a #3a3440; pods
Backyard Astronomer Lupe | c woman space | tan #4a3a6a soft smile | hair bobswept #30222a #7a4a5a; jacket jean #38406a #38406a #f0e0a0 planet; dress #a05a7a stars #f0e0a0; tights #38303c; shoes #38406a boots
Autumn Walk Bram | c man autumn casual | fair #6a5a3a aside smile full | hair sidepart #a0522c; sweater #c8742c; shirt #f0e0c0; jeans #4a4a3a slacks; shoes #6a3a24 boots; scarf #6a7a3a #c8742c; hat beret #5a4a34
Swim Team Aoife | c girl sport | porcelain #4a8ab0 happy freckles | hair ponytail #d87a3a #d87a3a #f1ede6; hoodie #2050a0 #f1ede6 wave; shorts #2050a0; shoes #f1ede6 #2050a0; headphones #f1ede6 #2050a0 neck
Bus Stop Bashir | c boy casual city | caramel #3a2418 sleepy | hair crop #1c1618; jacket puffer #6a6a3a; hoodie #b8b4ac; jeans #2e3040 joggers; shoes #6a6a3a #f1ede6; pods; backpack #2e3040 #b8b4ac
Rose Garden Violetta | c woman fancy fashion | olive #5a3a4a lashes pout | hair ringlets #3a2028; dress #b03a58 #f0c8c8 puffed long sash; gloves #f1ede6; shoes #7a2038 loafers; necklace #e8d0a0; flowers #e8788a #f0e0a0
Junk Shop Inventor Pascal | c boy tech art | tan #4a8a8a bright grin | hair spiky #7a5030; vest #6a4a30 open; shirt #d8c8a0 rolled; jeans #5a4a3c patched #4a8a8a; shoes #4a3428 boots; goggles #6a4a30 #60c8b0; gloves #6a4a30 fingerless; belt #3a2820 pouch
Lavender Haze Noelle | c girl casual fashion | deep #6a4a9a soft | hair twists #3a2a48 #a080d0; sweater #b8a0e0 #f1ede6 cloud; jeans #e8e4f0; shoes #8a70c0 #f1ede6; clips #f0e080; earring #f1ede6
Checkered Slip Ons Finn | c boy casual summer | fair #4aa0b0 soft smile | hair swept #e8c878; hoodie #f0a890 fade #f8dcb0; shorts #4a6878; socks #f1ede6; shoes #28262e #f1ede6 loafers; cap #f1ede6 #4a6878 backwards
Doctor Adaeze | c woman work | brown #3a2418 soft smile | hair bob #1e181c; coat #f4f6f8 #c8d0d8 long; shirt #78b0c0; jeans #3a5a70 slacks; shoes #f1ede6 loafers; necklace #3a4a58 heavy
Firefighter Callum | c man work | fair #5a8a5a stern stubble | hair buzz #8a4a2c; suit #3a3830 #e8e060 race; belt #1e1e1e; shoes #1e1e22 #e8b030 wellies; hat hard #c83028 #f0d050; gloves #5a4a3a
Chef Benoit | c man food work | porcelain #5a6a7a happy moustache | hair crop #5a4a44; jacket varsity #f4f2ee #f4f2ee shut; jeans #4a4a54 check #6a6a74 slacks; shoes #2c2a33 loafers; hat chef #f4f2ee; bandana #c84038
Pilot Zahra | c woman sky work | caramel #4a3020 tall smirk | hair curtains #241a1c; jacket moto #6a4630 #6a4630 #6a4630 sherpa; shirt #e0d8c0; jeans #7a7258 cargo; shoes #4a3020 tall; goggles #4a3020 #a8d8e0; scarf #f1ede6
Station Astronaut Yara | c woman space work | tan #5a3a24 soft smile | hair curls #2a1e1e; suit #e8eaee #8a94a4 #e07030 space; shoes #a8b0bc #5a6270 boots; helmet #e8eaee #e07030 space
Beekeeper Tilda | c woman farm nature | fair #6a5a2a soft smile | hair bob #d8b058; suit #f0e8d0 #d8c89a work; gloves #c8a050; shoes #6a5a40 wellies; veil #e8e0c8
Post Office Winston | c man work | deep #3a2418 small smile moustache | hair balding #c8c8d0; sweater #38587a trim #c8a850; shirt #f1ede6; jeans #38587a slacks; shoes #28201e boots; strap #7a4a2c; cap #38587a #c8a850
Zookeeper Marisa | c woman animal work | olive #4a5a2a bright grin | hair ponytail #6a3e28 #6a3e28 #e0c080; shirt #a89a60 rolled; vest #6a6238 pockets; shorts #8a7e50; socks #e0d8b8 high; shoes #5a4028 boots; hat ranger #a89a60 #5a4028
Lab Partner Vikram | c boy school tech | caramel #3a2a1c round line | hair sidepart #1a171a; coat #f1f3f5 #9aa4b0 shut; jeans #6a5a80; shoes #6a5a80 #f1ede6; goggles #8a94a4 #a8e060; gloves #78a8d8
Snowboard Kirsten | c girl winter sport | porcelain #4a90b0 grin blush | hair braids #f0dca8 #f0dca8 #40b0a0; jacket puffer #40b0a0 halves #f08a78 shut; jeans #e8e0d0 cargo; shoes #6a5a78 boots; goggles #f1ede6 #f0a050; beanie #6a5a78 #f08a78 bobble; gloves #6a5a78
Ice Rink Mateo | c boy winter sport | tan #4a3422 smile tall | hair fringe #2c1e1c; sweater #d8e4ec fairisle #3a6a9a #c84a4a; jeans #3a4a60; shoes #f4f4f8 #a8b8c8 tall; scarf #3a6a9a; gloves #c84a4a
Gingerbread Baker Holly | c woman winter food | brown #4a2a1a happy blush | hair buns #3a201c; dress #a85a30 #f4ecdc sleeves sash; apron #f4ecdc #c83a38 heart; tights #f4ecdc thin #c83a38; shoes #5a2e20 boots; bow #c83a38
Workshop Elf Pippin | c boy winter fantasy | fair #4a9a5a bright grin pointed blush | hair curls #d87a34; coat #2e7a48 #e8c050 shut belted; tights #f1ede6 thin #c83a38; shoes #c83a38 #e8c050 boots; hat santa #c83a38 #f1ede6; gloves #f1ede6 short
Lantern Festival Jia | c girl fancy night | porcelain #6a3a2a lashes smile | hair buns #221c22 #221c22 #e8b840; wrapover #c83034 #e8b840 daisies; shoes #7a1e28 loafers; earring #e8b840; necklace #e8b840
Pumpkin Patch Rowan | c neutral autumn farm | tan #7a5a2a wink smile | hair shag #6a3a28; overalls #6a4a38 #d87a2c leaf; turtleneck #d87a2c; shoes #4a4a34 wellies; bucket #4a4a34
Spring Break Nico | c boy summer casual | olive #4a7a5a grin | hair tousled #5a3a28 #c89858; shirt #f0c8d0 daisies #5aa070 #f0e070 rolled; shorts #e8e4d8; shoes #5aa070 #f1ede6; glasses #28262e dark #28405a; bucket #5aa070
New Year Confetti Rae | c girl fancy night | fair #5a6aa8 lashes grin | hair curtains #e8d8c0 #c8a0c8; dress #30305a #e8c860 stars silky sash; tights #28243a; shoes #e8c860 loafers; hat party #e8c860 #d060a0; necklace #e8c860
Moss Knight Alder | c man fantasy knight | olive #5a7a3a stern full | hair long #5a4a30; plate #6a7a68 #a8b060 #3a4230; cape #4a6a3a leaf #a8b060; helmet #6a7a68 #a8b060 nose
Rose Paladin Isolde | c woman fantasy knight | porcelain #a84a6a tall | hair braid #f0e0b8; plate #e8dce0 #c86a80; skirt #c86a80 #f0d0d8 trim long; cape #f1ede6 #c86a80 flower; circlet #e0b8a0 #d84a6a
Black Iron Captain | c man fantasy knight | deep #a86a2a stern | hair cornrows #1a1618; plate #3e4250 #a83a30 bolt; cape #7a2028 #a83a30; helmet #3e4250 #a83a30 visor plume
Forest Elf Taravel | c man fantasy nature | porcelain #4a9a5a stern pointed | hair waves #e0d0a0; vest #4a6a3a #c8a860; longsleeve #a89a70; jeans #5a4a34 skinny; shoes #5a4030 tall; cape #38543a leaf #a8b870; circlet #c8a860 #5aa878
Moon Elf Sylwen | c woman fantasy night | lilac #e0e0ff tall pointed | hair long #e8e8f8 #a0a8e0; dress #3a3a70 #c0c8f0 long silky sleeves; cape #24244a moon #c0c8f0; circlet #d8dce8 #a0c0ff; shoes #24244a loafers
Apprentice Wizard Hugo | c boy fantasy magic | fair #6a4aa0 bright freckles | hair bowl #a8683a; robe #4a4a9a #e8c050 #e8c050 star; shoes #5a3a28 boots; hat witch #4a4a9a #e8c050; belt #5a3a28 pouch
Swamp Witch Odette | c woman fantasy magic | mint #c8a030 lashes smirk | hair wolfcut #3a4a34 #6a8a4a; dress #6a4a6a #8aa850 long sleeves sash; cardigan #3a3a30 #8aa850 #a8c860 frog; shoes #3a2a24 boots; hat witch #3a3a30 #8aa850; necklace #a8c860 beads
Fire Mage Cinder | c woman fantasy magic | brown #f08030 tall smirk | hair curls #6a2018 #f09030; robe #8a2a24 #f0a040; gloves #3a2024 fingerless; shoes #3a2024 boots; circlet #e8b040 #f06030
Frost Mage Evander | c man fantasy magic winter | sky #e8f8ff stern | hair swept #f0f6fa #90b8e0; robe #4a80b0 #e8f4fa #e8f4fa snow; cape #e8f0f6 #4a80b0; shoes #305a80 boots; crown #c8e8f8 #60b0e8
Young Queen Theodora | c girl fantasy royal | caramel #5a3a24 lashes line | hair ringlets #2a1c1c; dress #5a2a7a #e8c050 long silky puffed sash; cape #a83048 #f4ecdc; crown #e8c050 #a83048; necklace #e8c050; shoes #e8c050 loafers
Runaway Prince Aurelio | c boy fantasy royal | tan #4a6a3a aside smirk | hair curtains #4a3020; jacket blazer #2a6a78 #e8c868; shirt #f4ecdc open; jeans #e0d4b8 skinny; shoes #4a3024 tall; crown #e8c868 #2a9ab0; strap #7a5a3a
Tavern Bard Corin | c man fantasy music | fair #5a8a6a wink smile goatee | hair waves #8a5a30; vest #a83a5a #e8c868; shirt #f0e4cc rolled; jeans #4a4a6a skinny; shoes #6a4a30 boots; cape #4a4a8a #e8c868; hat beret #a83a5a; strap #6a4a30
Pirate Quartermaster Nell | c woman fantasy sea | tan #5a7a6a stern smirk | hair ringlets #7a3020; coat #6a2a30 #e8c050; shirt #f0e8d4 open; jeans #3a3440 skinny; shoes #33241e tall; belt #33241e; band #c8a040 knot
Desert Nomad Samir | c man fantasy travel | caramel #6a4a20 stern stubble | hair curls #1e1818; robe #d8b888 #8a4a3a; veil #e8dcc4; shoes #7a5a3c boots; necklace #58a8a8 beads
Vampire Count Lucien | c man fantasy night | ash #c83a3a stern vampire | hair slick #1e1c24; vest #7a1e30 #d8b050; shirt #f1eef2; ribbon #7a1e30; jeans #24222c slacks; cape #24222c #a02a3c; shoes #1a1820 loafers
Vampire Off Duty Mircea | c boy fantasy casual | ash #d05050 sleepy vampire | hair fringe #2a2830 #7a2a3a; hoodie #4a4452 #d05050 bolt; jeans #24222c ripped; shoes #d05050 #24222c high; wings #3a3442 bat
Little Horned Imogene | c girl fantasy casual | coral #f0d060 wink grin | hair bob #3a2030; hoodie #2c2430 #f07060 ghost; skirt #f07060 plaid #2c2430 #f0b0a0; tights #2c2430; shoes #2c2430 #f07060 boots; horns #f0dcb8; tail #c84a50 thin #7a2030
Demon Accountant Azaro | c man fantasy work | coral #ffe060 stern line | hair slick #2a1a20; jacket blazer #33303c pinstripe #4c4858; shirt #f1ede6; tie #a82a38; jeans #33303c slacks; shoes #1c1a20 loafers; horns #4a4048; glasses #2a1a20
Halo Rental Gabriel | c boy fantasy casual | fair #7ab0e0 happy smile | hair curls #f0d898; sweater #88b8d8 #f4f2ee trim cloud; jeans #a8c0d8; shoes #f0c860 #f4f2ee; halo #ffe070; wings #f8f8fc
Clouded Angel Seraphine | c woman fantasy sky | deep #e8c060 closed | hair afro #f0e8e0; dress #a8a0d8 #d8b860 long silky; halo #ffe070; wings #f4f6fc #d8b860; necklace #d8b860; shoes #d8b860 loafers
Meadow Fairy Clover | c girl fantasy nature | mint #4a8a4a bright smile pointed | hair pixie #f0b8d0 #f0e090; dress #68a858 #f0e090 puffed fade; wings #b8e8d8 #f0b8d0 fairy; shoes #4a7a40 boots; flowers #f0b8d0 #f0e060
Deep Sea Siren Nerida | c woman fantasy sea | sky #f0e0a0 tall pointed | hair waves #2a8a8a #90e0c0; tee #3a5a9a scales #58a0c8; skirt #3a5a9a scales #58a0c8 long; necklace #f4ece0 beads; circlet #e8d8a0 #f07a80; shoes #58a0c8 loafers; bands #e8d8a0
Cat Ears Sakiko | c girl casual animal | porcelain #c8903a smile blush bright | hair bobswept #f1ede6 #a8a0b0; hoodie #38343e #f0a0b0 pawprint; skirt #a8a0b0 plaid #38343e; tights #38343e; shoes #f1ede6 #f0a0b0; ears #f1ede6 #f0a0b0; tail #f1ede6 #a8a0b0
Bunny Hood Beatriz | c girl cosy animal | olive #7a4a3a round blush | hair halfup #6a4030; suit #f0e8e4 #f8d8dc cosy; ears #f0e8e4 #f0b0b8 bunny; shoes #f0b0b8; bow #f0b0b8 side
Dino Onesie Jonah | c boy cosy fun | brown #3a2418 sleepy tongue | hair twists #1e1816; suit #58a868 #f0e0a0 #f08040 cosy dino; horns #f08040; gloves #58a868; shoes #f0e0a0 #58a868; tail #58a868 #f08040
Bear Pyjamas Gwen | c girl cosy night | fair #6a4a34 closed blush | hair messybun #c87a48; suit #a87850 #f0dcb8 #5a3a28 cosy; ears #a87850 #f0dcb8; shoes #5a3a28 loafers; scarf #c84a50
Cyber Courier Anzu | c girl tech city | porcelain #40d8d0 stern | hair undercut #e8ecf4 #40d8d0; jacket rain #f08030 #28282e shut; jeans #28282e cargo; shoes #f1ede6 #28282e #f08030 high; mask #28282e; backpack #40d8d0 #28282e; gloves #28282e fingerless
Masked Streetwear Ezra | c boy streetwear city | tan #4a4a5a aside | hair curtains #1e1c22 #4a4a5a; hoodie #28282e #a83038 stripe; vest #58604a pockets; jeans #58604a cargo; shoes #a83038 #28282e high; mask #28282e fangs; cap #28282e
Tracksuit Tuesday Nadja | c woman streetwear retro | fair #4a6a5a sleepy smirk | hair highpony #e8d8a8 #a87a48; jacket track #6a3a8a #58d0a0 shut; jeans #6a3a8a joggers piped #58d0a0; shoes #f1ede6 #6a3a8a; necklace #e8c050 heavy; glasses #28262e dark #6a3a8a
Bucket Hat Bao | c boy streetwear summer | fair #3a2a20 soft tongue | hair fringe #1e1a1e; tee #f1ede6 #e87a90 strawberry; overalls #8aa05a; shoes #e87a90 #f1ede6; bucket #f1ede6 dots #e87a90; watch #e87a90
Patchwork Cardigan Ottilie | c woman cosy art | porcelain #5a7a4a round smile | hair shag #b8b0a8; cardigan #c86a5a check #e0b860 #5a8a8a long; turtleneck #f1ede6; jeans #6a4a3a; shoes #3a5a5a boots; earring #e0b860
Coral Reef Hoodie Zeke | c boy sea casual | deep #3a8a8a soft smile | hair locs #28201e #38a8a8; hoodie #f08070 tiedye #38a8a8 #f0d090; shorts #28485a; shoes #f0d090 #28485a; necklace #f1ede6
Black Tie Leontyne | c woman fancy fashion | ebony #4a2a14 lashes line | hair slick #1a1618; jacket blazer #1e1e24 #1e1e24; shirt #f4f2ee; tie #1e1e24 bow; jeans #1e1e24 slacks; shoes #1e1e24 loafers; earring #f4f2ee; ribbon #c83040
Boardwalk Magician Jules | c neutral magic retro | olive #8a4ac0 wink smirk | hair sidepart #2c2430; jacket blazer #7a2a6a #f0c850 #f0c850 star; vest #28243a #f0c850; shirt #f1ede6; tie #f0c850 bow; jeans #28243a slacks; shoes #28243a loafers; hat top #28243a #7a2a6a; gloves #f1ede6
Cat With A Day Off | c animal casual | cat #8a8c98 #f1ede6 #5a5c6a #8ac058 sleepy tabby | hoodie #e8b0a0 #f1ede6; jeans #6a8098; shoes #f1ede6; headphones #f1ede6 #6a8098 neck
Tuxedo Cat Bartholomew | c animal fancy | cat #26262e #f4f2ee #f4f2ee #e8c040 aside socks smooth | vest #8a2a3a #e8c050; tie #e8c050 bow; jeans #3a3a48 slacks; hat top #26262e #8a2a3a
Wolf In A Varsity Jacket | c animal school sport | wolf #6a7484 #e8eaee #3a4250 #e8b840 stern | jacket varsity #2a4a8a #f1ede6 #f1ede6 bolt; tee #f1ede6; jeans #3a3e4a ripped; shoes #2a4a8a #f1ede6 high
Bear On A Fishing Trip | c animal nature sea | bear #6a4630 #c89a70 #3a2620 #2a1a14 happy | shirt #c84a3a plaid #28262e rolled; vest #8a8a58 open pockets; shorts #6a6448; shoes #4a5a48 wellies; bucket #8a8a58
Panda Pastry Chef | c animal food work | panda #f4f2ee #f4f2ee #2a2830 #2a1a14 soft blush | jacket varsity #f0c0c8 #f0c0c8 shut; hat chef #f4f2ee; shoes #f0c0c8
Bunny In A Raincoat | c animal rain | bunny #d8c0a8 #f6ece0 #d8c0a8 #4a2a20 round | jacket rain #58a0c8 shut; shorts #f1ede6; shoes #e8c040 wellies; scarf #f0a0a8
Frog Of Leisure | c animal summer | frog #68a848 #e8e8a0 #4a8a38 #c88a20 sleepy | shirt #f07860 daisies #f1ede6 #f0d050 open rolled; shorts #e8d8b0; shoes #a87848 loafers; hat straw #e0c080 #f07860; necklace #f1ede6 beads
Axolotl Bubble Tea | c animal food cosy | axolotl #f0b8c8 #f8e0e4 #d85a88 #3a2430 dots blush smooth | sweater #a8805a trim #f1ede6; skirt #f1ede6; shoes #a8805a
Cow On Wheels | c animal sport farm | cow #f1ede8 #e8b0a8 #2c282e #3a241c soft patched | tee #58a070 #f0d060 flower; shorts #38507a; pads #f0d060; shoes #f1ede6 #58a070 #f0d060 high; helmet #f0d060 #38507a
Deer In Tweed | c animal autumn fancy | deer #a8703c #f0dcb8 #7a4a28 #2a1a14 lashes spotted | jacket blazer #7a6a4a check #6a5a3c; slipover #a84a34 #e0c080; shirt #f0e8d8; jeans #5a4e38 slacks; shoes #4a3020 loafers
Duck With A Backpack | c animal travel school | duck #f0d058 #f8eca8 #f0d058 #2a1a14 round | hoodie #4a88b8 #f1ede6; shorts #4a4a5a; shoes #f08a30; backpack #c84838 #f0e8d0; cap #c84838
Raccoon After Closing | c animal night food | raccoon #8a8890 #d8d4d0 #2e2a32 #c8d060 bright smooth | jacket moto #3a3036; tee #d8a040; jeans #4a5568 ripped; shoes #3a3036 boots; gloves #3a3036 fingerless
Otter At The Pier | c animal sea calm | otter #7a5438 #e0c8a0 #5a3a28 #2a1a14 happy | sweater #f1ede6 thin #2a4a7a; jeans #c87048 cuffed; beanie #c83a38; shoes #2a4a7a
Emperor Of The Ice Cream Van | c animal food winter | penguin #2a3244 #f6f4ee #f0c050 #1a1a22 soft | jacket track #f0a0b8 #f1ede6; cap #f0a0b8 #f1ede6; shoes #f0a030; apron #f1ede6 #f0a0b8 heart
Capybara Day Spa | c animal calm | capybara #a87a4c #c89a68 #8a6038 #2a1a14 closed | robe #e8eef0 #78b8b8; band #78b8b8 knot; shoes #f1ede6 loafers
Hippo In A Puffer | c animal winter city | hippo #8a88a4 #d8b0b8 #6a6884 #3a2430 sleepy smooth | jacket puffer #e85a78 shut; jeans #4a4e64 joggers; shoes #f1ede6 #e85a78 high; beanie #f0c858 #e85a78
Mouse Out On The Town | c animal fancy night | mouse #c8b8a8 #f0e0d8 #a89888 #2a1a14 lashes | coat #28405a #e8c868 belted; dress #e8c868 #f1ede6; tights #28243a; shoes #28405a loafers; hat beret #28405a; necklace #f1ede6 beads
Good Dog Biscuit | c animal casual | dog #d89a50 #f8e8cc #a86428 #3a2010 happy patched | tee #f1ede6 stripes #5a88b8; jeans #48587a; shoes #c84a3a #f1ede6; bandana #c84a3a
Owl Of The Night Class | c animal school night | owl #8a6a4a #e8d8b8 #5a4028 #e8a020 bright spotted | cardigan #3a5a50 #e0c080; shirt #f0e8d8; tie #8a3a3a; jeans #4a4440 slacks; glasses #28201e round
Dragon Between Hoards | c animal fantasy casual | dragon #a83a40 #f0c878 #6a1e2c #f0c040 aside smooth | hoodie #4a4a58 #f0c040 zip open; jeans #28282e; shoes #f0c040 #28282e high; necklace #f0c040 heavy; wings #7a2430 bat
Skeleton In Streetwear | c monster streetwear | skeleton #e8e4d4 #3a3a44 #f07040 | jacket bomber #4a5a3a #f07040; jeans #3a3a44 cargo; shoes #f1ede6 #f07040 #f07040 high; beanie #f07040
Ghost With Weekend Plans | c monster casual | ghost #eef0f8 #c0c8e0 | flannel #6a7ab0 #f1ede6 #f0b0c0 open; bucket #f0b0c0; shoes #f1ede6 #6a7ab0; headphones #6a7ab0 neck
Lime Jelly Intern | c monster work | jelly #90d060 #60a840 | shirt #f0a8b8 pinstripe #f8dce0 rolled; tie #3a6a8a; jeans #4a5060 slacks; belt #3a2820; glasses #3a3a44; bands #e8c050
Kitchen Droid Remi | c robot food | droid #c8ccd4 #6a7280 #58d8f0 | apron #f1ede6 #d84a40 heart; bandana #d84a40; hat chef #f1ede6; gloves #d84a40
Pumpkin Head Percy | c monster autumn | pumpkin #e88030 #4a5a34 #ffd850 | coat #5a4438 #d8a848 long; sweater #d8c8a0; jeans #6a5a48 patched #a84a30; shoes #38302c boots; scarf #7a3a5a #e88030
Snowman On Holiday | c winter summer fun | snowman #f4f8fc #d8e8f4 | shirt #f0c040 daisies #e85a5a #f1ede6 open; shorts #38a0b0 trim #f1ede6; glasses #28262e dark #384a5a; hat straw #e8cc90 #e85a5a; scarf #e85a5a #f1ede6
Scarecrow At Harvest | c autumn farm monster | scarecrow #d8b880 #b8904a | flannel #a86a2c #5a3420 #e0c070; overalls #5a6a80; hat straw #b88a48 #7a3a2a; bandana #a83a34; shoes #5a4434 boots
`;

export default cast(CAST, draw);
