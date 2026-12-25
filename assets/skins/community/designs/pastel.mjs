// Style 3, pastel. Airbrush in sugar colours: every surface fades smoothly from cream light to a
// mauve shade, with no grain and no line. Huge eyes, blush, fading hair, and frills on the
// outer layer wherever one will fit.

import { blend, cast, fromLch, mod, parse, toLch } from "../uv.mjs";

/** The airbrush: a colour at strength t, from 0 (lit) to 1 (deepest mauve). */
const memo = new Map();
function spray(hex) {
  if (!memo.has(hex)) {
    const [L, C, H] = toLch(parse(hex));
    const l = L < 0.5 ? L : Math.max(L, 0.7);
    memo.set(hex, [
      fromLch(Math.min(0.985, l + 0.05), C * 0.8, H + (H > 60 && H < 240 ? -8 : 8)),
      fromLch(l, C, H),
      blend(fromLch(l - 0.13, C * 0.95 + 0.012, H), parse("#a98ac8"), 0.24),
    ]);
  }
  const [a, b, c] = memo.get(hex);
  return (t) => {
    const k = Math.max(0, Math.min(1, t));
    return k < 0.4 ? blend(a, b, k / 0.4) : blend(b, c, (k - 0.4) / 0.6);
  };
}
/** How deep the shade is: down the part, and round towards the edges of each face. */
const fall = (q, from = 0, to = q.h - 1) => {
  if (q.face === "top") return 0.12 + (q.y < 2 ? 0.1 : 0);
  if (q.face === "bottom") return 0.9;
  const down = (q.y - from) / Math.max(1, to - from);
  const edge = Math.abs(q.fx - (q.w - 1) / 2) / (q.w / 2);
  return 0.1 + down * 0.62 + edge ** 2 * 0.2 + (q.face === "back" ? 0.08 : 0);
};
const silk = (hex, from, to) => {
  const c = spray(hex);
  return (q) => c(fall(q, from, to));
};
const dab = (hex, t = 0.35) => spray(hex)(t);

const TONE = {
  milk: "#ffe9de",
  petal: "#fcd9c8",
  peach: "#f5c3a2",
  honey: "#e3a97e",
  almond: "#c98a62",
  cocoa: "#a56a4c",
  mocha: "#7e4e3e",
};

// Prints, painted small. a, b, c are the print's colours; w is cream, k plum.
const PRINT = {
  strawberry: ".gg./aaaa/awaa/.aaw/.aa.",
  heart: "a.a/aaa/.a.",
  hearts: "a.a.../aaa.../.a.b.b/...bbb/....b.",
  star: "..a../.awa./aaaaa/.a.a.",
  moon: ".aa/aa./aa./.aa",
  cloud: ".aa../awaa./aaaaa/bbbbb",
  rabbit: "a..a/a..a/aaaa/kaak/abba",
  kitten: "a..a/aaaa/kaak/abba",
  cub: "a..a/aaaa/kbbk/abba",
  flower: ".a.a./aabaa/.bwb./aabaa/.a.a.",
  cake: "..r../.www./aaaaa/bbbbb/aaaaa",
  cherry: "..g./.g.g/aa.a/aaaa",
  tea: "bbbb./aaaaa/aaaaa/.aa..",
  candy: "b.aa.b/bbwabb/b.aa.b",
  duck: ".aa./bak./.aaa/aaaa",
  moth: "a...a/aabaa/.aba./a.b.a",
  note: ".aaa/.a.a/.a.a/aa.a",
  shell: ".aaa./ababa/ababa/.aaa.",
  planet: "..aa./.awaa/bbbbb/.aaa.",
  sprig: "..a../a.g.a/.ggg./..g..",
  gem: ".aaa./awaab/.aab./..b..",
  drop: ".a./aaa/awa/.a.",
  egg: ".aa./abba/baab/.aa.",
  bowlet: "a...a/aabaa/a.b.a",
  cone: ".aa./abba/.cc./.c..",
  snow: "a.a.a/.aaa./aawaa/.aaa./a.a.a",
  sun: "a.a.a/.bbb./abbba/.bbb./a.a.a",
  fish: ".aa.b/akaab/.aa.b",
  whale: ".aaa./akaab/aaaab/.ww..",
  key: ".a./a.a/.a./.aa/.a.",
  bee: ".ww./abab/abab",
  pear: ".g./.a./aaa/aaa",
  donut: ".aa./a..a/abba/.bb.",
};
function print(s, p, part = "body", face = "front", y = 4, k = 1) {
  const n = p.one(Object.keys(PRINT));
  if (!n) return;
  const rows = PRINT[n];
  const w = Math.max(...rows.split("/").map((r) => r.length));
  s.stamp(
    part,
    "top",
    p.has("behind") ? "back" : face,
    Math.floor((s.size(part)[0] - w) / 2),
    y,
    rows,
    {
      a: dab(p.c(k, "#ffb3c6")),
      b: dab(p.c(k + 1, "#ffe08a"), 0.4),
      c: dab("#f0c48a", 0.4),
      w: dab("#fffaf0", 0),
      g: dab("#a5d6a0", 0.5),
      r: dab("#ff8fa3"),
      k: parse("#6b4a6e"),
    },
  );
}

/** Cloth with something woven in, still airbrushed. */
function cloth(p, from, to) {
  const [a, b, c] = [p.c(0), p.c(1, "#fff6ea"), p.c(2, p.c(1, "#fff6ea"))].map((h) => spray(h));
  const how = p.one([
    "stripes",
    "gingham",
    "dots",
    "fade",
    "hearts-all",
    "candy",
    "sprinkles",
    "argyle",
    "tiers",
    "scallops",
    "starry",
    "petals",
  ]);
  const u = (q) => q.x + 48;
  const pick = {
    stripes: (q) => (mod(q.y, 4) > 1 ? b : a),
    candy: (q) => (mod(u(q) + q.y, 4) > 1 ? b : a),
    dots: (q) =>
      (mod(u(q), 4) === 1 && mod(q.y, 4) === 1) || (mod(u(q), 4) === 3 && mod(q.y, 4) === 3)
        ? b
        : a,
    "hearts-all": (q) =>
      [".........", "..b.b....", "..bbb....", "...b....."][mod(q.y, 5)]?.[
        mod(u(q) + (mod(q.y, 10) > 4 ? 3 : 0), 6)
      ] === "b"
        ? b
        : a,
    sprinkles: (q) => {
      const h = mod(u(q) * 7 + q.y * 5, 13);
      return h === 0 ? b : h === 5 ? c : a;
    },
    argyle: (q) => (Math.abs(mod(u(q), 6) - 2.5) + Math.abs(mod(q.y, 6) - 2.5) < 2.6 ? b : a),
    tiers: (q) => (mod(q.y, 4) === 3 ? b : a),
    scallops: (q) => (mod(q.y, 3) === 2 && mod(u(q) + (mod(q.y, 6) > 2 ? 2 : 0), 4) < 2 ? b : a),
    starry: (q) => (mod(u(q) * 3 + q.y * 5, 11) === 0 ? b : mod(u(q) + q.y * 3, 17) === 4 ? c : a),
    petals: (q) => (mod(u(q) + 2 * q.y, 9) < 2 && mod(q.y, 3) < 2 ? b : a),
  }[how];
  return (q) => {
    const t = fall(q, from, to);
    if (how === "fade") return blend(a(t), b(t), Math.max(0, Math.min(1, (q.y - 1) / (q.h - 3))));
    if (how === "gingham") {
      const n = (mod(u(q), 4) > 1 ? 1 : 0) + (mod(q.y, 4) > 1 ? 1 : 0);
      return blend(a(t), b(t), n / 2);
    }
    return (pick ? pick(q) : a)(t);
  };
}
/** A ruffled edge: scalloped, light on the puff and mauve in the fold. */
const ruffle =
  (hex, open = true) =>
  (q) => {
    const n = mod(q.x + 48, 3);
    return open && n === 2 ? null : dab(hex, [0, 0.35, 0.8][n]);
  };
const band = (s, part, layer, y, hex, open) => s.wrap(part, layer, y, y, ruffle(hex, open));

// Hair, big and soft. Lengths are front, side (front to back), back, then what falls on the body.
const HAIR = {
  fluff: { f: "43343344", s: "55566777", k: "77878778", curl: 1 },
  cloudy: {
    f: "54444445",
    s: "66777888",
    k: "88888888",
    curl: 1,
    body: { k: "23323232", s: "11" },
  },
  bob: { f: "75444457", s: "88888888", k: "88888888" },
  waterfall: {
    f: "75444457",
    s: "88888888",
    k: "88888888",
    body: { f: "a9....9a", s: "99aa", k: "bbabbabb" },
  },
  petal: {
    f: "65443356",
    s: "87777788",
    k: "88888888",
    body: { f: "54....45", s: "4433", k: "45565654" },
  },
  twins: { f: "65444456", s: "66777777", k: "77777777", tails: 1 },
  drills: { f: "65444456", s: "66667777", k: "77777777", drills: 1 },
  odango: { f: "65433456", s: "66677777", k: "77777777", buns: 1 },
  plaits: { f: "54433345", s: "66677788", k: "88888888", plaits: 1 },
  pony: { f: "64333346", s: "55566777", k: "77777777", pony: 1 },
  mop: { f: "54545454", s: "55666677", k: "77777777" },
  swept: { f: "65543322", s: "45556677", k: "77777777" },
  tuft: { f: "42333324", s: "44455566", k: "67676767", tuft: 1 },
  puffs: { f: "33222233", s: "55555666", k: "66666666", curl: 1, puffs: 1 },
  halo: { f: "44333344", s: "77777777", k: "88888888", curl: 1 },
  side: {
    f: "76543333",
    s: "77777777",
    k: "88888888",
    body: { f: "98......", s: "55..", k: "4321...." },
  },
  princely: { f: "53322235", s: "66677788", k: "88888888", body: { k: "12333321" } },
  jelly: {
    f: "54444445",
    s: "66666666",
    k: "66666666",
    body: { f: "a......a", s: "9.8.", k: "a.b..b.a" },
  },
  crop: { f: "33333333", s: "44445555", k: "66666666" },
  dreads: {
    f: "43333334",
    s: "77888888",
    k: "88888888",
    body: { k: "64656464", s: "33.." },
    rope: 1,
  },
};
const digit = (ch) => (ch === "." || ch === undefined ? 0 : Number.parseInt(ch, 16));
function hair(s, p) {
  const name = p.one(Object.keys(HAIR));
  const h = HAIR[name];
  if (!h) throw new Error(`${s.id}: no hair shape`);
  const [a, b] = [spray(p.c(0)), spray(p.c(1, p.c(0)))];
  const longest =
    8 +
    Math.max(
      0,
      ...Object.values(h.body ?? {}).flatMap((r) => [...r].map(digit)),
      h.tails || h.drills || h.plaits || h.pony ? 8 : 0,
    );
  const paint = (q, y) => {
    const u = q.x + 64;
    const t =
      0.1 +
      (y / longest) * 0.35 +
      (h.curl ? (mod(u + (y >> 1) * 2, 4) < 2 ? 0 : 0.28) : mod(u, 3) === 0 ? 0.22 : 0) +
      (q.face === "back" ? 0.06 : 0);
    const mix = Math.max(0, Math.min(1, (y - longest * 0.38) / (longest * 0.5)));
    return blend(a(t), b(t), mix);
  };
  const cover = (q) => {
    if (q.face === "top")
      return a(
        0.08 +
          (Math.abs(q.fx - 3.5) < 1 && q.y > 1 ? 0.18 : 0) +
          (h.curl && (q.fx + q.y) % 3 === 0 ? 0.2 : 0),
      );
    const n =
      q.face === "front"
        ? Math.min(
            digit(h.f[q.fx]),
            q.fx > 0 && q.fx < 7 && !(h.f[0] === "7" && h.f[3] === "3" && q.fx < 3) ? 3 : 8,
          )
        : q.face === "back"
          ? digit(h.k[q.fx])
          : digit(h.s[q.face === "right" ? 7 - q.fx : q.fx]);
    return q.y < n ? paint(q, q.y) : null;
  };
  s.wrap("head", "base", 0, 7, (q) => (q.face === "front" && q.y > 3 ? null : cover(q)), {
    top: true,
  });
  s.wrap("head", "outer", 0, 7, cover, { top: true });
  const lock = (face, x, y, n, w = 1) => {
    for (let j = 0; j < n; j++)
      for (let i = 0; i < w; i++)
        s.put("body", "outer", face, x + i, y + j, (q) => paint(q, 8 + j));
  };
  if (h.body) {
    [...(h.body.f ?? "")].forEach((ch, x) => {
      lock("front", x, 0, digit(ch));
    });
    [...(h.body.k ?? "")].forEach((ch, x) => {
      lock("back", x, 0, digit(ch));
    });
    [...(h.body.s ?? "")].forEach((ch, x) => {
      lock("left", x, 0, digit(ch));
      lock("right", 3 - x, 0, digit(ch));
    });
  }
  const tie = dab(p.c(2, "#ff9db5"));
  const T = (rows, face, x, y, part = "body") =>
    s.stamp(part, "outer", face, x, y, rows, {
      h: (q) => paint(q, (part === "body" ? 8 : 0) + q.y),
      d: (q) => blend(paint(q, 8 + q.y), parse("#a98ac8"), 0.35),
      t: tie,
    });
  if (h.tails)
    for (const [f, x] of [
      ["front", 0],
      ["front", 6],
      ["back", 0],
      ["back", 6],
    ])
      T("tt/hh/hh/hh/hh/hh/hh/hh/h.", f, x, 0);
  if (h.tails) for (const f of ["left", "right"]) T("thht/hhhh/hhhh/hhhh/hhhh/.hh.", f, 0, 0);
  if (h.drills)
    for (const [f, x] of [
      ["front", 0],
      ["front", 6],
      ["back", 0],
      ["back", 6],
    ])
      T("tt/hd/dh/hd/dh/hd/dh/h.", f, x, 0);
  if (h.drills) for (const f of ["left", "right"]) T("tttt/hhdd/ddhh/hhdd/ddhh/.hd.", f, 0, 0);
  if (h.plaits)
    for (const [f, x] of [
      ["front", 0],
      ["front", 6],
    ])
      T("hd/dh/hd/dh/hd/tt/hh", f, x, 0);
  if (h.pony) T(".tttt./hhhhhh/hhhhhh/hhhhhh/hhhhhh/.hhhh./.hhhh./..hh../..hh..", "back", 1, 0);
  const bun = (x, z) => {
    s.stamp("head", "outer", "top", x, z, "abb/bab/bbc", { a: a(0), b: a(0.25), c: a(0.7) });
  };
  if (h.buns) {
    bun(0, 3);
    bun(5, 3);
    for (const f of ["left", "right"]) T("hhh/hdh", f, f === "right" ? 2 : 3, 0, "head");
  }
  if (h.puffs) for (const f of ["left", "right"]) T("hdhd/dhdh/hdhd/.hd.", f, 2, 0, "head");
  if (h.tuft) s.stamp("head", "outer", "top", 2, 4, "a.b./ab.a/.aab", { a: a(0), b: a(0.6) });
}

function face(s, who) {
  const iris = who.c(0, "#8fb8f0");
  const second = who.c(1, iris);
  const [L, C, H] = toLch(parse(iris));
  const E = (hex) => {
    const [l, c, h] = toLch(parse(hex));
    return {
      d: fromLch(0.36, Math.max(0.05, c * 0.7), h + 10),
      i: fromLch(Math.min(l, 0.62), c * 1.15, h),
      l: fromLch(Math.min(0.88, l + 0.12), c * 0.8, h),
    };
  };
  const [e, f] = [E(iris), E(second)];
  const pal = {
    D: e.d,
    I: e.i,
    J: e.l,
    E: f.d,
    F: f.i,
    G: f.l,
    w: [255, 255, 255],
    k: fromLch(Math.min(0.42, L), Math.min(C, 0.08), H),
    p: blend(s.skin, parse("#ff7f9c"), 0.45),
    m: blend(s.skin, parse("#c0486a"), 0.62),
    t: parse("#a8dcff"),
    y: parse("#ffe27a"),
  };
  const shape = who.one(
    ["sparkle", "dreamy", "happy", "wink", "round", "sleepy", "starry", "shy", "crying", "cool"],
    "sparkle",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      sparkle: ".wD..Ew./.II..FF./.Jw..wG./p......p",
      dreamy: ".DD..EE./.wI..Fw./.JJ..GG./p......p",
      happy: "......../.kk..kk./k..kk..k/pp....pp",
      wink: ".wD...../.II..kk./.Jw.k..k/p......p",
      round: "......../.wD..Ew./.IJ..GF./pp....pp",
      sleepy: "......../......../.DD..EE./.p....p.",
      starry: ".DD..EE./.yI..Fy./.Jy..yG./p......p",
      shy: "......../.DI..FE./.Jw..wG./ppp..ppp",
      crying: ".wD..Ew./.II..FF./.tw..wt./pt....tp",
      cool: "......../.DD..EE./.IJ..GF./........",
    }[shape],
    pal,
  );
  s.stamp(
    "head",
    "base",
    "front",
    3,
    6,
    who.has("grin")
      ? "mm/.."
      : who.has("open")
        ? "mm/mm"
        : who.has("cat")
          ? "../mm"
          : who.has("fang")
            ? "mw/.."
            : "m.",
    pal,
  );
  if (who.has("freckles")) s.stamp("head", "base", "front", 1, 6, "p.....p", pal);
  if (who.has("glasses"))
    s.stamp("head", "outer", "front", 0, 3, "......../g..gg..g/......../.gg..gg.", {
      g: dab(who.c(who.colors.length - 1), 0.5),
    });
  if (who.has("heartcheek"))
    s.stamp("head", "outer", "front", 0, 6, "p......p", { p: dab("#ff6f91", 0.5) });
}

const LACE = "#fffaf4";
const W = {
  hair,
  dress(s, p) {
    const m = cloth(p, 0, 11);
    const t = p.c(p.colors.length - 1);
    s.wrap("body", "base", 0, 11, m, { top: true, bottom: true });
    if (p.has("sleeves")) {
      s.wrap("arms", "base", 0, 10, m, { top: true });
      s.wrap("arms", "outer", 7, 10, silk(p.c(0), 5, 12));
      band(s, "arms", "outer", 10, LACE);
    } else if (!p.has("straps")) {
      s.wrap("arms", "base", 0, 3, m, { top: true });
      s.wrap("arms", "outer", 0, 2, silk(p.c(0), -1, 5), { top: true });
      band(s, "arms", "outer", 3, LACE);
    } else s.stamp("body", "base", "front", 1, 0, "ssssss/.ssss.", { s: s.skin });
    const n = p.has("long") ? 10 : p.has("mid") ? 7 : 5;
    s.wrap("body", "outer", 8, 11, silk(p.c(0), 6, 14));
    s.wrap("legs", "base", 0, n - 1, m, { top: true });
    s.wrap("legs", "outer", 0, n - 1, cloth(p, -3, n + 2), { top: true });
    if (p.has("layers")) {
      s.wrap("legs", "outer", 2, 3, silk(t, 1, 6));
      band(s, "legs", "outer", 1, LACE, false);
    }
    band(s, "legs", "outer", n, p.has("lace") ? LACE : t);
    if (p.has("ribbon")) {
      s.wrap("body", "outer", 7, 7, silk(t));
      s.stamp("body", "outer", "back", 1, 6, "aa..aa/abaaba/aabbaa/.a..a./a....a", {
        a: dab(t, 0.1),
        b: dab(t, 0.7),
      });
    }
    if (p.has("bib")) {
      s.stamp("body", "outer", "front", 2, 0, "awwa/wwww/wwww/.ww.", {
        w: dab(LACE, 0.1),
        a: dab(LACE, 0.6),
      });
    }
    print(
      s,
      p,
      "body",
      "front",
      p.has("ribbon") ? 2 : 3,
      p.has("lace", "layers", "ribbon") ? 2 : 1,
    );
  },
  jumper(s, p) {
    const m = cloth(p, 0, 12);
    s.wrap("body", "base", 0, 11, m, { top: true, bottom: true });
    s.wrap("body", "outer", 9, 11, silk(p.c(0), 5, 12));
    s.wrap("arms", "base", 0, 10, m, { top: true });
    s.wrap("arms", "outer", p.has("big") ? 4 : 8, 10, cloth(p, 2, 13));
    if (p.has("high")) s.wrap("body", "outer", 0, 0, silk(p.c(0), -2, 6), { top: true });
    if (p.has("open")) s.stamp("body", "base", "front", 2, 0, "ssss/.ss.", { s: s.skin });
    print(s, p);
  },
  tee(s, p) {
    const m = cloth(p, 0, 12);
    s.wrap("body", "base", 0, 11, m, { top: true, bottom: true });
    s.wrap("arms", "base", 0, 3, m, { top: true });
    s.wrap("arms", "outer", 0, 3, cloth(p, -1, 8), { top: true });
    s.stamp("body", "base", "front", 3, 0, "ss", { s: s.skin });
    print(s, p);
  },
  blouse(s, p) {
    const m = cloth(p, 0, 13);
    s.wrap("body", "base", 0, 11, m, { top: true, bottom: true });
    s.wrap("arms", "base", 0, 10, m, { top: true });
    s.wrap("arms", "outer", 0, 3, silk(p.c(0), -1, 7), { top: true });
    s.wrap("arms", "outer", 8, 9, silk(p.c(0), 5, 12));
    band(s, "arms", "outer", 10, p.c(1, LACE));
    s.stamp("body", "outer", "front", 1, 0, "wvwwvw/.wvvw.", {
      w: dab(p.c(1, LACE), 0),
      v: dab(p.c(1, LACE), 0.7),
    });
    band(s, "body", "outer", 0, p.c(1, LACE), false);
  },
  cardigan(s, p) {
    const m = cloth(p, 0, 12);
    s.wrap(
      "body",
      "outer",
      0,
      11,
      (q) => (q.face === "front" && q.fx > 1 && q.fx < 6 ? null : m(q)),
      { top: false },
    );
    s.wrap("arms", "outer", 0, 10, m, { top: true });
    s.wrap("arms", "base", 0, 10, m, { top: true });
    if (s.at("body", "base", "front", 3, 6) && !s.dressed)
      s.wrap("body", "base", 0, 11, silk("#fff8f0", 0, 13), { top: true });
    for (const y of [3, 6, 9])
      s.stamp("body", "outer", "front", 1, y, "b", { b: dab(p.c(1, "#fff2c8"), 0) });
    if (p.has("frill")) band(s, "body", "outer", 11, p.c(1, LACE));
    p.words.push("behind");
    print(s, p);
  },
  coat(s, p) {
    const m = cloth(p, 0, 16);
    const t = p.c(p.colors.length - 1);
    s.wrap("body", "outer", 0, 11, m, { top: true });
    s.wrap("arms", "outer", 0, 10, m, { top: true });
    s.wrap("arms", "base", 0, 10, m, { top: true });
    s.wrap("legs", "outer", 0, p.has("long") ? 8 : 4, (q) => cloth(p, -12, 8)(q));
    for (const [q, y] of [
      ["legs", p.has("long") ? 8 : 4],
      ["arms", 10],
    ])
      s.wrap(q, "outer", y, y, (c) => dab(t, mod(c.x, 2) ? 0 : 0.3));
    s.stamp("body", "outer", "front", 0, 0, "aababaab/.aabbaa.", { a: dab(t, 0), b: dab(t, 0.35) });
    for (const y of [3, 6, 9]) s.stamp("body", "outer", "front", 3, y, "b", { b: dab(t, 0.1) });
    if (p.has("poms"))
      s.stamp("body", "outer", "front", 2, 2, "a..a/b..b", { a: dab(t, 0), b: dab(t, 0.5) });
    print(s, p, "body", "back", 3, 2);
  },
  capelet(s, p) {
    const m = cloth(p, -2, 7);
    s.wrap("body", "outer", 0, 4, m, { top: true });
    s.wrap("arms", "outer", 0, 4, m, { top: true });
    for (const q of ["body", "arms"]) band(s, q, "outer", 5, p.c(1, LACE));
    s.stamp("body", "outer", "front", 2, 0, "abba/a..a", {
      a: dab(p.c(1, LACE), 0.1),
      b: dab(p.c(1, LACE), 0.6),
    });
    if (p.has("long")) s.wrap("body", "outer", 5, 11, cloth(p, -2, 13), { faces: ["back"] });
    print(s, p, "body", "back", 3, 2);
  },
  overalls(s, p) {
    const m = cloth(p, -4, 12);
    s.wrap("body", "base", 7, 11, m, { bottom: true });
    s.wrap("legs", "base", 0, p.has("short") ? 4 : 9, m, { top: true });
    if (p.has("puffy")) {
      s.wrap("legs", "outer", 0, 5, cloth(p, -4, 9));
      band(s, "legs", "outer", 6, LACE);
    }
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      0,
      "a....a/b....b/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa",
      { a: m, b: dab(p.c(1, "#ffe9a8"), 0) },
    );
    s.stamp(
      "body",
      "outer",
      "back",
      1,
      0,
      "a....a/a....a/.a..a./..aa../.aaaa./aaaaaa/aaaaaa/aaaaaa",
      { a: m },
    );
    print(s, p, "body", "front", 3, 2);
  },
  skirt(s, p) {
    const n = p.has("long") ? 9 : p.has("mid") ? 7 : 4;
    s.wrap("body", "outer", 9, 11, cloth(p, 7, 16));
    s.wrap("legs", "base", 0, n - 1, silk(p.c(0), -2, n), { top: true });
    s.wrap("legs", "outer", 0, n, cloth(p, -3, n + 2), { top: true });
    band(s, "legs", "outer", n + 1, p.c(p.colors.length - 1, LACE));
  },
  tutu(s, p) {
    s.wrap("body", "outer", 9, 11, (q) => dab(p.c(0), mod(q.x + q.y, 2) ? 0 : 0.35));
    s.wrap(
      "legs",
      "outer",
      0,
      3,
      (q) =>
        q.y === 3 && mod(q.x, 2)
          ? null
          : dab(mod(q.x, 3) === 0 ? p.c(1, LACE) : p.c(0), mod(q.x + q.y, 2) ? 0.1 : 0.5),
      { top: true },
    );
  },
  bottoms(s, p) {
    const m = cloth(p, -2, 13);
    s.wrap("body", "base", 9, 11, m, { bottom: true });
    const n = p.has("shorts") ? 4 : p.has("bloomers") ? 5 : 11;
    s.wrap("legs", "base", 0, n - 1, m, { top: true });
    if (p.has("shorts", "bloomers")) s.wrap("legs", "outer", 0, n - 1, m);
    if (p.has("bloomers")) band(s, "legs", "outer", n, LACE);
    if (p.has("wide")) s.wrap("legs", "outer", 4, 10, m);
  },
  socks(s, p) {
    const y = p.has("tall") ? 3 : p.has("ankle") ? 8 : 5;
    s.wrap("legs", "base", y, 11, cloth(p, 2, 14), { bottom: true });
    if (p.has("frill")) band(s, "legs", "outer", y, p.c(1, LACE));
    if (p.has("slouch"))
      s.wrap("legs", "outer", y + 2, 9, (q) => dab(p.c(0), [0, 0.35, 0.7][mod(q.y, 3)]));
  },
  shoes(s, p) {
    const y = p.has("boots") ? 7 : 10;
    s.wrap("legs", p.has("boots", "big") ? "outer" : "base", y, 11, silk(p.c(0), y - 1, 13), {
      bottom: true,
    });
    s.wrap("legs", "base", 11, 11, silk(p.c(0)), { bottom: true });
    if (p.has("fur")) s.wrap("legs", "outer", y, y, (q) => dab(p.c(1), mod(q.x, 2) ? 0 : 0.35));
    if (p.has("strap"))
      s.stamp("legs", "base", "front", 0, 9, "abba", {
        a: dab(p.c(0), 0.6),
        b: dab(p.c(1, LACE), 0),
      });
    if (p.has("bunny"))
      s.stamp("legs", "outer", "front", 0, 9, "a..a/k..k/.pp.", {
        a: dab(p.c(0), 0),
        k: parse("#6b4a6e"),
        p: dab("#ff9db5"),
      });
    if (p.has("bows"))
      s.stamp("legs", "outer", "front", 0, 9, "a..a/.bb.", {
        a: dab(p.c(1), 0.1),
        b: dab(p.c(1), 0.6),
      });
  },
  apron(s, p) {
    const w = {
      w: (q) => dab(p.c(0), 0.05 + q.y * 0.03),
      v: dab(p.c(0), 0.6),
      r: dab(p.c(1, "#ff9db5")),
    };
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      1,
      "v....v/wvwwvw/wwwwww/wwwwww/wwwwww/rrrrrr/wwwwww/wwwwww/wwwwww/wwwwww/wwwwww".replace(
        "v....v",
        "v....v",
      ),
      w,
    );
    s.wrap("legs", "outer", 0, 3, (q) => dab(p.c(0), 0.1 + q.y * 0.08), { faces: ["front"] });
    s.wrap("legs", "outer", 4, 4, ruffle(p.c(0)), { faces: ["front"] });
    s.stamp("body", "outer", "back", 0, 5, "rrrrrrrr/.rr..rr./..rrrr../..r..r../..r..r..", w);
    print(s, p, "body", "front", 2, 2);
  },
  bow(s, p) {
    const c = { a: dab(p.c(0), 0), b: dab(p.c(0), 0.35), c: dab(p.c(0), 0.9) };
    if (p.has("neck")) s.stamp("body", "outer", "front", 1, 0, "ab..ba/abccba/a.bb.a/..ab..", c);
    else if (p.has("waist"))
      s.stamp("body", "outer", "back", 0, 5, "aab..baa/abbccbba/aab..baa/.ab..ba./.b....b.", c);
    else if (p.has("side")) {
      s.stamp("head", "outer", "front", 4, 0, "ab.a/abcb", c);
      s.stamp("head", "outer", "left", 0, 0, "ba./bba", c);
    } else {
      s.stamp("head", "outer", "top", 0, 3, "aa....aa/abb..bba/abbccbba/abb..bba/aa....aa", c);
      s.stamp("head", "outer", "front", 1, 0, "ab..ba", c);
      s.stamp("head", "outer", "back", 1, 0, "ab..ba/.b..b.", c);
    }
  },
  beret(s, p) {
    s.wrap("head", "outer", 0, 1, silk(p.c(0), -1, 4), { top: true });
    s.stamp("head", "outer", "left", 0, 2, "aaaaaaab/.bbbbbb.", {
      a: dab(p.c(0), 0.5),
      b: dab(p.c(0), 0.8),
    });
    s.stamp("head", "outer", "top", 3, 3, "ab/ba", {
      a: dab(p.c(1, LACE), 0),
      b: dab(p.c(1, LACE), 0.4),
    });
  },
  bonnet(s, p) {
    s.wrap("head", "outer", 0, 7, silk(p.c(0), 0, 9), {
      faces: ["back", "left", "right"],
      top: true,
    });
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      0,
      "vwvwvwvw/w......v/v......w/w......v/v......w/w......v/v......w",
      { w: dab(LACE, 0), v: dab(LACE, 0.55) },
    );
    W.bow(s, { c: () => p.c(1), has: (...w) => w.includes("neck") });
  },
  hood(s, p) {
    const m = cloth(p, 0, 11);
    s.wrap("head", "outer", 0, 7, m, { top: true });
    s.stamp("head", "outer", "front", 1, 2, "------/------/------/------/------/------", {});
    s.stamp("head", "outer", "front", 1, 2, "ff..ff", { f: dab(p.c(0), 0.6) });
    const kind = p.one(["bunny", "kitty", "bear", "lamb", "drake", "star", "frog"]);
    if (kind) ear(s, kind, p.c(0), p.c(1, "#ffc2d1"));
  },
  cap(s, p) {
    s.wrap("head", "outer", 0, 2, cloth(p, -1, 5), { top: true });
    s.wrap("head", "outer", 2, 2, (q) => dab(p.c(1, p.c(0)), mod(q.x, 2) ? 0 : 0.35));
    if (p.has("pom"))
      s.stamp("head", "outer", "top", 2, 2, ".ab./abbb/bbbc/.bc.", {
        a: dab(p.c(1, LACE), 0),
        b: dab(p.c(1, LACE), 0.2),
        c: dab(p.c(1, LACE), 0.7),
      });
    print(s, p, "head", "front", 0, 2);
  },
  sunhat(s, p) {
    s.wrap("head", "outer", 0, 1, silk(p.c(0), -1, 4), { top: true });
    s.wrap("head", "outer", 1, 1, silk(p.c(1)));
    s.wrap("head", "outer", 2, 2, (q) => dab(p.c(0), mod(q.x, 3) ? 0 : 0.4));
    s.stamp("head", "outer", "front", 5, 0, "f.f/.y./f.f", {
      f: dab(p.c(1), 0),
      y: dab("#ffe08a", 0.2),
    });
  },
  crown(s, p) {
    s.wrap("head", "outer", 1, 1, silk(p.c(0, "#ffe08a")));
    s.stamp("head", "outer", "front", 1, 0, "a.aa.a/abggba", {
      a: dab(p.c(0, "#ffe08a"), 0),
      b: dab(p.c(0, "#ffe08a"), 0.7),
      g: dab(p.c(1, "#ff9db5")),
    });
  },
  flowers(s, p) {
    const f = [p.c(0), p.c(1, p.c(0)), p.c(2, p.c(0))];
    s.wrap("head", "outer", 0, 1, (q) => {
      const n = mod(q.x, 3);
      const c = f[mod(Math.floor(q.x / 3), 3)];
      return q.y === 0
        ? n === 1
          ? dab(c, 0)
          : n === 0
            ? dab(c, 0.5)
            : null
        : n === 2
          ? dab("#a5d6a0", 0.6)
          : n === 1
            ? dab("#ffe9a8", 0)
            : dab(c, 0.3);
    });
  },
  clips(s, p) {
    s.stamp("head", "outer", "front", 5, 1, "ab/ba", {
      a: dab(p.c(0), 0),
      b: dab(p.c(1, p.c(0)), 0.4),
    });
    s.stamp("head", "outer", "left", 1, 2, "ab", {
      a: dab(p.c(1, p.c(0)), 0),
      b: dab(p.c(0), 0.4),
    });
  },
  ears(s, p) {
    ear(
      s,
      p.one(["bunny", "kitty", "bear", "lamb", "drake", "star", "frog", "deer", "fox"]),
      p.c(0),
      p.c(1, "#ffc2d1"),
    );
  },
  headset(s, p) {
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 2, 3, ".aa./abba/abba/.aa.", {
        a: dab(p.c(0), 0.2),
        b: dab(p.c(1), 0.1),
      });
    s.stamp("head", "outer", "top", 0, 4, "aaaaaaaa", { a: dab(p.c(0), 0.2) });
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 3, 0, "aa/aa/aa", { a: dab(p.c(0), 0.4) });
  },
  scarf(s, p) {
    s.wrap("body", "outer", 0, 1, cloth(p, -2, 3), { top: true });
    s.stamp("body", "outer", p.has("behind") ? "back" : "front", 5, 2, "aa/aa/aa/bb/c.", {
      a: dab(p.c(0), 0.3),
      b: dab(p.c(1, LACE), 0.1),
      c: dab(p.c(1, LACE), 0.6),
    });
  },
  collar(s, p) {
    s.stamp("body", "outer", "front", 0, 0, "awwaawwa/wwwaawww/.vv..vv.", {
      w: dab(p.c(0), 0),
      a: dab(p.c(0), 0.4),
      v: dab(p.c(0), 0.7),
    });
    s.stamp("body", "outer", "back", 0, 0, "wwwwwwww/wwwwwwww/vwvwvwvw", {
      w: dab(p.c(0), 0),
      v: dab(p.c(0), 0.7),
    });
  },
  vest(s, p) {
    const m = cloth(p, 0, 12);
    s.wrap("body", "outer", 0, 10, (q) =>
      q.face === "front" && q.y < 3 && Math.abs(q.fx - 3.5) < 3 - q.y ? null : m(q),
    );
    band(s, "body", "outer", 11, p.c(0), false);
    print(s, p, "body", "front", 4, p.colors.length > 2 ? 2 : 1);
  },
  wings(s, p) {
    const c = {
      a: dab(p.c(0), 0),
      b: dab(p.c(0), 0.4),
      c: dab(p.c(1, p.c(0)), 0.3),
      d: dab(p.c(1, p.c(0)), 0.8),
    };
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      p.has("fairy")
        ? "ac....ca/aac..caa/abcaacba/.abccba./..acca../.abccba./.ac..ca."
        : p.has("bat")
          ? "a......a/aa.aa.aa/abaaaaba/ab.aa.ba/b..bb..b"
          : "aab..baa/aaabbaaa/baaccaab/bbaccabb/.bbaabb./..bbbb..",
      c,
    );
    s.stamp("arms", "outer", "back", 0, 0, p.has("fairy") ? ".ca/caa/.ab" : ".aa/aab/bb.", c);
  },
  tail(s, p) {
    s.stamp(
      "body",
      "outer",
      "back",
      2,
      7,
      p.has("puff") ? ".aa./aaab/aabb/.bb." : ".aa./aaab/aabb/bccb/.cc.",
      { a: dab(p.c(0), 0), b: dab(p.c(0), 0.4), c: dab(p.c(1, LACE), 0.1) },
    );
  },
  bag(s, p) {
    const c = {
      a: dab(p.c(0), 0.1),
      b: dab(p.c(0), 0.6),
      s: dab(p.c(1), 0.4),
      w: dab(LACE, 0),
      k: parse("#6b4a6e"),
    };
    s.stamp(
      "body",
      "outer",
      "back",
      1,
      2,
      p.has("face")
        ? "a....a/aaaaaa/aaaaaa/akaaka/aawwaa/aaaaaa/bbbbbb"
        : ".ssss./aaaaaa/abbbba/aaaaaa/aassaa/aaaaaa/bbbbbb",
      c,
    );
    s.stamp("body", "outer", "front", 1, 0, "s....s/s....s/s....s/s....s", c);
  },
  mitts(s, p) {
    s.wrap("arms", "outer", 9, 11, silk(p.c(0), 7, 12), { bottom: true });
    if (p.colors[1]) s.wrap("arms", "outer", 9, 9, (q) => dab(p.c(1), mod(q.x, 2) ? 0 : 0.4));
  },
  halo(s, p) {
    s.stamp("head", "outer", "top", 1, 1, ".aaaa./a....a/a....a/a....a/a....a/.aaaa.", {
      a: dab(p.c(0, "#ffe9a8"), 0),
    });
  },
  back(s, p) {
    p.words.push("behind");
    print(s, p, "body", "back", 3, 0);
  },
  pet: critter,
};

function ear(s, kind, c, inner) {
  const P = {
    a: dab(c, 0),
    b: dab(c, 0.4),
    i: dab(inner, 0.2),
    y: dab(inner, 0.1),
    z: dab(inner, 0.7),
  };
  const top = (x, z, r) => s.stamp("head", "outer", "top", x, z, r, P);
  if (kind === "bunny") {
    top(1, 1, "ab..ba/ai..ia/ai..ia/ai..ia/ai..ia/ab..ba");
    s.stamp("head", "outer", "back", 1, 0, "ab..ba/ab..ba/.b..b.", P);
  }
  if (kind === "kitty" || kind === "fox") {
    top(0, 4, "ab....ba/ai....ia");
    s.stamp("head", "outer", "front", 0, 0, "ai....ia/a......a", P);
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, f === "left" ? 0 : 5, 0, f === "left" ? "aab" : "baa", P);
  }
  if (kind === "bear") {
    top(0, 3, "ab....ba/ai....ia/ab....ba");
    for (const f of ["left", "right"]) s.stamp("head", "outer", f, 2, 0, "aaab/.bb.", P);
  }
  if (kind === "lamb") {
    for (const f of ["left", "right"]) s.stamp("head", "outer", f, 2, 2, "aaaa/aiia/.bb.", P);
    top(1, 2, "ab.ab./b.ab.a/.ab.ab");
  }
  if (kind === "drake") {
    top(1, 3, "y....y/y....y/z....z");
    top(3, 0, "yy/../yy/../yy");
    s.stamp("head", "outer", "back", 3, 0, "yy/../yz/../zz", P);
  }
  if (kind === "star") {
    top(3, 2, "yy/yy/yy");
    s.stamp("head", "outer", "front", 3, 0, "yy", P);
    top(1, 3, "y....y");
  }
  if (kind === "frog") {
    s.stamp("head", "outer", "front", 0, 0, "aab..baa/akb..bka".replaceAll("k", "z"), {
      ...P,
      z: parse("#6b4a6e"),
    });
    top(0, 5, "aab..baa/aab..baa/aab..baa");
  }
  if (kind === "deer") {
    top(1, 1, "y....y/yy..yy/.y..y./yy..yy/.z..z.");
    for (const f of ["left", "right"]) s.stamp("head", "outer", f, 1, 2, "aaia/.bb.", P);
  }
}

// Sweet creatures: a face low on a big round head, and one thing that makes each itself.
const PETS = {
  bunny: { ear: "bunny", tummy: 1, tail: "puff" },
  kitty: { ear: "kitty", tummy: 1, tail: "long", whisk: 1 },
  cub: { ear: "bear", tummy: 1, muzzle: 1 },
  lamb: { ear: "lamb", wool: 1 },
  unicorn: { ear: "kitty", horn: 1, mane: 1 },
  fawn: { ear: "deer", spots: 1, tummy: 1 },
  seal: { muzzle: 1, tummy: 1, whisk: 1 },
  duckling: { bill: 1, tuft: 1 },
  hamster: { ear: "bear", patch: 1, tummy: 1, cheeks: 1 },
  drake: { ear: "drake", tummy: 1, wings: 1 },
  frog: { ear: "frog", tummy: 1, wide: 1 },
  axolotl: { gills: 1, tummy: 1, wide: 1 },
  jelly: { drape: 1, spots: 1 },
  berry: { leaf: 1, seeds: 1 },
  cupcake: { frost: 1, pleats: 1 },
  cone: { frost: 1, waffle: 1 },
  macaron: { cream: 1 },
  donut: { frost: 1, sprinkles: 1 },
  star: { ear: "star", twinkle: 1 },
  cloud: { wool: 1, rain: 1 },
  moon: { crescent: 1, twinkle: 1 },
  peach: { leaf: 1, blushy: 1 },
  tea: { cream: 1, steam: 1 },
  floss: { wool: 1, swirl: 1 },
  fox: { ear: "fox", patch: 1, tail: "long", tummy: 1 },
  whale: { tummy: 1, spout: 1, wide: 1 },
  bee: { hoops: 1, wings: 1, tuft: 1 },
  ghost: { drape: 1 },
  slime: { drape: 1, twinkle: 1, wide: 1 },
  mochi: { leaf: 1, cheeks: 1 },
};
function critter(s, p) {
  const n = p.one(Object.keys(PETS));
  const T = PETS[n];
  if (!T) throw new Error(`${s.id}: no such pet`);
  const [a, b, c] = [p.c(0), p.c(1, LACE), p.c(2, "#ff9db5")];
  s.skin = dab(a);
  for (const q of ["head", "body", "arms", "legs"])
    s.wrap(
      q,
      "base",
      0,
      11,
      T.mane || !p.has("fade")
        ? silk(a, 0, q === "head" ? 10 : 13)
        : cloth({ c: (i, d) => p.colors[i] ?? d, one: () => "fade" }),
      { top: true, bottom: true },
    );
  const u = (q) => q.x + 48;
  if (!T.pleats && !T.waffle && !T.hoops)
    for (const q of ["arms", "legs"])
      s.wrap(
        q,
        "base",
        8,
        11,
        (k) => (k.y === 8 && k.x % 2 ? null : dab(b, 0.05 + (k.y - 8) * 0.14)),
        { bottom: true },
      );
  if (T.tummy)
    s.stamp(
      "body",
      "base",
      "front",
      1,
      2,
      ".bbbb./bbbbbb/bbbbbb/bbbbbb/bbbbbb/bbbbbb/bbbbbb/.bbbb.",
      { b: silk(b, 0, 14) },
    );
  if (T.patch)
    s.stamp("head", "base", "front", 0, 5, "b......b/bbb..bbb/bbbbbbbb", { b: dab(b, 0.2) });
  if (T.muzzle) s.stamp("head", "base", "front", 2, 5, ".bb./bbbb/bbbb", { b: dab(b, 0.1) });
  if (T.hoops)
    for (const q of ["body", "arms", "legs"])
      s.wrap(q, "base", 0, 11, (k) => (k.y % 4 > 1 ? dab(b, 0.3 + k.y * 0.03) : null));
  if (T.spots)
    for (const q of ["body", "arms", "legs"])
      s.wrap(q, "base", 0, 11, (k) =>
        k.face !== "front" && mod(u(k) * 3 + k.y * 2, 11) === 0 ? dab(b, 0) : null,
      );
  if (T.seeds)
    for (const q of ["head", "body", "arms", "legs"])
      s.wrap(q, "base", 1, 11, (k) =>
        !(q === "head" && k.face === "front") && mod(u(k), 3) === mod(k.y, 6) / 3
          ? dab(b, 0)
          : null,
      );
  if (T.sprinkles)
    for (const q of ["body", "arms"])
      s.wrap(q, "base", 0, 7, (k) => {
        const h = mod(u(k) * 7 + k.y * 5, 11);
        return k.y === 7 && mod(u(k), 3)
          ? null
          : h === 0
            ? dab(b, 0)
            : h === 4
              ? dab("#ffe08a", 0)
              : h === 7
                ? dab("#a8dcf0", 0)
                : dab(c, 0.15 + k.y * 0.04);
      });
  if (T.pleats)
    for (const q of ["body", "legs"])
      s.wrap(q, "base", q === "body" ? 5 : 0, 11, (k) => dab(b, mod(k.x, 2) ? 0.15 : 0.65), {
        bottom: true,
      });
  if (T.waffle)
    for (const q of ["body", "legs"])
      s.wrap(
        q,
        "base",
        q === "body" ? 3 : 0,
        11,
        (k) => dab(b, mod(u(k) + k.y, 4) === 0 || mod(u(k) - k.y, 4) === 0 ? 0.8 : 0.2),
        { bottom: true },
      );
  if (T.cream) {
    s.wrap("body", "outer", 5, 6, (k) => dab(b, mod(k.x, 2) ? 0 : 0.3));
    for (const q of ["arms", "legs"])
      s.wrap(q, "outer", q === "arms" ? 8 : 9, q === "arms" ? 8 : 9, (k) =>
        dab(b, mod(k.x, 2) ? 0 : 0.3),
      );
    s.wrap("head", "outer", 1, 1, (k) => dab(b, mod(k.x, 2) ? 0 : 0.3));
  }
  if (T.frost) {
    s.wrap(
      "head",
      "outer",
      0,
      2,
      (k) =>
        k.y === 2 && mod(k.x, 3) === 0 ? null : dab(c, 0.05 + (mod(k.x + k.y * 2, 4) ? 0.1 : 0.45)),
      { top: true },
    );
    s.stamp("head", "outer", "top", 3, 3, "ab/ba", {
      a: dab("#ff7f9c", 0),
      b: dab("#ff7f9c", 0.7),
    });
    s.wrap("head", "outer", 0, 1, (k) => {
      const h = mod(u(k) * 5 + k.y * 3, 11);
      return h === 0 ? dab(b, 0) : h === 4 ? dab("#a8dcf0", 0) : null;
    });
  }
  if (T.wool) {
    const f = (k) =>
      mod(k.x + (k.y >> 1), 4) === 3 && k.y % 2
        ? null
        : dab(T.swirl && mod(k.x + k.y, 6) < 3 ? b : a, mod(k.x + (k.y >> 1) * 2, 4) < 2 ? 0 : 0.3);
    s.wrap("head", "outer", 0, 1, f, { top: true });
    s.wrap("head", "outer", 2, 6, f, { faces: ["back", "left", "right"] });
    s.wrap("body", "outer", 0, 10, f, { top: true });
    for (const q of ["arms", "legs"]) s.wrap(q, "outer", 0, 5, f, { top: true });
  }
  if (T.drape) {
    const f = (k) => {
      const h = k.part === "head" ? 3 : k.part === "legs" || k.part.startsWith("leg") ? 9 : 11;
      return k.part === "head"
        ? null
        : k.y > h - [0, 2, 1, 3][mod(k.x, 4)]
          ? null
          : blend(dab(a, fall(k) * 0.7), dab(b, 0.3), k.y / 16);
    };
    for (const q of ["body", "arms", "legs"]) s.wrap(q, "outer", 4, 11, f);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (k) => (k.face === "front" ? null : k.y > 6 - mod(k.x, 2) ? null : dab(a, 0.05 + k.y * 0.05)),
      { top: true },
    );
  }
  if (T.mane) {
    const m = [b, c, p.c(3, "#bfe3ff")];
    s.wrap(
      "head",
      "outer",
      0,
      6,
      (k) => dab(m[mod(Math.floor((k.fx + k.y) / 2), 3)], 0.1 + k.y * 0.05),
      { faces: ["back"], top: true },
    );
    s.stamp("head", "outer", "front", 1, 0, "abcabc/.bcab.", {
      a: dab(m[0]),
      b: dab(m[1]),
      c: dab(m[2]),
    });
    s.stamp("body", "outer", "back", 2, 0, "abca/bcab/cabc/.bca/.cab/..b.", {
      a: dab(m[0]),
      b: dab(m[1]),
      c: dab(m[2]),
    });
  }
  if (T.horn)
    s.stamp("head", "outer", "front", 3, 0, "gh/hg", {
      g: dab("#ffe9a8", 0),
      h: dab("#ffe08a", 0.6),
    });
  if (T.gills)
    for (const f of ["left", "right"])
      s.stamp(
        "head",
        "outer",
        f,
        f === "left" ? 1 : 0,
        1,
        f === "left"
          ? "c..c..c/bc.bc.b/.bc.bc./c.bc..c/.c..c.."
          : "c..c..c/b.cb.cb/.cb.cb./c..cb.c/..c..c.",
        { c: dab(c, 0), b: dab(c, 0.6) },
      );
  if (T.leaf) {
    s.stamp("head", "outer", "top", 1, 1, "g..g.g/.gggg./ggssgg/.ggsg./g.gg.g/..g..g", {
      g: dab("#a5d6a0", 0.3),
      s: dab("#8cbf88", 0.9),
    });
    s.stamp("head", "outer", "front", 1, 0, "g.gg.g", { g: dab("#a5d6a0", 0.6) });
  }
  if (T.blushy)
    for (const q of ["head", "body"])
      s.wrap(q, "base", 0, 11, (k) => (k.face === "left" ? dab(c, 0.2 + k.y * 0.04) : null));
  if (T.rain)
    s.stamp("body", "outer", "front", 1, 3, "d..e.d/.e..d./d..d.e", {
      d: dab("#a8dcf0", 0.3),
      e: dab("#ffb3c6", 0.2),
    });
  if (T.twinkle)
    for (const q of ["body", "arms", "legs", "head"])
      s.wrap(q, "base", 1, 10, (k) =>
        !(q === "head" && k.face === "front") && mod(u(k) * 5 + k.y * 7, 23) === 0
          ? dab(b, 0)
          : null,
      );
  if (T.crescent) {
    s.wrap("head", "outer", 0, 7, silk(b, 0, 12), { faces: ["right", "back"], top: true });
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      0,
      "bbbbbbb./bb....../b......./b......./b......./b......./bb....../bbbbbbb.",
      { b: dab(b, 0.15) },
    );
  }
  if (T.spout) s.stamp("head", "outer", "top", 2, 3, "d..d/.dd./.dd.", { d: dab("#e4f7ff", 0) });
  if (T.steam) s.stamp("head", "outer", "top", 2, 2, "s..s/.ss./s..s", { s: dab(LACE, 0) });
  if (T.tuft)
    s.stamp("head", "outer", "top", 2, 4, "a.a./.ab.", {
      a: dab(T.hoops ? b : c, 0),
      b: dab(T.hoops ? b : c, 0.5),
    });
  if (T.wings)
    W.wings(s, {
      c: (i) => [T.hoops ? "#eefaff" : c, LACE][i],
      has: (...w) => w.includes("fairy"),
    });
  if (T.tail)
    W.tail(s, { c: (i) => [a, b][i], has: (...w) => T.tail === "puff" && w.includes("puff") });
  if (T.ear) ear(s, T.ear, a, T.ear === "fox" ? b : c);
  const k = {
    k: parse("#5a3f66"),
    w: [255, 255, 255],
    p: dab("#ff9db5", 0.35),
    n: dab("#f07a98", 0.6),
    m: parse("#a5587c"),
    y: dab("#ffc46b", 0.3),
    z: dab("#ffc46b", 0.9),
    v: dab(a, 0.95),
  };
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    T.wide ? "......../kw....kw/kk....kk/.pmmmmp." : ".kw..kw./.kk..kk./.kk..kk./p......p",
    k,
  );
  if (T.bill) s.stamp("head", "outer", "front", 2, 5, ".yy./yyyy/.zz.", k);
  else if (!T.wide) s.stamp("head", "base", "front", 3, 6, T.ear && !T.wool ? "nn/mm" : "mm", k);
  if (T.cheeks)
    s.stamp("head", "outer", "front", 0, 5, "cc....cc/cc....cc", { c: dab("#ffc2d1", 0.2) });
  if (T.whisk) s.stamp("head", "outer", "front", 0, 6, "v......v", k);
}

function draw(s, { who, wear }) {
  const tone = who.one(Object.keys(TONE));
  if (tone) {
    s.skin = parse(TONE[tone]);
    const c = spray(TONE[tone]);
    for (const q of ["head", "body", "arms", "legs"])
      s.wrap(
        q,
        "base",
        0,
        11,
        (k) =>
          c(
            q === "head"
              ? k.face === "front"
                ? 0.18 + (k.y > 6 ? 0.15 : 0)
                : 0.4
              : fall(k) * 0.8 + 0.1,
          ),
        { top: true, bottom: true },
      );
    face(s, who);
  }
  for (const p of wear) {
    if (!W[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    W[p.name](s, p);
    if (["dress", "jumper", "tee", "blouse"].includes(p.name)) s.dressed = true;
  }
}

const CAST = `
Strawberry Milk | s girl food | milk #e8788f | hair twins #ffb7c9 #fff1e0 #ff8fa3; dress #ffc4d2 #fff #ff8fa3 lace layers strawberry; socks #fff frill; shoes #ff9db5 strap; bow #ff8fa3
Cloud Shepherd | c boy sky | petal #7aa8e8 sleepy | hair cloudy #cfe4ff #f4ecff; jumper #fffaf0 big high cloud #bcdcff #dcecff; bottoms #a9c6ee; shoes #fff6e6 boots fur #fff; scarf #d9c8f5 #fff; wings #fff #dbeaff
Lavender Tea | c girl tea | almond #9a78d8 dreamy | hair petal #7a5a86 #c9a8ec; blouse #fff4ee; skirt #cdb4f0 #fff mid tiers; bow #b99ae6 neck; beret #c3a6ec #ffe9a8; socks #fff; shoes #a98ad0 strap
Peach Fuzz | c neutral fruit | | pet peach #ffc9a8 #fff #ff9f94; overalls #a8d8a8 #fff short puffy; collar #fff6ea; mitts #ff9f94 #fff; back sprig #ffb3c6
Melon Soda Float | c girl food | honey #6cc49a wink grin | hair drills #a8e6c4 #fff3c9 #ff8fa3; dress #b9ecd2 #ff9db5 #fff ribbon cherry #ff8fa3; socks #fff tall; shoes #ff9db5 boots; crown #fff2b8
Little Astronomer | c boy night | cocoa #f0c860 starry | hair halo #6a5486 #a68fd0; cardigan #8f8fd0 #ffe9a8 moon; bottoms #6f74b8 shorts; collar #fff; socks #ffe9a8 tall; shoes #6f74b8; clips #ffe08a
Honey Bee Nap | c animal nature | | pet bee #ffe08a #a87c5a; scarf #fff #ffc46b
Rose Tutor | s girl flowers | mocha #e88aa0 glasses #f2b0b8 | hair odango #8a5a5e #d89098; jumper #f7c4c8; skirt #d8a0b0 #fff long gingham; socks #fff; shoes #b87a88 bows #fff; back flower #fff #ffe08a
Sugar Prince | c boy fantasy | petal #88b8e8 cool | hair princely #ffe9b0 #ffd0a8; coat #d0bcf8 #ffe9a8 poms star #ffe08a; bottoms #fff; shoes #b8ccf0 boots; crown #ffe08a #88b8e8; bow #fff neck
Marshmallow Lamb | c animal | | pet lamb #ffd6dc #fff4ec #f59ab4; overalls #98c4ec #ffe08a cloud #fff #fff; bow #b9e4f0 neck; back heart #ffb3c6
Mint Chip | c girl food | milk #58b090 | hair bob #b4e8d4 #dff7ee #8a6a5a; jumper #c4f0de #8a6a5a sprinkles big high; skirt #8a6a5a #c4f0de; socks #fff #b4e8d4 stripes tall; shoes #8a6a5a big; cap #c4f0de #fff pom; back cone #ffd0dc #f0c48a
Honey Toast | c boy food | honey #b07a48 happy | hair fluff #c98f5c #f0c88c; jumper #ffe7b0 big rabbit #fff #ffc4d0; bottoms #d8a878; shoes #fff4dc bunny; scarf #ffb98a #fff; back sun #ffcf70 #fff0c0
Bluebell Fawn | c animal flowers | | pet fawn #d8b49c #fff4ea #b4a4e8; flowers #b0a4f0 #cfe0ff #fff; bow #b0a4f0 neck; back flower #b0a4f0 #ffe9a8
Ballet Shoes | s girl dance | cocoa #c87a94 | hair odango #5c4048 #7a5460; dress #ffd4dd #fff #ffb0c0 straps ribbon; tutu #ffe0e8 #fff; socks #fff0f2 tall; shoes #ffb0c0 strap; clips #ffb0c0 #fff
Night Light | c boy night | peach #8a7ad8 sleepy | hair tuft #a898e0 #d4c8f8; jumper #b8c4f4 #ffe9a0 starry high; bottoms #b8c4f4 #ffe9a0 starry; shoes #fff bunny; cap #b8c4f4 #ffe9a0 #ffe9a0 pom; back moon #ffe08a
Cotton Candy Cat | c animal food | | pet kitty #ffc6de #fff #a8dcf4 fade; socks #a8dcf4 #fff stripes tall; bow #a8dcf4; skirt #a8dcf4 #fff; back candy #a8dcf4 #ff9fc4
Lemon Chiffon | c girl fruit | almond #e0b030 round | hair waterfall #f0dc88 #fff6d0; dress #fff0a0 #fff #ffdc60 mid layers lace pear #ffd84a; socks #fff ankle frill; shoes #ffd84a strap; sunhat #fff4c8 #ffdc60
Sea Glass | c boy sea | honey #4ab8b0 cool | hair swept #88d8d0 #d0f4e8; tee #e4faf4 #a0e0d8 stripes shell #ffc4b0; bottoms #a0d0e8 shorts; socks #fff ankle; shoes #ffd0b8;; back whale #8cc4ec #fff
Plum Blossom | c girl flowers | petal #b0507c dreamy | hair petal #6c4a68 #b078a0; coat #f6c8d8 #fff long flower #e87ca0 #ffe08a; bottoms #a87898; shoes #a87898 boots; clips #ff9fbc #fff; mitts #fff #f6c8d8
Baby Seal | c animal sea winter | | pet seal #dfe8f4 #b8cce4 #a8c4dc; vest #ffd0b8 #fff stripes; scarf #a8ccf0 #fff stripes; back fish #a8ccf0 #ffc4b0
Tea Party Host | c boy tea | mocha #78b878 | hair dreads #5a4044 #8a6070 #ffe08a; blouse #fff8ec; vest #a8d8b0 #fff8ec argyle; bottoms #c8a890; bow #78b48a neck; socks #fff; shoes #8a6a58; back tea #fff #a8d8b0
Rainy Window | s girl weather | milk #6890c8 crying | hair jelly #90b0dc #c8dcf4; coat #b4ccec #e8f2ff drop #fff #fff; bottoms #7c98c4; shoes #ffe08a boots; hood #b4ccec #fff frog
Sherbet Swirl | c girl food | honey #f08858 starry | hair drills #ffbe98 #ffd8e4 #fff; dress #ffd0b0 #ff9f98 #ffe9a8 fade layers; socks #ffe9a8 #ff9f98 candy tall; shoes #ff9f98 strap; crown #ffe08a #ff9f98; bow #ff9f98 waist
Meadow Bunny | c animal nature | | pet bunny #f4e4d0 #fff; overalls #a8d0a0 #ffe08a short flower #ffb8c8 #ffe08a; flowers #ffd0dc #fff #ffe9a8; back heart #fff
Pistachio | c boy food | cocoa #88a850 grin | hair puffs #6a4c48 #8a6458; jumper #d4e8a8 #a8c878 tiers big; bottoms #c8a488 wide; shoes #fff; cap #a8c878 #fff; back sprig #fff
Lilac Fairy | c girl fantasy | milk #a068d0 sparkle | hair waterfall #d4b8f4 #ffd0ea; dress #dcc4f8 #c4e8ff #ffd0ea straps layers petals; wings #e4f4ff #dcc4f8 fairy; flowers #ffd0ea #fff #dcc4f8; shoes #c8a8f0 bows #fff
Baker Bear | c animal food | | pet cub #d8a880 #fff0dc; apron #fff #ffb0b8 heart #ff9fae; cap #fff #ffe0e4; bow #ffb0b8 neck
Star Ferry | c boy sky | almond #f0b840 starry | hair swept #7a6cac #b0a0e0; capelet #8890d8 #ffe08a long star #ffe08a; jumper #e4e4fc; bottoms #6c74b8; shoes #ffe08a boots; crown #ffe08a #fff
Hydrangea | s girl flowers | petal #6888e0 shy | hair cloudy #a8b8f4 #e0c0f4; dress #b8c8fa #e0c8fa #fff petals sleeves mid ribbon; flowers #a8c0ff #d8b8f8 #fff; socks #fff; shoes #8898dc strap
Mochi | c food neutral | | pet mochi #c8e6b4 #fff4ec; bottoms #98b8e4 wide; collar #ffe490; scarf #ffc8d4 #fff; back rabbit #ffc8d4 #fff
Ribbon Dancer | c girl dance | almond #d06080 happy | hair pony #a05868 #e898a8 #ffe08a; blouse #fff #ffb8c8; bottoms #ffb8c8 #ff98b0 fade wide; bow #ff98b0 waist; shoes #fff strap; clips #ff98b0 #ffe08a
Vanilla Knight | c boy fantasy | milk #90a8c8 cool | hair crop #f8e8b8 #fff4d8; coat #fff6e4 #f0d088 long poms; capelet #ffdce4 #fff heart #ff9fb0; bottoms #d8d0e8; shoes #e8d8c0 boots; mitts #fff #f0d088
Goldfish Bowl | s girl sea | honey #e88848 round | hair twins #ffb878 #ffe4c4 #fff; dress #c8ecfc #fff #ffb078 lace fish #ff9f60 #ffd0a0; socks #fff frill; shoes #ff9f60; back drop #8cd0f0
Marsh Frog | c animal nature | | pet frog #c0e4a8 #fff8dc; overalls #90c4a0 #ffe08a; sunhat #fff0c8 #ffb8c8; back drop #a8dcf0
Pillow Fort | c neutral night | cocoa #b890d8 sleepy | hair halo #58444c #7c6070; jumper #ffd8e0 #fff hearts-all big; bottoms #ffd8e0 #fff hearts-all; shoes #d8c4f4 bunny;; back cloud #fff #d8c4f4
Apricot Scarf | c boy autumn | peach #a87848 | hair mop #d09868 #f0c898; coat #f0c8a0 #fff4e4; scarf #ff9f78 #fff; bottoms #b89888; shoes #a87c68 boots; mitts #ff9f78; back sprig #ff9f78
Ice Cream Van | c food neutral | | pet cone #ffe0ea #f0c890 #c8f0e0; bow #ff9fb4 neck; back cone #ff9fb4 #fff
Sakura Rain | c girl flowers | petal #d87898 dreamy | hair petal #f4b8c8 #fff0f4; cardigan #fff #ffb8c8 flower #ffa0b8 #ffe08a frill; dress #ffc4d4 #ff9fb8 petals mid; socks #fff tall; shoes #b08090 strap; clips #ff9fb8 #ffe08a
Duckling Pond | c animal nature | | pet duckling #ffec98 #fff #ffc858; overalls #98c4f0 #fff short; collar #b8e0f4; bag #b8e0f4 #fff; shoes #ffb868
Moth Collector | c boy night | almond #b8a070 glasses #a08868 | hair cloudy #988878 #d0c0a8; vest #d8c8a8 #f4ecd8 argyle; blouse #fff8e8; bottoms #a89880; shoes #887868; wings #f0e4c8 #c8b090; bow #a89880 neck
Bubblegum Rocker | c girl music | milk #e85898 fang | hair side #ff9fcc #a8e4ff; tee #fff #ff9fcc note #ff78b4 #a8e4ff; skirt #5e5474 #ff9fcc; socks #a8e4ff #fff stripes tall; shoes #5e5474 big; headset #a8e4ff #ff9fcc; back bowlet #ff78b4 #fff
Moon Rabbit | c animal night | | pet bunny #dcd8f4 #fff; capelet #8c88c8 #ffe9a8 long moon #ffe9a8; bow #ffe9a8 neck
Peppermint Prince | c boy winter food | mocha #58b8a0 grin | hair tuft #6a4c50 #906870; coat #fff #ff98a0 candy long; bow #ff98a0 neck; bottoms #b8ecd8; shoes #ff98a0 boots; crown #b8ecd8 #ff98a0
Milk Tea | s girl tea | almond #a07050 cat | hair bob #a87c60 #e8d0b0; hood #f0dcc0 #ffd0c0 bear; jumper #f0dcc0 tea #c89870 #fff big; skirt #c89c78 #f0dcc0 gingham; socks #fff slouch; shoes #a87c60; tail #f0dcc0 #fff puff
Snow Globe | c girl winter | petal #80b0e0 starry | hair waterfall #e8f0fc #b8d4f4; coat #c8e0fa #fff poms snow #fff; mitts #fff #c8e0fa; bottoms #e8f0fc; shoes #a8c8ec boots fur #fff; cap #fff #c8e0fa pom
Blueberry Muffin | c food neutral | | pet cupcake #fbe8cc #c8b0e8 #a8a8ec; bow #8888d8 neck; back heart #8888d8
Cherry Pie | c girl food | mocha #d85868 grin | hair puffs #503c44 #704c54; dress #fff #ffb0b0 #f07888 gingham lace ribbon; apron #ffe8c8 #f07888 cherry #f06878; socks #fff ankle; shoes #e87080 strap; bow #f07888
Cloud Nine | c sky neutral | | pet cloud #b8c8f4 #ffd8e8 #c8dcfc; bottoms #ffd0dc #ffe4b0 fade; scarf #ffe9a8 #ffd0a0; shoes #c8dcfc
Forget Me Not | s girl flowers | honey #5890d8 crying | hair plaits #c8a078 #e8d0a8 #80b0f0; dress #a8c8f8 #fff #ffe08a sleeves long dots; collar #fff; flowers #90b8f8 #fff #90b8f8; shoes #a08070; back flower #fff #ffe08a
Dream Diver | c boy sea | almond #58a8d8 round | hair jelly #78a8c8 #b8f0f0; jumper #c8f4f4 #88c8e8 fade whale #fff #68a8d8; bottoms #88a8d8 #b8c8f4 fade; mitts #ffd0c0; shoes #ffd0c0 big; back shell #ffd0c0 #fff
Little Unicorn | c animal fantasy | | pet unicorn #fff6fa #ffc4dc #c8b8f8; tutu #c8b8f8 #ffc4dc; socks #c8b8f8 #fff candy tall; bow #c8b8f8 neck; mitts #ffc4dc
Butter Mochi | c boy food | honey #c89848 shy | hair fluff #f8dc98 #fff0c8; overalls #ffe4a0 #fff cub #e0b078 #fff; tee #fff; socks #fff; shoes #e8c078; cap #ffe4a0 #fff
Rose Quartz | c girl fantasy | cocoa #f090a8 cool | hair waterfall #f0b0c0 #fff; dress #f8c8d0 #e0a0b8 #fff sleeves long fade; crown #ffd8e0 #ff98b0; capelet #fff #f0b0c0; shoes #e0a0b8; back gem #ff98b0 #fff
Pajama Party | c girl night | almond #70b8a8 happy | hair odango #8a6470 #b08898 #a8e0d0; blouse #c8f0e4 #fff; bottoms #c8f0e4 #ffb8c8 hearts-all; shoes #ffb8c8 bunny; clips #ffb8c8 #ffe08a; back bowlet #ffb8c8 #fff
Tiny Dragon | c animal fantasy | | pet drake #a0dcdc #fff4d0 #ffb8a0; bow #ffb8a0 neck; collar #fff
Sugar Skater | s girl winter | petal #a888e0 | hair twins #c8b0ec #f4e0ff #fff; dress #e0d0fa #fff #c0a0f0 sleeves layers; mitts #fff #c0a0f0; socks #fff tall; shoes #c0a0f0 boots fur #fff; ears bear #fff #e0d0fa; back snow #fff
Clover Field | c boy nature | peach #60a868 wink | hair mop #a87c5c #d8b088; overalls #a8d4a8 #ffe08a; blouse #fffbe8; sunhat #f8e4b0 #a8d4a8; shoes #c89c78 boots; scarf #ffd4a8; back sprig #fff #a8d4a8
Peach Slime | c monster neutral | | pet slime #ffd0b8 #ffb0c0 #fff; bow #ff98a8; back heart #fff
Opal | c neutral fantasy | milk #88c8d8 | hair princely #e4e0f8 #c8f0f0; coat #f0f0fc #d0e0f8 long gem #ffc8e0; bottoms #c8d8f0; bow #ffc8e0 neck; shoes #c8d8f0 boots; wings #f8f4ff #ffd8ec fairy; halo #ffe9a8
Hot Cocoa | c boy winter food | cocoa #a86848 sleepy | hair halo #4c3a3c #6c5050; jumper #c89c84 #fff tiers big high tea #fff #ff98a0; bottoms #8a6c64; shoes #fff bunny; scarf #ff98a0 #fff behind; cap #ff98a0 #fff pom
Macaron Tower | c food neutral | | pet macaron #b4e4c8 #fff4dc; bow #ffb8c8; scarf #ffb8c8 #fff; back donut #ffb8c8 #fff
Daisy Chain | c girl flowers | almond #e0a848 grin | hair plaits #e8b878 #fce4b0 #fff; overalls #fff #ffe08a short puffy; tee #ffe490 #fff dots; socks #fff ankle; shoes #ffd060; flowers #fff #fff #ffe490; back sun #fff #ffd060
Candy Clown | c neutral music | milk #e87890 heartcheek happy | hair cloudy #ffb0c4 #a8dcf4; blouse #fff #ffb0c4; overalls #a8dcf4 #ffe08a puffy; socks #ffb0c4 #fff stripes; shoes #ffe08a big; crown #ffe08a #ffb0c4; back star #ffe08a
Sleepy Fox | c animal autumn | | pet fox #f8c49c #fff4e8 #c89078; jumper #fff4e0 #c8d8a8 stripes big; scarf #c8d8a8 #fff; cap #c8d8a8 #fff pom
Swan Song | s girl dance | cocoa #a8b8d0 dreamy | hair odango #e8e4ec #fff; dress #fff #e4ecf8 #c8d8f0 straps layers lace; tutu #fff #e4ecf8; wings #fff #c8d8f0; shoes #f8d8e0 bows #fff; crown #ffe9a8 #c8d8f0
Mermaid Tide | c girl sea fantasy | honey #48b0b8 sparkle | hair waterfall #a8e4e0 #d0b8f4; dress #c0f0ec #d0b8f4 #fff scallops straps long; clips #ffc8d0 #fff; bow #ffc8d0 waist; back shell #ffc8d0 #fff
Paper Lanterns | c boy night | honey #e08058 | hair swept #6c5058 #987078; coat #ffc8a8 #fff0d0 long; bottoms #a87878; bow #e88878 waist; shoes #a87878; back sun #ff9878 #ffe08a
Honeydew | c girl fruit | petal #88b850 cat | hair bob #d0e8a0 #f4fad8; hood #d0ecb0 #fff kitty; dress #e4f8c8 #a8d080 #fff sleeves scallops; socks #a8d080 #fff stripes; shoes #a8d080; tail #d0ecb0 #fff; back drop #a8d080
Jelly Lantern | c sea neutral | | pet jelly #d4d0fc #ffd0ea #a8e4f4; bow #ffd0ea; back drop #fff
Weekend Painter | c boy art | mocha #70a8d0 freckles | hair crop #4c3c40 #6c5458; blouse #fff; overalls #a8c8ec #ffe08a sprinkles; beret #ff98a0 #fff; shoes #ffe08a; bag #ffe08a #ff98a0
Gingham Picnic | s girl summer | almond #c87048 | hair pony #a07058 #d0a080 #ff98a0; dress #ff98a0 #fff #fff gingham mid straps; sunhat #f8e0b0 #ff98a0; socks #fff ankle frill; shoes #c89078 strap; back cherry #f07080
Hamster Wheel | c animal | | pet hamster #f4d0a0 #fff8ec #ffb8c0; tee #b8d8f4 #fff stripes; bottoms #88a8d8 shorts; bag #c8e4f8 #ffe08a face; bow #c8e4f8 neck
Winter Berry | c boy winter | petal #c05870 round | hair fluff #b06068 #e0a0a0; coat #f0a0a8 #fff poms; mitts #fff #f0a0a8; bottoms #a8c8b0; shoes #fff boots fur #f0a0a8; ears lamb #fff #ffd0d8; back snow #fff
Cookie Dough | c boy food | cocoa #b88050 grin | hair dreads #705048 #a07860 #fff; jumper #ecd0a8 #a07858 sprinkles big; bottoms #a8c0d8; shoes #fff #a07858; back rabbit #fff #a07858
Violet Hour | c girl music | mocha #a878e0 wink | hair drills #7c5c98 #b898e0 #ffe08a; blouse #f0e4fc #c8a8f0; skirt #a888d8 #ffe08a starry mid; socks #fff tall; shoes #8868b8 strap; bow #ffe08a neck; back note #a888d8
Bumble Baker | c girl food | honey #d89838 happy | hair bob #6c5048 #a07c60; tee #ffe08a #fff stripes; apron #fff #ffd060 bee #ffd060 #8a6850; skirt #8a6850 #ffe08a; socks #fff ankle; shoes #ffd060; ears deer #ffe08a #8a6850
Whale Watcher | c animal sea | | pet whale #a8ccf0 #fff #ffd0b8; back sun #ffe08a #fff; scarf #ffe08a #fff stripes; mitts #88b0e0
Snapdragon | s girl flowers fantasy | almond #f07858 cool | hair petal #f8a088 #ffd8a8; dress #ffb8a0 #ffe08a #ff8878 fade mid layers; wings #ffd8a8 #ff8878 bat; ears drake #ffb8a0 #ffe08a; tail #ff8878 #ffe08a; shoes #ff8878 boots
Marzipan Pear | c fruit neutral | | pet peach #e8eca0 #fff #c8d878; vest #ffb8a0 #fff gingham; bottoms #a88870 bloomers; mitts #c8d878 #fff; back pear #fff
Soft Robot | c robot neutral | milk #60c0d8 round | hood #d8e4f0 #ffd0dc star; jumper #d8e4f0 #b8c8dc tiers high; bottoms #b8c8dc; mitts #ffd0dc #fff; shoes #ffd0dc big; headset #ffd0dc #ffe9a8; back heart #ff98b0
Fig And Honey | c boy fruit | almond #8860a0 | hair halo #5c4858 #8c6888; cardigan #b898c0 #ffe08a pear #ffd878; tee #fff4dc; bottoms #887098 wide; socks #ffe08a; shoes #685068; beret #ffd878 #fff
Starfish | c sea neutral | | pet star #c8b4f4 #ffe08a #ffd060; bow #ffe08a neck; tutu #ffe9a8 #fff; back shell #ffe08a #fff
Angel Delight | c girl fantasy | mocha #f0c868 happy | hair cloudy #f0dcb0 #fff8e4; dress #fff #ffe4ec #ffd0dc long sleeves lace; halo #ffe08a; wings #fff #ffe4ec; bow #ffd0dc waist; shoes #ffe08a
Strawberry Patch | c fruit neutral | | pet berry #ff9fac #ffe9a8; collar #fff; skirt #a8d8a0 #fff; back flower #fff #ffe08a
Blue Hour | c boy music | petal #7888d0 dreamy | hair side #586090 #98a8e0; jumper #a8b0e4 #fff dots big high; bottoms #586090; scarf #fff #a8b0e4; shoes #fff; headset #fff #ffb8c8; back note #fff
Shaved Ice | s girl summer food | milk #48b0e0 open | hair pony #a8e4fc #ffc8dc #fff; tee #ff98b0 #fff stripes hearts #fff #a8e4fc; bottoms #a8e4fc bloomers; socks #fff ankle; shoes #ff98b0; clips #ffe08a #ff98b0; back cone #a8e4fc #ff98b0
Teapot | c tea neutral | | pet tea #c8dcf4 #fff #ffb8c8; apron #fff #ffb8c8 flower #ffb8c8 #ffe08a
Ghost In Lace | c halloween neutral | | pet ghost #d8ccf8 #a898d8; flowers #c8b0ec #fff #d8c8f4; bow #c8b0ec neck; back moth #c8b0ec #fff
Orchard Prince | c boy fruit fantasy | honey #78a858 cool | hair princely #a87858 #e0b088; vest #c8e0a0 #fff4d0 argyle; blouse #fff; bottoms #a8c080 bloomers; socks #fff tall; shoes #a87858; crown #ffe08a #ff98a0; capelet #ffd0b8 #fff pear #d8e080
Axolotl Spa | c animal sea | | pet axolotl #ffd0dc #fff4f4 #ff98b8; coat #fff #a8e0e8 long; cap #fff #a8e0e8; scarf #a8e0e8 #fff; back drop #a8e0e8
Candle Maker | c girl | cocoa #e0a060 glasses #ffe08a | hair plaits #8a6458 #c89880 #ffe08a; dress #e8d0b8 #fff #ffc888 sleeves long tiers; apron #fff #ffc888; bonnet #fff #ffc888; shoes #a88068
Tulip Bulb | c girl flowers | petal #e07888 round | hair bob #ffa8a0 #ffd8a0; dress #ffb8b0 #ff98a0 #a8d8a0 fade ribbon; ears deer #a8d8a0 #88c088; socks #a8d8a0 tall; shoes #88c088 strap; back flower #ffe08a #ff98a0
Banana Milk | c boy food | peach #d0a030 fang | hair tuft #ffe490 #fffbe0; coat #fff4b8 #fff; hood #fff4b8 #ffe08a; bottoms #fff; shoes #ffe08a big; bag #fff #ffe08a face
Lullaby Harp | s girl music fantasy | almond #c8a0e8 sleepy | hair waterfall #a890b8 #f4d8f0; blouse #f4ecff #ffe9a8; skirt #d8c4f0 #ffe9a8 #fff long starry; capelet #c0a8e4 #fff; crown #ffe08a #fff; shoes #a890b8; back note #ffe9a8
Pear Drop | c boy food | cocoa #a8b848 cool | hair crop #58444a #7c5c60; tee #f0f4b8 #ffd0b8 fade; vest #ffb8a8 #fff pear #e8f090; bottoms #a8b0d8 wide; shoes #fff; headset #ffb8a8 #f0f4b8; back pear #ffb8a8
Snail Mail | c boy nature | honey #a088c8 freckles | hair dreads #8a6870 #c098a8 #fff; coat #d4c8ec #ffe4b0 bee #ffe08a #a87c5a; bag #ffb8b0 #fff; bottoms #a89cc8; shoes #ffe4b0 boots; ears drake #d4c8ec #ffe4b0
Sun Shower | c boy weather | almond #e0a838 grin | hair swept #ffe0a0 #fff4d8; tee #a8dcf4 #fff stripes; overalls #ffe490 #fff short sun #ffb858 #ffe490; socks #fff ankle; shoes #a8dcf4 big; cap #fff #a8dcf4; back cloud #fff #a8dcf4
Fennel The Cat | c animal nature | | pet kitty #c8e0b8 #fff8e0 #ffc8b8; vest #fff #ffd0a8 dots sprig #ff98a8; bow #ffd0a8; mitts #fff
Midnight Snack | c animal night food | | pet cub #a8a0dc #e8e0fc #ffe08a; vest #ffe9b8 #fff moon #a8a0dc; cap #ffe9b8 #fff #a8a0dc pom; back donut #ff9fb4 #fff
Toasted Rice | c boy food | peach #907058 happy | hair mop #604c50 #8c6c70; jumper #fff #a8c8b0 bowlet #ff98a0 high; coat #a8c8b0 #fff rabbit #fff; bottoms #78909c; scarf #fff #a8c8b0; shoes #fff boots
`;

export default cast(CAST, draw);
