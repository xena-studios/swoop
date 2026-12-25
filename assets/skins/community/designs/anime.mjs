// Style 5, anime. A cel: each colour is one clean fill, one violet-pushed shadow cut in a hard
// diagonal, and at most one white shine. Heavy lashes, tall eyes, hair in pointed locks with a
// band of gloss round the crown, crisp trim on every edge.

import { cast, fromLch, mod, parse, toLch } from "../uv.mjs";

const tones = new Map();
/** [fill, shadow, shine]. */
function cel(hex) {
  if (!tones.has(hex)) {
    const [L, C, H] = toLch(parse(hex));
    const to = ((285 - H + 540) % 360) - 180;
    const warm = H > 20 && H < 95 && C > 0.05;
    tones.set(hex, [
      parse(hex),
      fromLch(
        L * (L > 0.9 ? 0.84 : 0.79) - 0.01,
        Math.max(C * 1.04, 0.035),
        C < 0.03 ? 285 : warm ? H - 20 : H + Math.sign(to) * Math.min(Math.abs(to), 16),
      ),
      fromLch(Math.min(0.99, L + 0.16), C * 0.6, H),
    ]);
  }
  return tones.get(hex);
}
/** Where the shadow falls: one straight cut across each face. */
function shaded(q) {
  const limb = q.part.length === 4 && q.part !== "body" && q.part !== "head";
  if (q.face === "top") return false;
  if (q.face === "bottom") return true;
  if (limb) {
    if (q.face === "left") return true;
    if (q.face === "right") return q.y > 8 && q.fx < 2;
    const across = q.face === "front" ? q.fx : q.w - 1 - q.fx;
    return across >= q.w - 1 - (q.y > 6 ? 1 : 0) || (q.part[0] === "a" && q.y === 7 && across > 0);
  }
  if (q.part === "body") {
    if (q.face === "left") return true;
    if (q.face === "right") return q.y > 7 && q.fx < 2;
    const across = q.face === "front" ? q.fx : 7 - q.fx;
    return q.y === 0 || across * 2 + q.y > 17;
  }
  return q.face === "left"
    ? q.fx + q.y > 5
    : q.face === "back"
      ? q.y > 5 || q.fx + q.y > 9
      : q.y > 6;
}
const fill = (hex) => (q) => cel(hex)[shaded(q) ? 1 : 0];
const lit = (hex) => cel(hex)[0];
const dark = (hex) => cel(hex)[1];
const shine = (hex) => cel(hex)[2];
const INK = "#2c2440";

const TONE = {
  fair: "#ffe4d2",
  rose: "#fcd4bc",
  warm: "#f0bd96",
  tan: "#d69a6c",
  brown: "#a86c48",
  deep: "#7a4a36",
};

// Crests and prints.
const SIGN = {
  star: "..a../..a../aaaaa/.aaa./.a.a.",
  moon: ".aa/aa./a../aa./.aa",
  sun: ".a.a./aaaaa/.aaa./aaaaa/.a.a.",
  bolt: "..a/.aa/aaa/aa./a..",
  petal: ".a.a./aabaa/.bab./aabaa/..a..",
  wave: "...aa/.aa.a/a...a/aaaaa",
  cat: "a..a/aaaa/abba/aaaa",
  fish: "aa..a/abaaa/aa..a",
  flame: "..a./.aa./aaba/abba/.bb.",
  leaf: "...a/.aaa/aaba/.b..",
  wing: "a..../aa.../aaaa./.aaaa/..aa.",
  rose: ".aa./abba/abab/.aa.",
  heart: "a.a/aaa/aaa/.a.",
  arrow: "..a../.aaa./aa.aa/a...a",
  eye: ".aaa./abbba/.aaa.",
  note: "..aa/..a./..a./aaa./aa..",
  cross: ".a./aaa/.a./.a.",
  ring: ".aa./a..a/a..a/.aa.",
  one: ".aa/aaa/.aa/.aa",
  four: "a.a/a.a/aaa/..a",
  seven: "aaa/..a/.a./.a.",
  ten: "a.aaa/a.a.a/a.a.a/a.aaa",
  paw: "a.a.a/...../.aaa./.aaa.",
  snow: "a.a.a/.aaa./aabaa/.aaa./a.a.a",
  bird: "a.../aaa./.aaa/..a.",
  gear: ".a.a./aabaa/.b.b./aabaa/.a.a.",
  clover: ".aa.aa/.aaaaa/..aa../..b...",
  crown: "a.a.a/aaaaa/aaaaa",
  kite: ".a./aba/aba/.a./.b.",
  bunny: "a..a/a..a/aaaa/abba/aaaa",
};
function sign(s, p, k, { face = "front", y = 3 } = {}) {
  const n = p.one(Object.keys(SIGN));
  if (!n) return;
  const rows = SIGN[n];
  const w = Math.max(...rows.split("/").map((r) => r.length));
  const f = p.has("behind") ? "back" : face;
  s.stamp(
    "body",
    "top",
    f,
    p.has("small") && f === "front" ? 5 : Math.floor((8 - w) / 2),
    y,
    rows,
    { a: lit(p.c(k, "#ffffff")), b: lit(p.c(k + 1, INK)) },
  );
}

// Hair. Each string is how far down the head a column of the outer layer goes; "body" is what
// falls past it. Locks are two or three columns wide, each with a hard dark edge.
const STYLE = {
  spiky: { f: "63524253", r: "35354657", b: "57575757", top: "a.b.a.b./.a.b.b.a" },
  wild: {
    f: "73425246",
    r: "46575868",
    b: "78687867",
    top: "b.a..a.b/.a.bb.a.",
    down: { b: "31323132" },
  },
  short: { f: "53423335", r: "44445566", b: "66666666" },
  neat: { f: "43333224", r: "33344455", b: "55555555" },
  curtain: { f: "76421347", r: "55556677", b: "77777777" },
  split: { f: "65310136", r: "55566677", b: "77777777" },
  sweep: { f: "76543213", r: "44455667", b: "67676767" },
  slick: { f: "11111111", r: "33334455", b: "77777777", down: { b: ".1221..." } },
  shaggy: { f: "75435357", r: "66677888", b: "88888888", down: { b: "24133142", s: "2..." } },
  bob: { f: "84333348", r: "88888888", b: "88888888" },
  hime: {
    f: "84444448",
    r: "77888888",
    b: "88888888",
    down: { f: "3......3", b: "aaaaaaaa", s: "8..." },
  },
  long: {
    f: "85424358",
    r: "88888888",
    b: "88888888",
    down: { f: "64....46", b: "8a9aa9a8", s: "8866" },
  },
  river: {
    f: "86422468",
    r: "88888888",
    b: "88888888",
    down: { f: "b8....8b", b: "bbabbabb", s: "bba9" },
  },
  twin: {
    f: "75424357",
    r: "66677777",
    b: "77777777",
    down: { f: "b......b", b: "b......b", s: "bba9" },
    tie: 1,
  },
  lowtwin: { f: "74433347", r: "77788888", b: "88888888", down: { f: "97....79" }, tie: 1 },
  pony: { f: "74324247", r: "55566677", b: "77777777", down: { b: "..9aa9.." }, tie: 2 },
  sidepony: {
    f: "65432247",
    r: "66677777",
    b: "77777777",
    down: { f: "......9b", s: "b9.." },
    tie: 1,
  },
  braid: { f: "64322346", r: "66677788", b: "88888888", plait: 1 },
  buns: { f: "74433347", r: "66667777", b: "77777777", knobs: 1 },
  wolfcut: {
    f: "85344358",
    r: "87678888",
    b: "88888888",
    down: { f: "3......3", b: "35344353", s: "3..." },
  },
  curls: { f: "64533546", r: "77777777", b: "88888888", down: { b: "24242424", s: "42.." } },
  topknot: { f: "42111124", r: "33344455", b: "55555555", knob: 1 },
  fuzzy: { f: "43333334", r: "55555666", b: "66666666", top: "ab.ab.ab/b.ab.ab." },
  undercut: { f: "76532111", r: "22222222", b: "33333333" },
  crop: { f: "33323332", r: "22334455", b: "55555555" },
  drape: { f: "88854333", r: "77778888", b: "88888888", down: { b: "12233221" } },
};
const num = (ch) => (ch === undefined || ch === "." ? 0 : Number.parseInt(ch, 16));
function hair(s, p) {
  const h = STYLE[p.one(Object.keys(STYLE))];
  if (!h) throw new Error(`${s.id}: no hairstyle`);
  const [a, b] = [p.c(0), p.c(1, p.c(0))];
  const tipped = p.has("tips");
  const inner = p.has("inner");
  const half = p.has("half");
  const streak = p.has("streak");
  const base = (q, y, end) => {
    const right =
      q.face === "front"
        ? q.fx > 3
        : q.face === "back"
          ? q.fx < 4
          : q.face === "top"
            ? q.fx > 3
            : q.face === "left";
    if (half) return right ? b : a;
    if (tipped && y >= end - 2) return b;
    if (inner && q.layer === "base") return b;
    if (streak && q.face === "front" && (q.fx === 1 || q.fx === 2)) return b;
    return a;
  };
  const lock = (q, y, end) => {
    const c = cel(base(q, y, end));
    const edge = mod(q.x + 40 + (q.face === "back" ? 1 : 0), 3) === 2;
    const gloss =
      q.part === "head" &&
      (y === 1 || y === 2) &&
      !half &&
      mod(q.x + 40, 4) !== (y === 1 ? 1 : 3) &&
      mod(q.x + y * 3, 5) > 1;
    if (gloss && q.layer === "outer") return c[2];
    if (y === end - 1 || (edge && y > 2) || (q.face === "left" && y > 4)) return c[1];
    return c[0];
  };
  const reach = (q) =>
    num(
      q.face === "front"
        ? h.f[q.fx]
        : q.face === "back"
          ? h.b[q.fx]
          : h.r[q.face === "right" ? 7 - q.fx : q.fx],
    );
  s.wrap(
    "head",
    "base",
    0,
    7,
    (q) => {
      if (q.face === "top") return cel(base(q, 0, 9))[mod(q.fx * 2 + q.y, 5) === 0 ? 1 : 0];
      if (q.face === "front") return q.y < Math.min(3, reach(q)) ? cel(base(q, q.y, 9))[1] : null;
      return q.y < reach(q) ? cel(base(q, q.y, 9))[1] : null;
    },
    { top: true },
  );
  s.wrap(
    "head",
    "outer",
    0,
    7,
    (q) => {
      if (q.face === "top")
        return (q.y === 5 || q.y === 4) && mod(q.fx, 4)
          ? shine(base(q, 0, 9))
          : cel(base(q, 0, 9))[mod(q.fx + q.y, 4) === 3 ? 1 : 0];
      // Only the outermost columns of a fringe come down past the eyes.
      const n =
        q.face === "front" && q.fx > 0 && q.fx < 7
          ? Math.min(reach(q), q.fx < 3 && h.f[0] === "8" && h.f[1] === "8" ? 8 : 3)
          : reach(q);
      return q.y < n ? lock(q, q.y, n) : null;
    },
    { top: true },
  );
  if (h.top) s.stamp("head", "outer", "top", 0, 2, h.top, { a: shine(a), b: dark(a) });
  if (p.has("ahoge"))
    s.stamp("head", "outer", "top", 3, 2, "a../.a./.ab/..a", { a: shine(a), b: dark(a) });
  const fallen = (face, x, n) => {
    for (let y = 0; y < n; y++)
      s.put(
        "body",
        "outer",
        face,
        x,
        y,
        (q) => cel(base(q, y, n))[y === n - 1 || mod(q.x + 40, 3) === 2 ? 1 : 0],
      );
  };
  const d = h.down ?? {};
  [...(d.f ?? "")].map((ch, x) => fallen("front", x, num(ch)));
  [...(d.b ?? "")].map((ch, x) => fallen("back", x, num(ch)));
  [...(d.s ?? "")].map((ch, x) => [fallen("left", x, num(ch)), fallen("right", 3 - x, num(ch))]);
  const t = p.c(tipped || inner || half || streak ? 2 : 1, "#e8485a");
  if (h.tie === 1) {
    s.stamp(
      "body",
      "outer",
      "front",
      0,
      0,
      d.f[0] === "." ? "......tt" : d.f[1] === "." ? "t......t" : "tt....tt",
      { t: lit(t) },
    );
    if (d.b?.[0] !== undefined) s.stamp("body", "outer", "back", 0, 0, "t......t", { t: lit(t) });
  }
  if (h.tie === 2) {
    s.stamp("head", "outer", "back", 2, 6, "tttt/.tt.", { t: lit(t) });
  }
  if (h.plait)
    s.stamp("body", "outer", "back", 2, 0, "aabb/baab/bbaa/abba/aabb/baab/.tt./.ab.", {
      a: lit(a),
      b: dark(a),
      t: lit(t),
    });
  if (h.knobs) {
    for (const x of [0, 5])
      s.stamp("head", "outer", "top", x, 2, "aab/abb/bbd", { a: shine(a), b: lit(a), d: dark(a) });
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, f === "left" ? 3 : 2, 0, "aad/ttt", {
        a: lit(a),
        d: dark(a),
        t: lit(t),
      });
  }
  if (h.knob)
    s.stamp("head", "outer", "top", 2, 1, ".aa./abbd/abbd/.tt.", {
      a: shine(a),
      b: lit(a),
      d: dark(a),
      t: lit(t),
    });
}

function face(s, who, tone, hairColour) {
  const a = who.c(0, "#5a7ad8");
  const b = who.has("odd") ? who.c(1) : a;
  const I = (hex) => {
    const [L, C, H] = toLch(parse(hex));
    return [fromLch(Math.min(0.42, L * 0.62), C, H), fromLch(Math.max(0.6, L), C * 1.05, H)];
  };
  const [[D, L], [E, F]] = [I(a), I(b)];
  const [sl, sc, sh] = toLch(parse(tone));
  const pal = {
    K: parse(INK),
    D,
    I: L,
    E,
    J: F,
    w: [255, 255, 255],
    v: parse("#d8d4ee"),
    h: fromLch(sl * 0.88, sc + 0.06, sh - 22),
    m: fromLch(sl * 0.6, sc + 0.05, sh - 25),
    B: hairColour ? dark(hairColour) : dark("#5a4038"),
    r: parse("#f27a80"),
    t: parse("#9ad8f8"),
    s: lit(tone),
    P: lit(who.c(who.colors.length - 1, "#e8485a")),
    W: parse("#ffffff"),
  };
  const e = who.one(
    [
      "bright",
      "sharp",
      "gentle",
      "shut",
      "wink",
      "stern",
      "wide",
      "bored",
      "smirk",
      "glow",
      "small",
    ],
    "bright",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      bright: "KKK..KKK/.wD..Ew./.wI..Jw.",
      sharp: "KK....KK/.KK..KK./.wI..Jw.",
      gentle: "......../KKK..KKK/.DI..JE.",
      shut: "......../......../KKK..KKK",
      wink: "KKK...../.wD..KKK/.wI.....",
      stern: ".BB..BB./.KK..KK./.wD..Ew.",
      wide: "KKK..KKK/.DD..EE./.Iw..wJ.",
      bored: "......../KKKKKKKK/.vD..Ev.".replace("KKKKKKKK", "KKK..KKK"),
      smirk: ".BB...../KKK..KKK/.wD..Ew.",
      glow: "KKK..KKK/.II..JJ./.II..JJ.",
      small: ".BB..BB./.K....K./.D....E.",
    }[e],
    pal,
  );
  if (e === "glow")
    for (const x of [1, 5]) s.stamp("head", "outer", "front", x, 4, x === 1 ? "I" : ".J", pal);
  const m = who.one(["smile", "grin", "shout", "pout", "flat", "fang", "cat", "frown"], "flat");
  s.stamp(
    "head",
    "base",
    "front",
    2,
    6,
    {
      smile: ".mm.",
      grin: "mwwm",
      shout: ".mm./.rr.",
      pout: ".m..",
      flat: "..m.",
      fang: ".mw.",
      cat: "m.m.",
      frown: ".hm.",
    }[m],
    pal,
  );
  if (who.has("blush")) s.stamp("head", "base", "front", 0, 6, "hh....hh", pal);
  if (who.has("plaster"))
    s.stamp("head", "base", "front", 5, 6, "WPW", { ...pal, P: parse("#f0b890") });
  if (who.has("nosetape")) s.stamp("head", "base", "front", 3, 5, "WW", pal);
  if (who.has("mole")) s.stamp("head", "base", "front", 1, 6, "K", pal);
  if (who.has("paint")) s.stamp("head", "base", "front", 0, 6, "PP....PP", pal);
  if (who.has("whiskers")) s.stamp("head", "base", "front", 0, 6, "m......m", pal);
  if (who.has("scar")) s.stamp("head", "base", "front", 5, 5, ".h/h.".replace("h.", "h."), pal);
  if (who.has("tear")) s.stamp("head", "base", "front", 6, 6, "t", pal);
  if (who.has("gem")) s.stamp("head", "outer", "front", 3, 2, "PP", pal);
  if (who.has("beard")) s.stamp("head", "base", "front", 2, 7, "BBBB", pal);
}

const all = (s, part, layer, y0, y1, c, o) =>
  s.wrap(part, layer, y0, y1, typeof c === "string" ? fill(c) : c, o);
const line = (s, part, layer, y, c) => all(s, part, layer, y, y, c);
/** Fabric with a crisp woven pattern, cel shaded. */
function weave(p, k = 0) {
  const [a, b, c] = [p.c(k), p.c(k + 1, "#ffffff"), p.c(k + 2, p.c(k + 1, "#ffffff"))];
  const u = (q) => q.x + 48;
  const w = p.one([
    "plaid",
    "hoops",
    "stripes",
    "yagasuri",
    "waves",
    "petals",
    "dots",
    "halves",
    "fadehem",
    "check",
    "scales",
  ]);
  const pick = {
    plaid: (q) => (mod(u(q), 4) === 1 || mod(q.y, 4) === 2 ? b : a),
    hoops: (q) => (mod(q.y, 4) < 2 ? a : b),
    stripes: (q) => (mod(u(q), 2) ? a : b),
    yagasuri: (q) =>
      mod(q.y + (mod(u(q), 4) < 2 ? mod(u(q), 2) : 1 - mod(u(q), 2)), 4) < 2 ? a : b,
    waves: (q) =>
      mod(q.y, 4) === 0 && mod(u(q), 4) < 2 ? b : mod(q.y, 4) === 1 && mod(u(q), 4) === 2 ? b : a,
    petals: (q) => {
      const v = mod(u(q) * 3 + q.y * 7, 19);
      return v === 0 || v === 3 ? b : v === 9 ? c : a;
    },
    dots: (q) =>
      mod(u(q), 4) === 1 && mod(q.y, 4) === 1 ? b : mod(u(q), 4) === 3 && mod(q.y, 4) === 3 ? b : a,
    halves: (q) =>
      (
        q.part === "body"
          ? q.face === "front"
            ? q.fx < 4
            : q.face === "back"
              ? q.fx > 3
              : q.face === "right"
          : q.part.endsWith("R")
      )
        ? a
        : b,
    fadehem: (q) =>
      q.y > q.h - 4 ? (q.y > q.h - 2 ? c : b) : q.y === q.h - 4 && mod(u(q), 2) ? b : a,
    check: (q) => (mod((u(q) >> 1) + (q.y >> 1), 2) ? a : b),
    scales: (q) => (mod(q.y, 2) && mod(u(q) + (q.y >> 1), 2) ? b : a),
  }[w];
  return (q) => cel(pick ? pick(q) : a)[shaded(q) ? 1 : 0];
}
const chest = (s, rows, pal, layer = "outer", y = 0) =>
  s.stamp("body", layer, "front", 0, y, rows, pal);

const C = {
  hair() {},
  sailor(s, p) {
    const [w, n, r] = [p.c(0, "#ffffff"), p.c(1, "#2f3f78"), p.c(2, "#e04858")];
    all(s, "body", "base", 0, 11, w, { top: true, bottom: true });
    const l = p.has("long") ? 11 : 4;
    all(s, "arms", "base", 0, l - 1, w, { top: true });
    all(s, "arms", "outer", l === 11 ? 9 : 0, l === 11 ? 10 : 4, l === 11 ? n : w, {
      top: l !== 11,
    });
    if (l !== 11) line(s, "arms", "outer", 4, n);
    chest(s, "nnn..nnn/wnn..nnw/.wn..nw./..wrrw../.rrRRrr./.r.rR.r.", {
      n: lit(n),
      w: parse("#ffffff"),
      r: lit(r),
      R: dark(r),
    });
    s.stamp("body", "outer", "back", 0, 0, "nnnnnnnn/nnnnnnnn/nwwwwwwn/nnnnnnnn", {
      n: lit(n),
      w: parse("#ffffff"),
    });
    all(s, "body", "outer", 0, 0, n, { faces: ["left", "right"] });
  },
  gakuran(s, p) {
    const c = p.c(0, "#2c3050");
    all(s, "body", "base", 0, 11, c, { top: true, bottom: true });
    all(s, "arms", "base", 0, 10, c, { top: true });
    line(s, "arms", "outer", 10, p.c(2, c));
    all(s, "body", "outer", 0, 0, c, { top: true });
    if (p.has("open"))
      s.stamp("body", "base", "front", 2, 0, `.${"w".repeat(2)}./${"wwww/".repeat(10)}wwww`, {
        w: fill(p.c(2, "#ffffff")),
      });
    else
      chest(
        s,
        "../.a/../.a/../.a/../.a/../.a"
          .replaceAll(".a", "...ga".replace("ga", "ga"))
          .replaceAll("../", "../"),
        { g: dark(c), a: lit(p.c(1, "#f0c040")) },
        "base",
        1,
      );
    if (p.has("coat")) all(s, "legs", "outer", 0, 5, c);
    sign(s, p, 2);
  },
  blazer(s, p) {
    const [c, w, t] = [p.c(0), p.c(1, "#ffffff"), p.c(2, "#d84858")];
    all(s, "body", "base", 0, 11, w, { top: true, bottom: true });
    all(s, "body", "outer", 0, 11, (q) =>
      q.face === "front" && Math.abs(q.fx - 3.5) < 2 - q.y * 0.18 && q.y < 7 ? null : fill(c)(q),
    );
    all(s, "arms", "base", 0, 10, c, { top: true });
    all(s, "arms", "outer", 0, 9, c, { top: true });
    if (p.has("trim")) {
      const e = p.c(3, "#f0d070");
      chest(s, ".e....e./.ee..ee./..e..e./..e..e./..e..e./...ee.../...ee...", { e: lit(e) });
      line(s, "arms", "outer", 9, e);
      line(s, "body", "outer", 11, e);
    } else chest(s, ".dd..dd./.dd..dd./..d..d.", { d: dark(c) });
    if (p.has("bow"))
      chest(s, ".ttTtt./.t.T.t.".replace(".ttTtt.", "..tTTt..").replace(".t.T.t.", "..t..t.."), {
        t: lit(t),
        T: dark(t),
      });
    else
      chest(s, "...tT.../...tT.../...tT.../...tT.../...tT...", { t: lit(t), T: dark(t) }, "base");
    s.stamp("body", "outer", "front", 6, 3, "b", { b: lit("#f0c848") });
    sign(s, p, 3, { face: "back" });
  },
  track(s, p) {
    const [c, w] = [p.c(0), p.c(1, "#ffffff")];
    all(s, "body", "base", 0, 11, c, { top: true, bottom: true });
    all(s, "arms", "base", 0, 10, c, { top: true });
    s.stamp("arms", "base", "right", 1, 0, Array(11).fill("ww").join("/"), { w: lit(w) });
    all(s, "body", "outer", 0, 0, c, { top: true });
    s.stamp("body", "outer", "front", 3, 0, "--", {});
    chest(s, `${"...w..../".repeat(11)}...w....`, { w: lit(w) }, "base");
    line(s, "body", "outer", 11, w);
    all(s, "arms", "outer", 9, 10, p.c(2, w));
    if (p.has("yoke"))
      all(s, "body", "base", 1, 3, (q) =>
        q.face === "front" && q.fx === 3 ? null : fill(p.c(2, w))(q),
      );
    sign(s, p, p.has("yoke") ? 3 : 2);
  },
  hoodie(s, p) {
    const m = weave(p);
    all(s, "body", "base", 0, 11, m, { top: true, bottom: true });
    all(s, "arms", "base", 0, 10, m, { top: true });
    all(s, "arms", "outer", 8, 10, p.c(0));
    all(s, "body", "outer", 9, 11, p.c(0));
    const k = p.has("lined") ? p.c(1) : p.c(0);
    s.stamp("body", "outer", "front", 0, 0, "aab..baa/.ab..ba./..w..w../..w..w..", {
      a: lit(p.c(0)),
      b: dark(k),
      w: lit(p.c(1, "#ffffff")),
    });
    s.stamp("body", "outer", "back", 0, 0, "aaaaaaaa/abbbbbba/abbbbbba/.aaaaaa.", {
      a: lit(p.c(0)),
      b: dark(k),
    });
    chest(s, ".dddddd./.d....d.", { d: dark(p.c(0)) }, "outer", 8);
    sign(s, p, p.has("lined") ? 2 : 1, { y: 4 });
  },
  tee(s, p) {
    const m = weave(p);
    all(s, "body", "base", 0, 11, m, { top: true, bottom: true });
    const n = p.has("tank") ? 0 : p.has("long") ? 11 : 4;
    if (n) all(s, "arms", "base", 0, n - 1, p.has("raglan") ? p.c(1) : m, { top: true });
    if (n === 4) all(s, "arms", "outer", 0, 4, p.has("raglan") ? p.c(1) : m, { top: true });
    if (p.has("high")) all(s, "body", "outer", 0, 0, p.c(0), { top: true });
    else s.stamp("body", "base", "front", 2, 0, ".ss.", { s: s.skin });
    sign(s, p, p.has("raglan") ? 2 : 1);
  },
  shirt(s, p) {
    const c = p.c(0, "#ffffff");
    all(s, "body", "base", 0, 11, c, { top: true, bottom: true });
    const n = p.has("rolled") ? 6 : p.has("short") ? 4 : 11;
    all(s, "arms", "base", 0, n - 1, c, { top: true });
    if (n < 11) all(s, "arms", "outer", n - 1, n, c);
    if (p.has("puff")) all(s, "arms", "outer", 0, 3, c, { top: true });
    chest(s, ".cc..cc./..c..c..", { c: lit(c) });
    chest(
      s,
      "...ss.../...d..../......../...d..../......../...d..../......../...d....",
      { d: dark(c), s: s.skin },
      "base",
    );
  },
  vest(s, p) {
    const m = weave(p);
    all(s, "body", "outer", 0, 10, (q) =>
      q.face === "front" && Math.abs(q.fx - 3.5) < 3 - q.y ? null : m(q),
    );
    line(s, "body", "outer", 10, p.c(p.colors.length - 1));
    sign(s, p, 1, { y: 4 });
  },
  tie(s, p) {
    chest(s, "...tT.../...tT.../...tT.../...tT.../...tT.../....T...", {
      t: lit(p.c(0)),
      T: p.colors[1] ? lit(p.c(1)) : dark(p.c(0)),
    });
  },
  ribbon(s, p) {
    chest(s, ".ttTTtt./.t.tT.t./...t.T..", { t: lit(p.c(0)), T: dark(p.c(0)) });
  },
  cardigan(s, p) {
    const c = p.c(0);
    all(s, "body", "outer", 0, 11, (q) =>
      q.face === "front" && q.fx > 1 && q.fx < 6 && (q.y < 6 || (q.fx > 2 && q.fx < 5))
        ? null
        : weave(p)(q),
    );
    all(s, "arms", "base", 0, 10, c, { top: true });
    all(s, "arms", "outer", 0, 10, weave(p), { top: true });
    line(s, "body", "outer", 11, p.c(p.colors.length - 1));
    line(s, "arms", "outer", 10, p.c(p.colors.length - 1));
  },
  jacket(s, p) {
    const c = p.c(0);
    const t = p.c(1, c);
    const y = p.has("crop") ? 7 : 10;
    all(
      s,
      "body",
      "outer",
      0,
      y,
      (q) => (q.face === "front" && q.fx > 1 && q.fx < 6 ? null : fill(c)(q)),
      { top: false },
    );
    all(s, "arms", "base", 0, 10, p.has("sleeves") ? t : c, { top: true });
    all(
      s,
      "arms",
      "outer",
      p.has("rolled") ? 0 : 0,
      p.has("rolled") ? 5 : 10,
      p.has("sleeves") ? t : c,
      { top: true },
    );
    line(s, "body", "outer", y, t);
    line(s, "arms", "outer", p.has("rolled") ? 5 : 10, p.has("sleeves") ? c : t);
    chest(s, ".cc..cc./.tc..ct./.t....t./.t....t./.t....t./.t....t./.t....t.", {
      c: lit(c),
      t: lit(t),
    });
    if (p.has("fur")) {
      all(
        s,
        "body",
        "outer",
        0,
        1,
        (q) =>
          q.face === "front" && q.fx > 1 && q.fx < 6
            ? null
            : cel(p.c(2, "#ffffff"))[mod(q.x + q.y, 2)],
        { top: true },
      );
    }
    sign(s, p, p.has("fur") ? 3 : 2, { face: "back" });
  },
  coat(s, p) {
    const [c, t] = [p.c(0), p.c(1, p.c(0))];
    const n = p.has("short") ? 3 : p.has("ankle") ? 10 : 7;
    all(
      s,
      "body",
      "outer",
      0,
      11,
      (q) => (p.has("open") && q.face === "front" && q.fx > 1 && q.fx < 6 ? null : fill(c)(q)),
      { top: true },
    );
    all(s, "arms", "base", 0, 10, c, { top: true });
    all(s, "arms", "outer", 0, 10, c, { top: true });
    all(s, "legs", "outer", 0, n, (q) =>
      q.face === "front" &&
      (q.part === "legR" || q.part === "legL") &&
      q.fx > (p.has("open") ? 1 : 2)
        ? null
        : fill(c)(q),
    );
    line(s, "arms", "outer", 10, t);
    line(s, "arms", "outer", 8, t);
    all(s, "legs", "outer", n, n, (q) =>
      q.face === "front" && q.fx > (p.has("open") ? 1 : 2) ? null : fill(t)(q),
    );
    if (p.has("open")) chest(s, Array(12).fill(".t....t.").join("/"), { t: lit(t) });
    else
      chest(
        s,
        "tt.tt.tt/.ttDDtt./...D..../..bDb.../...D..../..bDb.../...D..../..bDb.../...D..../...D..../...D..../...D....",
        { t: lit(t), D: dark(c), b: lit(p.c(2, "#f0c848")) },
      );
    if (p.has("belt")) {
      line(s, "body", "outer", 8, p.c(2, "#3a3048"));
      s.stamp("body", "outer", "front", 3, 8, "gg", { g: lit("#f0c848") });
    }
    sign(s, p, 2, { face: "back" });
  },
  haori(s, p) {
    const m = weave(p, 0);
    all(
      s,
      "body",
      "outer",
      0,
      11,
      (q) => (q.face === "front" && q.fx > 2 && q.fx < 5 ? null : m(q)),
      { top: true },
    );
    all(s, "arms", "outer", 0, 9, m, { top: true });
    all(s, "legs", "outer", 0, 5, (q) => (q.face === "front" && q.fx > 1 ? null : m(q)));
    chest(s, Array(12).fill("..t..t..").join("/"), { t: lit(p.c(p.colors.length - 1)) });
    sign(s, p, 1, { face: "back" });
  },
  kimono(s, p) {
    const m = weave(p);
    const o = p.c(p.colors.length - 1);
    all(s, "body", "base", 0, 11, m, { top: true, bottom: true });
    all(s, "arms", "base", 0, 10, m, { top: true });
    all(s, "arms", "outer", 3, 10, m);
    const n = p.has("short") ? 4 : 10;
    all(s, "legs", "base", 0, n, m, { top: true });
    all(s, "legs", "outer", 0, n, (q) =>
      q.part === "legR" && q.face === "front" && q.fx === 3 ? cel(p.c(0))[1] : m(q),
    );
    chest(s, ".wssssw./..wssw../...ww.../....w...", { w: parse("#ffffff"), s: s.skin }, "base");
    all(s, "body", "outer", 6, 8, o);
    line(s, "body", "outer", 7, p.c(p.colors.length - 2));
    s.stamp("body", "outer", "back", 1, 5, "oo..oo/oOooOo/oo..oo", { o: lit(o), O: dark(o) });
  },
  hakama(s, p) {
    const c = p.c(0);
    all(s, "body", "outer", 8, 11, c);
    line(s, "body", "outer", 8, p.c(1, "#ffffff"));
    chest(s, "..w..w../..w..w..", { w: lit(p.c(1, "#ffffff")) }, "outer", 9);
    const m = (q) => cel(c)[mod(q.x + 40, 3) === 2 || shaded(q) ? 1 : 0];
    all(s, "legs", "base", 0, 10, m, { top: true });
    all(s, "legs", "outer", 0, 10, m);
  },
  gi(s, p) {
    const [c, t] = [p.c(0, "#ffffff"), p.c(1, p.c(0, "#ffffff"))];
    all(s, "body", "base", 0, 11, c, { top: true, bottom: true });
    all(s, "arms", "base", 0, p.has("sleeveless") ? 1 : p.has("long") ? 9 : 6, c, { top: true });
    if (!p.has("sleeveless")) all(s, "arms", "outer", 3, p.has("long") ? 9 : 6, c);
    chest(
      s,
      ".tssssT./.ttssTt./..tTTt../...tT.../....tt..",
      { t: lit(t), T: dark(t), s: s.skin },
      "base",
    );
    sign(s, p, 2, { face: "back" });
  },
  idol(s, p) {
    const [a, b, c] = [p.c(0), p.c(1, "#ffffff"), p.c(2, "#f0c848")];
    all(s, "body", "base", 0, 11, a, { top: true, bottom: true });
    all(s, "arms", "base", 0, 2, a, { top: true });
    all(s, "arms", "outer", 0, 2, b, { top: true });
    line(s, "arms", "outer", 3, a);
    all(s, "arms", "outer", 8, 10, b);
    line(s, "arms", "outer", 8, c);
    chest(s, "bbb..bbb/.bbccbb./..bccb../..b..b../........", { b: lit(b), c: lit(c) });
    chest(
      s,
      "../cc/../cc/../cc".replaceAll("cc", "...c.c..".replace(".c.", "cc.")),
      { c: lit(c) },
      "base",
      3,
    );
    all(s, "body", "outer", 9, 11, a);
    const n = p.has("long") ? 8 : 5;
    all(
      s,
      "legs",
      "outer",
      0,
      n,
      (q) =>
        cel(mod(Math.floor((q.x + 40) / 2), 2) ? a : p.has("panels") ? b : a)[
          mod(q.x, 2) || shaded(q) ? 1 : 0
        ],
      { top: true },
    );
    all(s, "legs", "outer", n - 1, n - 1, b);
    all(s, "legs", "outer", n, n, (q) => (mod(q.x, 2) ? lit(c) : null));
    all(s, "legs", "base", 0, n - 1, a, { top: true });
    s.stamp("body", "outer", "back", 0, 7, "cc.cc.cc/.cccccc./cc.cc.cc/.c.cc.c.", { c: lit(b) });
    sign(s, p, 3);
  },
  dress(s, p) {
    const m = weave(p);
    const t = p.c(p.colors.length - 1);
    all(s, "body", "base", 0, 11, m, { top: true, bottom: true });
    const n = p.has("long") ? 9 : 6;
    all(s, "arms", "base", 0, p.has("sleeves") ? 10 : 3, m, { top: true });
    all(s, "arms", "outer", 0, 3, p.c(0), { top: true });
    line(s, "arms", "outer", p.has("sleeves") ? 10 : 3, t);
    all(s, "body", "outer", 8, 11, p.c(0));
    all(s, "legs", "base", 0, n - 1, m, { top: true });
    all(
      s,
      "legs",
      "outer",
      0,
      n,
      (q) => (q.y === n ? lit(t) : mod(q.x + 40, 4) === 3 ? dark(p.c(0)) : m(q)),
      { top: true },
    );
    chest(s, ".tt..tt./..tttt..", { t: lit(t) });
    line(s, "body", "outer", 7, t);
    s.stamp("body", "outer", "back", 1, 6, "tt..tt/tTttTt/tt..tt", { t: lit(t), T: dark(t) });
    sign(s, p, 1);
  },
  changpao(s, p) {
    const m = weave(p);
    const t = p.c(p.colors.length - 1);
    all(s, "body", "base", 0, 11, m, { top: true, bottom: true });
    all(s, "arms", "base", 0, p.has("short") ? 3 : 10, m, { top: true });
    line(s, "arms", "outer", p.has("short") ? 3 : 10, t);
    all(s, "body", "outer", 0, 0, p.c(0), { top: true });
    chest(
      s,
      "...tt.../....tt../.....tt./......t./......t./......t./......t./......t.",
      { t: lit(t) },
      "base",
    );
    const n = p.has("knee") ? 5 : 9;
    all(
      s,
      "legs",
      "outer",
      0,
      n,
      (q) => (q.face === "right" && q.fx === 2 ? null : q.y === n ? lit(t) : m(q)),
      { top: true },
    );
    all(s, "body", "outer", 9, 11, m);
    sign(s, p, 1, { y: 4 });
  },
  maid(s, p) {
    const c = p.c(0, "#2c3050");
    C.dress(s, {
      ...p,
      c: (i) => (i ? "#ffffff" : c),
      one: () => null,
      has: (...w) => w.includes("sleeves"),
      colors: [c, "#fff"],
    });
    chest(
      s,
      ".wwwwww./..wwww../..wwww../..wwww../..wwww../..wwww../.wwwwww./.wwwwww./.wwwwww./.wwwwww./.wwwwww./.wwwwww.",
      { w: fill("#ffffff") },
    );
    all(s, "legs", "outer", 0, 4, "#ffffff", { faces: ["front"] });
    chest(s, "..rrRR../..r..R..", { r: lit(p.c(1, "#e04858")), R: dark(p.c(1, "#e04858")) });
    all(s, "head", "outer", 0, 0, (q) => (mod(q.x, 2) ? parse("#ffffff") : null));
    all(s, "head", "outer", 1, 1, "#ffffff", { faces: ["front"] });
  },
  suit(s, p) {
    const [a, b, g] = [p.c(0), p.c(1, "#ffffff"), p.c(2, "#50e0f0")];
    for (const q of ["body", "arms", "legs"])
      all(s, q, "base", 0, 11, a, { top: true, bottom: true });
    all(s, "body", "outer", 0, 0, b, { top: true });
    chest(
      s,
      "bbb..bbb/.bbggbb./..bggb../...bb.../........./b......b/bb....bb",
      { b: lit(b), g: lit(g) },
      "base",
    );
    s.stamp(
      "body",
      "base",
      "back",
      0,
      0,
      "bbbbbbbb/.bbggbb./..bggb../..bggb../..bbbb../...bb.../...gg.../...bb...",
      { b: lit(b), g: lit(g) },
    );
    s.stamp("arms", "base", "right", 1, 0, Array(8).fill("bb").join("/"), { b: lit(b) });
    s.stamp("legs", "base", "right", 1, 0, Array(8).fill("bb").join("/"), { b: lit(b) });
    all(s, "arms", "outer", 7, 11, b, { bottom: true });
    all(s, "legs", "outer", 7, 11, b, { bottom: true });
    line(s, "arms", "outer", 7, g);
    line(s, "legs", "outer", 7, g);
    s.stamp("legs", "outer", "front", 1, 4, "bb/bb", { b: lit(b) });
    sign(s, p, 3);
  },
  armour(s, p) {
    const [a, t] = [p.c(0), p.c(1, "#f0c848")];
    all(s, "body", "outer", 0, 6, a, { top: false });
    chest(
      s,
      "ttaaaatw/taawaaat/taaggaat/taaggaat/ttaaaatt/.ttaatt./...tt...".replace("tw/", "tt/"),
      { t: lit(t), a: fill(a), w: shine(a), g: lit(p.c(2, "#e04858")) },
    );
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      "tttttttt/taaaaaat/taaaaaat/tataatat/taattaat/taaaaaat/tttttttt",
      { t: lit(t), a: fill(a) },
    );
    all(s, "arms", "outer", 0, 2, a, { top: true });
    line(s, "arms", "outer", 3, t);
    all(s, "arms", "outer", 7, 10, a);
    line(s, "arms", "outer", 7, t);
    if (!p.has("light")) {
      all(s, "legs", "outer", 5, 11, a, { bottom: true });
      line(s, "legs", "outer", 5, t);
      s.stamp("legs", "outer", "front", 1, 6, "ww", { w: shine(a) });
    }
    if (p.has("skirt"))
      all(s, "legs", "outer", 0, 2, (q) =>
        mod(q.x + 40, 4) === 3 ? null : q.y === 2 ? lit(t) : fill(a)(q),
      );
  },
  trousers(s, p) {
    const m = weave(p);
    const n = p.has("shorts") ? 4 : p.has("knee") ? 6 : 11;
    all(s, "body", "base", 10, 11, m, { bottom: true });
    all(s, "legs", "base", 0, n, m, { top: true, bottom: n === 11 });
    if (p.has("shorts", "knee")) all(s, "legs", "outer", 0, n, m);
    if (p.has("baggy")) all(s, "legs", "outer", 2, 9, m);
    if (p.has("side"))
      s.stamp(
        "legs",
        "base",
        "right",
        1,
        0,
        Array(n + 1)
          .fill("ww")
          .join("/"),
        { w: lit(p.c(1, "#ffffff")) },
      );
    if (p.has("cuff")) line(s, "legs", "outer", n - 1, p.c(1));
  },
  skirt(s, p) {
    const m = weave(p);
    const n = p.has("long") ? 9 : p.has("mid") ? 6 : 4;
    all(s, "body", "outer", 9, 11, p.c(0));
    all(s, "legs", "base", 0, n - 1, p.c(0), { top: true });
    all(
      s,
      "legs",
      "outer",
      0,
      n,
      (q) => {
        const v = m(q);
        return mod(q.x + 40, 3) === 2 && v[0] === lit(p.c(0))[0] ? dark(p.c(0)) : v;
      },
      { top: true },
    );
    if (p.has("trim")) line(s, "legs", "outer", n - 1, p.c(p.colors.length - 1));
  },
  socks(s, p) {
    const y = p.has("thigh") ? 3 : p.has("ankle") ? 9 : 5;
    all(s, "legs", "base", y, 11, weave(p), { bottom: true });
    if (p.has("cuff")) line(s, "legs", "outer", y, p.c(1, "#ffffff"));
    if (p.has("loose")) all(s, "legs", "outer", 7, 10, (q) => cel(p.c(0))[mod(q.y, 2)]);
  },
  tights(s, p) {
    all(s, "legs", "base", 0, 11, p.c(0), { top: true, bottom: true });
  },
  shoes(s, p) {
    const y = p.has("tall") ? 5 : p.has("boots") ? 8 : 10;
    all(s, "legs", y < 10 || p.has("big") ? "outer" : "base", y, 11, p.c(0), { bottom: true });
    all(s, "legs", "base", 10, 11, p.c(0), { bottom: true });
    if (p.colors[1])
      line(s, "legs", y < 10 || p.has("big") ? "outer" : "base", p.has("cuff") ? y : 11, p.c(1));
    if (p.has("lace"))
      s.stamp(
        "legs",
        y < 10 || p.has("big") ? "outer" : "base",
        "front",
        1,
        y,
        "ww/../ww".slice(0, y < 10 ? 8 : 2),
        { w: lit(p.c(p.colors.length - 1)) },
      );
  },
  geta(s, p) {
    all(s, "legs", "base", 10, 11, "#ffffff", { bottom: true });
    line(s, "legs", "outer", 11, p.c(0, "#8a5030"));
    s.stamp("legs", "base", "front", 1, 10, "rr", { r: lit(p.c(1, "#e04858")) });
  },
  cape(s, p) {
    const c = p.c(0);
    const m = (q) => cel(q.y > 9 && p.colors[1] ? p.c(1) : c)[mod(q.fx, 3) === 2 ? 1 : 0];
    all(s, "body", "outer", 0, 11, m, { faces: ["back"], top: true });
    all(
      s,
      "legs",
      "outer",
      0,
      p.has("short") ? 1 : 8,
      (q) =>
        cel(q.y === (p.has("short") ? 1 : 8) && p.colors[1] ? p.c(1) : c)[
          mod(q.fx, 3) === 2 ? 1 : 0
        ],
      { faces: ["back"] },
    );
    chest(s, "cccccccc/.cg..gc.", { c: lit(c), g: lit(p.c(1, "#f0c848")) });
    all(s, "arms", "outer", 0, p.has("wide") ? 5 : 1, c, { top: true });
    p.words.push("behind");
    sign(s, p, 2);
  },
  scarf(s, p) {
    const m = weave(p);
    all(s, "body", "outer", 0, 1, m, { top: true });
    if (p.has("up")) all(s, "head", "outer", 6, 7, m);
    s.stamp(
      "body",
      "outer",
      "back",
      p.has("double") ? 1 : 4,
      2,
      p.has("double") ? "aa..aa/aa..aa/ab..ab/ab..ab/ab..ab/a...a./b...b." : "aa/ab/ab/ab/ab/b.",
      { a: lit(p.c(0)), b: dark(p.c(p.colors.length - 1)) },
    );
  },
  sash(s, p) {
    all(s, "body", "outer", 8, 9, p.c(0));
    s.stamp("body", "outer", "front", 5, 10, "aA/aA", { a: lit(p.c(0)), A: dark(p.c(0)) });
    s.stamp("legL", "outer", "front", 1, 0, "aA/aA/.A", { a: lit(p.c(0)), A: dark(p.c(0)) });
  },
  belt(s, p) {
    line(s, "body", "outer", 9, p.c(0));
    s.stamp("body", "outer", "front", 3, 9, "gg", { g: lit(p.c(1, "#f0c848")) });
    if (p.has("pouch"))
      s.stamp("body", "outer", "right", 1, 9, "pp/pP/PP", { p: lit(p.c(0)), P: dark(p.c(0)) });
  },
  gloves(s, p) {
    all(s, "arms", "outer", p.has("long") ? 6 : 9, 11, p.c(0), { bottom: true });
    if (p.colors[1]) line(s, "arms", "outer", p.has("long") ? 6 : 9, p.c(1));
  },
  armband(s, p) {
    all(s, "armL", "outer", 3, 5, p.c(0));
    s.stamp("armL", "outer", "left", 1, 4, "ww", { w: parse("#ffffff") });
  },
  wraps(s, p) {
    all(
      s,
      p.has("legs") ? "legs" : "arms",
      "base",
      6,
      10,
      (q) => cel(p.c(0, "#ffffff"))[mod(q.y + (q.x >> 1), 2)],
    );
  },
  pads(s, p) {
    all(s, "legs", "outer", 4, 6, p.c(0));
    s.stamp("legs", "outer", "front", 1, 5, "ww", { w: lit(p.c(1, "#ffffff")) });
  },
  bag(s, p) {
    s.stamp(
      "body",
      "outer",
      "back",
      1,
      1,
      "aaaaaa/AaaaaA/aaaaaa/bbbbbb/aaggaa/aaaaaa/aaaaaa/AAAAAA",
      { a: lit(p.c(0)), A: dark(p.c(0)), b: dark(p.c(0)), g: lit(p.c(1, "#f0c848")) },
    );
    chest(s, Array(7).fill(".A....A.").join("/"), { A: dark(p.c(0)) });
  },
  wings(s, p) {
    const k = { a: lit(p.c(0)), b: dark(p.c(0)), c: lit(p.c(1, p.c(0))) };
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      p.has("bat")
        ? "a......a/aa.bb.aa/abaaaaba/cbaaaabc/c.babb.c/..c..c.."
        : "aa....aa/aab..baa/aaabbaaa/baabbaab/cbaaaabc/.cbaabc./..cbbc../...cc...",
      k,
    );
    s.stamp("arms", "outer", "back", 0, 0, p.has("bat") ? ".aa/aab/bc." : "aaa/aab/bc.", k);
  },
  // On the head.
  ears(s, p) {
    ears(
      s,
      p.one(["cat", "fox", "wolf", "bunny", "bear", "horns", "oni", "deer", "drake", "ram"]),
      p.c(0),
      p.c(1, "#ffb8c4"),
    );
  },
  tail(s, p) {
    const k = { a: lit(p.c(0)), b: dark(p.c(0)), c: lit(p.c(1, p.c(0))) };
    if (p.has("ring", "curl", "long")) {
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        4,
        p.has("ring")
          ? "aabb/cccc/aabb/aabb/cccc/aabb/.cc."
          : p.has("curl")
            ? ".aac/a..c/a.aa/aab./.b.."
            : ".aa./.aa./.ab./.ab./.ab./.bb./.b..",
        k,
      );
      return;
    }
    s.stamp(
      "body",
      "outer",
      "back",
      1,
      5,
      p.has("puff")
        ? "......../..aa../..aa..".slice(9)
        : p.has("thin")
          ? "...a../...a../..ab../..a.../.ab../..cc.."
          : p.has("many")
            ? "cc..cc/aa..aa/aabbaa/.abba./.abba./..aa.."
            : "..aa../.aaab./.aaab./.aabb./.cccb./..cc..",
      k,
    );
  },
  headband(s, p) {
    line(s, "head", "outer", 2, p.c(0));
    if (p.has("tails"))
      s.stamp("head", "outer", "back", 3, 3, "aa/a.b/a.b/..b".replace("aa/", "aab/"), {
        a: lit(p.c(0)),
        b: dark(p.c(0)),
      });
    if (p.has("plate"))
      s.stamp("head", "outer", "front", 2, 2, "wggw", {
        w: lit(p.c(1, "#c8ccd8")),
        g: lit(p.c(1, "#c8ccd8")),
      });
    if (p.has("dot")) s.stamp("head", "outer", "front", 3, 2, "rr", { r: lit(p.c(1, "#e04858")) });
  },
  ribbons(s, p) {
    const k = { a: lit(p.c(0)), b: dark(p.c(0)) };
    if (p.has("back"))
      s.stamp("head", "outer", "back", 1, 2, "aa..aa/aabbaa/aa..aa/.a..a./.a..b.", k);
    else if (p.has("one")) {
      s.stamp("head", "outer", "front", 5, 0, "aba/a.a", k);
      s.stamp("head", "outer", "left", 0, 1, "ab/.a", k);
    } else
      for (const [f, x] of [
        ["left", 1],
        ["right", 4],
      ])
        s.stamp("head", "outer", f, x, 1, "a.a/aba/a.a", k);
  },
  pins(s, p) {
    s.stamp(
      "head",
      "outer",
      "front",
      5,
      1,
      p.has("cross") ? "a.a/.a.".replace(".a.", ".a.") : p.has("flower") ? "a.a/.b./a.a" : "aa/bb",
      { a: lit(p.c(0)), b: lit(p.c(1, p.c(0))) },
    );
  },
  comb(s, p) {
    const k = { a: lit(p.c(0)), b: lit(p.c(1, "#ffffff")), c: dark(p.c(0)) };
    s.stamp("head", "outer", "left", 1, 0, "aba/bab/aba/.c./.c.", k);
    s.stamp("head", "outer", "front", 6, 0, "ab/ba", k);
  },
  cap(s, p) {
    all(s, "head", "outer", 0, 1, p.c(0), { top: true });
    s.stamp("head", "outer", p.has("back") ? "back" : "front", 0, 2, "aaaaaaaa", {
      a: lit(p.c(1, p.c(0))),
    });
    if (p.colors[2]) s.stamp("head", "outer", "front", 3, 0, "aa/aa", { a: lit(p.c(2)) });
  },
  peaked(s, p) {
    all(s, "head", "outer", 0, 1, p.c(0), { top: true });
    line(s, "head", "outer", 1, p.c(1));
    s.stamp("head", "outer", "front", 0, 2, "kkkkkkkk", { k: parse(INK) });
    s.stamp("head", "outer", "front", 3, 0, "gg/gg", { g: lit(p.c(2, "#f0c848")) });
  },
  beret(s, p) {
    all(s, "head", "outer", 0, 1, p.c(0), { top: true });
    s.stamp("head", "outer", "left", 0, 2, "aaaaaa/.bbbb.", { a: lit(p.c(0)), b: dark(p.c(0)) });
    s.stamp("head", "outer", "front", 1, 0, "g", { g: lit(p.c(1, "#f0c848")) });
  },
  witch(s, p) {
    all(s, "head", "outer", 0, 2, p.c(0), { top: true });
    line(s, "head", "outer", 1, p.c(1, "#f0c848"));
    s.stamp("head", "outer", "top", 1, 1, ".aaaa./abbbba/abaaba/abbaba/abaaba/.bbbb.", {
      a: shine(p.c(0)),
      b: dark(p.c(0)),
    });
    s.stamp("head", "outer", "front", 5, 0, "gg/gg", { g: lit(p.c(2, "#ffffff")) });
  },
  kasa(s, p) {
    all(s, "head", "outer", 0, 2, (q) => cel(p.c(0, "#e0c080"))[mod(q.x, 2)], { top: true });
    line(s, "head", "outer", 2, p.c(1, "#a87840"));
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "bbbbbbbb/baaaaaab/babbbbab/babaabab/babaabab/babbbbab/baaaaaab/bbbbbbbb",
      { a: lit(p.c(0, "#e0c080")), b: dark(p.c(0, "#e0c080")) },
    );
  },
  hood(s, p) {
    all(
      s,
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : fill(p.c(0))(q)),
      { top: true },
    );
    s.stamp("head", "outer", "front", 1, 1, "bbbbbb/b....b", { b: lit(p.c(1, p.c(0))) });
    const e = p.one([
      "cat",
      "fox",
      "wolf",
      "bunny",
      "bear",
      "horns",
      "oni",
      "deer",
      "drake",
      "ram",
    ]);
    if (e) ears(s, e, p.c(0), p.c(1));
  },
  phones(s, p) {
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 2, 2, "aaaa/abba/abba/aaaa", {
        a: f === "left" ? dark(p.c(0)) : lit(p.c(0)),
        b: lit(p.c(1, "#50e0f0")),
      });
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 3, 0, "aa/aa", { a: dark(p.c(0)) });
    s.stamp("head", "outer", "top", 0, 3, "aaaaaaaa/aaaaaaaa", { a: lit(p.c(0)) });
  },
  glasses(s, p) {
    const k = { a: lit(p.c(0, INK)), w: [255, 255, 255] };
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      p.has("shine") ? 4 : 5,
      p.has("shine")
        ? "awwaawwa/awwaawwa"
        : p.has("half")
          ? "a..aa..a".replace("a..aa..a", "a..aa..a")
          : "a..aa..a",
      k,
    );
    if (!p.has("shine", "half")) s.stamp("head", "outer", "front", 0, 6, ".aa..aa.", k);
    s.stamp("head", "outer", "right", 5, 5, "aaa", k);
    s.stamp("head", "outer", "left", 0, 5, "aaa", k);
  },
  goggles(s, p) {
    all(s, "head", "outer", 1, 1, p.c(0, "#5a4038"));
    s.stamp("head", "outer", "front", 0, 0, ".aaaaaa./awbaawba/.aaaaaa.", {
      a: lit(p.c(1, "#f0c848")),
      w: [255, 255, 255],
      b: lit(p.c(2, "#50c8f0")),
    });
  },
  mask(s, p) {
    all(s, "head", "outer", 6, 7, p.c(0), { faces: ["front"] });
    s.stamp("head", "outer", "right", 5, 6, "aaa/aaa", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "left", 0, 6, "aaa/aaa", { a: dark(p.c(0)) });
    if (p.colors[1]) s.stamp("head", "outer", "front", 2, 6, "b..b/.bb.", { b: lit(p.c(1)) });
  },
  foxmask(s, p) {
    s.stamp("head", "outer", "left", 1, 0, "w...w./wrwrw./wkwkw./wwrww./.www..", {
      w: [255, 255, 255],
      r: lit(p.c(0, "#e04858")),
      k: parse(INK),
    });
  },
  eyepatch(s, p) {
    s.stamp("head", "outer", "front", 4, 3, "...a/aaaa/.aa.", { a: lit(p.c(0, "#ffffff")) });
    s.stamp("head", "outer", "front", 0, 3, "a", { a: lit(p.c(0, "#ffffff")) });
  },
  halo(s, p) {
    s.stamp("head", "outer", "top", 1, 1, ".aaaa./a....a/a....a/a....a/a....a/.aaaa.", {
      a: lit(p.c(0, "#ffe070")),
    });
  },
  crown(s, p) {
    s.stamp("head", "outer", "front", 1, 0, "a.aa.a/aaggaa", {
      a: lit(p.c(0, "#f0c848")),
      g: lit(p.c(1, "#e04858")),
    });
    s.stamp("head", "outer", "right", 0, 1, "aaaaaaaa", { a: lit(p.c(0, "#f0c848")) });
    s.stamp("head", "outer", "left", 0, 1, "aaaaaaaa", { a: dark(p.c(0, "#f0c848")) });
  },
  leaf(s, p) {
    s.stamp("head", "outer", "top", 3, 3, ".a/ab/aa/.b", {
      a: lit(p.c(0, "#68b850")),
      b: dark(p.c(0, "#68b850")),
    });
  },
  crest(s, p) {
    p.words.push("behind");
    sign(s, p, 0);
  },
  spirit,
};

function ears(s, kind, c, inner) {
  const k = { a: lit(c), b: dark(c), i: lit(inner), j: dark(inner), t: shine(inner) };
  const top = (x, z, r) => s.stamp("head", "outer", "top", x, z, r, k);
  const front = (r) => s.stamp("head", "outer", "front", 0, 0, r, k);
  const both = (r, l, y = 0) => {
    s.stamp("head", "outer", "right", 8 - r.split("/")[0].length, y, r, k);
    s.stamp("head", "outer", "left", 0, y, l, k);
  };
  if (kind === "cat") {
    top(0, 4, "aa....aa/aab..baa");
    front("ai....ia/a......a");
    both("aa", "aa");
  }
  if (kind === "fox") {
    top(0, 3, "aa....aa/aab..baa/aab..baa");
    front("aia..aia/ai....ia");
    both(".aa/..a", "aa./a..");
  }
  if (kind === "wolf") {
    top(0, 3, "bb....bb/aab..baa/ai....ia");
    front("ab....ba/i......i");
    both("bab/..b", "bab/b..");
  }
  if (kind === "bunny") {
    top(1, 0, "aa..aa/ai..ia/ai..ia/ai..ia/ai..ia/ab..ba");
    s.stamp("head", "outer", "back", 1, 0, "aa..aa/aa..aa/bb..bb", k);
  }
  if (kind === "bear") {
    top(0, 3, "ab....ba/ai....ia");
    both(".aa/.bb", "aa./bb.");
  }
  if (kind === "nub") {
    top(0, 4, "a......a");
    both(".b", "b.");
  }
  if (kind === "round") {
    top(0, 2, "aa....aa/aii..iia/aii..iia/aa....aa".replaceAll("aii..iia", "aii..iia"));
    front("aii..iia/aia..aia/.a....a.");
    both("aaaa/aaaa/.aa.", "aaaa/bbbb/.bb.");
  }
  if (kind === "horns" || kind === "oni") {
    top(1, 5, kind === "oni" ? "i....i/t....t" : "ii..ii/i....i");
    s.stamp("head", "outer", "front", 1, 0, "i....i/j....j", k);
  }
  if (kind === "ram")
    both(
      "..iij/.ijjij/.j.iij/.ijij."
        .replaceAll(".ijjij", ".ijji")
        .replaceAll(".j.iij", ".j.ii")
        .replaceAll(".ijij.", ".ijij"),
      "jii../ijji./ii.j./jiji.",
    );
  if (kind === "deer") {
    top(
      1,
      0,
      "i.i.i.i/.ii.ii./..i.i../..i.i.."
        .replaceAll("i.i.i.i", "i.ii.i")
        .replaceAll(".ii.ii.", "ii..ii")
        .replaceAll("..i.i..", ".i..i."),
    );
    both("aai/.b.", "iaa/.b.", 2);
  }
  if (kind === "drake") {
    top(0, 2, ".i....i./.i....i./.t....t.");
    both("bi/.b", "ib/b.", 1);
  }
}

// Spirits and mascots.
const SPIRITS = {
  fox: {
    f: "......../......../r.r..r.r/KK....KK/.KK..KK./w.w..w.w/wwwKKwww/.wwwwww.",
    ear: "fox",
    tail: "many",
    belly: 1,
  },
  cat: {
    f: "......../..d..d../......../KK....KK/yK....Ky/y..pp..y/...KK.../..wwww..",
    ear: "cat",
    tail: "thin",
    belly: 1,
  },
  tanuki: {
    f: "......../......../.dd..dd./dKd..dKd/dKdwwdKd/.ddwwdd./..wKKw../..wwww..",
    ear: "bear",
    tail: "fat",
    belly: 1,
  },
  mouse: {
    f: "......../......../......../.KK..KK./.Kw..wK./p..rr..p/..wKKw../...ww...",
    ear: "round",
    tail: "thin",
    belly: 1,
  },
  hippo: {
    f: "......../......../.K....K./.K....K./......../......../......../........",
    ear: "nub",
    muzzle: "aaaaaaaa/aKaaaaKa/aaaaaaaa/dwddddwd",
    fat: 1,
  },
  capy: {
    f: "......../......../......../KK....KK/......../..dddd../..dKKd../..dddd..",
    ear: "nub",
    belly: 1,
  },
  redpanda: {
    f: "......../.ww..ww./......../wKK..KKw/wwK..Kww/w.wwww.w/..wKKw../..wwww..",
    ear: "bear",
    tail: "ring",
    dark: 1,
  },
  dog: {
    f: "......../.ww..ww./......../.KK..KK./w.K..K.w/wwwwwwww/wwwKKwww/.wwppww.",
    ear: "cat",
    tail: "curl",
    belly: 1,
  },
  otter: {
    f: "......../......../.K....K./.K....K./.wwKKww./wwwwwwww/KwKwwKwK/.wwwwww.",
    ear: "nub",
    tail: "long",
    belly: 1,
  },
  tiger: {
    f: "...KK.../.K.KK.K./......../KK....KK/yK....Ky/Kw.rr.wK/.wwKKww./KwwwwwwK",
    ear: "bear",
    tail: "ring",
    belly: 1,
    stripes: 1,
  },
  owl: {
    f: "d......d/.dd..dd./wwwwwwww/wKKwwKKw/wKywwyKw/wwwyywww/.wwyyww./..wwww..",
    ear: "cat",
    feet: 1,
    belly: 1,
  },
  hedgehog: {
    f: "r.r..r.r/......../......../.KK..KK./.Kw..wK./p..KK..p/..KK..../........",
    quills: 1,
    belly: 1,
  },
  badger: {
    f: "..wwww../wKKwwKKw/wKKwwKKw/wKywwyKw/wKKwwKKw/w.KwwK.w/..wKKw../..wwww..",
    ear: "nub",
    belly: 1,
  },
  leopard: {
    f: ".r.rr.r./r......r/......../KK....KK/yK....Ky/.w.KK.w./.wwKKww./..wwww..",
    ear: "bear",
    tail: "ring",
    spots: 1,
  },
  seal: { f: "......../......../.KK..KK./.KK..KK./.Kw..wK./.wwKKww./KwwwwwwK/.wwwwww.", belly: 1 },
  panda: {
    f: "......../......../.rr..rr./rrK..Krr/rrw..wrr/.r.KK.r./...KK.../........",
    ear: "bear",
    dark: 1,
    darkears: 1,
  },
  duck: {
    f: "......../......../.K....K./.K....K./..yyyy../.yyyyyy./..oooo../........",
    feet: 1,
    wing: 1,
  },
  rooster: {
    f: "...rr.../......../.K....K./.K....K./..yyyy../...oo.../..rrrr../...rr...",
    feet: 1,
    wing: 1,
    comb: 1,
  },
  bear: {
    f: "......../......../......../.KK..KK./.Kw..wK./..wwww../..wKKw../..wwww..",
    ear: "bear",
    belly: 1,
  },
  slime: { f: "h......./hh....../......../.K....K./.K....K./p......p/...KK.../........", wet: 1 },
  ghost: { f: "......../......../.KK..KK./.KK..KK./.w....w./p......p/..KKKK../...rr...", drape: 1 },
  drake: {
    f: "......../.d....d./KK....KK/yKK..KKy/y......y/.d....d./.KKKKKK./.wwwwww.",
    ear: "drake",
    belly: 1,
    spine: 1,
  },
  bunny: {
    f: "......../......../......../rr....rr/rw....wr/p..pp..p/..KwwK../...ww...",
    ear: "bunny",
    belly: 1,
  },
  mech: { f: "wwwggwww/wddggddw/dddddddd/gggddggg/dggddggd/wwddddww/.wwddww./..wwww..", mech: 1 },
  oni: {
    f: "......../KK....KK/.KK..KK./.yK..Ky./........./K......K/KwKKKKwK/.KKwwKK.".replace(
      "........./",
      "......../",
    ),
    ear: "oni",
    loin: 1,
  },
  crow: {
    f: "......../......../.rr..rr./.rK..Kr./..yyyy../..yyyy../...oo.../........",
    wing: 1,
    feet: 1,
  },
  daruma: { f: "aaaaaaaa/aKKaaKKa/KwwwwwwK/wwKwwKww/wKKwwKKw/KwwwwwwK/KKwKKwKK/aKKKKKKa", band: 1 },
  koi: { f: "..rrrr../.rrrrrr./K..rr..K/K......K/......../..KKKK../.r....r./........", koi: 1 },
  penguin: {
    f: "......../.www.ww./wwwwwwww/wKwwwwKw/wKwyywKw/pwyyyywp/wwwwwwww/.wwwwww.".replace(
      ".www.ww.",
      ".ww..ww.",
    ),
    belly: 1,
    feet: 1,
  },
  frog: { f: "......../......../ww....ww/wK....Kw/wK....Kw/......../KKKKKKKK/wwwwwwww", belly: 1 },
  paper: { f: "wwwwwwww/wwrrrrww/wrwrrwrw/wwrrrrww/wwwrrwww/wrrrrrrw/wwwrrwww/wwwrrwww", tag: 1 },
};
function spirit(s, p) {
  const n = p.one(Object.keys(SPIRITS));
  const S = SPIRITS[n];
  if (!S) throw new Error(`${s.id}: no such spirit`);
  const [a, w, r] = [p.c(0), p.c(1, "#ffffff"), p.c(2, "#e04858")];
  s.skin = lit(a);
  for (const q of ["head", "body", "arms", "legs"])
    all(s, q, "base", 0, 11, a, { top: true, bottom: true });
  const k = {
    a: lit(a),
    w: lit(w),
    r: lit(r),
    K: parse(INK),
    d: dark(a),
    h: shine(a),
    p: parse("#ff9aa4"),
    y: lit("#ffc83c"),
    o: dark("#ffc83c"),
    g: lit(r),
  };
  if (S.belly)
    s.stamp(
      "body",
      "base",
      "front",
      1,
      1,
      ".wwww./wwwwww/wwwwww/wwwwWW/wwwwWW/wwwWWW/wwwWWW/wwWWWW/.WWWW.",
      { w: lit(w), W: dark(w) },
    );
  if (S.wet) {
    s.stamp("body", "base", "front", 1, 1, "h....../h/.../..h".replace("h....../", "hh..../"), k);
    all(s, "body", "outer", 9, 11, (q) =>
      q.y < 12 - [0, 1, 2, 0][mod(q.x, 4)] ? fill(a)(q) : null,
    );
    all(s, "arms", "outer", 8, 11, (q) => (q.y < 12 - [1, 0, 2, 1][mod(q.x, 4)] ? shine(a) : null));
    s.stamp("head", "outer", "top", 3, 3, "hh/ha", k);
  }
  if (S.drape) {
    all(s, "arms", "outer", 0, 11, (q) => (q.y > 11 - [0, 2][mod(q.x, 2)] ? null : fill(a)(q)), {
      top: true,
    });
    all(s, "legs", "outer", 0, 9, (q) => (q.y > 9 - [0, 3, 1, 2][mod(q.x, 4)] ? null : fill(a)(q)));
    all(s, "legs", "base", 7, 11, dark(a), { bottom: true });
  }
  if (S.spine) {
    s.stamp("body", "outer", "back", 3, 0, "rr/r./rr/r./rr/r./rr/r.", k);
    s.stamp("head", "outer", "back", 3, 0, "rr/r./rr/r./rr/r.", k);
    s.stamp("head", "outer", "top", 3, 1, "rr/r./rr/r./rr", k);
  }
  if (S.mech) {
    const g = lit(r);
    for (const q of ["body", "arms", "legs"])
      all(s, q, "base", 0, 11, w === a ? a : (c) => (c.y % 6 === 5 ? dark(w) : fill(a)(c)), {
        top: true,
        bottom: true,
      });
    all(s, "body", "outer", 0, 6, w);
    chest(s, "wwddddww/wwdggdww/.wdggdw./.wwddww./..wwww..", { w: fill(w), d: dark(a), g });
    all(s, "arms", "outer", 0, 3, w, { top: true });
    all(s, "arms", "outer", 7, 11, w, { bottom: true });
    all(s, "legs", "outer", 5, 11, w, { bottom: true });
    for (const [q, y] of [
      ["arms", 3],
      ["arms", 7],
      ["legs", 5],
    ])
      line(s, q, "outer", y, g);
    all(s, "head", "outer", 0, 1, w, { top: true });
    s.stamp("head", "outer", "front", 2, 0, "g..g/.gg.", { g });
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      "wwwwwwww/wddwwddw/wggwwggw/wddwwddw/wwwwwwww/.gg..gg.",
      { w: fill(w), d: dark(a), g },
    );
    all(s, "head", "outer", 3, 6, w, { faces: ["left", "right"] });
  }
  if (S.koi) {
    for (const q of ["body", "arms", "legs"])
      all(s, q, "base", 0, 11, (c) =>
        Math.sin(c.x * 0.9 + 2) + Math.cos(c.y * 0.8 + c.x * 0.4) > 0.5 ? lit(r) : null,
      );
    all(s, "arms", "outer", 9, 11, (c) => (mod(c.x, 2) ? shine(a) : null));
    all(s, "legs", "outer", 9, 11, (c) => (mod(c.x, 2) ? shine(r) : lit(r)));
    s.stamp("body", "outer", "back", 3, 1, "rr/rr/rh/rr/rh/r.", { ...k, h: shine(r) });
  }
  if (S.loin) {
    all(s, "body", "base", 9, 11, (c) => lit(mod(c.x + c.y, 3) ? "#ffc83c" : INK));
    all(s, "legs", "base", 0, 4, (c) => lit(mod(c.x + c.y, 3) ? "#ffc83c" : INK), { top: true });
    all(s, "head", "outer", 0, 1, (c) => (mod(c.x + c.y, 3) ? lit(w) : dark(w)), { top: true });
  }
  if (S.band) {
    s.stamp("body", "base", "front", 1, 2, "yyyyyy/yKKyKy/yyKKyy/yKyyKy/yyyyyy", k);
    for (const q of ["arms", "legs"]) all(s, q, "base", 9, 10, "#ffc83c");
  }
  if (S.tag) {
    for (const q of ["body", "arms", "legs"])
      all(s, q, "base", 0, 11, (c) => (c.fx === 0 || c.fx === c.w - 1 ? lit(r) : fill(w)(c)), {
        top: true,
        bottom: true,
      });
    s.stamp("body", "base", "front", 2, 1, "rrrr/.rr./rrrr/r..r/rrrr/.rr./rrrr/.rr.", k);
    s.stamp("body", "base", "back", 2, 2, "rrrr/r..r/r..r/rrrr/.rr./.rr.", k);
    all(s, "head", "base", 0, 7, (c) => (c.face === "front" ? null : fill(w)(c)), { top: true });
  }
  if (S.wing) {
    C.wings(s, { c: () => a, has: () => false });
    for (const q of ["arms"])
      all(
        s,
        q,
        "outer",
        0,
        11,
        (c) => (c.y > 11 - mod(c.x, 3) ? null : c.y % 3 === 2 ? dark(a) : lit(a)),
        { top: true },
      );
  }
  if (S.feet) all(s, "legs", "base", 9, 11, "#ffc83c", { bottom: true });
  if (S.dark)
    for (const q of ["arms", "legs"]) all(s, q, "base", 0, 11, r, { top: true, bottom: true });
  if (S.dark && S.darkears) all(s, "body", "base", 0, 3, r, { top: true });
  if (S.dark && !S.darkears)
    s.stamp("body", "base", "front", 1, 1, Array(10).fill("rrrrrr").join("/"), { r: fill(r) });
  if (S.stripes)
    for (const q of ["body", "arms", "legs", "head"])
      all(s, q, "base", 0, 11, (c) =>
        c.y % 3 === 1 && mod(c.x, 5) < 3 && c.face !== "front" ? parse(INK) : null,
      );
  if (S.spots)
    for (const q of ["body", "arms", "legs", "head"])
      all(s, q, "base", 0, 11, (c) =>
        mod((c.x + 40) * 3 + c.y * 5, 11) < 2 && !(q === "head" && c.face === "front")
          ? lit(r)
          : null,
      );
  if (S.quills) {
    const f = (c) => cel(r)[mod(c.x + c.y * 2, 3) === 0 ? 2 : mod(c.x + c.y, 2)];
    all(s, "head", "outer", 0, 7, f, { faces: ["back", "left", "right"], top: true });
    all(s, "head", "outer", 0, 0, (c) => (c.fx % 2 ? f(c) : null), { faces: ["front"] });
    all(s, "body", "outer", 0, 10, (c) => (c.y === 10 && c.fx % 2 ? null : f(c)), {
      faces: ["back"],
    });
  }
  if (S.fat) {
    all(s, "body", "outer", 3, 11, a);
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      4,
      ".wwww./wwwwww/wwwwww/wwwdww/wwwwww/wwwwww/.wwww.".replace("wwwdww", "wwdwww"),
      { w: fill(w), d: dark(w) },
    );
    all(s, "legs", "outer", 0, 4, a);
    all(s, "arms", "outer", 0, 5, a, { top: true });
  }
  if (S.comb) {
    s.stamp("head", "outer", "top", 3, 1, "rr/rr/r./rr/rr/.r", k);
    s.stamp("head", "outer", "front", 3, 0, "rr", k);
    s.stamp("body", "outer", "back", 2, 5, "rrdr/drrd/.rdr/.dr.", { r: lit(r), d: lit("#3a7a68") });
  }
  s.stamp("head", "base", "front", 0, 0, S.f, k);
  if (S.muzzle) {
    s.stamp("head", "outer", "front", 0, 4, S.muzzle, k);
    s.stamp("head", "outer", "right", 5, 4, "aaa/aaa/aaa/ddd", k);
    s.stamp("head", "outer", "left", 0, 4, "aaa/aaa/aaa/ddd", k);
  }
  if (S.ear)
    ears(
      s,
      S.ear,
      S.darkears ? r : a,
      S.darkears ? r : S.ear === "round" || S.ear === "oni" || S.ear === "drake" ? r : w,
    );
  if (S.tail)
    C.tail(s, {
      c: (i) => [a, w][i],
      has: (x) => x === S.tail || (S.tail === "thin" && x === "thin"),
    });
}

function draw(s, { who, wear }) {
  const tone = who.one(Object.keys(TONE));
  const locks = wear.find((p) => p.name === "hair");
  if (tone) {
    s.skin = lit(TONE[tone]);
    for (const q of ["body", "arms", "legs"])
      all(s, q, "base", 0, 11, TONE[tone], { top: true, bottom: true });
    all(
      s,
      "head",
      "base",
      0,
      7,
      (q) => (q.face === "front" ? (q.y === 3 ? dark(TONE[tone]) : s.skin) : dark(TONE[tone])),
      { top: true, bottom: true },
    );
    s.wrap(
      "head",
      "base",
      3,
      3,
      (q) => (q.fx === 3 || q.fx === 4 || q.fx === 0 || q.fx === 7 ? dark(TONE[tone]) : s.skin),
      { faces: ["front"] },
    );
    face(s, who, TONE[tone], locks?.colors[0]);
  }
  // Hair goes on after the clothes but under hats, ears and clips.
  const over = new Set([
    "scarf",
    "cape",
    "bag",
    "wings",
    "ears",
    "headband",
    "ribbons",
    "pins",
    "comb",
    "cap",
    "peaked",
    "beret",
    "witch",
    "kasa",
    "hood",
    "phones",
    "glasses",
    "goggles",
    "mask",
    "foxmask",
    "eyepatch",
    "halo",
    "crown",
    "leaf",
    "maid",
  ]);
  const go = (p) => {
    if (!C[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    C[p.name](s, p);
  };
  for (const p of wear) if (!over.has(p.name) || p.name === "maid") go(p);
  if (locks) hair(s, locks);
  for (const p of wear) if (over.has(p.name) && p.name !== "maid") go(p);
}

const CAST = `
Rooftop Lunch | s girl school | fair #4a9ad8 bright smile blush | hair #3a3a68 long; sailor; skirt #2f3f78; socks #2c2c40; shoes #6a4030; ribbons #e04858 one
Fire Fist | c boy hero | warm #e07030 stern grin nosetape | hair #e85838 spiky; tee #2c2c40 high; jacket #f4f4f8 #e85838 rolled crop flame #ffb030 #e85838; trousers #3a3a58 baggy; belt #e85838; gloves #2c2c40 #e85838; shoes #e85838 #ffffff boots
Shrine Bell | c girl shrine | rose #c04848 gentle | hair #2e2840 hime; gi #ffffff #e04858 long; hakama #e04040 #ffffff; geta; comb #e04858 #f0c848
Library Prince | c boy school | brown #58a070 bored | hair #4a3440 curtain; shirt; vest #5a7a68 #d8c890; tie #a03c4c; trousers #4a4458; shoes #3a2c30; glasses #f0c848 half; bag #8a5a3c
Neon Idol | s girl music | tan #e060b0 wink shout | hair #f080c0 #60d0f0 twin tips #f0e060; idol #f070b8 #ffffff #60d0f0 panels star #f0e060; gloves #ffffff; socks #ffffff #60d0f0 hoops; shoes #f070b8 #ffffff boots; ribbons #60d0f0
White Fox Courier | c spirit neutral | | spirit fox #ffffff #ffe8d8 #e04858; scarf #e04858 double; belt #e04858; bag #8a5a3c
Winter Swordless Knight | c boy hero | fair #6090e8 sharp | hair #d8dcf0 wild; tee #3a4470 long high; armour #c0c8e0 #f0c848 #4a80e0; cape #3a5ab0 #ffffff snow #ffffff; trousers #2c3458
Track Star | c girl sport | deep #d89030 bright grin | hair #2e2634 #e08030 pony; track #3088c8 #ffffff #f0c848 yoke; trousers #2c3458 shorts; socks #ffffff ankle; shoes #f07040 #ffffff; headband #ffffff
Cat Cafe Shift | s girl cat job | rose #60b080 wide cat blush | hair #a87050 bob ahoge; maid #5a4048 #60b080; ears cat #a87050; tail #a87050 thin; tights #ffffff; shoes #5a4048
Slime Sage | c monster neutral | | spirit slime #70d8c0; witch #4a4888 #f0c848; scarf #4a4888
Study Session | c boy school | rose #6070d0 bored mole | hair #40405c shaggy; gakuran #2c3050 #f0c848 star #f0c848; trousers #2c3050; shoes #3a2c30; glasses; bag #4a5a80
Kendo Captain | c boy sport | warm #5a4a40 stern scar | hair #2c2838 neat; gi #38407a #38407a petal #ffffff; hakama #2c3260 #ffffff; headband #ffffff tails; wraps #ffffff; geta
Duchess Mouse | c animal fancy | | spirit mouse #d8c8d0 #fff0ec #f08aa0; dress #7a3a78 #f0c848 sleeves long; pins #f0c848 flower; crown #f0c848 #60c0e0; gloves #ffffff
Big Lunch Hippo | c animal food | | spirit hippo #8a90b8 #c8c0d8 #e8889a; tee #ffffff #e85838 hoops; trousers #e85838 shorts; headband #ffffff dot
Glasshouse Botanist | c girl nature | brown #60b050 gentle smile | hair #6a4438 braid #68b850; shirt rolled; vest #5a8a58 #f0e0b0 leaf #a0d870 #3a6a40; skirt #c8a878 mid; socks #ffffff; shoes #6a4030 boots; leaf
Rival Goalkeeper | c boy sport | tan #40b0a0 smirk grin | hair #e8e0c0 undercut; track #2c2c40 #f07040 #f07040 yoke one #ffffff; trousers #2c2c40 #f07040 side; gloves #f07040 #ffffff; shoes #f07040 #ffffff; headband #f07040
Midnight Baker Cat | c animal food | | spirit cat #3a3a50 #ffffff; shirt; vest #c85a58 fish #ffffff; belt #6a4030; cap #ffffff #e8e4f0; scarf #c85a58
Rain Dance | s girl weather | fair #58b8d8 gentle tear | hair #90c8e8 river; kimono #5a78c0 #ffffff waves #a0d8f0 #f0f0ff; geta #4a5080 #a0d8f0; kasa; comb #a0d8f0
Capybara Bathhouse | c animal | | spirit capy #b08058 #d8b088; kimono #e8ecf4 #5a88c0 stripes #5a88c0 #3a5a90 short; geta; headband #ffffff; crest wave #3a5a90
Mecha Cadet | c boy space | deep #50d0e8 stern | hair #f0f0f8 crop; suit #30386a #f0f0f8 #50e0f0; belt #f07040; armband #f07040; crest wing #50e0f0
Red Panda Delivery | c animal job | | spirit redpanda #c85a30 #ffffff #3a2830; track #3a8a78 #ffffff arrow #f0c848; bag #e0a040 #ffffff; cap #3a8a78 #f0c848 back
Thunder Drummer | c boy music | warm #f0c030 shout fang | hair #f8d848 spiky; haori #3a3a70 #f0c848 bolt #f0c848 #ffffff; wraps #ffffff; trousers #e8e4f0 knee baggy; sash #f0c848; geta #3a3a70; headband #f0c848 tails
Class President | s girl school | tan #8060c0 stern | hair #4a3858 hime; blazer #6a3a5a #ffffff #f0c848 trim #f0c848; skirt #4a4458 #6a5a70 plaid; tights #2c2838; shoes #4a2c30; glasses; armband #f0c848
Shiba On Patrol | c animal | | spirit dog #e0984c #fff0dc; coat #3a4a80 #f0c848 short; peaked #3a4a80 #f0c848; belt #6a4030; shoes #2c2c40
Snow Flute | c boy winter music | fair #a0a8d8 gentle | hair #f0f0fa drape; kimono #c8d8f0 #ffffff petals #a0b8e0 #6a80b8; haori #ffffff #a0b8e0; sash #6a80b8; geta #6a80b8; crest snow #6a80b8
Bubble Witch | c girl fantasy | rose #e080c0 wide smile | hair #b0a0f0 curls ahoge; dress #5a4a90 #f0a0d0 moon #f0e0a0; cape #7a68b8 #f0a0d0 short; witch #5a4a90 #f0a0d0; socks #f0a0d0 #ffffff hoops; shoes #3a3060
Otter Lifeguard | c animal sea | | spirit otter #8a6048 #e8d0b0; tee #f05040 #ffffff tank cross #ffffff; trousers #f05040 shorts; cap #f05040 #ffffff; belt #f0c848
Street Dancer Kai | c boy music | brown #f0a030 smirk plaster | hair #3a3040 #f05878 wild tips; hoodie #f0f0f4 #f05878 bolt #f05878 #2c2c40; trousers #4a4a60 baggy; shoes #f05878 #ffffff big lace; cap #f05878 back; belt #2c2c40
Ink Calligrapher | s girl art | fair #4a4a58 gentle mole | hair #2c2838 topknot #c84858; shirt #f0f0f4; haori #484858 #c84858 kite #c84858 #ffffff; hakama #8a8898 #ffffff; geta
Tiger Boxer | c animal sport | | spirit tiger #f0a040 #ffffff; trousers #c83848 #f0c848 shorts side; gloves #c83848 #ffffff; belt #f0c848; shoes #c83848 #ffffff boots; crest crown #c83848 #f0c848
After School Band | c girl music school | tan #e05070 grin | hair #e05878 wolfcut #3a3040 tips; cardigan #f0c868 #ffffff; shirt; tie #3a3a58; skirt #3a3a58 #e05878 plaid; socks #2c2838 thigh; shoes #e05878 big; phones #ffffff #e05878
Ocean Courier | c boy sea | tan #3090c8 bright smile | hair #40a0b8 sweep; tee #ffffff #3090c8 raglan fish #f0a040; trousers #3a5a80 knee; bag #f0a040 #3090c8; goggles #3a5a80 #f0c848 #a0e8f0; shoes #f0f0f4 #3090c8; wraps #f0a040
Owl Librarian | c animal school | | spirit owl #8a6a58 #f0e0c8 #f0a030; blazer #3a5a58 #ffffff #c84858; glasses #f0c848; trousers #4a4038
Paper Talisman | c spirit neutral | | spirit paper #ffffff #ffffff #d83848; hood #d83848 #ffffff; belt #2c2838
Lotus Warrior | s girl hero | warm #e06890 sharp | hair #3a3448 buns #f080a0; changpao #f0a0b0 #ffffff #d84870 petals knee short; trousers #ffffff; sash #d84870; wraps #ffffff; shoes #d84870; crest petal #ffffff #f0c848
Lone Wanderer | c boy | deep #a0a0b0 bored | hair #d0ccd8 shaggy; tee #4a4a58; coat #6a5a48 #4a3c34 open ankle; scarf #a84848 up; trousers #3a3844; shoes #4a3430 boots; belt #3a2c28 pouch; eyepatch #2c2838
Tanuki Trader | c animal | | spirit tanuki #a88868 #f0e0c8 #5a4438; kasa; haori #4a6a58 #ffffff check #e0c080; belt #8a5a3c pouch; geta; bag #c8a060
Winter Festival | c girl winter | brown #d85868 bright smile | hair #4a3038 lowtwin #ffffff; coat #d85868 #ffffff #ffffff short; scarf #ffffff #f0a0a8 hoops; skirt #5a3a48; tights #4a4058; shoes #ffffff boots; ears bear #ffffff #f0a0a8
Spring Rabbit | c animal | | spirit bunny #ffffff #fff0f0 #e85878; kimono #a0d090 #ffffff petals #ffffff #f0a0b8 short; geta #e85878; comb #f0a0b8
Crimson Alchemist | c boy fantasy | fair #d04050 smirk | hair #f0e0a0 pony #d04050; shirt; vest #4a3a48 #f0c848; coat #b83848 #f0c848 open gear #f0c848; trousers #3a3444; gloves #ffffff; shoes #4a3438 tall
Koi Pond | c animal sea | | spirit koi #ffffff #ffffff #f06030; crest wave #4a90c8; sash #4a90c8
Volleyball Ace | s girl sport | deep #f0a040 bright shout | hair #3a2c38 pony #f0c848; tee #f0c848 #3a5a9a raglan ten #3a5a9a; trousers #3a5a9a shorts; pads #ffffff #3a5a9a; socks #ffffff; shoes #ffffff #f0c848
Vending Machine Hero | c robot | | spirit mech #3a70c0 #f0f0f4 #f05060; crest heart #f05060; scarf #f05060
Quiet Oni | c monster | | spirit oni #6a90c8 #f0f0f8 #f0d070; crest cross #f0d070; wraps #ffffff
Moonlit Butler | c boy job | fair #6a5a9a shut smile | hair #5a5470 split; blazer #2c2c40 #ffffff #6a5a9a trim #c8c8d8; trousers #2c2c40; gloves #ffffff; shoes #2c2838; glasses #c8c8d8 half; crest moon #c8c8d8
Penguin Skater | c animal winter sport | | spirit penguin #38487a #ffffff; scarf #f0a040 #ffffff hoops; cap #f0a040 #ffffff; pads #f0a040
Sky Pirate Mei | c girl sky | tan #50a8d8 smirk grin | hair #f0a060 sidepony #3a5a80; tee #f0f0f4; jacket #8a5038 #f0c848 crop rolled wing #f0c848; trousers #5a6a80 knee; belt #4a3028 pouch; goggles; gloves #4a3028; shoes #8a5038 tall
Bookworm Drake | c dragon animal | | spirit drake #68b088 #f0e8b0 #f0a040; cardigan #d08850 #f0e8d0; glasses #f0c848; tie #4a4a68
Lantern Runner | c boy night | brown #f08040 bright | hair #2c2838 fuzzy; gi #2c3458 #f08040 long; trousers #2c3458 baggy; scarf #f08040 double; mask #2c3458; sash #f08040; wraps #ffffff legs; crest flame #f0c848 #f08040
Cherry Cola | s girl food | rose #c03850 wink cat | hair #a83048 bob ahoge; tee #ffffff heart #d83848; jacket #d83848 #ffffff sleeves; skirt #3a2c38 #d83848; socks #ffffff loose; shoes #d83848 #ffffff; pins #ffffff #d83848
Bear Judo Coach | c animal sport | | spirit bear #7a5444 #e0c0a0; gi #ffffff #ffffff long one #2c2838; trousers #ffffff; belt #2c2838 #2c2838; headband #d83848 tails
Star Catcher | c boy night | warm #6080e0 wide smile | hair #5060a0 #f0e080 curtain streak; hoodie #38407a #f0e080 star #f0e080 #f0e080; trousers #2c3050 knee; socks #f0e080 #38407a hoops; shoes #f0f0f4 big; bag #f0e080 #38407a
Clockwork Doll | c girl robot | fair #50a898 wide | hair #e0b8a0 twin #3a8a80; dress #3a8a80 #f0d8a0 long sleeves gear #f0d8a0; crown #f0c848 #3a8a80; tights #f0f0f4; shoes #5a4038; crest gear #f0c848
Badger Blacksmith | c animal job | | spirit badger #5a5a68 #ffffff; tee #c0a080; vest #7a4a38 #4a2c28; belt #4a2c28 pouch; gloves #7a4a38 long; shoes #4a2c28 boots; goggles
Eclipse Idol | c boy music | tan #9a70e0 wink smile | hair #2c2838 #9a70e0 sweep inner; shirt #2c2838; jacket #f0f0f8 #9a70e0 fur #c8b8f0 sun #f0c848; trousers #2c2838 #f0c848 side; belt #f0c848; gloves #2c2838; shoes #f0f0f8 boots
Sleepy Healer | s girl fantasy | brown #70c0a0 bored | hair #f0c8b0 long; coat #ffffff #70c0a0 #f0c848 ankle belt; beret #70c0a0; bag #c8a070; tights #e8e4f0; shoes #8a6048; crest cross #70c0a0
Hedgehog Racer | c animal sport | | spirit hedgehog #e8c8a0 #fff4e0 #5a4a58; tee #30a070 #ffffff halves seven #2c2838; trousers #2c2838; gloves #ffffff; shoes #ffffff #30a070 big; goggles #2c2838
Demon Prince | c boy fantasy | fair #d03050 sharp fang | hair #3a2c48 slick; coat #4a2c50 #d03050 #f0c848 open ankle rose #d03050; vest #d03050 #f0c848; shirt; trousers #2c2438; ears oni #3a2c48 #e0d0c0; cape #2c2438 #d03050; shoes #2c2438 tall
Popcorn Matinee | c boy food | tan #d08030 grin | hair #a86038 curls; tee #ffffff #e04848 hoops; vest #e04848 #f0c848; trousers #4a3a48; cap #e04848 #ffffff #f0c848; shoes #ffffff #e04848
Frog Prince Again | c animal fancy | | spirit frog #60b058 #e8f0b0; blazer #6a3a78 #ffffff #f0c848 trim #f0c848; trousers #e8e4f0 knee; crown; cape #c83848 #ffffff
Harbour Ghost | c halloween | | spirit ghost #d8e4f8; kasa #5a6888 #3a4468; scarf #3a4468
Archer Of Dawn | s girl hero | warm #f08850 sharp | hair #f0b088 braid #ffffff; gi #ffffff #f08850 sun #f08850 #ffffff; hakama #5a4a78 #f0c848; gloves #5a4a78 long; geta; headband #f08850
Skate Ramen | c boy food | rose #58a058 small smile | hair #58a058 fuzzy; hoodie #f0a030 #ffffff fish #ffffff #e04848; trousers #5a6a48 shorts; socks #ffffff #e04848 hoops; shoes #e04848 #ffffff; pads #2c2838; headband #ffffff
Crow Tailor | c animal | | spirit crow #38384c #ffffff #f0f0f4; vest #8a4a78 #f0c848; tie #f0c848; kasa #4a4a60 #38384c
Sunday Market | c girl | deep #d0a040 gentle smile | hair #4a3040 buns #f08050; dress #f0c060 #f08050 #ffffff petals sleeves; cardigan #f0f0f4 #f08050; shoes #8a5038; bag #a86a40; ribbons #f08050 back
Glacier Swimmer | c boy sport sea | fair #3080c0 glow smirk | hair #3080c0 short; suit #2c3870 #50b0e0 #f0f0f8 fish #ffffff; goggles #2c3870 #f0f0f8 #50b0e0; crest wave #50b0e0
Snow Leopard Monk | c animal | | spirit leopard #e0e4f0 #ffffff #5a6078; gi #d87838 #a84830 long; trousers #a84830 baggy; belt #f0c848; wraps #ffffff legs
Hologram Host | c boy | brown #40e0d0 glow smile | hair #40d0c8 #f070c0 split half; suit #f0f0f8 #40405c #f070c0; coat #40405c #40e0d0 open; phones #f070c0 #40e0d0
Seal Weatherman | c animal sea | | spirit seal #a0a8c0 #e0e4f0; coat #f0c848 #ffffff; hood #f0c848 #e0a830; shoes #f05040 tall; crest wave #ffffff
Miso Grandma | s girl food | rose #6a5a50 shut smile | hair #e0dce8 topknot #c84858; kimono #8a6a8a #c0a0b8 yagasuri #f0e0c0 #c84858; geta; glasses #f0c848
Dune Racer | c boy desert | deep #f0c040 smirk | hair #e8d8b0 wild; tee #4a3a40; jacket #d8a860 #8a4a38 rolled sun #8a4a38; scarf #8a4a38 up; goggles #4a3a40 #c0c0d0 #f0a040; trousers #8a7058 baggy; gloves #4a3a40; shoes #8a4a38 boots
Honey Badger Punk | c animal music | | spirit badger #2c2c3c #e8e8f0; tee #f05878 bolt #2c2c3c; jacket #40405c #c8c8d8 crop; trousers #5a5a78 #f05878 plaid; belt #c8c8d8; shoes #2c2c3c #f05878 boots
Daruma Lucky | c neutral | | spirit daruma #d83840 #fff0d8; headband #f0c848
Duck On His Day Off | c animal | | spirit duck #ffffff #ffffff #f0a030; haori #5a88b0 #ffffff scales #f0f0f8; hakama #3a4a6a #ffffff; headband #3a4a6a dot
Violet Phantom | c boy hero | tan #b070f0 smirk | hair #5a3a88 drape; coat #40306a #b070f0 #f0f0f8 open eye #b070f0 #ffffff; tee #2c2440 high; mask #2c2440 #b070f0; trousers #2c2440; gloves #b070f0; shoes #2c2440 tall
Fox Bride Lantern | c girl fantasy | fair #d86050 gentle smile | hair #f0e8e8 river; ears fox #f0e8e8 #f0a090; tail #f0e8e8 #f0a090 many; kimono #ffffff #f0d0c8 petals #d86050 #f0c848; comb #d86050; geta #d86050
Wolf Bassist | c boy animal music | warm #60a0c0 bored fang | hair #7a8098 wolfcut; ears wolf #7a8098 #d0d4e0; tail #7a8098 #d0d4e0; tee #2c2c40 paw #ffffff; jacket #4a5a80 #ffffff sleeves; trousers #2c2c40 #60a0c0 side; shoes #60a0c0 #ffffff big; phones #2c2c40 #60a0c0
Ram Shepherd | c boy animal | brown #a0b050 gentle smile | hair #f0e8d8 curls; ears ram #f0e8d8 #c8a878; cardigan #a0b078 #f0e8d8; shirt; trousers #8a7058; belt #6a4a38; shoes #6a4a38 boots; scarf #f0c868 #f0e8d8 hoops
Deer Ballerina | s girl animal dance | tan #a07848 gentle blush | hair #c89068 topknot #f0b0b8; ears deer #c89068 #8a5a40; idol #f0b0b8 #ffffff #f0e0c0; tights #ffffff; shoes #f0b0b8; tail #c89068 #ffffff
Panda Tea Master | c animal tea | | spirit panda #ffffff #ffffff #2c2838; changpao #58987a #f0c848 waves #c8e8d0 #f0c848; belt #f0c848; shoes #2c2838
Baseball Summer | c boy sport | warm #3a6ab0 bright grin plaster | hair #3a3038 crop; tee #f0f0f4 #3a6ab0 raglan four #3a6ab0; trousers #f0f0f4 #3a6ab0 side; socks #3a6ab0; cap #3a6ab0 #3a6ab0 #ffffff; gloves #a86840; belt #2c2838; shoes #2c2838 #ffffff
Mint Magician | c boy music | fair #50c0a0 wink cat | hair #50c0a0 #ffffff curtain streak; blazer #f0f0f8 #40405c #50c0a0 trim #50c0a0; trousers #f0f0f8; cape #40405c #50c0a0 star #50c0a0; gloves #ffffff; shoes #40405c
Gym Hippo | c animal sport | | spirit hippo #a07aa8 #d8b8d0 #e06888; track #f0c848 #2c2838 #2c2838; trousers #2c2838 #f0c848 side; headband #f0f0f4; shoes #f0f0f4 #f0c848 big
Rose Swordsmith Mouse | c animal job | | spirit mouse #a89080 #f0dcc8 #e89890; gi #4a5a78 #f0f0f4 long; hakama #3a4058 #f0f0f4; headband #f0f0f4 tails; geta; crest rose #f0f0f4
Festival Goldfish | c girl | rose #f07040 wide smile | hair #f08858 lowtwin #ffffff; kimono #f0f0f8 #f07040 petals #f07040 #f0c848 short; geta #f07040; foxmask #f07040; comb #f07040
Corgi Conductor | c animal music | | spirit dog #d08848 #ffffff; blazer #2c2838 #ffffff #ffffff; trousers #2c2838 knee; crest note #ffffff
Ice Hockey Bear | c animal winter sport | | spirit bear #f0f4f8 #ffffff; tee #c83848 #ffffff hoops long ten #2c2838; pads #2c2838; trousers #2c2838; gloves #2c2838 #c83848; cap #c83848 #ffffff
Potion Intern | s girl fantasy job | deep #a0d050 wide pout | hair #6a8a40 shaggy; shirt rolled; vest #6a4a88 #a0d050; skirt #4a3a68 #a0d050 dots mid; belt #6a4438 pouch; goggles #6a4438 #f0c848 #a0d050; socks #2c2838; shoes #6a4438 boots; gloves #a0d050
Rooster At Dawn | c animal farm | | spirit rooster #f0e8e0 #ffffff #d83848; jacket #d87838 #f0c848 fur #ffffff; trousers #3a5a80; belt #6a4438; crest sun #f0c848 #ffffff
Last Train Home | c boy | tan #7080a0 bored | hair #4a4458 #7080a0 drape inner; tee #f0f0f4; cardigan #a86878 #e0c0b8; tie #3a4a6a; trousers #7a7488; phones #f0f0f4 #7080a0; shoes #f0f0f4 #a86878; bag #4a5a70
Hippo Sushi Chef | c animal food | | spirit hippo #7a98a8 #d0dce0 #e88898; gi #ffffff #3a5a90 long fish #f08050; headband #3a5a90 tails; trousers #3a5a90; belt #3a5a90
Tiny Detective Mouse | c animal job | | spirit mouse #b8b0b8 #ffffff #f0a0a8; coat #b08a5a #7a5638 #7a5638 belt short; beret #b08a5a #7a5638; trousers #5a4a48; shoes #5a3a30
Comet Pilot | c girl space | brown #f0b040 smirk | hair #e8e4f0 #60b0f0 wolfcut tips; suit #e85a48 #f8f0e8 #f0c848; goggles #3a3448 #f0f0f8 #60b0f0; scarf #60b0f0; belt #3a3448 pouch
Snail Mail Girl | c girl job | warm #50a080 bright smile | hair #d08858 lowtwin #3a7a70; coat #3a7a70 #f0e0b0 short; peaked #3a7a70 #f0e0b0; bag #a86a40; skirt #f0e0b0; socks #ffffff; shoes #6a4030 boots
Raccoon Phantom Thief | c animal night | | spirit tanuki #8a8ca0 #f0f0f8 #2c2838; blazer #2c2c44 #ffffff #d84060; cape #2c2c44 #d84060 moon #f0e0a0; trousers #2c2c44; gloves #ffffff; shoes #2c2838
Basketball Giraffe | c animal sport | | spirit leopard #f0c870 #fff0d0 #a86030; tee #3a9a90 #ffffff tank seven #ffffff; trousers #3a9a90 #ffffff shorts side; headband #ffffff; shoes #ffffff #3a9a90 big
Tofu Shop Twin | c boy food | fair #6a5a50 shut grin | hair #3a3444 neat; tee #f0f0f4 #90b8a0 hoops; vest #4a6a88 cat #ffffff; headband #ffffff; trousers #4a6a88; geta; belt #c84858
Maple Sentinel | c boy hero autumn | tan #e09030 stern | hair #c85830 #f0a840 shaggy tips; tee #4a3438 high; armour #8a4a30 #f0b850 #e04830 light skirt; cape #c84830 #f0b850 leaf #f0b850; trousers #4a3438; shoes #5a3428 tall
Rainy Day Frog | c animal weather | | spirit frog #78b858 #f0f0c8; haori #5a78b8 #ffffff waves #f0a0b0; trousers #3a4870 shorts; kasa #a8d070 #58903c; belt #f0a0b0; geta #8a5030 #f0a0b0
Night Shift Nurse Bat | c girl animal job | brown #d05878 bored fang | hair #5a4a70 bob; ears bear #5a4a70 #f0a0b8; wings #5a4a70 #8a70a0 bat; dress #f0f0f8 #d05878 cross #d05878; tights #5a4a70; shoes #f0f0f8 #d05878
`;

export default cast(CAST, draw);
