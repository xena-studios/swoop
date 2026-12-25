// Style 2, flat. Cut paper: solid poster colours, one darker piece laid under each, hard edges.
// The side of every box that faces away from the light is the darker paper, whole.

import { cast, fromLch, parse, toLch } from "../uv.mjs";

// The box of papers. In the cast below, "*red" is the red one.
const PAPER = {
  red: "#e2453c",
  brick: "#b5392f",
  coral: "#f4806a",
  pink: "#f7a8b4",
  orange: "#f28a2e",
  rust: "#c4602c",
  yellow: "#f8c63a",
  butter: "#fbe39a",
  mustard: "#d9a02c",
  lime: "#a8c94a",
  green: "#4a9f5c",
  pine: "#28604c",
  mint: "#9ed8bd",
  teal: "#2a9a98",
  sky: "#86c5e8",
  blue: "#3673c4",
  navy: "#26365f",
  lilac: "#b8a2dc",
  purple: "#74509f",
  plum: "#5a2f52",
  white: "#f7f3ea",
  cream: "#efe0c2",
  stone: "#b8b3a8",
  slate: "#5f6b78",
  ink: "#2b2b36",
  brown: "#7a4a30",
  tan: "#c08a5a",
  cocoa: "#4c2f28",
};
const SKIN = {
  a: "#fbdcc4",
  b: "#f3c09a",
  c: "#dda074",
  d: "#bd7c50",
  e: "#96593a",
  f: "#6f4130",
  g: "#4d2e27",
};
const lit = (c) => parse(c);
const under = (c) => {
  const [L, C, H] = toLch(parse(c));
  return fromLch(L > 0.9 ? L - 0.09 : L * 0.84, C * 1.02 + (C < 0.03 ? 0.008 : 0), H);
};
/** A sheet of paper: lit everywhere but on its left side and underneath. */
const paper = (c) => (q) =>
  q.face === "bottom" ||
  (q.face === "left" && !q.part.startsWith("arm") && !q.part.startsWith("leg")) ||
  (q.face === "right" && q.part.startsWith("leg") && q.layer === "base")
    ? under(c)
    : lit(c);

// Big simple pictures, for chests and backs. a, b, c are the picture's own papers.
const PICTURE = {
  sun: "..aa../.aaaa./aaaaaa/aaaaaa/.aaaa./..aa..",
  rain: ".aaaa./aaaaaa/aaaaaa/....../b..b../..b..b",
  apple: "...b../..b.../.aaaa./aaaaaa/aaaaaa/.aaaa.",
  pear: "..b../..a../.aaa./aaaaa/aaaaa/.aaa.",
  lemon: "....b/.aab./aaaa./aaaa./.aa..",
  melon: "aaaaaa/bbbbbb/bcbbcb/.bbbb./..bb..",
  cherries: "..bbb/.b.b./b..b./aa.aa/aa.aa",
  umbrella: "..aa../.aaaa./abaaba/..c.../..c.../..cc..",
  boat: "..a.../..aa../..aaa./..c.../bbbbbb/.bbbb.",
  house: "..aa../.aaaa./aaaaaa/.bbbb./.bccb./.bccb.",
  heart: ".a..a./aaaaaa/aaaaaa/.aaaa./..aa..",
  star: "..aa../..aa../aaaaaa/.aaaa./.aaaa./aa..aa",
  moon: ".aaa./aa.../aa.../aa.../.aaa.",
  fish: ".aa..b/aaaabb/acaabb/aaaabb/.aa..b",
  bird: "..aa../.acab./aaaa../aaaaa./.aaa../..b...",
  cup: ".c.c../aaaaa./aaaaab/aaaaab/aaaaa./.aaa..",
  key: ".aa./a..a/.aa./.a../.aa./.a..",
  leaf: "...aa/.aaaa/aaaba/aaba./aba../b....",
  tulip: "a.a.a/aaaaa/.aaa./..b../bbb../..b..",
  peak: "..cc../..aa../.aaaa./.aaaab/aaaabb/aaabbb",
  wave: "....../.aa.../a..a../...aa./aaaaaa/aaaaaa",
  bolt: "..aa./.aa../aaaa./..aa./.aa../.a...",
  eye: ".aaaa./aabbaa/abccba/aabbaa/.aaaa.",
  envelope: "aaaaaa/baaaab/abaaba/aabbaa/aaaaaa",
  clock: ".aaaa./aabaaa/aabaaa/aabbba/aaaaaa/.aaaa.",
  egg: ".aaa./aabba/aabba/aaaaa/.aaa.",
  note: ".aaaa/.a..a/.a..a/aa.aa/aa.aa",
  bread: ".aaa../aaaaa./abaaba/aabaab/.aaaaa",
  cross: "..aa../..aa../aaaaaa/aaaaaa/..aa../..aa..",
  arch: ".aaaa./abbbba/abccba/abccba/abccba",
  dice: "aaaaaa/abaaba/aaaaaa/aaaaaa/abaaba/aaaaaa",
  tri: "..aa../..aa../.abba./.abba./abbbba/aaaaaa",
  rings: ".aaaa./abbbba/abccba/abccba/abbbba/.aaaa.",
  steps: "a...../aa..../bbb.../bbbb../ccccc./cccccc",
  anchor: "..aa../..aa../aaaaaa/..aa../a.aa.a/.aaaa.",
  mug: "aaaa../abbaaa/abba.a/abbaaa/aaaa..",
  kite: "..aa../.aabb./aaabbb/.aabb./..ab../..c.../.c....",
  snow: "a.aa.a/.aaaa./aa..aa/aa..aa/.aaaa./a.aa.a",
  flame: "..a.../..aa../.aaaa./aabbaa/aabbaa/.abba.",
  ball: ".aabb./aaabbb/aaabbb/bbbaaa/bbbaaa/.bbaa.",
  number: "..aa../.aaa../..aa../..aa../..aa../.aaaa.",
  two: ".aaa../a..aa./...aa./..aa../.aa.../aaaaa.",
  check: "aabbaa/aabbaa/bbaabb/bbaabb/aabbaa/aabbaa",
};
function picture(s, p, where) {
  const name = p.one(Object.keys(PICTURE));
  if (!name) return;
  const rows = PICTURE[name];
  const w = Math.max(...rows.split("/").map((r) => r.length));
  const y = p.has("low") ? 5 : 3;
  const face = p.has("behind") ? "back" : "front";
  const pal = Object.fromEntries(
    ["a", "b", "c"].map((k, i) => [k, lit(p.c(i + (where ?? 0), PAPER.white))]),
  );
  s.stamp("body", "top", face, Math.floor((8 - w) / 2), y, rows, pal);
}

// Hair is one blunt silhouette: a fringe, side lengths front to back, a back edge.
const CUT = {
  bowl: ["44444444", 4, 4],
  block: ["33333333", "55667777", 7],
  helmet: ["33333333", 7, 7],
  corner: ["12345555", "55555555", 5],
  side: ["54321111", "44445555", 5],
  arch: ["64322346", 7, 7],
  peak: ["43211234", "44445566", 6],
  notch: ["33300333", "44445555", 6],
  teeth: ["42424242", "42424242", 6],
  cap: ["22222222", "33334444", 4],
  high: ["11111111", "22223333", 4],
  curl: ["43344334", "65566556", 7],
  long: ["53222235", 8, 8],
  sheet: ["33333333", 8, 8],
  tower: ["22222222", "44444444", 5],
  bald: ["00000000", "00004444", 4],
};
function hair(s, p) {
  const c = p.c(0);
  const cut = CUT[p.one(Object.keys(CUT))];
  if (!cut) throw new Error(`${s.id}: no cut`);
  const col = (v, i) => (typeof v === "string" ? Number(v[i]) : v);
  const [f, side, back] = cut;
  const thin = p.has("thin");
  const reach = (q) =>
    q.face === "front"
      ? col(f, q.fx)
      : q.face === "back"
        ? back
        : col(side, q.face === "right" ? 7 - q.fx : q.fx);
  const two = p.has("two") ? p.c(1) : null;
  const body = (q) => {
    const n = q.face === "top" ? 9 : reach(q);
    if (q.y >= n && q.face !== "top") return null;
    if (q.face === "top" && f === "00000000") return null;
    if (
      two &&
      (q.face === "front"
        ? q.fx > 3
        : q.face === "back"
          ? q.fx < 4
          : q.face === "top"
            ? q.fx > 3
            : q.face === "left")
    )
      return paper(two)(q);
    if (q.face === "back" && q.y === n - 1) return under(c);
    return paper(c)(q);
  };
  s.wrap("head", "base", 0, 7, body, { top: true });
  if (!thin) s.wrap("head", "outer", 0, 7, body, { top: true });
  const tail = (rows, face = "back", x = 0, y = 0) =>
    s.stamp("body", "outer", face, x, y, rows, {
      h: lit(c),
      d: under(c),
      t: lit(p.c(p.has("two") ? 2 : 1, PAPER.red)),
    });
  if (p.has("down")) {
    tail("hhhhhhhh/hhhhhhhh/hhhhhhhh/hhhhhhhh/dddddddd");
    tail("hh....hh/hh....hh/hh....hh/dd....dd", "front");
    tail("hhhh/hhhh/dddd", "right");
    tail("hhhh/hhhh/dddd", "left");
  }
  if (p.has("waist"))
    tail("hhhhhhhh/hhhhhhhh/hhhhhhhh/hhhhhhhh/hhhhhhhh/.hhhhhh./.hhhhhh./..hhhh../..dddd..");
  if (p.has("tail")) tail(".tttt./.hhhh./.hhhh./.hhhh./.hhhh./..hh../..dd..", "back", 1);
  if (p.has("tails")) {
    tail("tt....tt/hh....hh/hh....hh/hh....hh/hh....hh/dd....dd", "front");
    tail("tt....tt/hh....hh/hh....hh/hh....hh/hh....hh/dd....dd");
  }
  if (p.has("plait")) tail(".hh./hddh/.hh./hddh/.hh./hddh/.tt./.dd.", "back", 2);
  const knob = (x, z, w = 3) => {
    s.stamp("head", "outer", "top", x, z, Array(w).fill("k".repeat(w)).join("/"), { k: under(c) });
    s.stamp("head", "outer", "top", x + 1, z + 1, w > 3 ? "hh/hh" : "h", { h: lit(c) });
  };
  if (p.has("bun")) knob(2, 1, 4);
  if (p.has("buns")) {
    knob(0, 2);
    knob(5, 2);
    s.stamp("head", "outer", "right", 3, 0, "ddd/ddd", { d: under(c) });
    s.stamp("head", "outer", "left", 2, 0, "ddd/ddd", { d: under(c) });
  }
}

// Faces: dots, and very little else.
function face(s, who, skin) {
  const k = lit(PAPER.ink);
  const eyes = who.one(
    ["wide", "close", "shut", "wink", "big", "low", "up", "ring", "square", "line"],
    "wide",
  );
  const E = {
    wide: ".k....k./.k....k.",
    close: "..k..k../..k..k..",
    shut: "......../kk....kk",
    wink: ".k....../.k...kk.",
    big: "kk....kk/kk....kk",
    low: "......../.k....k./.k....k.",
    up: ".k....k./.k....k./........",
    ring: ".rrrrrr./rkrrrrkr/.rrrrrr.",
    square: "rrrrrrrr/rkr..rkr/rrr..rrr",
    line: "......../.kk..kk.",
  }[eyes];
  s.stamp(
    "head",
    "base",
    "front",
    0,
    eyes === "up" || eyes === "ring" || eyes === "square" ? 3 : 4,
    E,
    { k, r: lit(who.c(0, PAPER.white)) },
  );
  const blush = under(skin);
  if (who.has("cheeks"))
    s.stamp("head", "base", "front", 0, 6, "p......p", { p: lit(who.c(0, PAPER.coral)) });
  if (who.has("nose")) s.stamp("head", "base", "front", 3, 5, "nn", { n: blush });
  if (who.has("smile")) s.stamp("head", "base", "front", 3, 6, "mm", { m: k });
  if (who.has("mouth")) s.stamp("head", "base", "front", 3, 6, "mm/mm", { m: lit(PAPER.red) });
  if (who.has("grin")) s.stamp("head", "base", "front", 2, 6, "wwww", { w: lit(PAPER.white) });
  const b = who.colors.at(-1) ?? PAPER.brown;
  const B = { b: lit(b), d: under(b) };
  if (who.has("beard")) {
    s.stamp("head", "base", "front", 0, 6, "bbbbbbbb/bbbbbbbb", B);
    s.stamp("head", "outer", "front", 0, 6, "bbbbbbbb/bbbbbbbb", B);
    s.stamp("head", "base", "right", 5, 5, "bbb/bbb/bbb", B);
    s.stamp("head", "base", "left", 0, 5, "ddd/ddd/ddd", B);
    s.stamp("body", "outer", "front", 1, 0, "bbbbbb/.bbbb.", B);
  }
  if (who.has("tache")) s.stamp("head", "outer", "front", 1, 6, "bbbbbb", B);
  if (who.has("chin")) s.stamp("head", "base", "front", 2, 7, "bbbb", B);
}

const whole = (s, part, layer, c, y0 = 0, y1 = 11, o = {}) =>
  s.wrap(part, layer, y0, y1, paper(c), o);
/** Papers laid side by side on a garment. */
function sheeted(p) {
  const [a, b, c] = [p.c(0), p.c(1, PAPER.white), p.c(2, p.c(1, PAPER.white))];
  const k = p.one([
    "hoops",
    "bands",
    "halves",
    "yoke",
    "chest",
    "checks",
    "diagonal",
    "spots",
    "thirds",
    "bars",
    "hem",
  ]);
  const by = (f) => (q) => paper(f(q))(q);
  const u = (q) => q.x + 40;
  return (
    {
      hoops: by((q) => (Math.floor(q.y / 2) % 2 ? b : a)),
      bands: by((q) => [a, b, c][Math.floor(q.y / 3) % 3]),
      halves: by((q) =>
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
      ),
      yoke: by((q) => (q.y < 4 ? b : a)),
      chest: by((q) => (q.y > 3 && q.y < 7 ? b : a)),
      checks: by((q) => ((Math.floor(u(q) / 2) + Math.floor(q.y / 2)) % 2 ? b : a)),
      diagonal: by((q) => (Math.floor((u(q) + q.y) / 3) % 2 ? b : a)),
      spots: by((q) =>
        (u(q) % 4 === 1 && q.y % 4 === 1) || (u(q) % 4 === 3 && q.y % 4 === 3) ? b : a,
      ),
      thirds: by((q) => (q.y < 4 ? a : q.y < 8 ? b : c)),
      bars: by((q) => (Math.floor(u(q) / 2) % 2 ? b : a)),
      hem: by((q) => (q.y > 9 ? b : a)),
    }[k] ?? paper(a)
  );
}

const PIECES = {
  hair,
  top(s, p) {
    const m = sheeted(p);
    s.wrap("body", "base", 0, 11, m, { top: true, bottom: true });
    const n = p.has("bare") ? 0 : p.has("short") ? 5 : p.has("mid") ? 7 : 11;
    if (n)
      s.wrap("arms", "base", 0, n - 1, p.has("sleeves") ? paper(p.c(p.colors.length - 1)) : m, {
        top: true,
      });
    if (p.has("scoop")) s.stamp("body", "base", "front", 2, 0, "nnnn/.nn.", { n: s.skin });
    if (p.has("vee")) s.stamp("body", "base", "front", 2, 0, "nnnn/.nn./.nn.", { n: s.skin });
    picture(s, p, 1);
  },
  collar(s, p) {
    const c = { a: lit(p.c(0)) };
    if (p.has("round")) s.stamp("body", "outer", "front", 0, 0, "aaa..aaa/.aa..aa.", c);
    else if (p.has("big")) {
      s.stamp("body", "outer", "front", 0, 0, "aaa..aaa/aaaaaaaa/aa.aa.aa", c);
      s.wrap("body", "outer", 0, 1, paper(p.c(0)), { faces: ["back", "left", "right"] });
    } else if (p.has("high")) whole(s, "body", "outer", p.c(0), 0, 0, { top: true });
    else s.stamp("body", "outer", "front", 1, 0, "aa..aa/.a..a.", c);
  },
  buttons(s, p) {
    const x = p.has("double") ? "a..a" : ".a";
    s.stamp("body", "top", "front", 2, 2, `${x}/..../${x}/..../${x}`, { a: lit(p.c(0)) });
  },
  trousers(s, p) {
    const n = p.has("shorts") ? 5 : p.has("crop") ? 8 : 12;
    whole(s, "body", "base", p.c(0), p.has("high") ? 7 : 10, 11, { bottom: true });
    s.wrap("legs", "base", 0, n - 1, sheeted(p), { top: true, bottom: n === 12 });
    if (p.has("wide")) whole(s, "legs", "outer", p.c(0), n - 5, n - 2);
    if (p.has("stripe"))
      s.stamp("legs", "base", "right", 1, 0, Array(n).fill("aa").join("/"), { a: lit(p.c(1)) });
    if (p.has("patch")) s.stamp("legR", "base", "front", 1, 4, "aaa/aaa", { a: lit(p.c(1)) });
  },
  skirt(s, p) {
    const m = sheeted(p);
    const n = p.has("long") ? 9 : p.has("maxi") ? 11 : 5;
    s.wrap("body", "outer", 8, 11, paper(p.c(0)));
    s.wrap(
      "legs",
      "outer",
      0,
      n,
      (q) => (q.y === n ? paper(p.c(p.has("trim") ? p.colors.length - 1 : 0))(q) : m(q)),
      { top: true },
    );
    whole(s, "legs", "base", p.c(0), 0, Math.max(0, n - 2), { top: true });
  },
  bib(s, p) {
    const c = p.c(0);
    whole(s, "body", "base", c, 7, 11, { bottom: true });
    if (!p.has("skirted")) whole(s, "legs", "base", c, 0, p.has("shorts") ? 5 : 10, { top: true });
    s.stamp("body", "outer", "front", 1, 0, "a....a/b....b/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa", {
      a: lit(c),
      b: lit(p.c(1, PAPER.yellow)),
    });
    s.stamp("body", "outer", "back", 1, 0, "a....a/a....a/a....a/aaaaaa/aaaaaa/aaaaaa/aaaaaa", {
      a: lit(c),
    });
    if (p.has("skirted")) PIECES.skirt(s, p);
    picture(s, p, 2);
  },
  coat(s, p) {
    const c = p.c(0);
    const m = sheeted(p);
    const n = p.has("short") ? 0 : p.has("maxi") ? 9 : 5;
    s.wrap("body", "outer", 0, 11, m, { top: true });
    s.wrap("arms", "outer", 0, 10, m, { top: true });
    s.wrap("arms", "base", 0, 10, paper(c), { top: true });
    if (n) s.wrap("legs", "outer", 0, n - 1, m);
    if (p.has("open")) {
      s.stamp("body", "outer", "front", 2, 0, Array(12).fill("----").join("/"), {});
      if (n) {
        s.stamp("legR", "outer", "front", 2, 0, Array(n).fill("--").join("/"), {});
        s.stamp("legL", "outer", "front", 0, 0, Array(n).fill("--").join("/"), {});
      }
    } else s.stamp("body", "outer", "front", 4, 1, Array(11).fill("d").join("/"), { d: under(c) });
    if (p.has("trim")) {
      const t = p.c(p.colors.length - 1);
      whole(s, "arms", "outer", t, 9, 10);
      whole(s, n ? "legs" : "body", "outer", t, n ? n - 1 : 11, n ? n - 1 : 11);
    }
    if (p.has("pockets"))
      s.stamp("body", "outer", "front", 0, 7, "aa....aa/dd....dd", { a: under(c), d: under(c) });
    picture(s, p, p.has("trim") ? 2 : 1);
  },
  cloak(s, p) {
    const c = p.c(0);
    s.wrap("body", "outer", 0, 11, sheeted(p), { faces: ["back", "left", "right"], top: true });
    s.stamp("body", "outer", "front", 0, 0, "aaaaaaaa/aabbbbaa/aa....aa/a......a", {
      a: lit(c),
      b: lit(p.c(1, PAPER.yellow)),
    });
    whole(s, "arms", "outer", c, 0, 5, { top: true });
    whole(s, "legs", "outer", c, 0, 8, { faces: ["back"] });
    picture(s, p, 1);
  },
  apron(s, p) {
    const c = p.c(0);
    s.stamp(
      "body",
      "outer",
      "front",
      1,
      2,
      "a....a/aaaaaa/aaaaaa/aaaaaa/dddddd/aaaaaa/aaaaaa/aaaaaa/aaaaaa/aaaaaa",
      { a: lit(c), d: under(c) },
    );
    s.stamp("body", "outer", "back", 0, 6, "dddddddd/...dd.../..d..d..", { d: under(c) });
    s.stamp("legR", "outer", "front", 1, 0, "aaa/aaa/aaa/aaa", { a: lit(c) });
    s.stamp("legL", "outer", "front", 0, 0, "aaa/aaa/aaa/aaa", { a: lit(c) });
    picture(s, p, 1);
  },
  sash(s, p) {
    s.stamp(
      "body",
      "top",
      "front",
      0,
      0,
      "aa....../aaa...../.aaa..../..aaa.../...aaa../....aaa./.....aaa/......aa",
      { a: lit(p.c(0)) },
    );
    s.stamp(
      "body",
      "top",
      "back",
      0,
      0,
      "......aa/.....aaa/....aaa./...aaa../..aaa.../.aaa..../aaa...../aa......",
      { a: lit(p.c(0)) },
    );
  },
  belt(s, p) {
    whole(s, "body", "outer", p.c(0), 8, 9);
    s.stamp("body", "outer", "front", 3, 8, "bb/bb", { b: lit(p.c(1, PAPER.yellow)) });
  },
  scarf(s, p) {
    const m = sheeted(p);
    s.wrap("body", "outer", 0, 1, m, { top: true });
    s.stamp("body", "outer", p.has("behind") ? "back" : "front", 5, 2, "aa/aa/aa/bb", {
      a: lit(p.c(0)),
      b: under(p.c(0)),
    });
  },
  tie(s, p) {
    s.stamp("body", "top", "front", 3, 0, "aa/aa/aa/aa/aa/aa/bb", {
      a: lit(p.c(0)),
      b: under(p.c(0)),
    });
  },
  bowtie(s, p) {
    s.stamp("body", "outer", "front", 2, 0, "abba/a..a", { a: lit(p.c(0)), b: under(p.c(0)) });
  },
  shoes(s, p) {
    const n = p.has("boots") ? 5 : p.has("high") ? 3 : 2;
    whole(s, "legs", "base", p.c(0), 12 - n, 11, { bottom: true });
    if (p.has("boots", "big")) whole(s, "legs", "outer", p.c(0), 12 - n, 11, { bottom: true });
    if (p.colors[1])
      whole(
        s,
        "legs",
        p.has("boots", "big") ? "outer" : "base",
        p.c(1),
        p.has("cuff") ? 12 - n : 11,
        p.has("cuff") ? 12 - n : 11,
        { bottom: !p.has("cuff") },
      );
  },
  socks(s, p) {
    s.wrap("legs", "base", p.has("tall") ? 4 : 7, 11, sheeted(p));
  },
  gloves(s, p) {
    whole(s, "arms", "outer", p.c(0), p.has("long") ? 6 : 9, 11, { bottom: true });
  },
  bag(s, p) {
    const c = p.c(0);
    s.stamp(
      "body",
      "outer",
      "back",
      1,
      1,
      "aaaaaa/aaaaaa/aaaaaa/dddddd/aabbaa/aabbaa/aaaaaa/aaaaaa",
      { a: lit(c), d: under(c), b: lit(p.c(1, PAPER.yellow)) },
    );
    s.stamp("body", "outer", "front", 1, 0, "a....a/a....a/a....a/a....a/a....a", { a: under(c) });
  },
  satchel(s, p) {
    PIECES.sash(s, p);
    s.stamp("body", "outer", "left", 0, 6, "aaaa/abba/aaaa/aaaa", {
      a: lit(p.c(0)),
      b: lit(p.c(1, PAPER.white)),
    });
  },
  badge(s, p) {
    s.stamp("body", "top", "front", 5, 3, "aa/aa", { a: lit(p.c(0)) });
  },
  wings(s, p) {
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      1,
      "aa....aa/aaa..aaa/aaabbaaa/aaabbaaa/.aabbaa./.aa..aa./aa....aa",
      { a: lit(p.c(0)), b: lit(p.c(1)) },
    );
  },
  // Hats.
  cap(s, p) {
    whole(s, "head", "outer", p.c(0), 0, 1, { top: true });
    s.stamp("head", "outer", p.has("behind") ? "back" : "front", 0, 2, "aaaaaaaa", {
      a: lit(p.c(1, p.c(0))),
    });
    if (p.colors[2]) s.stamp("head", "outer", "front", 3, 0, "bb/bb", { b: lit(p.c(2)) });
  },
  beanie(s, p) {
    s.wrap("head", "outer", 0, 2, sheeted(p), { top: true });
    if (p.has("bobble"))
      s.stamp("head", "outer", "top", 2, 2, ".aa./aaaa/aaaa/.aa.", {
        a: lit(p.c(p.colors.length - 1)),
      });
  },
  brim(s, p) {
    whole(s, "head", "outer", p.c(0), 0, 1, { top: true });
    whole(s, "head", "outer", p.c(1, p.c(0)), 1, 1);
    whole(s, "head", "outer", p.c(0), 2, 2);
  },
  tall(s, p) {
    s.wrap("head", "outer", 0, 2, sheeted(p), { top: true });
  },
  hard(s, p) {
    whole(s, "head", "outer", p.c(0), 0, 2, { top: true });
    s.stamp("head", "outer", "top", 3, 0, Array(8).fill("bb").join("/"), {
      b: lit(p.c(1, p.c(0))),
    });
    s.stamp("head", "outer", "front", 3, 0, "bb/bb", { b: lit(p.c(1, p.c(0))) });
    s.stamp("head", "outer", "back", 3, 0, "bb/bb", { b: lit(p.c(1, p.c(0))) });
    if (p.has("lamp"))
      s.stamp("head", "outer", "front", 2, 0, "cccc/cwwc", {
        c: lit(PAPER.slate),
        w: lit(PAPER.butter),
      });
  },
  hood(s, p) {
    whole(s, "head", "outer", p.c(0), 0, 7, { top: true });
    s.stamp("head", "outer", "front", 1, 2, "------/------/------/------/------/------", {});
    if (p.has("point")) s.stamp("head", "outer", "front", 1, 2, "a....a", { a: lit(p.c(0)) });
    if (p.has("rim"))
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        1,
        "bbbbbbbb/b......b/b......b/b......b/b......b/b......b/b......b",
        { b: lit(p.c(1)) },
      );
    if (p.has("ears")) ears(s, "cat", p.c(0), p.c(1));
  },
  crown(s, p) {
    whole(s, "head", "outer", p.c(0), 1, 2);
    s.stamp("head", "outer", "right", 0, 0, "a.a.a.a.", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "front", 0, 0, "a.aaaa.a", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "left", 0, 0, ".a.a.a.a", { a: under(p.c(0)) });
    s.stamp("head", "outer", "back", 0, 0, "a.a..a.a", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "front", 3, 1, "bb", { b: lit(p.c(1, PAPER.red)) });
  },
  band(s, p) {
    whole(s, "head", "outer", p.c(0), 1, p.has("wide") ? 2 : 1);
  },
  flower(s, p) {
    s.stamp("head", "outer", "front", 5, 0, ".a./aba/.a.", {
      a: lit(p.c(0)),
      b: lit(p.c(1, PAPER.yellow)),
    });
  },
  bow(s, p) {
    s.stamp("head", "outer", "front", 2, 0, "aabaa/aa.aa".slice(0, 11), {
      a: lit(p.c(0)),
      b: under(p.c(0)),
    });
    s.stamp("head", "outer", "top", 1, 5, "aa..aa/aabbaa/aa..aa", {
      a: lit(p.c(0)),
      b: under(p.c(0)),
    });
  },
  veil(s, p) {
    whole(s, "head", "outer", p.c(0), 0, 7, { top: true });
    s.stamp("head", "outer", "front", 1, 2, "------/------/------/------/------", {});
    s.wrap("body", "outer", 0, 3, paper(p.c(0)), { top: true });
    s.stamp("body", "outer", "front", 0, 4, ".aaaaaa./..aaaa..", { a: lit(p.c(0)) });
    s.stamp("body", "outer", "back", 0, 4, ".aaaaaa./..aaaa..", { a: lit(p.c(0)) });
  },
  shades(s, p) {
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      4,
      p.has("round") ? ".aa..aa./.aa..aa." : "aaaaaaaa/.aa..aa.",
      { a: lit(p.c(0, PAPER.ink)) },
    );
  },
  phones(s, p) {
    for (const f of ["right", "left"])
      s.stamp("head", "outer", f, 2, 3, "aaaa/abba/abba/aaaa", {
        a: f === "left" ? under(p.c(0)) : lit(p.c(0)),
        b: lit(p.c(1)),
      });
    for (const f of ["right", "left"])
      s.stamp("head", "outer", f, 3, 0, "aa/aa/aa", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "top", 0, 3, "aaaaaaaa/aaaaaaaa", { a: lit(p.c(0)) });
  },
  mask(s, p) {
    whole(s, "head", "outer", p.c(0), 5, 7, { faces: ["front"] });
    s.stamp("head", "outer", "right", 4, 5, "aaaa/aaaa", { a: lit(p.c(0)) });
    s.stamp("head", "outer", "left", 0, 5, "aaaa/aaaa", { a: under(p.c(0)) });
  },
  checked(s, p) {
    const m = [paper(p.c(0)), paper(p.c(1))];
    for (const [q, y] of [
      ["head", 7],
      ["body", 11],
      ["arms", 11],
      ["legs", 6],
    ])
      s.wrap(
        q,
        "outer",
        0,
        y,
        (c) =>
          (q === "head" && c.face === "front") || (c.y > y - 2 && (c.x + 40) % 4 > 1)
            ? null
            : m[(Math.floor((c.x + 40) / 2) + Math.floor(c.y / 2)) % 2](c),
        { top: true },
      );
  },
  tail(s, p) {
    s.stamp("body", "outer", "back", 2, 7, ".aa./aaaa/aaaa/bbbb/.bb.", {
      a: lit(p.c(0)),
      b: lit(p.c(1)),
    });
  },
  print(s, p) {
    p.words.push("behind");
    picture(s, p, 0);
  },
  thing: figure,
};

function ears(s, kind, c, inner) {
  const pal = { a: lit(c), b: lit(inner), d: under(c) };
  const E = {
    cat: ["a......a/aa....aa", "a......a/ab....ba"],
    round: ["aa....aa/aa....aa", "aa....aa/ab....ba/aa....aa"],
    tall: ["......", ".ab..ba./.ab..ba./.ab..ba./.aa..aa."],
    flop: ["......", "........"],
    horn: ["b......b/b......b", "b......b/b......b"],
  }[kind];
  s.stamp("head", "outer", "top", 0, 3, E[1], pal);
  if (kind !== "tall" && kind !== "flop") s.stamp("head", "outer", "front", 0, 0, E[0], pal);
  if (kind === "flop") {
    s.stamp("head", "outer", "right", 4, 1, "bbb/bbb/bbb/bbb/.b.", pal);
    s.stamp("head", "outer", "left", 1, 1, "bbb/bbb/bbb/bbb/.b.", pal);
  }
  if (kind === "round") {
    s.stamp("head", "outer", "right", 3, 0, "aaa/aaa", pal);
    s.stamp("head", "outer", "left", 2, 0, "ddd/ddd", pal);
  }
}

// Creatures and things: one drawing each. a to e are the papers given, k ink, w white.
const FIGURE = {
  cat: {
    f: "aaaaaaaa/abaabaab/aaaaaaaa/akaaaaka/akaaaaka/aacddcaa/aaccccaa/aaaaaaaa",
    ears: "cat",
  },
  bear: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akbbbbka/aabkkbaa/aabbbbaa/aaaaaaaa",
    ears: "round",
  },
  rabbit: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/caabbaac/aaawwaaa/aaaaaaaa",
    ears: "tall",
  },
  fox: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/bkaaaakb/bbbaabbb/bbbkkbbb/bbbbbbbb",
    ears: "cat",
  },
  panda: {
    f: "aaaaaaaa/aaaaaaaa/abbaabba/bbwaawbb/bbaaaabb/aaabbaaa/aaaaaaaa/aaaaaaaa",
    ears: "round",
    earC: 1,
    limbs: 1,
    yoke: 1,
  },
  pig: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/aabbbbaa/aabccbaa/aabbbbaa/aaaaaaaa",
    ears: "cat",
  },
  frog: { f: "wwaaaaww/wkaaaakw/aaaaaaaa/aaaaaaaa/ckkkkkkc/aaaaaaaa/bbbbbbbb/bbbbbbbb" },
  owl: {
    f: "aaaaaaaa/bbbaabbb/bwwbbwwb/bwkbbkwb/bbbccbbb/aabccbaa/aaaaaaaa/aabaabaa",
    ears: "cat",
    belly: "scales",
  },
  penguin: {
    f: "aaaaaaaa/aabaabaa/abbbbbba/bkbbbbkb/bkbccbkb/bbbccbbb/abbbbbba/aaaaaaaa",
    feet: 2,
  },
  chick: { f: "aaabbaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akabbaka/caabbaac/aaaaaaaa/aaaaaaaa", feet: 1 },
  elephant: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akabbaka/aaabbaaa/aawbbwaa/aaabbaaa",
    ears: "flop",
  },
  tiger: {
    f: "aakaakaa/aaakkaaa/aaaaaaaa/kaakkaak/akaaaaka/kaabbaak/kabkkbak/aabbbbaa",
    ears: "round",
    hoops: "#2b2b36",
  },
  zebra: {
    f: "akaaaaka/aakaakaa/aaakkaaa/kaaaaaak/akakkaka/aabbbbaa/abkbbkba/abbbbbba",
    ears: "cat",
    hoops: "#2b2b36",
  },
  giraffe: {
    f: "aabaaaba/aaaaaaaa/baaaaaab/akaaaaka/akaaaaka/aaccccaa/ackcckca/accccccа".replace("а", "a"),
    ears: "horn",
    dots: 1,
  },
  cow: {
    f: "aabbbaaa/abbbbaaa/abbbbaaa/akbaaaka/akaaaaka/cccccccc/ckccccck/cccccccc".replace(
      "ckccccck",
      "ckcccckc",
    ),
    ears: "horn",
    dots: 1,
  },
  sheep: {
    f: "aaaaaaaa/aabaabaa/abbbbbba/akbbbbka/bkbbbbkb/bbbbbbbb/abbkkbba/aabbbbaa",
    ears: "flop",
  },
  whale: { f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/aaaaaaaa/kkkkkkkk/bbbbbbbb/bcbcbcbc", spout: 1 },
  shark: { f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/aaaaaaaa/bwbwbwbw/cccccccc/wbwbwbwb", fin: 1 },
  toucan: { f: "aaaaaaaa/aaaaaaaa/abbaabba/abkaakba/aaccccaa/aaccccaa/aaacdaaa/aaaddaaa", feet: 2 },
  lion: {
    f: "bbbbbbbb/baaaaaab/baaaaaab/bkaaaakb/bkaaaakb/baakkaab/bbawwabb/bbbbbbbb",
    mane: 1,
    ears: "round",
  },
  koala: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akabbaka/akabbaka/aaabbaaa/aaabbaaa/aaaaaaaa",
    ears: "round",
  },
  snail: {
    f: "aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/aaaaaaaa/aakkkkaa/aaaaaaaa/aaaaaaaa",
    ears: "horn",
    shell: 1,
  },
  bee: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/caaaaaac/aaakkaaa/aaaaaaaa",
    ears: "horn",
    hoops: "#2b2b36",
    wing: 1,
  },
  ladybird: {
    f: "kkkkkkkk/kwkkkkwk/kwkkkkwk/kkkkkkkk/kkkkkkkk/kkkwwkkk/kkkkkkkk/aaaaaaaa",
    spots: "#2b2b36",
    ears: "horn",
  },
  robot: {
    f: "aaaaaaaa/abbbbbba/bbbbbbbb/bccbbccb/bccbbccb/bbbbbbbb/aaaaaaaa/adadadad",
    panel: 1,
    bolt: 1,
  },
  sunman: { f: "aabaabaa/baaaaaab/aaaaaaaa/bkaaaakb/akaaaaka/caaaaaac/baakkaab/aabaabaa", rays: 1 },
  moonman: {
    f: "aaaabbbb/aaaaabbb/aaaaaabb/kkaakkab/aaaaaaab/aaaaaaab/aaakkabb/aaaabbbb",
    half: 1,
  },
  cloudman: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/aaaaaaaa/aaakkaaa/aaaaaaaa",
    drops: 1,
    puffs: 1,
  },
  rainbow: {
    f: "aaaaaaaa/bbbbbbbb/cccccccc/dkddddkd/dkddddkd/eeeeeeee/eeewweee/eeeeeeee",
    cycle: 1,
  },
  appleman: {
    f: "aaaaaaaa/aawaaaaa/aawaaaaa/akaaaaka/akaaaaka/aaaaaaaa/aaakkaaa/aaaaaaaa",
    leaf: 1,
  },
  orange: {
    f: "abaaabaa/aaaaaaaa/aaabaaab/akaaaaka/akaaaaka/aaaaaaaa/aaakkaaa/abaaaaba",
    leaf: 1,
    slice: 1,
  },
  melonman: {
    f: "aabaabaa/aabaabaa/aabaabaa/ckaccaka/ckccccka/cccccccc/cckccckc/cccccccc"
      .replaceAll("ckaccaka", "ckcccckc")
      .replaceAll("ckccccka", "ckcccckc"),
    bars: 1,
    seeds: 1,
  },
  pineapple: {
    f: "abaabaab/aaaaaaaa/baabaaba/akaaaaka/akbaabka/aaaaaaaa/baakkaba/aabaabaa",
    crown: 1,
    lattice: 1,
  },
  egg: { f: "aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/aaaaaaaa/aaakkaaa/aaaaaaaa/aaaaaaaa", yolk: 1 },
  toast: {
    f: "bbbbbbbb/baaaaaab/baaaaaab/bkaaaakb/bkaaaakb/baaaaaab/baakkaab/bbbbbbbb",
    butter: 1,
  },
  milk: { f: "bbbbbbbb/bbbbbbbb/bbbbbbbb/akaaaaka/akaaaaka/aaaaaaaa/aaakkaaa/bbbbbbbb", label: 1 },
  postbox: {
    f: "bbbbbbbb/aaaaaaaa/akkkkkka/aaaaaaaa/awaaaawa/awaaaawa/aaaaaaaa/aawwwwaa",
    label: 1,
  },
  tree: { f: "aaaaaaaa/aaaaaaaa/abaaabaa/akaaaaka/akaaaaka/aaaaaaaa/aabkkaba/aaaaaaaa", trunk: 1 },
  cactus: {
    f: "abaabaab/aaaaaaaa/baaaaaab/akaaaaka/akaaaaka/baaaaaab/aaakkaaa/abaabaab",
    bloom: 1,
    lattice: 1,
  },
  mushroom: {
    f: "awwaaawa/awwaaaaa/aaaaawwa/bbbbbbbb/bkbbbbkb/bkbbbbkb/bbbkkbbb/bbbbbbbb",
    capTop: 1,
  },
  house: {
    f: "aaaaaaaa/aaaaaaaa/bbbbbbbb/bccbbccb/bckbbckb/bbbbbbbb/bbbddbbb/bbbddbbb",
    bricks: 1,
  },
  dice: { f: "aaaaaaaa/awwaawwa/awwaawwa/aaaaaaaa/aaaaaaaa/awwaawwa/awwaawwa/aaaaaaaa", pips: 1 },
  clock: { f: "bbbbbbbb/baakaaab/baakaaab/baakkaab/baaaaaab/bkaaaakb/baaaaaab/bbbbbbbb", label: 1 },
  lights: { f: "aaaaaaaa/aabbbbaa/aabkkbaa/aabbbbaa/aaccccaa/aackkcaa/aaccccaa/aaaaaaaa", go: 1 },
  ghost: { f: "aaaaaaaa/aaaaaaaa/aakaakaa/aakaakaa/aaaaaaaa/aaakkaaa/aaakkaaa/aaaaaaaa", drape: 1 },
  snowman: {
    f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/aaabbaaa/aaaaabaa/akkkkkka/aaaaaaaa".replace(
      "aaaaabaa",
      "aaaabbaa",
    ),
  },
  star: { f: "aaaaaaaa/aaaaaaaa/aaaaaaaa/akaaaaka/akaaaaka/caaaaaac/aaakkaaa/aaaaaaaa", starry: 1 },
  pumpkin: {
    f: "abaabaab/abaabaab/akkabkka/akkabkka/abaabaab/kbkaakbk/kkkkkkkk/akkakkba".replace(
      "akkakkba",
      "abkaabka",
    ),
    bars: 1,
    leaf: 1,
  },
};
function figure(s, p) {
  const name = p.one(Object.keys(FIGURE));
  const F = FIGURE[name];
  if (!F) throw new Error(`${s.id}: no such figure`);
  const [a, b] = [p.c(0), p.c(1)];
  const pal = Object.fromEntries([..."abcde"].map((ch, i) => [ch, lit(p.c(i, PAPER.white))]));
  Object.assign(pal, { k: lit(PAPER.ink), w: lit("#fffdf6") });
  s.skin = lit(a);
  for (const part of ["head", "body", "arms", "legs"])
    whole(s, part, "base", a, 0, part === "head" ? 7 : 11, { top: true, bottom: true });
  const u = (q) => q.x + 40;
  const over = (part, fn, o = {}) => s.wrap(part, "base", 0, part === "head" ? 7 : 11, fn, o);
  const all = (fn, o) => {
    for (const q of ["head", "body", "arms", "legs"]) over(q, fn, o);
  };
  if (F.hoops)
    all((q) =>
      q.y % 4 === 2 && !(name === "bee" && q.part === "head")
        ? lit(F.hoops)
        : name === "bee" && q.y % 4 === 3 && q.part !== "head"
          ? lit(F.hoops)
          : null,
    );
  if (F.dots)
    all((q) =>
      [0, 1].includes((u(q) + (q.y > 4 ? 3 : 0)) % 6) && q.y % 5 < 3 ? paper(b)(q) : null,
    );
  if (F.spots)
    for (const q of ["body", "legs", "arms"])
      over(q, (c) => (u(c) % 5 < 2 && c.y % 5 > 0 && c.y % 5 < 3 ? lit(F.spots) : null));
  if (F.bars) all((q) => (u(q) % 3 === 2 ? paper(b)(q) : null), { top: true });
  if (F.lattice)
    all((q) => ((u(q) + q.y) % 4 === 0 && (u(q) - q.y + 80) % 4 === 0 ? paper(b)(q) : null));
  if (F.bricks) {
    over("body", (q) =>
      q.y % 3 === 2 || (u(q) + (q.y % 6 > 2 ? 2 : 0)) % 4 === 0 ? paper(p.c(2))(q) : paper(b)(q),
    );
    for (const q of ["arms", "legs"]) whole(s, q, "base", b, 0, 11, { bottom: true });
    s.wrap("head", "base", 2, 7, paper(b));
    whole(s, "head", "outer", a, 0, 1, { top: true });
  }
  if (F.cycle)
    all((q) => {
      const c = p.c(
        (q.part === "head" ? [0, 1, 2, 3, 3, 4, 4, 4][q.y] : Math.floor(q.y / 2.4)) % 5,
      );
      return paper(c)(q);
    });
  if (F.half)
    over("body", (q) =>
      ["left"].includes(q.face) ||
      (q.face === "front" && q.fx > 3) ||
      (q.face === "back" && q.fx < 4)
        ? lit(b)
        : null,
    );
  if (F.limbs)
    for (const q of ["arms", "legs"]) whole(s, q, "base", b, 0, 11, { bottom: true, top: true });
  if (F.yoke) whole(s, "body", "base", b, 0, 3, { top: true });
  if (F.trunk)
    for (const q of ["body", "legs"])
      whole(s, q, "base", b, q === "body" ? 5 : 0, 11, { bottom: true });
  if (F.capTop)
    for (const q of ["body", "arms", "legs"])
      whole(s, q, "base", b, 0, 11, { bottom: true, top: true });
  s.stamp("head", "base", "front", 0, 0, F.f, pal);
  if (F.capTop) {
    s.wrap("head", "base", 3, 7, (q) => (q.face === "front" ? null : paper(b)(q)));
    whole(s, "head", "outer", a, 0, 2, { top: true });
    const d = "ww....../ww...ww./.....ww.";
    for (const f of ["front", "back", "left", "right"]) s.stamp("head", "outer", f, 0, 0, d, pal);
    s.stamp("head", "outer", "top", 0, 1, `${d}/${d}`, pal);
  }
  if (F.ears) ears(s, F.ears, p.c(F.earC ?? 0), b);
  if (F.mane) {
    whole(s, "head", "outer", b, 0, 7, { faces: ["left", "right", "back"], top: true });
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      0,
      "bbbbbbbb/b......b/b......b/b......b/b......b/b......b/bb....bb/bbbbbbbb",
      pal,
    );
  }
  if (F.spout) s.stamp("head", "outer", "top", 2, 3, "c..c/.cc.", { c: lit(PAPER.sky) });
  if (F.fin) {
    s.stamp("head", "outer", "top", 3, 1, "aa/aa/aa/aa/aa", { a: under(a) });
    s.stamp("body", "outer", "back", 3, 1, "aa/aa/aa/aa/aa", { a: under(a) });
  }
  if (F.shell)
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      ".bbbbbb./bbbbbbbb/bbccccbb/bcbbbbcb/bcbccbcb/bcbbcbcb/bbcccbcb/bbbbbbcb/.bbbbbb.",
      pal,
    );
  if (F.wing) PIECES.wings(s, { c: () => PAPER.white });
  if (F.rays) for (const q of ["body", "arms", "legs"]) over(q, (c) => (c.y > 9 ? lit(b) : null));
  if (F.rays)
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front" ? null : q.y % 4 === 1 || q.fx === 3 || q.fx === 4 ? lit(b) : null,
      { top: true },
    );
  if (F.puffs)
    for (const [q, y] of [
      ["head", 0],
      ["arms", 9],
      ["legs", 9],
      ["body", 9],
    ])
      s.wrap(
        q,
        "outer",
        y,
        y + 2,
        (c) => (u(c) % 4 === 3 && c.y !== y + 1 ? null : c.y === y + 2 ? under(a) : lit(a)),
        { top: y === 0 },
      );
  if (F.drops)
    s.stamp("body", "top", "front", 1, 1, "b..b../b..b../..b..b/..b..b/b..b../b..b..", pal);
  if (F.leaf)
    s.stamp("head", "outer", "top", 3, 2, "sLL/sLL/sL.", {
      s: lit(PAPER.brown),
      L: lit(PAPER.green),
    });
  if (F.slice)
    s.stamp(
      "body",
      "top",
      "front",
      1,
      3,
      ".bbbb./bwawab/baaaab/bwaawb/.bbbb.".replace("bwawab", "bwaawb"),
      pal,
    );
  if (F.seeds) {
    whole(s, "body", "base", p.c(2), 1, 10, { faces: ["front"] });
    s.stamp("body", "top", "front", 1, 2, "k...k./..k.../....k./.k..../...k..", pal);
  }
  if (F.crown) {
    whole(s, "head", "outer", PAPER.green, 0, 0, { top: true });
    for (const f of ["front", "back", "left", "right"])
      s.stamp("head", "outer", f, 0, 1, "g.g.g.g.", { g: lit(PAPER.pine) });
  }
  if (F.yolk) s.stamp("body", "top", "front", 1, 3, ".bbbb./bbbbbb/bbbbbb/bbbbbb/.bbbb.", pal);
  if (F.butter) {
    s.wrap("body", "base", 0, 11, (q) =>
      q.y === 0 || q.y === 11 || q.face !== "front" ? paper(b)(q) : null,
    );
    s.stamp("body", "top", "front", 2, 3, "cccc/cccc/cccc/.cc.", pal);
  }
  if (F.label) {
    s.stamp("body", "top", "front", 1, 2, "bbbbbb/bbbbbb/bbbbbb/bbbbbb", pal);
    s.stamp("body", "top", "front", 2, 3, "cccc/cccc", { c: lit(p.c(2)) });
  }
  if (name === "milk") whole(s, "head", "outer", b, 0, 1, { top: true });
  if (F.panel) {
    s.stamp("body", "top", "front", 1, 2, "bbbbbb/bcbdbb/bbbbbb/beeeeb/bbbbbb", {
      ...pal,
      e: lit(p.c(2)),
      d: lit(p.c(3)),
    });
    whole(s, "arms", "outer", b, 4, 5);
    whole(s, "legs", "outer", b, 5, 6);
  }
  if (F.bolt) {
    s.stamp("head", "outer", "right", 3, 3, "bb/bb", pal);
    s.stamp("head", "outer", "left", 3, 3, "bb/bb", pal);
    s.stamp("head", "outer", "top", 3, 3, "dd/dd", { d: lit(p.c(3)) });
  }
  if (F.bloom) s.stamp("head", "outer", "top", 2, 2, ".cc./cwwc/cwwc/.cc.", pal);
  if (F.pips)
    for (const q of ["body", "arms", "legs"])
      over(q, (c) => (u(c) % 4 < 2 && c.y % 5 > 1 && c.y % 5 < 4 ? pal.w : null));
  if (F.go) s.stamp("body", "top", "front", 2, 2, "dddd/dddd/dddd/dddd", pal);
  if (F.drape)
    for (const [q, y] of [
      ["body", 11],
      ["arms", 11],
      ["legs", 6],
    ])
      s.wrap(q, "outer", 0, y, (c) => (c.y > y - (u(c) % 4 > 1 ? 2 : 0) ? null : paper(a)(c)), {
        top: true,
      });
  if (F.starry) {
    for (const q of ["arms", "legs"]) whole(s, q, "base", b, 8, 11, { bottom: true });
    whole(s, "head", "outer", b, 0, 0, {});
  }
  if (F.belly === "scales")
    s.wrap("body", "base", 1, 10, (q) =>
      q.face === "front" && (q.fx + (q.y % 4 > 1 ? 1 : 0)) % 2 === 0 && q.y % 2 ? lit(b) : null,
    );
  else if (p.has("tummy"))
    s.stamp("body", "base", "front", 1, 2, ".bbbb./bbbbbb/bbbbbb/bbbbbb/bbbbbb/bbbbbb/.bbbb.", pal);
  if (F.feet) whole(s, "legs", "base", p.c(F.feet), 9, 11, { bottom: true });
  if (p.has("tail")) s.stamp("body", "outer", "back", 2, 6, ".aa./aaaa/aaaa/bbbb/.bb.", pal);
}

function draw(s, { who, wear }) {
  const own = who.words[0] === "close" && who.colors[0] === "#6fa45a" ? who.colors[0] : null;
  const tone = who.one(Object.keys(SKIN));
  if (tone || own) {
    const c = own ?? SKIN[tone];
    s.skin = lit(c);
    for (const q of ["head", "body", "arms", "legs"])
      whole(s, q, "base", c, 0, q === "head" ? 7 : 11, { top: true, bottom: true });
    face(s, who, c);
  }
  for (const p of wear) {
    const f = PIECES[p.name];
    if (!f) throw new Error(`${s.id}: no piece "${p.name}"`);
    f(s, p);
  }
}

const CAST = `
Letter Carrier | s girl job | b wide cheeks | hair long *rust down; top *blue; trousers *navy; collar *white; satchel *mustard *white; cap *blue *navy *yellow; shoes *ink
Rain Check | c boy weather | d close | hair cap *ink; coat *yellow; trousers *navy; hood *yellow rim *mustard; shoes *red boots; buttons *navy; print umbrella *white *red *navy
Lemon Stand | c girl fruit | e wide mouth | hair arch *cocoa buns; top *white short; bib *yellow *green skirted lemon *butter *green; socks *white; shoes *green
Night Baker | c boy job food | f shut tache *ink | hair high *ink thin; top *cream mid; trousers *slate; apron *white bread *mustard *rust; tall *white; shoes *ink
Paper Fox | c neutral animal | | thing fox *orange *white; top *navy leaf *orange *yellow; trousers *navy; tail *orange *white; scarf *teal; gloves *cocoa; shoes *cocoa
Sail Away | s girl sea | a low cheeks | hair bowl *yellow; top *white *navy hoops; trousers *red crop wide; shoes *white; flower *red *yellow
Mushroom Post | c neutral nature | | thing mushroom *red *cream; collar *green round; belt *brown *yellow; print leaf *red *brick
Traffic Warden | c boy job | c square *ink | hair side *brown; top *navy *yellow chest; trousers *navy; cap *navy *yellow; gloves *white; shoes *ink; print arch *yellow *white *navy
Orchard Girl | c girl fruit | c wide cheeks *red | hair sheet *ink waist; top *pine apple *red *lime; skirt *brick long; shoes *tan; band *red
Block Robot | c robot neutral | | thing robot *sky *navy *yellow *red; print bolt *yellow
Weather Girl | s girl weather | c wide cheeks | hair bowl *ink; top *sky rain *white *blue; trousers *navy high; shoes *yellow boots; flower *yellow *orange; print sun *yellow
Clockwork Tom | c boy | a line smile | hair side *mustard; top *brick; coat *slate short open; trousers *ink; tie *yellow; cap *slate *ink; shoes *brown; print clock *cream *ink
Egg And Soldiers | c neutral food | | thing egg *butter *orange; trousers *sky *white checks; shoes *orange *ink; scarf *orange; print egg *white *yellow
Tangerine Twins | c girl fruit | d wide cheeks *orange | hair cap *cocoa tails *orange; top *orange *green halves mid; skirt *green *orange halves; socks *white; shoes *orange
Lighthouse Keeper | c boy sea job | b square *mustard beard *stone | hair cap *stone; top *white *red hoops; coat *navy open; trousers *navy; shoes *yellow boots; beanie *red; print boat *white *red *yellow
Little Moon | c neutral night | | thing moonman *butter *navy; cloak *navy *butter star *butter behind; shoes *butter
Deep End | c boy sea | c big | hair high *ink thin; top *teal *navy yoke; trousers *navy *teal stripe; cap *teal *teal; shades *orange round; gloves *orange; shoes *orange big; print fish *orange *coral *ink
Zebra Crossing | c animal neutral | | thing zebra *white *stone; top *yellow *ink halves sleeves *yellow; shoes *ink
Tulip Field | s girl flowers | a low cheeks | hair sheet *butter plait *red; top *white tulip *red *green mid; skirt *green *red *yellow *pink bands long; band *red wide; shoes *mustard
Red Bus Driver | c girl job | f wide mouth | hair block *ink; top *white; coat *brick short open; trousers *ink; tie *mustard; cap *brick *ink *mustard; shoes *ink; print number *mustard
Glass Of Milk | c food neutral | | thing milk *white *sky *red; trousers *sky high; gloves *sky long; shoes *red; print cup *sky *white *sky
Crossword Club | c neutral school | b square *white | hair corner *cocoa; top *white *ink checks; collar *ink; trousers *stone; shoes *ink *white; print two *red
Ladybird Day | s girl animal | a wide cheeks | hair arch *ink; top *ink; cloak *red *ink rings *ink *red *ink behind; skirt *red *ink spots; socks *ink tall; band *red wide; shoes *red
Slow Post | c animal neutral | | thing snail *butter *rust *brick; satchel *blue *white; shoes *mustard; cap *blue *navy *yellow
Cactus Pot | c nature neutral | | thing cactus *green *lime *pink; trousers *rust; belt *brown *brown; shoes *brown; print tulip *pink *lime
Window Cleaner | c boy job | d wide smile | hair cap *cocoa; top *sky *white hem; bib *navy *yellow; beanie *orange; gloves *yellow long; shoes *yellow boots; belt *brown *stone
Cherry Stone | c girl fruit | e close cheeks *red | hair curl *cocoa; top *white cherries *green *red short; trousers *red; bow *green; shoes *white *red; print cherries *green *red behind
Night Sleeper | c neutral night | b shut | hair side *rust; top *lilac moon *butter; trousers *lilac *purple spots; tall *purple *butter hoops; shoes *lilac big; print star *butter
Penguin Suit | c animal neutral winter | | thing penguin *navy *white *orange tummy; bowtie *red; tall *ink *red chest; print fish *sky *blue *ink
Harbour Pilot | c girl sea | f line | hair tower *ink bun; top *cream; coat *navy anchor *white behind; trousers *white; cap *white *ink *mustard; shoes *ink; buttons *mustard double
Green Grocer | c boy job food | c wide tache *ink | hair side *ink; top *white mid; apron *green; trousers *brown; badge *yellow; cap *green *pine; shoes *brown
Popsicle | s girl food | a wide cheeks | hair helmet *pink two *sky down; top *pink *white *sky bands short; trousers *white shorts; shoes *pink *sky; flower *yellow *pink
Snow Plough | c boy winter job | a close beard *rust | hair cap *rust; coat *orange *yellow chest; trousers *slate; beanie *yellow *orange hoops bobble; gloves *slate; shoes *ink boots; print snow *white
Owl Post | c animal night | | thing owl *brown *cream *orange; satchel *red *white; shoes *orange
Post Modern | c neutral | b square *red | hair corner *ink; top *red *blue *yellow thirds; trousers *ink; shoes *white *red
Tall Order | c boy job food | e grin | hair high *ink; top *white; collar *red; apron *red pear *lime *brown; trousers *ink *white checks; tall *white *white; shoes *red
Bubble Bath | c neutral | c big cheeks | hair teeth *lilac; top *sky *white spots mid; trousers *sky *white spots crop; shoes *yellow big; band *white wide; flower *yellow *orange
Kite Flyer | c boy weather | d wide smile | hair peak *ink; top *yellow kite *red *blue *ink; trousers *teal shorts; socks *white; shoes *red; scarf *blue behind
Little Red Hen | c animal farm | | thing chick *brick *mustard *red; apron *white leaf *green *pine; band *white wide; shoes *mustard
Sun Worshipper | c weather neutral | | thing sunman *yellow *orange *coral; shades *ink; shoes *orange; print sun *orange
Cellist | c girl music | b shut cheeks | hair long *cocoa waist; top *ink note *mustard; skirt *ink maxi; collar *white big; shoes *ink; print note *mustard behind
Roundabout | c girl | f wide cheeks | hair block *plum buns; top *mint rings *plum *white *orange mid; trousers *plum *mint bars wide; shoes *orange
Blue Whale | c animal sea | | thing whale *blue *sky *navy tummy; scarf *yellow *white hoops; bowtie *yellow; shoes *navy; print wave *white
Road Works | c boy job | a wide chin *cocoa | hair side *brown; top *ink; coat *orange *butter chest short open; trousers *slate patch *orange; hard *yellow *orange; gloves *ink; shoes *tan boots
Picnic Rug | s girl | b wide cheeks | hair notch *rust tails *white; top *white mid; bib *red *white checks skirted *red *white; socks *white; shoes *brown
Domino | c neutral | | thing dice *purple; shoes *white; gloves *white
Beekeeper Bill | c boy farm job | b wide chin *brown | hair cap *brown; top *white; trousers *white; gloves *yellow long; brim *butter *ink; badge *mustard; shoes *green boots; tie *mustard; print rings *mustard *white *ink
Fern | c girl nature | d low cheeks | hair sheet *pine down; top *lime leaf *pine *green short; skirt *green *lime hem; band *brown; shoes *brown high; bag *brown *lime
Stop And Go | c robot neutral | | thing lights *slate *red *yellow *green; trousers *yellow *ink diagonal; gloves *green; shoes *yellow; print rings *green *white *green
Opera Night | c boy | g close | hair side *ink; top *white; coat *plum maxi *mustard trim open; trousers *ink; bowtie *mustard; shoes *ink; tall *plum *mustard chest; print moon *mustard
Sleepy Bear | c animal night | | thing bear *brown *tan; top *sky *white hoops; trousers *sky *white hoops; tall *sky *white hoops; print moon *navy
Sari Shop | s girl | e wide cheeks | hair long *ink plait *yellow; top *orange short; skirt *pink *yellow maxi trim; sash *pink; band *yellow; shoes *mustard
Newspaper Round | c boy job | c wide | hair bowl *cocoa; top *red *white sleeves; trousers *blue crop; satchel *cream *ink; socks *white *red hoops; shoes *ink *white; cap *blue *blue
Pinwheel | c girl | a wink smile | hair corner *coral; top *yellow star *red *blue bare; trousers *blue shorts *white hem; socks *red tall; shoes *yellow; band *blue; print tri *blue *red
Paper Crown | c boy birthday | d big smile | hair cap *cocoa; top *purple bolt *yellow; trousers *slate; crown *yellow *red; cloak *red *yellow; shoes *white; print star *yellow
Greenhouse | c neutral nature | f line | hair curl *ink; top *cream *green sleeves; bib *pine *mustard tulip *coral *lime; brim *tan *pine; gloves *coral; shoes *pine boots
Postbox | c robot neutral | | thing postbox *red *ink *white; gloves *ink; belt *ink *white; shoes *ink; print envelope *white *ink
Bus Stop Panda | c animal | | thing panda *white *ink; coat *yellow short open; bag *red *yellow; shoes *red
Seaside Rock | s girl sea | b close cheeks *pink | hair arch *pink bun; top *white *pink bars short; trousers *red high crop; belt *white *red; shoes *white; shades *red round
Mountain Rescue | c girl winter | c wide | hair notch *rust tail *white; coat *red *white chest short peak *navy *white behind; trousers *navy; bag *navy *red; beanie *white *red bobble; gloves *navy; shoes *ink boots
Aubergine | c neutral fruit | e shut smile | hair high *green; top *purple; trousers *purple wide; collar *green big; band *green wide; shoes *plum; print leaf *green *pine
Bishop Of Chess | c neutral games | g line | hair bald *ink thin; coat *white *ink checks maxi cross *ink behind; collar *ink high; tall *white *ink chest; shoes *ink
Shark Week | c animal sea | | thing shark *slate *white *red tummy; trousers *orange *yellow spots shorts; shoes *slate
Tea Lady | c girl food | a square *teal | hair block *stone bun; top *teal mid; apron *white cup *teal *mint; skirt *navy long; collar *white round; shoes *navy
Rainbow Block | c neutral | | thing rainbow *red *orange *yellow *green *blue; shoes *purple big; gloves *purple
Lime Soda | c boy food | c ring *lime | hair peak *lime; top *white *lime diagonal mid; trousers *green shorts; phones *green *white; socks *white *lime hoops; shoes *lime big
Red Ribbon Dance | s girl dance | d shut | hair high *ink bun; top *red; skirt *red *ink *red bands maxi; sash *ink; flower *red *yellow; shoes *ink
Peppermint | s girl winter food | g wide cheeks *red | hair curl *cocoa two *cocoa down; top *mint *white diagonal; skirt *red *white hem; tall *red *white hoops; socks *white *red hoops tall; shoes *green
Orange Peel | c fruit neutral | | thing orange *orange *butter; gloves *green; shoes *green; print rings *butter *orange *butter
Checkmate | c girl games | a up | hair helmet *ink; top *ink *white halves; skirt *white *ink halves long; crown *white *ink; gloves *ink; shoes *white; print cross *mustard
Tiger Lily | c animal flowers | | thing tiger *orange *white; bib *pine *yellow skirted *pine *orange; flower *coral *yellow; shoes *pine
Bricklayer | c boy job | e wide beard *ink | hair cap *ink; top *stone short; bib *blue *yellow; hard *red *red; gloves *mustard; belt *brown *stone; shoes *brown boots
October Walk | s girl school | d wide cheeks | hair sheet *cocoa tail *mustard; top *cream; coat *rust *mustard short open; skirt *pine *mustard trim; tie *mustard; socks *cream tall; shoes *cocoa; satchel *pine *mustard
Ink Blot | c boy | b low | hair teeth *ink; top *white *ink spots; trousers *ink; scarf *red; shoes *white
Sunday Pie | c girl food | c wide smile | hair arch *rust; top *pink *white spots mid; apron *cream heart *red; skirt *red long; band *cream wide; shoes *brown
House Proud | c neutral | | thing house *navy *coral *cream *yellow; shoes *green
Radio Operator | c girl job | f close | hair block *ink; top *mustard; trousers *brown *mustard stripe; phones *red *ink; belt *ink *stone; badge *red; shoes *ink high; bag *slate *red
Desert Walker | c neutral desert | d line | top *cream; coat *cream *rust maxi trim; trousers *tan; veil *rust; satchel *brown *mustard; shoes *brown
Giraffe Tall | c animal | | thing giraffe *yellow *rust *cream; scarf *green; shoes *brown
Swimming Lesson | c boy sea | b ring *blue | hair high *rust thin; top *orange *orange bare fish *white *ink; trousers *blue *white shorts hem; cap *yellow *yellow; shoes *blue
Jazz Hands | c boy music | g grin | hair tower *ink; top *yellow; coat *purple note *yellow behind short open; trousers *purple *yellow stripe; bowtie *red; gloves *white; brim *purple *yellow; shoes *white *ink
Folk Dance | c girl dance | a wide cheeks *red | hair long *mustard tails *red; top *white; bib *navy *red skirted; skirt *navy *red *yellow *green bands; flower *red *white; socks *white; shoes *red
Traffic Cone | c neutral | b square *white | hair cap *rust; coat *orange *white *orange thirds; trousers *orange *white hoops; tall *orange *white chest; shoes *orange big
Pineapple Rings | c fruit | | thing pineapple *yellow *mustard; trousers *red *white checks shorts; shades *red; shoes *red
Pumpkin Patch | c halloween neutral | | thing pumpkin *orange *rust; top *ink; trousers *green; scarf *green; shoes *ink; print moon *orange
Laundry Ghost | c halloween neutral | | thing ghost *mint; checked *mint *white; satchel *orange *ink; shoes *red *white
Snow Day | c winter neutral | | thing snowman *white *orange; scarf *red; tall *ink *red chest; buttons *ink; shoes *ink; gloves *green; print snow *sky
Spruce | c winter nature | | thing tree *pine *brown; band *yellow; belt *red *yellow; sash *red; shoes *cocoa
Gold Medal | s girl sport | e wide smile | hair curl *ink bun; top *white *green chest bare number *yellow; trousers *green shorts; band *yellow; socks *white; shoes *yellow; print heart *yellow
Keeper Of Keys | c boy | f close beard *stone | hair bald *stone; top *brown; coat *mustard maxi key *ink behind; belt *ink *yellow; trousers *ink; shoes *ink
Koala Nap | c animal | | thing koala *stone *ink; bib *mint *white; print moon *mustard behind; trousers *slate
Swimmer In Stripes | c boy sea | a wide tache *cocoa | hair corner *cocoa; top *red *white hoops mid; trousers *red *white hoops shorts; brim *butter *red; shoes *tan; print anchor *ink
Moss Giant | c neutral nature | #6fa45a close | hair curl *pine down; top *stone egg *slate *lime; trousers *slate; shoes *green; print leaf *lime *pine
Ringmaster Lion | c animal | | thing lion *mustard *rust; coat *red *yellow short open trim; trousers *white; shoes *ink high; bowtie *ink; print star *yellow
Paint Tube | c girl art | b wide smile | hair bowl *red; top *white *red *yellow *blue bands; bib *slate *white eye *yellow *blue *ink; shoes *white *red; beanie *red
Robot Butler | c robot | | thing robot *stone *ink *red *yellow; coat *ink short open; bowtie *white; gloves *white; print key *white
Submarine | c sea neutral | c ring *yellow | hair high *ink; top *yellow *mustard hem; trousers *yellow; hard *yellow *red lamp; gloves *mustard; belt *red *white; shoes *mustard boots; bag *red *yellow
Watermelon Slice | c fruit | | thing melonman *green *pine *red; flower *yellow *white; gloves *pine; shoes *green
Alarm Clock | c neutral | | thing clock *white *teal *red; top *teal clock *white *ink; trousers *teal; phones *teal *red; shoes *red; print key *yellow
Butterfly House | s girl nature | f wide cheeks | hair curl *cocoa buns; top *lilac mid; skirt *purple *lilac hem; wings *orange *ink; band *yellow; socks *white; shoes *purple
`;

export default cast(
  CAST.replace(/\*(\w+)/g, (_, n) => PAPER[n] ?? `?${n}`),
  draw,
);
