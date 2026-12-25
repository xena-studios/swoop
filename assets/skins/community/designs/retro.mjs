// Style 4, retro. The noise tool, and nothing after it: each pixel is the plain colour made a bit
// lighter or darker by chance. No light, no hue change, no folds. Clothes are painted straight
// on the body, and only hair and headgear stand off it.

import { cast, hash, mod, parse } from "../uv.mjs";

const grain = (hex, rough = 0.1) => {
  const c = parse(hex);
  return (q) => {
    const part = q.part.replace(/[RL]$/, "").length;
    const v =
      1 +
      (hash(q.seed, part, q.face.length * 7 + q.face.charCodeAt(0), q.fx * 31 + q.y) * 2 - 1.15) *
        rough;
    return c.map((n) => Math.max(0, Math.min(255, Math.round(n * v))));
  };
};
const fur = (hex) => grain(hex, 0.24);
const TONE = {
  pale: "#e8c0a0",
  pink: "#dca888",
  tan: "#c08c64",
  olive: "#a87850",
  brown: "#8a5c3c",
  dark: "#6a4430",
  deep: "#4c3226",
};

// Icons, seven pixels at most and two colours.
const ICON = {
  square: "aaaa/abba/abba/aaaa",
  cross: ".aa./aaaa/aaaa/.aa.",
  star: "..a../.aaa./aaaaa/.a.a.",
  skull: "aaaa/abba/aaaa/.aa.",
  bolt: "..a/.aa/aa./a..",
  anchor: ".aa./aaaa/.aa./a.a.a".slice(0, 19),
  flame: ".a../.aa./abba/.bb.",
  tree: ".aa./aaaa/aaaa/.bb.",
  pick: "aaaa/a.ba/..b./.b..",
  fish: "aa.a/aaaa/aa.a",
  heart: "a.a/aaa/.a.",
  one: ".a/aa/.a/.a",
  seven: "aaa/..a/.a./.a.",
  nine: "aaa/a.a/aaa/..a/aaa",
  x: "a.a/.a./a.a",
  moon: ".aa/a../a../.aa",
  sun: "a.a.a/.bbb./abbba/.bbb./a.a.a",
  eye: ".aaaa./abbbba/.aaaa.".replace("abbbba", "aabbaa"),
  crown: "a.a.a/aaaaa/ababa",
  leaf: "..aa/.aaa/aaa./b...",
  ball: ".aa./abba/abba/.aa.",
  crate: "aaaaa/abaab/aabba/aaaaa".replace("abaab", "abaaa"),
  arrow: "..a../.aaa./..a../..a..",
  note: ".aa/.a./aa./aa.",
  key: "aa../aaaa/aa.a",
  bug: "a.a/bbb/aba/bbb",
  mushroom: ".aa./abaa/aaba/.bb.",
};
function icon(s, p, k = 1, y = 4) {
  const n = p.one(Object.keys(ICON));
  if (!n) return;
  const w = Math.max(...ICON[n].split("/").map((r) => r.length));
  s.stamp("body", "base", p.has("back") ? "back" : "front", Math.floor((8 - w) / 2), y, ICON[n], {
    a: grain(p.c(k, "#e0dcd0")),
    b: grain(p.c(k + 1, "#403c3c")),
  });
}
function stuff(p, rough) {
  const [a, b, c] = [
    grain(p.c(0), rough),
    grain(p.c(1, "#d8d4c8"), rough),
    grain(p.c(2, "#806030"), rough),
  ];
  const u = (q) => q.x + 48;
  const how = p.one([
    "hoops",
    "stripes",
    "lumber",
    "squares",
    "camo",
    "patchy",
    "split",
    "middle",
    "studs",
    "zigzag",
    "dots",
    "thirds",
    "ragged",
  ]);
  return (
    {
      hoops: (q) => (mod(q.y, 4) < 2 ? a : b)(q),
      stripes: (q) => (mod(u(q), 3) === 0 ? b : a)(q),
      squares: (q) => (mod(Math.floor(u(q) / 2) + Math.floor(q.y / 2), 2) ? a : b)(q),
      lumber: (q) => {
        const n = (mod(u(q), 4) === 0) + (mod(q.y, 4) === 0);
        return (n ? b : a)(q).map((v) => Math.round(v * (n === 2 ? 0.7 : 1)));
      },
      camo: (q) => {
        const v = Math.sin(u(q) * 1.3 + q.y * 0.6) + Math.cos(q.y * 1.1 - u(q) * 0.7);
        return (v > 0.6 ? b : v < -0.7 ? c : a)(q);
      },
      patchy: (q) => (hash(q.seed, Math.floor(u(q) / 3), Math.floor(q.y / 3), 5) > 0.6 ? b : a)(q),
      split: (q) =>
        ((
          q.part === "body"
            ? q.face === "back"
              ? q.fx > 3
              : q.face === "front"
                ? q.fx < 4
                : q.face === "right"
            : q.part.endsWith("R")
        )
          ? a
          : b)(q),
      middle: (q) => (q.y > 3 && q.y < 7 ? b : a)(q),
      studs: (q) => (mod(u(q), 3) === 1 && mod(q.y, 3) === 1 ? b : a)(q),
      zigzag: (q) =>
        (q.y === 5 + (mod(u(q), 4) > 1 ? 1 : 0) - (mod(u(q), 4) === 3 ? 1 : 0) ? b : a)(q),
      dots: (q) => (mod(u(q) + (mod(q.y, 6) > 2 ? 2 : 0), 4) === 0 && mod(q.y, 3) === 0 ? b : a)(q),
      thirds: (q) => [a, b, c][Math.min(2, Math.floor(q.y / 4))](q),
      ragged: (q) => (q.y > q.h - 3 && hash(q.seed, u(q), 9) > 0.5 ? null : a(q)),
    }[how] ?? a
  );
}

const CUTS = {
  short: { f: "22222222", s: "33334455", k: 5 },
  block: { f: "33333333", s: "44444555", k: 6 },
  long: { f: "33222233", s: "88888888", k: 8, down: 5 },
  bob: { f: "33333333", s: "77777777", k: 7 },
  bowl: { f: "33333333", s: "44444444", k: 4 },
  flat: { f: "11111111", s: "22223333", k: 4 },
  parted: { f: "32112344", s: "33344455", k: 6 },
  ring: { f: "", s: "00033344", k: 5, from: 2 },
  tail: { f: "32222223", s: "33344455", k: 5, tail: 1 },
  wild: { f: "43234324", s: "55666777", k: 8 },
  pigtails: { f: "33222233", s: "44455555", k: 6, pig: 1 },
  bun: { f: "32222223", s: "33334444", k: 5, bun: 1 },
  mohawk: { f: "", s: "", k: 0, ridge: 1 },
  puffy: { f: "43333334", s: "66666777", k: 8, puffy: 1 },
  spikes: { f: "31313131", s: "42434343", k: 5 },
  bald: { f: "", s: "", k: 0 },
};
function hair(s, p) {
  const h = CUTS[p.one(Object.keys(CUTS))];
  if (!h) throw new Error(`${s.id}: no haircut`);
  const m = fur(p.c(0));
  const reach = (q) =>
    q.face === "front"
      ? Number(h.f[q.fx] ?? 0)
      : q.face === "back"
        ? h.k
        : Number(h.s[q.face === "right" ? 7 - q.fx : q.fx] ?? 0);
  const on = (q) =>
    q.face === "top"
      ? h.from || h.ridge || !h.k
        ? null
        : m(q)
      : q.y < reach(q) && q.y >= (h.from && q.face !== "front" ? h.from : 0)
        ? m(q)
        : null;
  s.wrap("head", "base", 0, 7, on, { top: true });
  if (!p.has("under")) s.wrap("head", "outer", 0, 7, on, { top: !h.from });
  if (h.down)
    s.wrap(
      "body",
      "base",
      0,
      h.down,
      (q) => (q.y < h.down - (q.fx % 3 === 1 ? 1 : 0) ? m(q) : null),
      { faces: ["back"] },
    );
  if (h.tail) s.stamp("body", "base", "back", 3, 0, "aa/aa/aa/aa/aa/aa/a.", { a: m });
  if (h.tail)
    s.stamp("head", "outer", "back", 2, 4, "aaaa/abba/aaaa", { a: m, b: grain(p.c(1, "#a03030")) });
  if (h.pig)
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 3, 3, "bb/aaa/aaa/aa.".replace("bb", "bbb"), {
        a: m,
        b: grain(p.c(1, "#a03030")),
      });
  if (h.bun) s.stamp("head", "outer", "top", 2, 0, "aaaa/aaaa/aaaa", { a: grain(p.c(0), 0.4) });
  if (h.ridge) {
    s.stamp("head", "outer", "top", 3, 0, "aa/aa/aa/aa/aa/aa/aa/aa", { a: m });
    s.stamp("head", "outer", "front", 3, 0, "aa/aa", { a: m });
    s.stamp("head", "outer", "back", 3, 0, "aa/aa/aa/aa/aa/aa", { a: m });
  }
}

function face(s, who, tone) {
  const c = parse(tone);
  const dim = (k) => () => c.map((v) => Math.round(v * k));
  const e = parse(who.c(0, "#3a5a9a"));
  const pal = {
    W: [236, 236, 232],
    P: e,
    K: [24, 22, 24],
    n: dim(0.8),
    m: dim(0.55),
    t: [230, 226, 214],
    L: [40, 26, 24],
    b: dim(0.42),
    r: [168, 60, 56],
    G: [40, 40, 46],
    g: [120, 150, 170],
    z: dim(1.12),
  };
  const eyes = who.one(
    [
      "eyes",
      "narrow",
      "tired",
      "one",
      "patch",
      "shades",
      "specs",
      "beady",
      "stern",
      "lashes",
      "goggle",
    ],
    "eyes",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      eyes: "......../.WP..PW.",
      narrow: ".bb..bb./.PP..PP.",
      tired: "......../.WP..PW./.nn..nn.",
      one: "...bb.../..WPPW..",
      patch: "GGGG..../.GG..PW.",
      shades: "......../GGGGGGGG/.GG..GG.",
      specs: "......../GWPGGPWG/.GG..GG.",
      beady: "......../..K..K..",
      stern: "bb....bb/.WP..PW.",
      lashes: ".LL..LL./LWP..PWL",
      goggle: ".GG..GG./GggGGggG/.GG..GG.",
    }[eyes],
    pal,
  );
  if (!who.has("nonose")) s.stamp("head", "base", "front", 3, 5, "nn", pal);
  const mouth = who.one(["smile", "flat", "open", "teeth", "frown", "lips", "gap", "none"], "flat");
  s.stamp(
    "head",
    "base",
    "front",
    2,
    6,
    {
      smile: "m..m/mmmm",
      flat: "mmmm",
      open: "mmmm/mrrm",
      teeth: "tttt/mmmm",
      frown: ".mm./m..m",
      lips: ".rr.",
      gap: "tmtt/mmmm",
      none: "....",
    }[mouth],
    pal,
  );
  const hc = fur(who.c(1, "#4a3424"));
  if (who.has("beard"))
    s.stamp("head", "base", "front", 0, 5, "h......h/hh....hh/hhhhhhhh", { h: hc });
  if (who.has("tache"))
    s.stamp("head", "base", "front", 1, 5, ".hhhhhh./.h....h.".slice(1), { h: hc });
  if (who.has("bigbeard")) {
    s.stamp("head", "outer", "front", 0, 5, "hhh..hhh/hh....hh/hhhhhhhh", { h: hc });
    s.stamp("body", "outer", "front", 1, 0, "hhhhhh/hhhhhh/.hhhh./..hh..", { h: hc });
    s.stamp("head", "base", "right", 5, 4, "hhh/hhh/hhh/hhh", { h: hc });
    s.stamp("head", "base", "left", 0, 4, "hhh/hhh/hhh/hhh", { h: hc });
  }
  if (who.has("stubble"))
    s.wrap(
      "head",
      "base",
      5,
      7,
      (q) =>
        (q.y > 5 || q.fx < 1 || q.fx > 6) && !(q.y === 6 && q.fx > 1 && q.fx < 6)
          ? grain(tone, 0.4)(q).map((v) => Math.round(v * 0.82))
          : null,
      { faces: ["front"] },
    );
  if (who.has("mud"))
    s.wrap(
      "head",
      "base",
      0,
      7,
      (q) => (hash(q.seed, q.fx, q.y, 77) > 0.86 && q.y !== 4 ? grain("#5a4430")(q) : null),
      { faces: ["front"] },
    );
  if (who.has("stripe"))
    s.stamp("head", "base", "front", 0, 5, "rr....rr", { r: grain(who.c(1, "#a03030")) });
}

const rows = (s, part, y0, y1, m, o) => s.wrap(part, "base", y0, y1, m, o);
const P = {
  hair,
  shirt(s, p) {
    const m = stuff(p);
    rows(s, "body", 0, 11, m, { top: true, bottom: true });
    const n = p.has("sleeveless") ? 0 : p.has("short") ? 4 : p.has("rolled") ? 7 : 11;
    if (n) rows(s, "arms", 0, n - 1, p.has("raglan") ? grain(p.c(1)) : m, { top: true });
    if (!p.has("high"))
      s.stamp("body", "base", "front", 2, 0, p.has("vee") ? "ssss/.ss." : ".ss.", { s: s.skin });
    if (p.has("buttons"))
      s.stamp("body", "base", "front", 3, 1, "a/./a/./a/./a", { a: grain(p.c(1, "#d8d4c8")) });
    icon(s, p);
  },
  jacket(s, p) {
    const m = stuff(p);
    rows(s, "body", 0, 11, (q) => (q.face === "front" && q.fx > 2 && q.fx < 5 ? null : m(q)));
    rows(s, "arms", 0, 10, p.has("sleeves") ? grain(p.c(1)) : m, { top: true });
    if (p.has("lapels"))
      s.stamp("body", "base", "front", 1, 0, "bb..bb/.b..b./.b..b.", { b: grain(p.c(1)) });
    if (p.has("fleece")) {
      s.stamp("body", "base", "front", 1, 0, "bb..bb/bb..bb", { b: fur(p.c(1)) });
      rows(s, "arms", 9, 10, fur(p.c(1)));
      rows(s, "body", 0, 1, fur(p.c(1)), { faces: ["back"] });
    }
    if (p.has("tails")) rows(s, "legs", 0, 5, (q) => (q.face === "front" ? null : m(q)));
    if (p.has("trim")) {
      rows(s, "arms", 10, 10, grain(p.c(1)));
      rows(s, "body", 11, 11, (q) =>
        q.face === "front" && q.fx > 2 && q.fx < 5 ? null : grain(p.c(1))(q),
      );
      s.stamp("body", "base", "front", 2, 0, Array(12).fill("b..b").join("/"), {
        b: grain(p.c(1)),
      });
    }
    if (p.has("stars", "badge"))
      s.stamp("body", "base", "front", 5, 3, "bb/bb", { b: grain(p.c(p.colors.length - 1)) });
    p.words.push("back");
    icon(s, p, p.has("trim", "sleeves", "lapels", "fleece") ? 2 : 1);
  },
  vest(s, p) {
    const m = stuff(p);
    rows(s, "body", 0, 11, (q) => (q.face === "front" && q.fx > 2 && q.fx < 5 ? null : m(q)));
    p.words.push("back");
    icon(s, p);
  },
  overalls(s, p) {
    const m = stuff(p);
    rows(s, "body", 7, 11, m, { bottom: true });
    rows(s, "legs", 0, p.has("short") ? 4 : 11, m, { top: true, bottom: true });
    s.stamp(
      "body",
      "base",
      "front",
      1,
      0,
      `${"a....a/b....b/aaaaaa/aaaaaa/accc.a".replace("accc.a", "accc" + "aa")}/acccaa/aaaaaa`,
      { a: m, b: grain(p.c(1, "#c8b060")), c: grain(p.c(0), 0.3) },
    );
    s.stamp("body", "base", "back", 1, 0, "a....a/.a..a./..aa../..aa../.a..a./a....a/aaaaaa", {
      a: m,
    });
  },
  pants(s, p) {
    const m = stuff(p);
    rows(s, "body", 10, 11, m, { bottom: true });
    rows(s, "legs", 0, p.has("shorts") ? 4 : p.has("cut") ? 7 : 11, m, { top: true, bottom: true });
    if (p.has("line"))
      s.stamp("legs", "base", "right", 1, 0, Array(12).fill("aa").join("/"), { a: grain(p.c(1)) });
    if (p.has("knees")) s.stamp("legs", "base", "front", 1, 4, "aa/aa", { a: grain(p.c(1)) });
  },
  skirt(s, p) {
    const m = stuff(p);
    const n = p.has("long") ? 9 : p.has("knee") ? 5 : 4;
    rows(s, "body", 9, 11, m, { bottom: true });
    rows(s, "legs", 0, n, m, { top: true });
    if (p.has("hem")) rows(s, "legs", n, n, grain(p.c(p.colors.length - 1)));
  },
  robe(s, p) {
    const m = stuff(p);
    rows(s, "body", 0, 11, m, { top: true });
    rows(s, "arms", 0, 10, m, { top: true });
    rows(s, "legs", 0, 10, m, { top: true });
    if (p.has("trim")) {
      const t = grain(p.c(p.colors.length - 1));
      rows(s, "arms", 10, 10, t);
      rows(s, "legs", 10, 10, t);
      s.stamp("body", "base", "front", 3, 0, Array(12).fill("tt").join("/"), { t });
      s.stamp("legR", "base", "front", 3, 0, Array(10).fill("t").join("/"), { t });
      s.stamp("legL", "base", "front", 0, 0, Array(10).fill("t").join("/"), { t });
    }
    icon(s, p);
  },
  boots(s, p) {
    const y = p.has("low") ? 10 : p.has("tall") ? 6 : 8;
    rows(s, "legs", y, 11, grain(p.c(0), 0.14), { bottom: true });
    if (p.colors[1]) rows(s, "legs", y, y, grain(p.c(1)));
    if (p.has("sole")) rows(s, "legs", 11, 11, grain("#38322e"), { bottom: true });
  },
  socks(s, p) {
    rows(s, "legs", p.has("high") ? 5 : 8, 9, stuff(p));
  },
  gloves(s, p) {
    rows(s, "arms", p.has("long") ? 7 : 9, 11, grain(p.c(0)), { bottom: true });
    if (p.colors[1]) rows(s, "arms", p.has("long") ? 7 : 9, p.has("long") ? 7 : 9, grain(p.c(1)));
  },
  belt(s, p) {
    rows(s, "body", 9, 9, grain(p.c(0)));
    s.stamp("body", "base", "front", 3, 9, "bb", { b: grain(p.c(1, "#c8a83c")) });
    if (p.has("pouches")) s.stamp("body", "base", "front", 0, 10, "aa....aa", { a: grain(p.c(0)) });
    if (p.has("tools"))
      s.stamp("body", "base", "front", 0, 10, "ab....ba", {
        a: grain("#909094"),
        b: grain("#9a4a30"),
      });
  },
  braces(s, p) {
    for (const f of ["front", "back"])
      s.stamp("body", "base", f, 1, 0, Array(10).fill("a....a").join("/"), { a: grain(p.c(0)) });
  },
  apron(s, p) {
    const m = stuff(p);
    s.stamp(
      "body",
      "base",
      "front",
      1,
      1,
      "a....a/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa",
      { a: m },
    );
    rows(s, "legs", 0, 4, m, { faces: ["front"] });
    s.stamp("body", "base", "back", 0, 7, "aaaaaaaa/...aa...", { a: m });
    icon(s, p);
  },
  tie(s, p) {
    s.stamp("body", "base", "front", 3, 0, "aa/aa/aa/aa/aa/aa/aa/.a".replace(".a", "aa"), {
      a: stuff(p, 0.2),
    });
  },
  bowtie(s, p) {
    s.stamp("body", "base", "front", 2, 0, "aaaa/a..a", { a: grain(p.c(0)) });
  },
  scarf(s, p) {
    rows(s, "body", 0, 1, stuff(p));
    s.stamp("body", "base", "front", 5, 2, "aa/aa/aa/aa", { a: stuff(p) });
  },
  cape(s, p) {
    const m = stuff(p);
    rows(s, "body", 0, 11, m, { faces: ["back"], top: true });
    rows(s, "legs", 0, 7, m, { faces: ["back"] });
    s.stamp("body", "base", "front", 0, 0, "aaaaaaaa/a......a", { a: m });
    p.words.push("back");
    icon(s, p);
  },
  pack(s, p) {
    s.stamp(
      "body",
      "base",
      "back",
      1,
      1,
      "bbbbbb/aaaaaa/aaaaaa/aabbaa/aaaaaa/aaaaaa/aaaaaa/bbbbbb",
      { a: grain(p.c(0)), b: grain(p.c(1, "#4a3828")) },
    );
    s.stamp("body", "base", "front", 1, 0, Array(8).fill("b....b").join("/"), {
      b: grain(p.c(1, "#4a3828")),
    });
  },
  sash(s, p) {
    for (const [f, d] of [
      ["front", 1],
      ["back", -1],
    ])
      for (let y = 0; y < 9; y++)
        for (const i of [0, 1])
          s.put(
            "body",
            "base",
            f,
            d > 0 ? Math.floor(y * 0.8) + i : 7 - Math.floor(y * 0.8) - i,
            y,
            grain(p.c(0)),
          );
  },
  plate(s, p) {
    const [a, b] = [grain(p.c(0), 0.12), grain(p.c(1, "#686870"), 0.12)];
    rows(
      s,
      "body",
      0,
      11,
      (q) =>
        ((q.face === "front" || q.face === "back") &&
          (q.y === 0 || q.y === 9 || q.fx === 0 || q.fx === 7 || q.y === 5)
          ? b
          : a)(q),
      { top: true },
    );
    rows(s, "arms", 0, 10, (q) => (q.y === 3 || q.y === 7 || q.y === 10 ? b : a)(q), { top: true });
    if (!p.has("half"))
      rows(s, "legs", 0, 11, (q) => (q.y === 5 || q.y === 8 ? b : a)(q), {
        top: true,
        bottom: true,
      });
    icon(s, p, 2, 2);
  },
  mail(s, p) {
    const m = (q) =>
      grain(p.c(0), 0.12)(q).map((v) => Math.round(v * ((q.x + q.y) & 1 ? 1 : 0.72)));
    rows(s, "body", 0, 11, m, { top: true });
    rows(s, "arms", 0, 9, m, { top: true });
    rows(s, "legs", 0, 2, m, { top: true });
  },
  tabard(s, p) {
    const m = stuff(p);
    for (const f of ["front", "back"])
      s.stamp("body", "base", f, 1, 0, Array(12).fill("aaaaaa").join("/"), { a: m });
    for (const f of ["front", "back"])
      s.stamp("legs", "base", f, f === "front" ? 1 : 0, 0, "aaa/aaa/aaa/aaa/aaa", { a: m });
    icon(s, p);
  },
  wraps(s, p) {
    const m = (q) =>
      grain(
        p.c(0),
        0.12,
      )(q).map((v) => Math.round(v * (mod(q.y + (q.x >> 2), 3) === 0 ? 0.75 : 1)));
    for (const q of p.has("arms") ? ["arms"] : p.has("legs") ? ["legs"] : ["body", "arms", "legs"])
      rows(s, q, p.has("arms") ? 5 : p.has("legs") ? 5 : 0, 11, m, {
        bottom: true,
        top: !p.has("arms", "legs"),
      });
  },
  tank(s, p) {
    s.stamp(
      "body",
      "base",
      "back",
      1,
      0,
      "abbaab/aaaaaa/a.aa.a/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa/.bbbb.".replace("a.aa.a", "abaaba"),
      { a: grain(p.c(0)), b: grain(p.c(1, "#40404a")) },
    );
    s.stamp("body", "base", "front", 2, 2, "aaaa/abba/aaaa", {
      a: grain(p.c(1, "#40404a")),
      b: grain("#b84030"),
    });
  },
  // Headgear.
  helmet(s, p) {
    const m = grain(p.c(0));
    s.wrap("head", "outer", 0, 2, m, { top: true });
    if (p.has("full")) {
      s.wrap("head", "outer", 3, 7, (q) =>
        q.face === "front" && (q.y === 4 || (q.fx > 2 && q.fx < 5 && q.y > 4 && q.y % 2))
          ? null
          : m(q),
      );
    }
    if (p.has("cheeks"))
      s.wrap("head", "outer", 3, 6, (q) =>
        q.face === "front" && q.fx > 0 && q.fx < 7 ? null : m(q),
      );
    if (p.has("nose"))
      s.stamp("head", "outer", "front", 3, 3, "aa/aa/aa", { a: grain(p.c(1, "#585860")) });
    if (p.has("lamp")) s.stamp("head", "outer", "front", 3, 0, "bb/bb", { b: grain("#f0e090") });
    if (p.has("horns")) {
      for (const f of ["left", "right"])
        s.stamp("head", "outer", f, 2, 0, "hhhh/.hh.", { h: grain("#d8ccb0") });
      s.stamp("head", "outer", "top", 0, 3, "hh....hh/h......h", { h: grain("#d8ccb0") });
    }
    if (p.has("plume")) {
      s.stamp("head", "outer", "top", 3, 0, Array(8).fill("bb").join("/"), { b: fur(p.c(1)) });
      s.stamp("head", "outer", "back", 3, 0, "bb/bb/bb/bb/bb/bb", { b: fur(p.c(1)) });
    }
    if (p.has("rim")) s.wrap("head", "outer", 2, 2, grain(p.c(1)));
    if (p.has("ridge"))
      s.stamp("head", "outer", "top", 3, 0, Array(8).fill("bb").join("/"), { b: grain(p.c(1)) });
  },
  cap(s, p) {
    s.wrap("head", "outer", 0, 1, stuff(p), { top: true });
    s.stamp("head", "outer", p.has("reverse") ? "back" : "front", 0, 2, "aaaaaaaa", {
      a: grain(p.c(1, p.c(0))),
    });
    if (p.has("mark"))
      s.stamp("head", "outer", "front", 3, 0, "aa", { a: grain(p.c(2, "#e0dcd0")) });
  },
  hat(s, p) {
    const m = stuff(p);
    s.wrap("head", "outer", 0, 2, m, { top: true });
    s.wrap("head", "outer", 1, 1, grain(p.c(1, "#40342c")));
    s.wrap("head", "outer", 2, 2, (q) => grain(p.c(0), 0.1)(q).map((v) => Math.round(v * 0.85)));
    if (p.has("feather"))
      s.stamp("head", "outer", "left", 2, 0, "..a/.aa/aa.", { a: grain(p.c(2)) });
    if (p.has("cone"))
      s.stamp("head", "outer", "top", 2, 2, "bbbb/baab/baab/bbbb", {
        a: grain(p.c(1)),
        b: grain(p.c(0), 0.3),
      });
  },
  hood(s, p) {
    const m = stuff(p);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : m(q)),
      { top: true },
    );
    if (p.has("mask")) s.stamp("head", "outer", "front", 1, 5, "aaaaaa/aaaaaa/aaaaaa", { a: m });
    if (p.has("ears"))
      s.stamp("head", "outer", "top", 0, 4, "ab....ba/aa....aa", { a: m, b: grain(p.c(1)) });
  },
  bandana(s, p) {
    s.wrap("head", "outer", 0, 2, stuff(p), { top: true });
    s.stamp("head", "outer", "back", 3, 3, "aa/a.a/a.a".replace("a.a/a.a", "aa/a."), {
      a: stuff(p),
    });
  },
  band(s, p) {
    s.wrap("head", "outer", 1, p.has("wide") ? 2 : 1, stuff(p));
    if (p.has("feather"))
      s.stamp("head", "outer", "back", 3, 0, "ab/aa/aa", { a: grain(p.c(1)), b: grain(p.c(2)) });
  },
  crown(s, p) {
    const m = grain(p.c(0, "#d0a830"), 0.14);
    s.wrap("head", "outer", 0, 1, (q) => (q.y === 0 && q.fx % 2 ? null : m(q)));
    s.stamp("head", "outer", "front", 3, 1, "bb", { b: grain(p.c(1, "#b03030")) });
  },
  chef(s, p) {
    s.wrap("head", "outer", 0, 2, grain(p.c(0, "#e4e2dc"), 0.05), { top: true });
    s.wrap("head", "outer", 2, 2, grain(p.c(1, "#c0beb8")));
  },
  jester(s, p) {
    const [a, b] = [grain(p.c(0)), grain(p.c(1))];
    s.wrap("head", "outer", 0, 2, (q) => ((q.x + 16) % 8 < 4 ? a : b)(q), { top: true });
    s.wrap("head", "outer", 3, 3, (q) => (mod(q.x, 4) === 1 ? grain("#d8b840")(q) : null));
  },
  bubble(s, p) {
    const m = grain(p.c(0));
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" && q.y > 1 && q.y < 7 && q.fx > 0 && q.fx < 7 ? null : m(q)),
      { top: true },
    );
    if (p.has("visor"))
      s.stamp("head", "outer", "front", 1, 2, "aaaaaa/abaaaa/aaaaaa/aaaaaa", {
        a: grain(p.c(1)),
        b: grain("#f0f0e0"),
      });
    else
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        1,
        "bbbbbbbb/b......b/b......b/b......b/b......b/b......b/bbbbbbbb",
        { b: grain(p.c(1)) },
      );
  },
  mask(s, p) {
    const m = stuff(p);
    s.wrap(
      "head",
      "outer",
      p.has("full") ? 0 : 5,
      7,
      (q) => (q.y === 4 && q.fx > 0 && q.fx < 7 && q.face === "front" ? null : m(q)),
      { top: p.has("full"), faces: p.has("full") ? undefined : ["front", "left", "right"] },
    );
    if (p.has("snout")) s.stamp("head", "outer", "front", 2, 5, "bbbb/bbbb", { b: grain(p.c(1)) });
  },
  veil(s, p) {
    const m = stuff(p);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : m(q)),
      { top: true },
    );
    rows(s, "body", 0, 3, m, { top: true });
  },
  muffs(s, p) {
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 2, 2, "aaa/aaa/aaa/aaa", { a: grain(p.c(0)) });
    s.stamp("head", "outer", "top", 0, 3, "bbbbbbbb", { b: grain(p.c(1, "#404048")) });
    for (const f of ["left", "right"])
      s.stamp("head", "outer", f, 3, 0, "b/b", { b: grain(p.c(1, "#404048")) });
  },
  mob,
};

// Simple monsters and objects: a flat face and a rough hide.
const HEADS = {
  bones: "aaaaaaaa/aaaaaaaa/aKKaaKKa/aKKaaKKa/aaaKKaaa/abababab/aKaKaKaK/aaaaaaaa",
  goblin: "aaaaaaaa/bbbaabbb/aYKaaKYa/aaaccaaa/aaaccaaa/aKKKKKKa/aWaaaaWa/aaaaaaaa",
  lizard: "aaaaaaaa/aabaabaa/YKaaaaKY/YKaaaaKY/aaaaaaaa/cKccccKc/KWKWWKWK/cccccccc",
  robot: "bbbbbbbb/baaaaaab/bRRaaRRb/bRRaaRRb/baaaaaab/bKKKKKKb/bKaKaKab/bbbbbbbb",
  ogre: "aaaaaaaa/aaaaaaaa/bbbbbbbb/aWKaaKWa/aaabbaaa/aKKKKKKa/aKWaaWKa/abbbbbba",
  mummy: "aaaaaaaa/bbabbbaa/aaaaaaab/KKKKKKKK/KYKKKKYK/aaabbaaa/babbbaab/aaaaaaaa",
  snowman: "aaaaaaaa/aaaaaaaa/aKKaaKKa/aKKaaKKa/aaaccaaa/aKaccaKa/aaKKKKaa/aaaaaaaa",
  gingerbread: "aaaaaaaa/awawawaw/aaaaaaaa/aKKaaKKa/aaaaaaaa/cKaaaaKc/aaKKKKaa/aaaaaaaa",
  scarecrow: "bbbbbbbb/aaaaaaaa/aKaKaKaK/aaKaaaKa/aKaKaKaK/aaaccaaa/KaKaKaKa/aKaKaKaa",
  mole: "aaaaaaaa/aaaaaaaa/aaaaaaaa/aKKaaKKa/aaaccaaa/aabccbaa/aabbbbaa/aaaWWaaa",
  wolf: "baaaaaab/aaaaaaaa/aYKaaKYa/aaabbaaa/aabbbbaa/aabKKbaa/abKKKKba/abWbbWba",
  bear: "aaaaaaaa/aaaaaaaa/aaaaaaaa/aKKaaKKa/aabbbbaa/aabKKbaa/aabbbbaa/aaaaaaaa",
  cyclops: "aaaaaaaa/aabbbbaa/aaWWWWaa/aaWKKWaa/aaWKKWaa/aaaaaaaa/aKKKKKKa/aaWaaWaa",
  ghost: "aaaaaaaa/aaaaaaaa/aKKaaKKa/aKKaaKKa/aaaaaaaa/aaKKKKaa/aaKKKKaa/aaaaaaaa",
  magma: "abbbbaba/bbabbbbb/bYYbbYYb/bbYbbYbb/bbbbbbbb/bYbYYbYb/bbYbbYbb/babbbbab",
  cactus: "abaabaab/aaaaaaaa/abKKbKKb/aaKKaKKa/abaabaab/aaKKKKaa/abaabaab/aaaaaaaa"
    .replaceAll("bKKbKKb", "KKaaKKb")
    .replaceAll("aaKKaKKa", "aKKaaKKa"),
  stump: "bbbbbbbb/abababab/aKKaaKKa/aKKaaKKa/abaabaab/aaKKKKaa/abaaaaba/abababab",
  mushroom: "bbwwbbbw/bbbbbbbb/wwbbbwwb/aaaaaaaa/aKKaaKKa/aaaaaaaa/aaaKKaaa/aaaaaaaa",
  fish: "aaaaaaaa/aabaabaa/WWaaaaWW/WKaaaaKW/aaaaaaaa/bccccccb/aKKKKKKa/aaaaaaaa",
  imp: "cbaaaabc/aaaaaaaa/bbaaaabb/aYYaaYYa/aaaaaaaa/aKaaaaKa/aaKWWKaa/aaabbaaa",
  yeti: "aaaaaaaa/aaaaaaaa/abbbbbba/abKbbKba/abbbbbba/abKKKKba/aaWaaWaa/aaaaaaaa",
  brick: "aaabaaab/bbbbbbbb/aKKaaKKa/bKKbbKKb/aaabaaab/bbKKKKbb/abaaabaa/bbbbbbbb",
  crate: "bbbbbbbb/babaabab/bKKbbKKb/baabbaab/baabbaab/baKKKKab/babaabab/bbbbbbbb",
  golden: "aaaaaaaa/aaaaaaaa/aKKaaKKa/aaaaaaaa/aaabbaaa/aaaaaaaa/aabbbbaa/aaaaaaaa",
  tv: "bbbbbbbb/bccccccb/bcKccKcb/bcKccKcb/bccccccb/bcKKKKcb/bbbbbbbb/bbRbbYbb",
  beetle: "KKKKKKKK/KaaKKaaK/KYYKKYYK/KYYKKYYK/KKKKKKKK/KaKKKKaK/KKaKKaKK/KKKKKKKK",
  rat: "aaaaaaaa/aaaaaaaa/aaaaaaaa/aKKaaKKa/aaaaaaaa/aabccbaa/aaaWWaaa/aaaaaaaa",
  jelly: "aaaaaaaa/abaaaaaa/aKKaaKKa/aKKaaKKa/aaaaaaaa/aaaKaaaa/aaaaabaa/aaaaaaaa",
  cheese: "aaaabaaa/abbaaaaa/abbaaaaa/aKKaaKKa/aaaaaaba/baKKKKaa/aaaaaaaa/aaabbaaa",
  pumpkin: "abaabaab/aKKaaKKa/aKKKaKKa/abaKKaab/abaabaab/KbKaKbKK/KKKKKKKK/abKaKaab",
  penguin: "KKKKKKKK/KKaKKaKK/KaaaaaaK/KaKaaKaK/KaaccaaK/KaaccaaK/KKaaaaKK/KKKKKKKK",
  pig: "aaaaaaaa/aaaaaaaa/aaaaaaaa/aKKaaKKa/aaaaaaaa/aabbbbaa/aabKbKba/aabbbbaa".replace(
    "aabKbKba",
    "aabKKbaa",
  ),
  alien: "aaaaaaaa/aaaaaaaa/KKaaaaKK/KKKaaKKK/aKKaaKKa/aaaaaaaa/aaaKKaaa/aaaaaaaa",
  mimic: "bbbbbbbb/baaaaaab/bbbYYbbb/WKWKWKWK/KKKKKKKK/KRRRRRRK/WKWKWKWK/bbbbbbbb",
};
function mob(s, p) {
  const n = p.one(Object.keys(HEADS));
  if (!n) throw new Error(`${s.id}: no such monster`);
  const [A, B, C] = [p.c(0), p.c(1, "#5a5048"), p.c(2, "#c87830")];
  const rough = ["wolf", "bear", "yeti", "mole", "rat", "scarecrow", "magma"].includes(n)
    ? 0.24
    : 0.13;
  const pal = {
    a: grain(A, rough),
    b: grain(B, rough),
    c: grain(C),
    K: [26, 24, 28],
    W: [232, 230, 220],
    Y: grain("#e0c040"),
    R: grain("#b83830"),
    w: grain("#e8e4d8", 0.04),
  };
  s.skin = pal.a;
  for (const q of ["head", "body", "arms", "legs"])
    rows(s, q, 0, 11, pal.a, { top: true, bottom: true });
  const each = (fn, parts = ["body", "arms", "legs", "head"]) => {
    for (const q of parts) rows(s, q, 0, 11, fn);
  };
  const u = (q) => q.x + 48;
  if (n === "bones") {
    rows(s, "body", 0, 11, (q) =>
      q.face === "front" || q.face === "back"
        ? q.fx === 3 ||
          q.fx === 4 ||
          (q.y < 9 && q.y % 2 === 1 && q.fx > 0 && q.fx < 7) ||
          q.y === 11
          ? pal.a
          : pal.K
        : q.y < 9 && q.y % 2
          ? pal.a
          : pal.K,
    );
    each(
      (q) => (q.fx === 0 || q.fx === q.w - 1 ? pal.K : q.y === 5 ? pal.b(q) : null),
      ["arms", "legs"],
    );
  }
  if (n === "mummy") each((q) => (mod(q.y + (u(q) >> 2), 3) === 0 ? pal.b : null));
  if (n === "robot") {
    each(
      (q) => (q.y === 0 || q.y === q.h - 1 || q.y === 6 ? pal.b(q) : null),
      ["body", "arms", "legs"],
    );
    s.stamp("body", "base", "front", 2, 2, "bbbb/bRYb/bccb/bbbb".replaceAll("cc", "KK"), pal);
    s.wrap("head", "outer", 3, 4, (q) => (q.fx > 2 && q.fx < 5 ? pal.b(q) : null), {
      faces: ["left", "right"],
    });
    s.stamp("head", "outer", "top", 3, 3, "RR/RR", pal);
  }
  if (["brick"].includes(n))
    each((q) => (q.y % 3 === 2 || mod(u(q) + (q.y % 6 > 2 ? 2 : 0), 4) === 0 ? pal.b(q) : null));
  if (n === "crate" || n === "mimic")
    each((q) =>
      q.y === 0 || q.y === q.h - 1 || q.fx === 0 || q.fx === q.w - 1 || q.fx === q.y * (q.w / q.h)
        ? pal.b(q)
        : null,
    );
  if (n === "magma") each((q) => (hash(q.seed, u(q) >> 1, q.y >> 1, 3) > 0.45 ? pal.b(q) : null));
  if (["cactus", "stump"].includes(n)) each((q) => (mod(u(q), 3) === 1 ? pal.b(q) : null));
  if (["lizard", "fish"].includes(n)) {
    each((q) => (mod(u(q) + (q.y & 1), 2) && q.y % 2 ? pal.b(q) : null));
    s.stamp("body", "base", "front", 2, 1, Array(10).fill("cccc").join("/"), pal);
    s.wrap("head", "outer", 0, 5, (q) => (q.fx > 2 && q.fx < 5 ? pal.b(q) : null), {
      faces: ["back"],
    });
    s.stamp("head", "outer", "top", 3, 0, Array(8).fill("bb").join("/"), pal);
  }
  if (["bear", "wolf", "mole", "rat", "yeti", "pig"].includes(n)) {
    s.stamp("body", "base", "front", 2, 2, "bbbb/bbbb/bbbb/bbbb/bbbb/bbbb/bbbb", pal);
    s.stamp("head", "outer", "top", 0, 3, "aa....aa/ab....ba", pal);
    s.stamp("head", "outer", "front", 0, 0, "aa....aa", pal);
  }
  if (n === "wolf") s.stamp("body", "base", "back", 3, 7, "bb/aa/bb/bb", pal);
  if (n === "imp") {
    s.stamp("head", "outer", "top", 0, 4, "cc....cc/c......c", pal);
    s.stamp("head", "outer", "front", 0, 0, "cc....cc", pal);
    s.stamp("body", "base", "back", 0, 1, "bb....bb/bbb..bbb/bb.bb.bb/b......b", pal);
  }
  if (n === "goblin")
    for (const f of ["left", "right"])
      s.stamp(
        "head",
        "outer",
        f,
        f === "left" ? 1 : 3,
        2,
        f === "left" ? "aaaa/aab./aa.." : "aaaa/.baa/..aa",
        pal,
      );
  if (n === "ogre")
    s.stamp("body", "base", "front", 1, 3, "bbbbbb/baaaab/baaaab/bbbbbb", {
      ...pal,
      b: grain(A, 0.3),
    });
  if (n === "snowman") s.stamp("body", "base", "front", 3, 1, "KK/../../KK/../../KK", pal);
  if (n === "gingerbread") {
    for (const [q, y] of [
      ["arms", 9],
      ["legs", 9],
      ["head", 0],
    ])
      s.wrap(q, q === "head" ? "outer" : "base", y, y, (k) => (mod(k.x, 2) ? pal.w(k) : null));
    s.stamp("body", "base", "front", 3, 2, "RR/RR/../cc/cc/../RR/RR", {
      ...pal,
      c: grain("#4a8a4a"),
    });
  }
  if (n === "scarecrow") {
    for (const [q, y] of [
      ["arms", 10],
      ["legs", 10],
    ])
      rows(s, q, y, 11, grain("#d8b850", 0.35), { bottom: true });
    s.stamp("body", "base", "front", 0, 0, "y.yyyy.y", { y: grain("#d8b850", 0.35) });
  }
  if (n === "mushroom") {
    s.wrap(
      "head",
      "outer",
      0,
      2,
      (q) => (hash(q.seed, u(q) >> 1, q.y >> 1, 8) > 0.72 ? pal.w : pal.b)(q),
      { top: true },
    );
    s.stamp("body", "base", "front", 1, 0, "cccccc", { c: grain(A, 0.35) });
  }
  if (n === "stump") {
    s.wrap("head", "outer", 0, 0, (q) => (mod(q.x, 3) ? grain(C)(q) : null), { top: false });
    s.stamp("head", "outer", "top", 1, 1, "cc.ccc/c.ccc./ccc.cc/cc.c.c/.cccc.", pal);
  }
  if (n === "cyclops") s.stamp("head", "outer", "top", 3, 4, "WW/WW", pal);
  if (n === "tv") {
    s.wrap("head", "outer", 0, 0, pal.b, {});
    s.stamp("body", "base", "front", 2, 3, "bbbb/bYRb/bbbb", pal);
    s.stamp("head", "outer", "top", 2, 3, "K..K/.KK.", pal);
  }
  if (n === "beetle") {
    s.wrap("body", "base", 0, 11, (q) =>
      q.face === "back" && q.fx !== 3 && q.fx !== 4 ? pal.a(q) : pal.K,
    );
    each(() => pal.K, ["arms", "legs"]);
    rows(s, "arms", 0, 4, pal.a, { top: true });
    s.stamp("head", "outer", "top", 1, 5, "K....K/K....K", pal);
  }
  if (n === "ghost") {
    rows(s, "legs", 7, 11, (q) => (hash(q.seed, u(q), 4) * 4 + 7 < q.y ? pal.b(q) : null), {
      bottom: true,
    });
    s.wrap("head", "outer", 0, 0, (q) => (q.fx % 2 ? pal.a(q) : null));
  }
  if (n === "jelly")
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" ? null : hash(q.seed, u(q), q.y, 6) > 0.35 ? pal.b(q) : null),
      { top: true },
    );
  if (n === "cheese")
    each(
      (q) => (hash(q.seed, u(q) >> 1, q.y >> 1, 2) > 0.8 ? pal.b(q) : null),
      ["body", "arms", "legs"],
    );
  if (n === "pumpkin") {
    each((q) => (mod(u(q), 3) === 1 ? pal.b(q) : null), ["head"]);
    s.stamp("head", "outer", "top", 3, 3, "gg/gg", { g: grain("#5a7a34") });
    for (const q of ["body", "arms", "legs"])
      rows(s, q, 0, 11, grain(C, 0.2), { top: true, bottom: true });
  }
  if (n === "penguin") {
    for (const q of ["body", "arms", "legs"])
      rows(s, q, 0, 11, () => pal.K, { top: true, bottom: true });
    s.stamp("body", "base", "front", 1, 1, Array(10).fill("aaaaaa").join("/"), pal);
    rows(s, "legs", 9, 11, pal.c, { bottom: true });
    rows(s, "head", 0, 7, (q) => (q.face === "front" ? null : pal.K), { top: true });
    s.stamp("head", "outer", "front", 3, 4, "cc", pal);
  }
  if (n === "alien") {
    s.stamp("head", "outer", "top", 1, 3, "a....a/a....a", pal);
    s.stamp("body", "base", "front", 3, 3, "bb/bb/bb/bb", pal);
  }
  s.stamp("head", "base", "front", 0, 0, HEADS[n], pal);
  if (n === "golden" || n === "magma")
    s.wrap("head", "outer", 0, 0, (q) => (q.fx % 3 ? pal.b(q) : null));
  if (n === "yeti") {
    s.wrap(
      "head",
      "outer",
      0,
      6,
      (q) =>
        q.face === "front" && (q.y > 1 || q.fx % 3 === 1)
          ? null
          : hash(q.seed, u(q), q.y, 2) > 0.3
            ? pal.a(q)
            : null,
      { top: true },
    );
  }
}

function draw(s, { who, wear }) {
  const tone = who.one(Object.keys(TONE));
  if (tone) {
    const m = grain(TONE[tone], 0.06);
    s.skin = m;
    for (const q of ["head", "body", "arms", "legs"])
      rows(s, q, 0, 11, m, { top: true, bottom: true });
    face(s, who, TONE[tone]);
  }
  // Skin first, then shirts, then whatever goes over them.
  const under = (p) => (p.name === "mob" ? 0 : p.name === "shirt" ? 1 : 2);
  for (const p of [...wear].sort((a, b) => under(a) - under(b))) {
    if (!P[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    P[p.name](s, p);
  }
}

const CAST = `
Bridge Builder | c boy job | tan #4a6a3a stubble | hair #3c2a20 short; shirt #b8b0a0 rolled lumber #8a7a68; overalls #44608a; boots #6a4a30; helmet #d8b030 ridge #c09820; gloves #a08050; belt #5a4030 tools
Coal Miner | c boy job | pale #4a7ab0 beard mud #5a3a24 | hair #5a3a24 block; shirt #7a4038 rolled; braces #3a302c; pants #4a4a54 knees #6a6a74; boots #3a302a sole; helmet #787878 lamp; gloves #504438
Farm Girl | s girl farm job | pink #5a8a48 smile lashes | hair #a86a38 pigtails #a03c38; shirt #a83c38 rolled lumber #702824; overalls #4a6490 short; socks #d8d4c8 high; boots #6a4830 low; hat #d0b060 #a03c38
Old Wizard | c boy fantasy | pale #5a88b8 bigbeard #c8c8c8 | hair #c8c8c8 long; robe #4a4488 trim star #d0b040 #d0b040 #d0b040; belt #6a4a30; boots #4a3424 low; hat #4a4488 #d0b040 cone
Deep Diver | c sea job | brown #2a1c18 | shirt #a07838 high; pants #a07838; belt #4a3828 pouches; boots #3c3a40; gloves #7a4a34 #a07838; tank #909490 #4a4a50; bubble #b08040 #806028
Lady Knight | c girl fantasy | tan #4a8a58 stern | hair #7a4a2c long; plate #a0a4ac #686c78 crown #b03838 #d0b040; helmet #a0a4ac #b03838 cheeks plume; cape #a03434
Bone Man | c monster halloween | | mob bones #d8d4c4 #b0a890; hat #3a3434 #a03434
Fur Trapper | c boy outdoors | pale #6a4a2a beard #8a5a30 | hair #8a5a30 wild; shirt #7a6040 middle #5a4630; jacket #6a4a30 #c8b898 fleece; pants #5a5040; boots #4a3424 #c8b898 tall; hood #8a7050 #5a4630 ears; pack #6a5a3a
Swamp Frogman | c monster animal | | mob fish #5a8a4a #3f6a38 #c0b878; vest #8a6a3a; pants #6a5030 cut
Night Nurse | s girl job | dark #2a1c18 smile lashes | hair #241a18 bun; shirt #d8dcdc short high cross #b83c38; skirt #d8dcdc knee; socks #d8d4c8 high; boots #c8c8c8 low; cap #d8dcdc #d8dcdc mark #b83c38 #b83c38
Lumber Jill | c girl outdoors job | pale #5a8a4a | hair #b05a28 tail #3a5a34; shirt #3a6a40 rolled lumber #243c28; braces #5a4030; pants #4a5a78 knees #6a7a98; boots #7a5030 tall sole; cap #b84030 #b84030; gloves #c0a060
One Eyed Deckhand | c boy sea | tan #3a5a4a patch stubble | hair #2c221e long; shirt #d0c8b4 hoops #8a3430 rolled; vest #3a3038; pants #4a3c34 ragged; boots #2c2624 tall; belt #7a5a30; bandana #a03430 dots #d8d0bc; sash #a03430
Clay Golem | c monster | | mob brick #a86848 #8a4e36; belt #5a4a40; gloves #7a4a34; band #5a7a40 patchy #7a9a50 wide
Space Cadet | c boy space | olive #4a3020 smile | hair #2a2220 flat; shirt #d0d4d8 high; pants #d0d4d8 line #c86a30; belt #6a7078; boots #7a8088 tall; gloves #c86a30; tank #a8acb4 #505860; bubble #d0d4d8 #c86a30
Village Butcher | c boy job food | pink #5a6a7a tache #3c2c24 | hair #3c2c24 ring; shirt #c8c4bc rolled stripes #a84840; apron #d8d4cc; pants #3c3c48; boots #2c2624; hat #d8d4cc #a84840
Queen Of The Hill | s girl fantasy | dark #3a7a5a lips stern | hair #1e1816 long; robe #7a3060 trim #d0a83c; sash #d0a83c; crown #d0a83c #4a80b0; cape #d8d0c0 dots #3a3238; belt #d0a83c
Rust Robot | c robot | | mob robot #a86a40 #6a4a3c; boots #5a4a44 low; belt #4a4a50
Jungle Guide | c boy outdoors | brown #3a2418 smile | hair #221a16 short; shirt #b0a070 short buttons #7a6c48; pants #8a7c50 shorts; socks #c8bca0; boots #6a4a30 low; belt #5a4030 pouches; hat #a89868 #5a4630 ; pack #5a6a40; scarf #a84030
Court Jester | c boy fantasy | pale #5a7a4a gap | shirt #b03838 split #d0a838; pants #d0a838 split #b03838; boots #4a3a6a low; jester #4a3a6a #d0a838; belt #4a3a6a; gloves #d8d0c0
Snow Hiker | c girl winter outdoors | tan #4a6a8a | hair #4a3022 bob; jacket #3a6a8a #d8d4c8 fleece; shirt #c87838 high; pants #4a4a58; boots #7a5a3a sole; muffs #c85a48; gloves #d8d4c8; scarf #c85a48 stripes #d8d4c8; pack #c87838
Pharaoh's Baker | c food job | olive #3a2418 lashes | shirt #d4c8a8 sleeveless; skirt #d4c8a8 long; apron #a87838 sun #d8b848 #d8b848; band #3a7a8a wide; belt #3a7a8a #d8b848; boots #a87838 low; wraps #d4c8a8 arms
Mummy In A Hurry | c monster halloween | | mob mummy #c8bc98 #a49870; pack #6a4a30; scarf #3a6a7a; boots #5a3a28 low; hat #6a4a30 #3a6a7a
Garage Mechanic | s girl job | brown #2a1c18 mud | hair #1e1614 puffy; shirt #c0c0bc short; overalls #5a5e68; bandana #b84038 dots #d8d4cc; belt #3a3230 tools; boots #2c2826 sole; gloves #6a6a6e
Red Barn Scarecrow | c halloween farm | | mob scarecrow #c8a870 #8a6a40 #b84830; shirt #a03c34 patchy #4a5a7a; pants #4a5a7a knees #a88a50; hat #8a6a40 #a03c34; gloves #c8a870; belt #a88a50
Boxing Champ | c boy sport | dark #2a1c18 teeth | hair #1a1412 flat; pants #b83030 shorts line #d8d4cc; belt #d0a838 #d8d4cc; boots #d8d4cc #b83030 tall; gloves #b83030 #d8d4cc; jacket #b83030 #d8d4cc trim star #d0a838
Lighthouse Granny | s girl sea | pink #5a80a8 specs smile | hair #c8c4bc bun; shirt #4a5a80 high; jacket #d0b048; skirt #6a5a70 long; boots #d0b048; scarf #a84848
Goblin Porter | c monster fantasy | | mob goblin #7a9a4a #5a7438 #a07848; vest #7a4a30; pants #5a4a3a ragged; pack #a08050; belt #3a2c24
Racing Driver | c boy sport | tan #5a4028 | hair #6a4a2c parted; shirt #3868a8 high middle #d8d8d4 seven #b83030; pants #3868a8 line #d8d8d4; gloves #2c2c34; boots #2c2c34 low; helmet #3868a8 #d8d8d4 cheeks ridge; belt #2c2c34
Beach Guard | c girl sea sport | tan #3a7a9a smile | hair #d0a850 tail #b83838; shirt #c84040 short cross #d8d4cc; pants #c84040 shorts line #d8d4cc; band #d8d4cc; boots #c8a870 low
Night Watchman | c boy job | pale #4a5a6a tired tache #6a6460 | hair #6a6460 short; shirt #8a96a8 buttons #3a4258; tie #3a4258; pants #3a4258; jacket #3a4258 #d0b040 badge; belt #26262c pouches; boots #26262c; cap #3a4258 #26262c mark #d0b040
Two Tone Trickster | c boy | pale #7a4aa0 narrow teeth | hair #d8d8dc spikes; shirt #26262c split #d8d8dc; pants #d8d8dc split #26262c; gloves #7a4aa0; boots #7a4aa0 low; scarf #7a4aa0
Yak Herder | c winter outdoors | olive #3a2418 lashes | hair #1e1816 long; robe #9a5a38 trim zigzag #d0b878 #d0b878; belt #3a6a6a; boots #5a4030 #d8ccb0 tall; hat #6a4a34 #d8ccb0; gloves #5a4030
Brass Beetle | c monster animal | | mob beetle #b08030; boots #6a4a24; belt #b08030
Town Crier | c boy job | pink #5a4a30 open | hair #c8c4bc long; shirt #d8d4c8; jacket #a83434 #d0a838 trim tails; pants #d8d0b8; boots #2c2624 tall; hat #2c2624 #d0a838; bowtie #d8d4c8; sash #d0a838
Desert Nomad | s girl desert | brown #3a5a3a lashes | robe #c8a878 stripes #a07848; veil #6a3a4a; belt #6a3a4a #d0a848 pouches; boots #7a5838 low; pack #8a5a3a; gloves #a07848
Mole Digger | c animal job | | mob mole #6a5648 #b89888 #d89088; vest #c87830 stripes #d8c848; helmet #d8b030 lamp; pants #4a4a54; belt #3a3230 tools
Milkmaid | c girl farm food | pink #4a7aa0 smile lashes | hair #d8b868 pigtails #4a6a90; shirt #d8d4cc rolled; apron #d8d4cc heart #b84848; skirt #4a6a90 long hem #d8d4cc; boots #6a4830 low
Tin Knight | c boy fantasy | pale #4a3a28 | plate #8a929c #5a6068 anchor #3a6090 #d0a838; helmet #8a929c full ridge #3a6090; cape #3a6090 anchor #d0a838
Pinball Kid | c boy | olive #2c2420 smile | hair #2a201c wild; shirt #d8a830 short bolt #3a4a90; pants #3a4a90 shorts; socks #d8d4cc high stripes #b84040; boots #b84040 low; cap #b84040 #d8a830 reverse; braces #3a4a90
Magma Brute | c monster fire | | mob magma #e07828 #4a3430; belt #2c2422 #e0a838; wraps #6a5a4c arms
Tax Collector | c boy job | pale #4a4a4a specs frown | hair #4a3c34 parted; shirt #d0ccc4; jacket #5a4a3c #3c3028 lapels; tie #5a3a4a; pants #5a4a3c; boots #26201e low; hat #3c3028 #26201e; pack #7a5a38
Fern Witch | s girl fantasy nature | olive #7aa03a narrow | hair #4a6a3a long; robe #3a4a34 trim leaf #6a8a48 #6a8a48; belt #7a5a38 pouches; boots #4a3828; hat #3a4a34 #8a6a3a cone; gloves #6a8a48
Old Snowman | c winter | | mob snowman #dcdcdc #b0b4b8 #d07828; hat #2c2c34 #a83838; scarf #a83838 stripes #3a6a48; gloves #3a6a48
Camp Cook | c boy food outdoors | brown #2c1e18 beard #1e1614 | shirt #d8d0bc rolled; apron #6a7a50 flame #d87830 #d8b040; pants #5a4a3a; boots #3c302a; bandana #6a7a50; belt #3c302a
Chimney Sweep | c boy job | pale #4a6a4a mud smile | hair #3a2e28 wild; shirt #8a8478 rolled; vest #4a4440; pants #3c3834 knees #6a645c; boots #26201e; cap #4a4440; scarf #8a4438; gloves #26201e
Lizard Merchant | c monster animal | | mob lizard #4a8a78 #2e6458 #c8b878; robe #8a4a6a trim #d0a848; belt #d0a848 pouches; hat #8a4a6a #d0a848 feather #4a8a78
Tennis Coach | c girl sport | dark #2a1c18 smile | hair #1e1614 tail #d8d8d4; shirt #d8d8d4 short middle #3a7a58; skirt #d8d8d4 hem #3a7a58; band #3a7a58; socks #d8d8d4; boots #d8d8d4 #3a7a58 low; scarf #3a7a58
Cave Painter | c boy outdoors | tan #5a3a20 beard #4a2e1c stripe #a84a30 | hair #4a2e1c wild; shirt #a07040 patchy #7a5030 sleeveless ragged; skirt #a07040 patchy #7a5030 ragged; wraps #c8b898 legs; band #7a5030
Toy Soldier | c boy | pink #4a6a9a stripe #c86a60 | hair #3c2c22 short; shirt #b03434 high buttons #d0a838; sash #d8d4cc; pants #d8d4cc line #b03434; boots #26262c tall; helmet #26262c plume #d8d4cc; belt #d8d4cc #d0a838; gloves #d8d4cc
Pumpkin Farmer | c halloween farm | | mob pumpkin #d87a28 #a85418 #5a4a34; overalls #4a5a78; belt #3a2e26; boots #6a4a30; hat #c8a858 #5a7a34; gloves #c8a858
Tide Priestess | c girl sea fantasy | olive #3a8a9a lashes | hair #3a5a6a long; robe #4a8a98 trim fish #c8c0a0 #c8c0a0; band #c8c0a0; belt #c8c0a0; cape #2e5a6a; boots #c8c0a0 low
Gold Statue | c monster | | mob golden #d0a838 #a07c20; robe #a03434 hoops #8a2a2c; cape #3a4a80 anchor #d0a838; crown #d8b848 #a03434; belt #a07c20
Ski Jumper | c boy winter sport | pale #4a80a8 goggle smile | hair #c8a860 short; shirt #d07830 high split #3a5a90; pants #3a5a90 line #d07830; boots #d8d4cc #d07830; gloves #d8d4cc; helmet #d8d4cc #d07830 ridge; belt #26262c
Village Potter | s girl job art | brown #2c1e18 mud smile | hair #2a1e18 bun; shirt #a89880 rolled; apron #7a5844 crate #a87858 #5a4030; skirt #5a6a70 long; boots #4a3830 low; band #a85838
Bog Slime | c monster | | mob jelly #7aa050 #5a7c3a; hat #5a4030 #d0b040; belt #5a4030; shirt #7a5a3a ragged short; pack #8a6a3a
Trail Ranger | c girl outdoors | tan #4a6a3a stern | hair #5a3a24 parted; shirt #b8ac80 buttons #5a4a34; pants #4a5a3c; hat #6a5a3c #3c3024; belt #4a3426 pouches; boots #5a3c28 tall; tie #4a5a3c; pack #6a5a3c
Street Violinist | c boy music | olive #3a2a1e tired | hair #26201c bowl; shirt #c8c0b0; vest #6a3a3a note #d0b060; pants #3c3a44; boots #4a3428; scarf #8a7a4a; hat #3c3a44 #6a3a3a; bowtie #26201c
Ice Yeti | c monster winter | | mob yeti #c8d4dc #8aa0b0; belt #5a4a3a; scarf #a84848; boots #5a4a3a
Pie Judge | c boy food | pink #5a7a9a smile bigbeard #a05a2c | hair #a05a2c ring; shirt #d0b8a0 squares #a86a5a rolled; braces #4a3428; pants #6a5a48; boots #3c2c24; hat #d8c898 #a03c38; bowtie #a03c38
Tribute Drummer | c boy music | dark #2a1c18 teeth | hair #1a1412 mohawk; shirt #3a3a44 sleeveless skull #d8d4cc #3a3a44; pants #7a3a38 lumber #4a2424; boots #26262c tall sole; gloves #26262c; belt #26262c #c8c8cc; wraps #d8d4cc arms
Cactus Sheriff | c monster desert | | mob cactus #5a8a48 #3c6a34; vest #7a5030 star #d8b840; hat #a07a48 #5a3a24; belt #5a3a24 #d8b840; boots #7a5030; scarf #b04038
Clockwork Duchess | c girl fantasy robot | pale #b08030 eyes lips | hair #8a4a2c bun; shirt #7a4a3a high; skirt #5a3a34 long hem #b08840; jacket #b08840 trim #5a3a34; gloves #5a3a34 long; hat #5a3a34 #b08840; boots #3c2824
Bus Conductor | c boy job | brown #2c1e18 smile tache #1e1614 | hair #1e1614 parted; shirt #a8b4c0 buttons #2e4a5a; pants #2e4a5a; jacket #2e4a5a #c8a848 trim; cap #2e4a5a #26262c mark #c8a848 #c8a848; pack #6a4a30; boots #26262c low; tie #a83c38
Stump Spirit | c monster nature | | mob stump #8a6440 #5c4028 #5a8a3c; scarf #5a8a3c patchy #3c6a2c; belt #3c6a2c; gloves #5a8a3c
Water Polo | c boy sport sea | tan #3a5a7a smile | shirt #d8c040 sleeveless hoops #3a6aa0; pants #3a6aa0 shorts line #d8c040; helmet #3a6aa0 #d8c040 cheeks
Museum Guard | s girl job | dark #2a1c18 stern | hair #1a1412 puffy; shirt #c0c4c8 buttons #3a3a40; jacket #6a3038 #d0a848 badge; pants #3a3a40; tie #6a3038; belt #26262c pouches; boots #26262c
Boat Builder | c boy job sea | pale #5a7a5a | hair #c07a3c wild; shirt #6a8a98 rolled hoops #d8d4c8; apron #a87a48; pants #4a5a6a cut; belt #5a3c28 tools; boots #5a3c28 low; bandana #d8c050
Rat Tailor | c animal job | | mob rat #7a6e68 #b8a8a0 #d08a88; shirt #d8d0c0; jacket #4a6a5a #c8a848 trim; pants #5a4a5a lumber #7a6a7a; apron #c8b890; bowtie #a84848; belt #3c302c tools
Stone Mason | c boy job | brown #3a2a1e beard #8a8480 | hair #8a8480 ring; shirt #7a7468 rolled; apron #a08a68; pants #5a5450; boots #4a3a30 sole; gloves #a08a68; band #c8c0ac
Hot Air Pilot | c girl sky | olive #4a3020 goggle smile | hair #5a3824 bob; jacket #7a4e30 #d8c8a8 fleece; shirt #d8d0b8; scarf #b84838; pants #a89468; boots #5a3a26 tall; gloves #5a3a26; helmet #7a4e30 cheeks
Brick Wall Bill | c boy | pale #4a6a8a narrow stubble | hair #8a6a40 flat; shirt #a85440 squares #8a4030; pants #6a6a6a; boots #3a3a3a; cap #6a6a6a; gloves #8a8a86
Garden Imp | c monster fantasy | | mob imp #b04838 #7a2e2c #d8c8a0; overalls #4a6a4a; belt #3a2c24; gloves #d8c8a0
Hermit Crabber | c boy sea | tan #4a7a8a tired bigbeard #a89c88 | hair #a89c88 wild; shirt #4a6a6a patchy #6a8a80; pants #8a7a58 cut patchy #6a5c40; belt #5a4a38 pouches; hat #8a7a58 #4a6a6a; pack #a85a3c
Telly Head | c robot | | mob tv #6a5a4c #3c3430 #8ab0a8; shirt #4a5a6a high; pants #3c3c44; tie #b84038 stripes #d8c040; boots #26262c; belt #26262c
Chess Knight | c boy fantasy games | dark #2a1c18 stern | mail #9a9aa0; tabard #d8d8d4 squares #2c2c32; helmet #9a9aa0 nose rim #2c2c32; gloves #2c2c32; boots #2c2c32 tall; belt #6a4a30
Cheese Trader | c food monster | | mob cheese #d8b048 #b08a28; vest #5a6a80; hat #5a6a80 #d8d4cc; belt #5a4030 pouches; boots #5a4030
Fire Chief | c girl job fire | tan #4a3020 stern | hair #7a3a24 bob; jacket #3a3a3c #d8c848 trim one #d8d8d4; shirt #8a8478 high; pants #3a3a3c; boots #26262c #d8c848; helmet #b83030 #d8c848 ridge rim; gloves #a08858; belt #d8c848
Wolf Tracker | c animal outdoors | | mob wolf #7a7a80 #b8b4b0; jacket #6a4a34 #b8a888 fleece; pants #4a4438; belt #3a2e26 pouches; boots #3a2e26 tall
Star Pupil | s girl school | olive #3a2418 specs smile | hair #26201c pigtails #d0a838; shirt #d8d4cc; vest #7a3438 star #d0a838; skirt #4a4a58 lumber #6a6a78 knee; tie #7a3438 stripes #d0a838; socks #d8d4cc high; boots #3c2c26 low; pack #7a3438
Barnacle Ghost | c monster sea halloween | | mob ghost #b8c8c4 #7a9890; shirt #a05a3c ragged; bandana #a83c3c; pants #3a4a68; belt #4a4238 #a8a040; sash #7a9890
Crate Mimic | c monster | | mob mimic #8a6238 #5a3e24; belt #a0a0a4 #d0a838; helmet #6a4828 ridge #a0a0a4 rim
Festival Lantern Boy | c boy | tan #3a2418 smile | hair #26201c block; robe #b84838 trim #d8b048; belt #d8b048 #26262c; band #d8d4cc wide; boots #6a4a34 low; wraps #d8d4cc legs
Mountain Dwarf | c boy fantasy | pink #5a5a3a bigbeard #b0602c stern | hair #b0602c long; mail #8a8a90; tabard #3a5a48 crown #d0a838 #a03434; helmet #8a8a90 horns rim #d0a838; belt #5a3c28 #d0a838; boots #5a3c28 #8a7a5c tall; gloves #5a3c28
Tiny Cyclops | c monster | | mob cyclops #a878a0 #8a5a84; overalls #c8a848; boots #5a4a3c
Submarine Cook | c girl food sea | brown #2c1e18 smile lashes | hair #1e1614 bowl; shirt #d8d8d4 rolled hoops #3a4a6a; apron #d8c890 fish #3a4a6a; pants #3a4a6a; chef #d8d8d4; boots #26262c; scarf #b84038
Penguin Porter | c animal winter | | mob penguin #d8d8d4 #26262c #d88a30; vest #a83838 split #a83838; cap #a83838 #d0a848 mark #d0a848 #d0a848; bowtie #d0a848
Bamboo Monk | c boy | tan #3a2a1e tired | hair #26201c bald; robe #c87830; sash #8a4a24; belt #8a4a24 #8a4a24; boots #a8906a low; wraps #d8c8a0 arms; hat #d8c088 #8a4a24
Alien Gardener | c space monster | | mob alien #8ab878 #5a8a58; overalls #7a5a8a; hat #d0c080 #7a5a8a; gloves #d8a848; boots #5a4a40
Stage Mime | c neutral | pale #2c2c34 lips stripe #2c2c34 | hair #26201e bob; shirt #d8d8d4 hoops #26262c; pants #26262c; braces #b03434; gloves #d8d8d4; hat #26262c #b03434; boots #26262c low
Gingerbread Baker | c food winter | | mob gingerbread #a8683a #d8a878 #e0a0a0; apron #d8d4cc heart #b84040; scarf #4a7a50 stripes #d8d4cc
Archaeologist | s girl outdoors job | brown #3a5a3a specs smile | hair #2a1e18 tail #c8a868; shirt #d0c8a8 rolled buttons #8a7a58; vest #8a7048; pants #a89868 shorts; belt #5a4030 tools; socks #d0c8a8; boots #6a4a30; hat #a89060 #5a4030
Bear Wrestler | c animal sport | | mob bear #6a4428 #a87a50; pants #3a6a9a shorts line #d8c040; belt #d8b040 #a83434; wraps #d8d4cc arms; band #a83434
Iron Submariner | c sea robot | | mob robot #5a7a80 #34484e; bubble #b08a48 #7a5c2c; belt #3a3230; boots #3c3a40 sole; tank #b08a48 #3a3230; gloves #7a5c2c
Paper Pirate Girl | c girl sea | dark #2a1c18 patch smile | hair #1a1412 long; shirt #d8d4cc rolled; vest #3a5a7a skull #d8d4cc; skirt #a83c38 hoops #d8d4cc; boots #3c2c24 tall; hat #26262c #d0a838; belt #6a4a30 #d0a838; sash #d0a838
Plague Herbalist | c halloween | pale #4a4a4a shades | robe #3c3a3a; hat #2c2a2a #5a4630; mask #3c3a3a #b0a078 snout; belt #5a4630 pouches; gloves #5a4630; boots #26201e; pack #5a4630
Tram Driver | s girl job | olive #3a2a1e smile lashes | hair #2a201c bob; shirt #c8ccc0 buttons #3a6a4a; vest #3a6a4a; pants #4a4a44; cap #3a6a4a #26262c mark #c8b050 #c8b050; tie #a03c38; boots #26262c low; gloves #26262c
Shield Maiden | c girl fantasy | pink #4a7aa0 stern stripe #3a5a8a | hair #d0a850 long; mail #8a8a90; tabard #6a4a34 patchy #54382a; helmet #8a8a90 horns nose; belt #3a2a20 #c8a848; boots #6a4a34 #b8a888 tall; cape #3a5a8a; gloves #6a4a34
Disco Aunt | s girl music | dark #2a1c18 shades lips | hair #1a1412 puffy; shirt #c85a28 dots #d8b040; pants #7a3a5a line #d8b040; belt #d8b040 #d8d4cc; boots #d8d4cc tall; band #d8b040; scarf #7a3a5a
Greenhouse Girl | c girl nature job | tan #5a8a4a smile | hair #8a4a2a tail #5a8a4a; shirt #c8b8d0 rolled dots #7a5a8a; overalls #5a7a4a; gloves #c89a50; boots #3a5a3a tall; hat #d0c090 #5a8a4a; belt #6a4a30 tools
Moon Miner | s girl space job | brown #2a1c18 smile | shirt #8a8a98 high split #6a6a78; pants #8a8a98 knees #c8a030; belt #c8a030 tools; boots #4a4a54 tall sole; gloves #c8a030; tank #6a6a78 #3a3a44; bubble #8a8a98 #4a90a0 visor
`;

export default cast(CAST, draw);
