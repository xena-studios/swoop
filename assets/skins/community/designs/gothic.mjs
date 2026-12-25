// Style 6, gothic. Dark paper, black pen and white ink. Tone is made with hatching: dark cloth
// has pale lines where the light lands, pale cloth has dark lines where it doesn't. A thin broken
// white line finds each edge. Eyes are pits with one light in them. One colour a character,
// written "#x"; every other colour is one of the named inks below.

import { blend, cast, hash, mod, parse } from "../uv.mjs";

// Each ink: the paper, the line that shades it, the line that lights it.
const INKS = {
  ink: ["#16151d", "#0a0a10", "#454656"],
  coal: ["#26252f", "#14131b", "#5b5c6b"],
  slate: ["#3b3e4b", "#22242f", "#767a89"],
  smoke: ["#62646f", "#3d3f4b", "#9699a3"],
  ash: ["#96959b", "#63636e", "#c3c1c4"],
  bone: ["#d9d3c5", "#9b958f", "#f3efe4"],
  chalk: ["#ebe8e0", "#a9a7ac", "#ffffff"],
  plum: ["#33253a", "#1c1424", "#6d5a75"],
  moss: ["#2b3630", "#171f1c", "#63736a"],
  rust: ["#43302c", "#261a1b", "#7f655c"],
  navy: ["#232c40", "#131826", "#5a6782"],
  fawn: ["#8b7a69", "#5a4d48", "#b8a893"],
  straw: ["#b3a27c", "#75684f", "#d9cba6"],
  blood: ["#4c2029", "#2a1119", "#875058"],
};
const SKIN = {
  pale: ["#e2dcd6", "#a79da4", "#f5f1ea"],
  wan: ["#d3c4b8", "#998585", "#e9ddd0"],
  sallow: ["#bfa58e", "#866d66", "#d8c2aa"],
  umber: ["#8a6656", "#5c4140", "#a98372"],
  dusk: ["#5d443f", "#3a2a2d", "#7d625a"],
  drowned: ["#a9b8ba", "#6f7f88", "#cddadb"],
  grey: ["#9b99a2", "#66646f", "#c0bec5"],
};
const PIT = parse("#0b0a10");

/** The four steps of shade: 0 lit, 3 lost. The lamp is in front and a little to one side. */
function gloom(q) {
  if (q.face === "top") return 0;
  if (q.face === "bottom") return 3;
  const down = q.y / q.h;
  const v =
    q.face === "front"
      ? (q.fx / (q.w - 1)) * 0.62 + down * 0.34
      : q.face === "right"
        ? 0.75 - (q.fx / q.w) * 0.5 + down * 0.2
        : q.face === "left"
          ? 0.75 + down * 0.3
          : 0.45 + (1 - q.fx / (q.w - 1)) * 0.3 + down * 0.3;
  return v < 0.3 ? 0 : v < 0.66 ? 1 : v < 0.86 ? 2 : 3;
}
/** Quiet paper, with pen lines only where light turns to dark, and a white line on the edge. */
function pen([a, b, c]) {
  const [paper, black, white] = [a, b, c].map((h) => (typeof h === "string" ? parse(h) : h));
  const pale = paper[0] + paper[1] + paper[2] > 330;
  const soft = blend(paper, black, 0.55);
  const glow = blend(paper, white, pale ? 0.5 : 0.3);
  return (q) => {
    const g = gloom(q);
    const u = q.x + 48;
    if (q.face === "front" && q.fx === 0 && q.part !== "head" && mod(q.y, 6) !== 5)
      return blend(paper, white, 0.75);
    if (g === 0) return glow;
    if (g === 1) return q.y > 0 && mod(u + q.y, 4) === 0 ? soft : paper;
    if (g === 2) return mod(u + q.y, 4) < 2 ? soft : paper;
    return mod(u + q.y, 4) === 0 ? black : soft;
  };
}
/** An ink by name, or a mixed one around a hex colour. */
function mix(s, name = "#coal") {
  const n = name.slice(1);
  if (INKS[n]) return INKS[n];
  const c = n === "x" ? s.x : parse(name);
  return [c, blend(c, PIT, 0.45), blend(c, [255, 250, 240], 0.45)];
}
const paper = (s, n) => {
  const c = mix(s, n)[0];
  return typeof c === "string" ? parse(c) : c;
};
const black = (s, n) => {
  const c = mix(s, n)[1];
  return typeof c === "string" ? parse(c) : c;
};
const white = (s, n) => {
  const c = mix(s, n)[2];
  return typeof c === "string" ? parse(c) : c;
};

/** Cloth: hatched, with a pattern in white ink if it has one. */
function cloth(s, p, k = 0) {
  const base = pen(mix(s, p.c(k, "#coal")));
  const w = p.one([
    "pinstripe",
    "damask",
    "lace",
    "webs",
    "tartan",
    "bars",
    "stars",
    "worn",
    "patched",
  ]);
  const two = p.colors[k + 1] ?? p.c(k, "#coal");
  const line =
    p.colors[k + 1] && !["damask", "webs", "worn"].includes(w)
      ? paper(s, two)
      : blend(paper(s, p.c(k, "#coal")), p.colors[k + 1] ? paper(s, two) : white(s, two), 0.55);
  const at = {
    pinstripe: (q) => mod(q.x + 48, 3) === 1,
    damask: (q) => {
      const [u, v] = [mod(q.x + 48, 6), mod(q.y, 6)];
      return (
        (u === 2 && v < 4 && v !== 1) || ((u === 1 || u === 3) && v === 1) || (u === 5 && v === 4)
      );
    },
    lace: (q) => mod(q.x + 48, 2) === mod(q.y, 2) && mod(q.y, 4) < 3,
    webs: (q) =>
      mod(q.x + 48, 6) === mod(q.y, 6) ||
      mod(q.x + 48, 6) === 5 - mod(q.y, 6) ||
      (mod(q.y, 6) === 2 && mod(q.x, 6) % 5 === 0),
    tartan: (q) => mod(q.x + 48, 6) === 2 || mod(q.y, 5) === 3,
    bars: (q) => mod(q.y, 4) < 2,
    stars: (q) => hash(s.seed, q.x, q.y, 3) > 0.91,
    worn: (q) => hash(s.seed, q.x, q.y >> 1, 5) > 0.93,
    patched: (q) => mod(q.x + 50, 8) < 3 && mod(q.y, 7) > 3,
  }[w];
  return at ? (q) => (at(q) ? line : base(q)) : base;
}
const lay = (s, part, layer, y0, y1, c, o) =>
  s.wrap(part, layer, y0, y1, typeof c === "string" ? pen(mix(s, c)) : c, o);
const cap = { top: true };
const both = { top: true, bottom: true };
/** A torn edge: every column stops somewhere else. */
const torn =
  (s, y1, deep, c, salt = 0) =>
  (q) =>
    q.y > y1 - Math.floor(hash(s.seed, q.x, salt) * (deep + 1)) ? null : c(q);
const front = (s, x, y, rows, pal, layer = "outer") =>
  s.stamp("body", layer, "front", x, y, rows, pal);

// Little drawings, "a" in the accent and "b" in bone.
const SIGNS = {
  moth: "b....b/bbaabb/.baab./.b..b.",
  candle: ".a./aba/.b./.b./bbb",
  key: ".aa./a..a/.aa./.a../.aa./.a..",
  moon: ".aa/aa./a../aa./.aa",
  eye: ".bbbb./bbaabb/.bbbb.",
  rose: ".aa./abaa/aaba/.aa./.b../bb..",
  skull: ".bbb./bKbKb/bbbbb/.bKb.",
  ribs: "bbbbbb/..bb../bbbbbb/..bb../bbbbbb/..bb../.bbbb.",
  web: "b.b.b/.bbb./bbabb/.bbb./b.b.b",
  raven: ".bb..../aabbb../..bbbbb/...bb.b/...b...",
  heart: ".a.a./aabaa/aabaa/.aaa./..a..",
  hand: "b.b.b/b.b.b/bbbbb/.baa./.bbb.",
  clock: ".bbb./b.a.b/b.aab/b...b/.bbb.",
  bell: "..b../.bbb./.bbb./bbbbb/..a..",
  star: "..a../.aba./abbba/.aba./..a..",
  cage: ".bbb./b.b.b/baaab/bab.b/bbbbb",
  drop: "..a../..a../.aaa./.aba./.aaa.",
  bat: "b....b/bb.bbb/bbbbbb/.b.b.b".replace("bb.bbb", "bbaabb").replace(".b.b.b", ".b..b."),
  spider: "b.bb.b/.baab./bbaabb/.baab./b.bb.b",
  leaf: "...b/.bb./bab./abb./b...",
  mask: "bbbbb/bKbKb/bbabb/.bbb.",
  hourglass: "bbbbb/.b.b./..a../.bab./bbbbb",
  bone: "b...b/bbbbb/b...b",
  mush: ".aaa./ababa/aaaaa/..b../..b..",
  ship: "..b../.bba./bbaa./bb.a./bbbbb/.bbb.",
  fish: "bbb..b/bKbbbb/bbb..b",
};
function mark(s, p, face, x0, y0) {
  const n = p.one(Object.keys(SIGNS));
  if (!n) return;
  const rows = SIGNS[n];
  const w = Math.max(...rows.split("/").map((r) => r.length));
  s.stamp("body", "top", face, x0 ?? Math.floor((8 - w) / 2), y0 ?? 3, rows, {
    a: s.x,
    b: parse("#d9d3c5"),
    K: PIT,
  });
}

const HAIR = {
  parted: {
    f: "74200247",
    r: "77777778",
    b: "88888888",
    down: { f: "42....24", b: "56765675", s: "65" },
  },
  curtain: {
    f: "88421248",
    r: "88888888",
    b: "88888888",
    down: { f: "a8....8a", b: "bababbab", s: "a9b8" },
  },
  peak: { f: "21122112", r: "22334455", b: "66666666" },
  wild: { f: "53624352", r: "45566778", b: "87878787", down: { b: "13224131", s: "2.1." }, up: 1 },
  bun: { f: "43211234", r: "44444444", b: "55555555", bun: 1 },
  ringlets: {
    f: "75433457",
    r: "77777777",
    b: "77777777",
    down: { f: "76....67", b: "76.67.67", s: "7.6." },
    curl: 1,
  },
  plait: { f: "64322346", r: "66666666", b: "77777777", down: { b: "..baab.." }, curl: 1 },
  crop: { f: "33232333", r: "33344555", b: "55555555" },
  veiled: {
    f: "88854333",
    r: "88888888",
    b: "88888888",
    down: { f: "431.....", b: "34343434", s: "3321" },
  },
  thin: { f: "1.1..1.1", r: "1.3.4.56", b: "67687686", down: { b: "3.2.4..3" } },
  curls: { f: "54343454", r: "66677777", b: "87878787", curl: 1, up: 1 },
  tail: { f: "32111123", r: "33334455", b: "66666666", down: { b: "...99..." } },
  mop: { f: "65554555", r: "66666777", b: "77777777", up: 1 },
  blunt: { f: "84444448", r: "88888888", b: "88888888", down: { b: "11111111", s: "1111" } },
  tuft: { f: ".1.23.1.", r: "...22.33", b: "33......" },
};
const deep = (ch) => (ch === undefined || ch === "." ? 0 : Number.parseInt(ch, 16));
function hair(s, p) {
  const h = HAIR[p.one(Object.keys(HAIR))];
  if (!h) throw new Error(`${s.id}: no such hair`);
  const c = [paper(s, p.c(0)), black(s, p.c(0)), white(s, p.c(0))];
  const lockOf = (x) => Math.floor(hash(s.seed, x, 9) * 5);
  const strand = (q, off = 0) => {
    if (q.face === "front" && q.part === "head" && p.has("streak") && (q.fx === 5 || q.fx === 6))
      return p.colors[1] ? paper(s, p.c(1)) : s.x;
    if (h.curl) return c[[0, 2, 0, 1][mod(q.y + off + mod(q.x, 4), 4)]];
    const l = lockOf(q.x);
    return l === 0 && mod(q.y + off, 6) < 4 ? c[2] : l < 3 ? c[1] : c[0];
  };
  const reach = (q) =>
    deep(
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
    (q) =>
      q.face === "top"
        ? h.f[0] === "."
          ? null
          : c[mod(q.fx, 2)]
        : q.y < reach(q)
          ? strand(q)
          : null,
    cap,
  );
  s.wrap(
    "head",
    "outer",
    0,
    7,
    (q) =>
      q.face === "top"
        ? h.f[0] === "."
          ? null
          : mod(q.fx * 3 + q.y, 5) === 0
            ? c[2]
            : c[mod(q.fx, 2)]
        : q.y < Math.min(reach(q), q.face === "front" && q.fx > 0 && q.fx < 7 ? 4 : 8)
          ? strand(q)
          : null,
    cap,
  );
  const d = h.down ?? {};
  const fall = (face, x, n) => {
    for (let y = 0; y < n; y++) s.put("body", "outer", face, x, y, (q) => strand(q, 8));
  };
  [...(d.f ?? "")].forEach((ch, x) => {
    fall("front", x, deep(ch));
  });
  [...(d.b ?? "")].forEach((ch, x) => {
    fall("back", x, deep(ch));
  });
  [...(d.s ?? "")].forEach((ch, x) => {
    fall("left", x, deep(ch));
    fall("right", 3 - x, deep(ch));
  });
  if (h.up)
    s.stamp("head", "outer", "top", 0, 0, "b.a.b.ba/.ab.a.b./b.a.ba.a", { a: c[2], b: c[1] });
  if (h.bun) {
    s.stamp("head", "outer", "back", 2, 1, ".aab./abcaa/bacab/.bba.".replaceAll("c", "w"), {
      a: c[0],
      b: c[1],
      w: c[2],
    });
    s.stamp("head", "outer", "top", 2, 0, "abab/baba", { a: c[2], b: c[1] });
  }
}

function face(s, who, skin) {
  const [a, b, w] = skin.map(parse);
  const pal = {
    K: PIT,
    l: parse("#f4efe2"),
    x: s.x,
    d: b,
    h: w,
    m: blend(b, PIT, 0.45),
    r: blend(a, PIT, 0.25),
    c: blend(a, s.x, 0.6),
  };
  const e = who.one(
    [
      "sunken",
      "hollow",
      "narrow",
      "closed",
      "round",
      "buttons",
      "lone",
      "stare",
      "lit",
      "tired",
      "arch",
    ],
    "sunken",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      sunken: ".rr..rr./.KK..KK./.Kl..Kl./..d..d..",
      hollow: ".KK..KK./.KK..KK./.Kx..Kx./.d....d.",
      narrow: "......../KKK..KKK/.dl..ld.",
      closed: "......../.rr..rr./.KKK.KKK/..d...d."
        .replace(".KKK.KKK", "KKK..KKK")
        .replace("..d...d.", ".d.dd.d."),
      round: ".KK..KK./KKlKKlKK/KKKKKKKK/.dd..dd."
        .replace("KKlKKlKK", "KKl.KKl.")
        .replace("KKKKKKKK", ".KK..KK."),
      buttons: "......../.lKl.lKl/.KlK.KlK/.lKl.lKl"
        .replaceAll(".lKl.lKl", "lKl..lKl")
        .replaceAll(".KlK.KlK", "KlK..KlK"),
      lone: "....KKKK/.rr.KKKK/.Kl.KKKK/..d..KK.",
      stare: ".ll..ll./.lK..Kl./.dd..dd.",
      lit: ".KK..KK./.xK..xK./.KK..KK./.d....d.",
      tired: "......../.KK..KK./.lK..lK./.rr..rr.",
      arch: "KK....KK/.dKKKKd./.Kl..Kl.".replace(".dKKKKd.", ".KK..KK."),
    }[e],
    pal,
  );
  s.stamp(
    "head",
    "base",
    "front",
    2,
    6,
    {
      thin: ".mm.",
      stitched: "KmKmK".slice(0, 4),
      smile: "m..m/.mm.",
      fangs: "mmmm/.l.l",
      lips: ".xx.",
      none: "....",
      grim: "mmmm",
      smirk: "..mm/.m..",
      moustache: "mKKm/K..K",
      o: ".KK./.KK.",
      beard: ".mm./KKKK",
    }[
      who.one(
        [
          "thin",
          "stitched",
          "smile",
          "fangs",
          "lips",
          "none",
          "grim",
          "smirk",
          "moustache",
          "o",
          "beard",
        ],
        "thin",
      )
    ],
    pal,
  );
  // Cheekbones, a hollow under each.
  s.stamp("head", "base", "front", 0, 6, "d......d/.d....d.", pal);
  if (who.has("weeping")) s.stamp("head", "base", "front", 1, 6, "x....x/x....x", pal);
  if (who.has("cheeks")) s.stamp("head", "base", "front", 0, 6, "cc....cc", pal);
  if (who.has("crack")) s.stamp("head", "base", "front", 4, 1, "..K./.K../..K./...K/..K.", pal);
  if (who.has("seam")) s.stamp("head", "base", "front", 0, 2, "KmKmKmKm", pal);
  if (who.has("spots")) s.stamp("head", "base", "front", 2, 5, "d..d", pal);
  if (who.has("sigil")) s.stamp("head", "base", "front", 3, 1, "xx/xx", pal);
}

const P = {
  hair() {},
  coat(s, p) {
    const m = cloth(s, p);
    const t = p.colors[p.colors.length - 1] ?? "#bone";
    lay(s, "body", "base", 0, 11, m, both);
    lay(s, "arms", "base", 0, 10, m, cap);
    lay(
      s,
      "body",
      "outer",
      0,
      11,
      (q) =>
        q.face === "front" && (q.fx === 3 || q.fx === 4) && (q.y < 5 || p.has("open"))
          ? null
          : m(q),
      cap,
    );
    lay(s, "arms", "outer", 0, 10, m, cap);
    lay(s, "arms", "outer", 10, 10, t);
    const n = p.has("short") ? 2 : p.has("long") ? 10 : 6;
    lay(s, "legs", "outer", 0, n, (q) =>
      q.face === "front" && q.fx > (q.y > 2 ? 1 : 2) ? null : m(q),
    );
    front(s, 1, 0, "tt..tt/.t..t./.t..t./..tt..".replace("..tt..", ".t..t."), {
      t: white(s, p.c(0)),
    });
    if (!p.has("open")) front(s, 2, 5, "b..b/..../b..b/..../b..b", { b: paper(s, t) });
    s.stamp("body", "outer", "back", 1, 6, "bttttb/...K../..K..", {
      b: paper(s, t),
      t: black(s, p.c(0)),
      K: black(s, p.c(0)),
    });
    if (p.has("collar")) {
      lay(s, "head", "outer", 6, 7, t, { faces: ["left", "right", "back"] });
      s.stamp("head", "outer", "front", 0, 6, "t......t/tt....tt", { t: paper(s, t) });
    }
    mark(s, p, "back", null, 1);
  },
  gown(s, p) {
    const m = cloth(s, p);
    const t = p.colors[p.colors.length - 1];
    lay(s, "body", "base", 0, 11, m, both);
    lay(s, "arms", "base", 0, p.has("short") ? 3 : 10, m, cap);
    lay(s, "arms", "outer", 0, 2, m, cap);
    lay(s, "arms", "outer", 3, 3, (q) => (mod(q.x, 2) ? paper(s, t) : null));
    if (!p.has("short"))
      lay(s, "arms", "outer", 8, 10, (q) =>
        q.y === 10 ? (mod(q.x, 2) ? null : paper(s, t)) : m(q),
      );
    const n = p.has("knee") ? 6 : 10;
    lay(s, "legs", "base", 0, n, m, cap);
    lay(s, "body", "outer", 8, 11, m);
    lay(s, "legs", "outer", 0, n, (q) =>
      q.y === n
        ? mod(q.x, 2)
          ? paper(s, t)
          : null
        : q.y === n - 3 && p.has("tiers")
          ? paper(s, t)
          : mod(q.x + 40, 4) === 2
            ? black(s, p.c(0))
            : m(q),
    );
    front(
      s,
      2,
      0,
      "tttt/.tt./.bb./..../.bb./..../.bb./tttt",
      { t: paper(s, t), b: paper(s, t) },
      "base",
    );
    s.stamp("body", "outer", "back", 1, 7, "tt..tt/.tttt./tt..tt/.t..t./.t..t.", {
      t: paper(s, t),
    });
    for (let y = 1; y < 7; y += 2)
      s.stamp("body", "base", "back", 3, y, "tt", { t: white(s, p.c(0)) });
    mark(s, p, "front", null, 2);
  },
  shirt(s, p) {
    const m = cloth(s, p);
    lay(s, "body", "base", 0, 11, m, both);
    lay(s, "arms", "base", 0, 10, m, cap);
    lay(s, "arms", "outer", 7, 9, m);
    lay(s, "arms", "outer", 10, 10, (q) => (mod(q.x, 2) ? white(s, p.c(0)) : black(s, p.c(0))));
    if (p.has("jabot"))
      front(s, 2, 0, "wwww/.wb./wbww/.wwb/.bw.", { w: white(s, p.c(0)), b: black(s, p.c(0)) });
    else
      front(s, 2, 0, "w..w/.bb./...b/..../...b/..../...b".replaceAll("...b", "..b."), {
        w: white(s, p.c(0)),
        b: black(s, p.c(0)),
      });
    mark(s, p, "front", null, 3);
  },
  waistcoat(s, p) {
    const m = cloth(s, p);
    lay(s, "body", "outer", 0, 10, (q) =>
      q.face === "front" && Math.abs(q.fx - 3.5) < 2.4 - q.y * 0.6 ? null : m(q),
    );
    front(s, 3, 4, "b/./b/./b", { b: paper(s, p.colors[p.colors.length - 1]) });
    front(s, 4, 6, "ccc/..c", { c: s.x });
    s.stamp("body", "outer", "back", 2, 7, "bbbb/..b.", { b: white(s, p.c(0)) });
    mark(s, p, "back", null, 1);
  },
  tie(s, p) {
    const k = { a: paper(s, p.c(0, "#x")), b: black(s, p.c(0, "#x")) };
    if (p.has("bow")) front(s, 1, 0, "aabbaa/abaaba/a.bb.a", k);
    else front(s, 3, 0, "ab/ab/ab/ba/ab/.a", k);
  },
  shroud(s, p) {
    const m = cloth(s, p);
    lay(s, "body", "base", 0, 11, m, both);
    lay(s, "arms", "base", 0, 9, m, cap);
    lay(s, "arms", "outer", 0, 11, torn(s, 11, 4, m, 1), cap);
    lay(s, "legs", "outer", 0, 10, torn(s, 10, 6, m, 2), cap);
    lay(s, "legs", "base", 0, 5, m, cap);
    lay(s, "body", "outer", 5, 11, torn(s, 11, 0, m, 3));
    front(s, 1, 0, "b....b/.b..b./..bb..", { b: black(s, p.c(0)) });
    if (p.has("rope")) {
      lay(s, "body", "outer", 8, 8, (q) => paper(s, mod(q.x, 2) ? "#straw" : "#fawn"));
      front(s, 5, 9, "a/b/a", { a: parse("#b3a27c"), b: parse("#75684f") });
    }
    mark(s, p, p.has("behind") ? "back" : "front", null, 3);
  },
  cloak(s, p) {
    const m = cloth(s, p);
    const lin = p.colors[p.colors.length - 1];
    lay(
      s,
      "body",
      "outer",
      0,
      11,
      (q) => (q.face === "front" && q.fx > 1 && q.fx < 6 ? null : m(q)),
      cap,
    );
    lay(s, "arms", "outer", 0, 6, torn(s, 6, 1, m), cap);
    lay(s, "legs", "outer", 0, 9, (q) =>
      q.face === "back" || (q.face === "right" && q.fx < 2) || (q.face === "left" && q.fx > 1)
        ? torn(s, 9, 2, m, 4)(q)
        : null,
    );
    front(s, 0, 0, `${".llaall./.l....l.".replace("..aa..", "..aa..")}${"/.l....l.".repeat(9)}`, {
      l: paper(s, lin),
      a: s.x,
    });
    if (p.has("high")) {
      lay(s, "head", "outer", 5, 7, m, { faces: ["left", "right", "back"] });
      s.stamp("head", "outer", "front", 0, 5, "l......l/l......l/ll....ll", { l: paper(s, lin) });
    }
    if (p.has("feathers")) {
      const f = (q) =>
        mod(q.x + q.y * 2, 3) === 0
          ? white(s, p.c(0))
          : mod(q.x + q.y, 2)
            ? black(s, p.c(0))
            : paper(s, p.c(0));
      lay(s, "body", "outer", 0, 2, f, cap);
      lay(s, "arms", "outer", 0, 3, torn(s, 3, 1, f), cap);
    }
    mark(s, p, "back", null, 3);
  },
  shawl(s, p) {
    const m = cloth(s, p);
    lay(
      s,
      "body",
      "outer",
      0,
      4,
      (q) =>
        q.y > (q.face === "front" ? 2 + Math.floor(Math.abs(3.5 - q.fx) / 1.5) * -1 + 2 : 4)
          ? null
          : m(q),
      cap,
    );
    lay(s, "arms", "outer", 0, 4, (q) => (q.y === 4 && mod(q.x, 2) ? null : m(q)), cap);
    front(s, 3, 3, "aa/aa", { a: s.x });
  },
  trousers(s, p) {
    const m = cloth(s, p);
    const n = p.has("knee") ? 6 : 11;
    lay(s, "legs", "base", 0, n, m, { top: true, bottom: n > 10 });
    lay(s, "body", "base", 10, 11, m, { bottom: true });
    if (p.has("knee")) lay(s, "legs", "outer", n, n, p.colors[p.colors.length - 1]);
    if (p.has("torn")) lay(s, "legs", "outer", 5, 11, torn(s, 10, 5, m, 8));
  },
  stockings(s, p) {
    lay(s, "legs", "base", p.has("low") ? 6 : 2, 11, cloth(s, p), { bottom: true });
  },
  boots(s, p) {
    const y = p.has("tall") ? 5 : 8;
    lay(s, "legs", "outer", y, 11, p.c(0, "#ink"), { bottom: true });
    lay(s, "legs", "base", y, 11, p.c(0, "#ink"), { bottom: true });
    const k = { a: p.colors[1] ? paper(s, p.c(1)) : white(s, p.c(0, "#ink")) };
    s.stamp(
      "legs",
      "outer",
      "front",
      1,
      y,
      p.has("buckle")
        ? "../../aa".slice(0, p.has("tall") ? 8 : 5)
        : Array(11 - y)
            .fill(0)
            .map((_, i) => (i % 2 ? ".a" : "a."))
            .join("/"),
      k,
    );
    lay(s, "legs", "outer", y, y, () => k.a);
  },
  apron(s, p) {
    const m = cloth(s, p);
    front(
      s,
      1,
      2,
      Array(10).fill("aaaaaa").join("/").replace("aaaaaa", ".aaaa.").replace("aaaaaa", ".aaaa."),
      { a: m },
    );
    lay(s, "legs", "outer", 0, 6, (q) => (q.fx > 0 && q.face === "front" ? m(q) : null), {
      faces: ["front"],
    });
    s.stamp("body", "outer", "back", 0, 7, "wwwwwwww/..wwww../..w..w..", { w: white(s, p.c(0)) });
    mark(s, p, "front", null, 5);
  },
  sash(s, p) {
    lay(s, "body", "outer", 8, 9, cloth(s, p));
    s.stamp("legL", "outer", "front", 0, 0, "aa/ab/ab/.b", {
      a: paper(s, p.c(0)),
      b: black(s, p.c(0)),
    });
  },
  belt(s, p) {
    lay(s, "body", "outer", 9, 9, p.c(0, "#ink"));
    front(s, 3, 9, "aa", { a: paper(s, p.c(1, "#ash")) });
    if (p.has("keys")) front(s, 6, 10, "b/a", { a: s.x, b: parse("#96959b") });
    if (p.has("vials")) front(s, 0, 8, "b.b/a.a/a.a", { a: s.x, b: parse("#96959b") });
  },
  gloves(s, p) {
    lay(s, "arms", "outer", p.has("long") ? 5 : 8, 11, cloth(s, p), { bottom: true });
  },
  bones(s, p) {
    const b = p.c(0, "#bone");
    const k = { b: paper(s, b), d: black(s, b) };
    s.stamp(
      "body",
      "base",
      "front",
      1,
      1,
      "bbbbbb/...b../bbbbbb/d..b.d/bbbbbb/d..b.d/.bbbb./...b../..bb../.bbbb.",
      k,
    );
    s.stamp(
      "body",
      "base",
      "back",
      1,
      1,
      "bb.bbb/...b../bbbbbb/...b../bbbbbb/...b../.bbbb./...b../...b../.bbbb.",
      k,
    );
    s.stamp("arms", "base", "front", 1, 1, "bb/b./b./b./bb/../bb/.b/.b/bb/bb", k);
    s.stamp("arms", "base", "back", 1, 1, "bb/b./b./b./bb/../bb/.b/.b/bb", k);
    s.stamp("legs", "base", "front", 1, 0, "bb/b./b./b./bb/../bb/.b/.b/.b/bb/bb", k);
    s.stamp("legs", "base", "back", 1, 0, "bb/b./b./b./bb/../bb/.b/.b/bb", k);
  },
  chains(s, p) {
    const k = { a: paper(s, p.c(0, "#ash")), b: black(s, p.c(0, "#ash")) };
    front(s, 0, 1, "a......./.b....../..a...../...b..../....a.../.....b../......a./.......b", k);
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      1,
      ".......b/......a./.....b../....a.../...b..../..a...../.b....../a......."
        .split("/")
        .reverse()
        .join("/"),
      k,
    );
    lay(s, "arms", "outer", 9, 9, (q) => (mod(q.x, 2) ? k.a : k.b));
  },
  wings(s, p) {
    const k = { a: paper(s, p.c(0)), b: black(s, p.c(0)), c: white(s, p.c(0)), x: s.x };
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      {
        batwing: "c......c/ac....ca/aac..caa/abacbaba/abaabaab/a.b..b.a/...b....".replace(
          "...b....",
          "........",
        ),
        mothwing: "cc....cc/aacccaaa/axacacxa/aaabbaaa/.babbab./acabbaca/.aa..aa.",
        feather: "cc....cc/acc..cca/aaccccaa/bababaab/abaabaab/ba.ba.ab/b..b...b",
      }[p.one(["batwing", "mothwing", "feather"], "feather")],
      k,
    );
    s.stamp("arms", "outer", "back", 0, 1, "ca/ab/a.", k);
  },
  candles(s) {
    const k = { a: s.x, b: parse("#d9d3c5"), h: blend(s.x, [255, 255, 255], 0.6) };
    s.stamp("head", "outer", "front", 0, 0, "h.h..h.h/bbbbbbbb", k);
    for (const f of ["left", "right", "back"])
      s.stamp("head", "outer", f, 0, 0, "h..h..h./bbbbbbbb", k);
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "a.a..a.a/......../a......a/......../......../a......a/......../a.a..a.a",
      k,
    );
  },
  tophat(s, p) {
    const m = cloth(s, p);
    lay(s, "head", "outer", 0, 2, m, cap);
    lay(s, "head", "outer", 1, 1, p.c(p.colors.length - 1, "#x"));
    lay(s, "head", "outer", 2, 2, () => white(s, p.c(0)));
    s.stamp("head", "outer", "top", 1, 1, "wwwwww/w....w/w....w/w....w/w....w/wwwwww", {
      w: white(s, p.c(0)),
    });
  },
  brim(s, p) {
    const m = cloth(s, p);
    lay(s, "head", "outer", 0, 2, m, cap);
    lay(s, "head", "outer", 2, 2, (q) => (mod(q.x, 3) ? black(s, p.c(0)) : white(s, p.c(0))));
    lay(s, "head", "outer", 0, 0, p.c(p.colors.length - 1));
    if (p.has("feather")) s.stamp("head", "outer", "left", 1, 0, "..aa/.aa./aa..", { a: s.x });
    if (p.has("roses"))
      s.stamp("head", "outer", "front", 4, 0, "aba./.aab", { a: s.x, b: blend(s.x, PIT, 0.4) });
  },
  hood(s, p) {
    const m = cloth(s, p);
    lay(
      s,
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "front" &&
        q.y > (q.fx === 0 || q.fx === 7 ? 9 : q.fx === 1 || q.fx === 6 ? 2 : 1)
          ? null
          : m(q),
      cap,
    );
    s.stamp("head", "outer", "front", 1, 2, "w....w", { w: white(s, p.c(0)) });
    if (p.has("deep"))
      s.stamp("head", "base", "front", 0, 0, `${"KKKKKKKK/".repeat(3)}KK.KK.KK`, { K: PIT });
    lay(s, "body", "outer", 0, 1, m, cap);
  },
  veil(s, p) {
    const c = paper(s, p.c(0));
    lay(
      s,
      "head",
      "outer",
      0,
      7,
      (q) =>
        q.face === "top" || q.y < 1
          ? c
          : q.face === "front"
            ? q.y < 3 || (q.y === 3 && mod(q.fx, 2)) || q.fx === 0 || q.fx === 7
              ? c
              : null
            : mod(q.x, 4) !== 1 || mod(q.y, 3)
              ? c
              : white(s, p.c(0)),
      cap,
    );
    s.stamp("body", "outer", "back", 0, 0, "aaaaaaaa/ababaaba/aaaaaaaa/a.aa.a.a", {
      a: c,
      b: white(s, p.c(0)),
    });
    s.stamp("head", "outer", "front", 1, 0, "xbx", { x: s.x, b: blend(s.x, PIT, 0.4) });
  },
  bonnet(s, p) {
    const m = cloth(s, p);
    lay(
      s,
      "head",
      "outer",
      0,
      6,
      (q) =>
        q.face === "front"
          ? q.y === 0
            ? mod(q.fx, 2)
              ? white(s, p.c(0))
              : paper(s, p.c(p.colors.length - 1))
            : q.fx === 0 || q.fx === 7
              ? m(q)
              : null
          : m(q),
      cap,
    );
    s.stamp("body", "outer", "front", 2, 0, "aaaa/a..a", { a: paper(s, p.c(p.colors.length - 1)) });
  },
  bow(s, p) {
    const k = { a: paper(s, p.c(0, "#x")), b: black(s, p.c(0, "#x")) };
    if (p.has("back"))
      s.stamp("head", "outer", "back", 1, 2, "ab..ba/aabbaa/ab..ba/.a..a./.b..b.", k);
    else {
      s.stamp("head", "outer", "front", 4, 0, "abba/a..a", k);
      s.stamp("head", "outer", "top", 3, 5, "a...a/aabaa", k);
    }
  },
  crown(s, p) {
    const k = { a: paper(s, p.c(0, "#ash")), b: black(s, p.c(0, "#ash")), x: s.x };
    for (const f of ["front", "back", "left", "right"])
      s.stamp(
        "head",
        "outer",
        f,
        0,
        0,
        p.has("thorns") ? "b.a.b.a./abababab" : "a.a..a.a/abaxxaba",
        k,
      );
  },
  halo(s, p) {
    const k = { a: paper(s, p.c(0, "#x")) };
    s.stamp(
      "head",
      "outer",
      "top",
      0,
      0,
      "..aaaa../.a....a./a......a/a......a/a......a/a......a/.a....a./..aaaa..",
      k,
    );
  },
  antlers(s, p) {
    const k = { a: paper(s, p.c(0, "#bone")), b: black(s, p.c(0, "#bone")) };
    s.stamp("head", "outer", "top", 0, 1, "a.b..b.a/.aa..aa./a.a..a.a/..b..b..", k);
    s.stamp("head", "outer", "front", 1, 0, ".b..b.", k);
    s.stamp("head", "outer", "right", 1, 0, "a..a/.aa.", k);
    s.stamp("head", "outer", "left", 3, 0, "a..a/.aa.", k);
  },
  horns(s, p) {
    const k = { a: paper(s, p.c(0, "#ash")), b: black(s, p.c(0, "#ash")) };
    if (p.has("curled")) {
      s.stamp("head", "outer", "right", 2, 1, ".aba./a..ab/ba..a/.ab..", k);
      s.stamp("head", "outer", "left", 1, 1, ".aba./ba..a/a..ab/..ba.", k);
    } else {
      s.stamp("head", "outer", "top", 1, 3, "b....b/a....a/b....b", k);
      s.stamp("head", "outer", "front", 1, 0, "a....a/b....b", k);
    }
  },
  spectacles(s, p) {
    const k = { a: paper(s, p.c(0, "#ash")), x: s.x };
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      3,
      p.has("monocle")
        ? "....aaa./....a.a./....aaa./.......a/.......a"
        : p.has("tinted")
          ? "......../xxx..xxx/xxxaaxxx"
          : "......../......../a..aa..a/.aa..aa.",
      k,
    );
  },
  plaguemask(s, p) {
    const k = { a: paper(s, p.c(0, "#bone")), b: black(s, p.c(0, "#bone")), x: s.x, K: PIT };
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      2,
      "aaaaaaaa/aKKaaKKa/aKxaaxKa/aabbbbaa/.abaaba./..baab../...bb...",
      k,
    );
    s.stamp("head", "outer", "right", 4, 3, "bbbb/.bbb", k);
    s.stamp("head", "outer", "left", 0, 3, "bbbb/bbb.", k);
  },
  mask(s, p) {
    const k = { a: paper(s, p.c(0, "#bone")), b: black(s, p.c(0, "#bone")), x: s.x, K: PIT };
    s.stamp(
      "head",
      "outer",
      "front",
      0,
      3,
      p.has("half") ? "....aaaa/....aKKa/....aKxa/....baab" : "aaaaaaaa/aKKaaKKa/aKxaaKxa/b.b..b.b",
      k,
    );
  },
  lantern(s, p) {
    const k = { a: s.x, b: paper(s, p.c(0, "#ash")), h: blend(s.x, [255, 255, 255], 0.55) };
    s.stamp("body", "outer", "front", 5, 7, "bbb/bhb/bab/bbb", k);
    lay(s, "armR", "outer", 9, 11, (q) => (hash(s.seed, q.x, q.y) > 0.5 ? s.x : null));
  },
  satchel(s, p) {
    const k = {
      a: paper(s, p.c(0, "#rust")),
      b: black(s, p.c(0, "#rust")),
      x: paper(s, p.c(1, "#ash")),
    };
    s.stamp("body", "outer", "back", 1, 2, "aaaaaa/abbbba/aaxxaa/bbbbbb/aaaaaa/abbbba/bbbbbb", k);
    front(s, 1, 0, Array(7).fill("b....b").join("/"), k);
  },
  emblem(s, p) {
    mark(s, p, p.has("behind") ? "back" : "front");
  },
  beast,
};

// Night animals and things that walk. The face is 8 by 8; "muzzle" stands off it.
const BEASTS = {
  bat: {
    f: "......../......../K......K/.KK..KK./.Kx..xK./...pp.../..l..l../........",
    ears: "big",
    wings: "batwing",
  },
  raven: {
    f: "......../......../.dd..dd./.Kx..xK./.dK..Kd./......../......../........",
    beak: "bbbb/bKKb/.bb./.bb.",
    feathers: 1,
  },
  moth: {
    f: "......../......../KKK..KKK/KxK..KxK/KKK..KKK/......../...KK.../........",
    feelers: 1,
    ruff: 1,
    wings: "mothwing",
  },
  wolf: {
    f: "......../......../dd....dd/.KK..KK./.Kx..xK./..wwww../..wwww../........",
    ears: "point",
    muzzle: "wKKw/wwww/KlKl",
    tail: 1,
    ruff: 1,
  },
  cat: {
    f: "......../......../......../KKK..KKK/KxK..KxK/...pp.../l..KK..l/........",
    ears: "point",
    tail: 1,
  },
  rat: {
    f: "......../......../......../.KK..KK./.Kx..Kx./w......w/...pp.../..wllw..",
    ears: "round",
    tail: 1,
    muzzle: ".pp./wwww/.ll.",
  },
  mouse: {
    f: "......../......../......../.KK..KK./.Kl..Kl./w......w/...pp.../..wwww..",
    ears: "round",
    tail: 1,
  },
  owl: {
    f: "d......d/.dd..dd./wwwwwwww/wKKwwKKw/wKxwwxKw/wwwbbwww/.wwbbww./..wwww..",
    ears: "tuft",
    feathers: 1,
  },
  skeleton: {
    f: "wwwwwwww/wwwwwwww/wKKwwKKw/wKKwwKKw/wKxwwKxw/wwwKKwww/wKwKwKwK/.wKwKwK.",
    bony: 1,
  },
  gargoyle: {
    f: "......../......../dddddddd/.KK..KK./.xK..Kx./..dddd../KlKKKKlK/.KKKKKK.",
    ears: "bat",
    wings: "batwing",
    stone: 1,
  },
  spider: {
    f: "......../..x..x../.K.xx.K./.Kx..xK./x.KK.KKx/......../..KKKK../..l..l..".replace(
      "x.KK.KKx",
      "x.K..K.x",
    ),
    legs: 1,
  },
  hare: {
    f: "......../......../......../KK....KK/Kx....xK/..wppw../...KK.../...ll...",
    ears: "long",
  },
  pumpkin: {
    f: "d..dd..d/d..dd..d/KKd..dKK/KKK..KKK/d..KK..d/K......K/KKxKKxKK/.KKKKKK.",
    stem: 1,
  },
  toad: { f: "ww....ww/wK....Kw/Kx....xK/......../.d....d./KKKKKKKK/.wwwwww./wwwwwwww", warts: 1 },
  stag: {
    f: "......../......../......../KK....KK/Kx....xK/...ww.../..wwww../...KK...",
    ears: "side",
    antlers: 1,
  },
  goat: {
    f: "......../...dd.../......../lK....Kl/KK....KK/...ww.../..wKKw../...ww...",
    ears: "side",
    horn: 1,
    beard: 1,
  },
  fox: {
    f: "......../......../......../KK....KK/.Kx..xK./ww....ww/wwwKKwww/.wwwwww.",
    ears: "point",
    tail: 1,
  },
  hippo: {
    f: "......../......../.KK..KK./.Kl..lK./......../......../......../........",
    ears: "nub",
    muzzle8: "aaaaaaaa/aKKaaKKa/aaaaaaaa/dwddddwd",
    fat: 1,
  },
  candle: {
    f: "w......w/.w...w../......../.KK..KK./.Kx..Kx./......../..K..K../...KK...",
    flame: 1,
  },
  clock: { f: ".wwwwww./wKwwwwKw/wwwwKwww/wwwwKwww/wwwKKKww/wwwwwwww/wKwwwwKw/.wwwwww.", gears: 1 },
  mirror: {
    f: "bbbbbbbb/bwwwwwwb/bwKwwwKb/bwxwwwxb/bwwwhwwb/bwwhwwwb/bwhwwwwb/bbbbbbbb",
    frame: 1,
  },
  scarecrow: {
    f: "......../dddddddd/.KK..KK./.KK..KK./......../...KK.../KmKmKmKm/.m.m.m..".replaceAll(
      "m",
      "d",
    ),
    straw: 1,
  },
  hound: {
    f: "......../......../dd....dd/.KK..KK./.Kl..lK./...ww.../..wwww../........",
    ears: "flop",
    muzzle: "wKKw/wwww/.pp.",
    tail: 1,
  },
  badger: {
    f: "..wwww../wKKwwKKw/wKKwwKKw/wKxwwxKw/wKKwwKKw/w.KwwK.w/..wKKw../..wwww..",
    ears: "nub",
  },
  snake: {
    f: "......../......../d......d/Kx....xK/KK....KK/..d..d../KKKKKKKK/...xx...",
    scales: 1,
  },
  swan: {
    f: "......../......../......../.KKKKKK./.Kl..lK./......../......../........",
    beak: "KKKK/xxxx/.xx./.KK.",
    feathers: 1,
  },
  ghost: { f: "......../......../.KK..KK./.KK..KK./.Kx..Kx./......../...KK.../...KK...", sheet: 1 },
  mole: {
    f: "......../......../......../......../.KK..KK./..pppp../..pppp../..wllw..",
    muzzle: "pppp/pppp/.ll.",
    claws: 1,
  },
};
function ears(s, kind, c, inner, dk) {
  const k = { a: c, b: dk, i: inner };
  const top = (y, r) => s.stamp("head", "outer", "top", 0, y, r, k);
  const fr = (r, y = 0) => s.stamp("head", "outer", "front", 0, y, r, k);
  const side = (y, r, l) => {
    s.stamp("head", "outer", "right", 8 - r.split("/")[0].length, y, r, k);
    s.stamp("head", "outer", "left", 0, y, l, k);
  };
  if (kind === "point") {
    top(4, "aa....aa/bba..abb/aa....aa");
    fr("ai....ia/a......a");
    side(0, ".ba/..b", "ab./b..");
  }
  if (kind === "round") {
    top(3, "aaa..aaa/bbb..bbb/aaa..aaa");
    fr("aii..iia/aii..iia/.a....a.");
    side(0, "aaaa/bbbb/.bb.", "aaaa/bbbb/.bb.");
  }
  if (kind === "big") {
    top(2, "bb....bb/aab..baa/aia..aia/aa....aa");
    fr("aia..aia/ai....ia/a......a");
    side(0, ".aaa/..ab/...b", "aaa./ba../b...");
  }
  if (kind === "bat") {
    top(5, "ab....ba/a......a");
    side(1, ".aab/..ab/...b", "baa./ba../b...");
  }
  if (kind === "tuft") {
    top(5, "b......b/a......a/aa....aa");
    fr("aa....aa/a......a");
  }
  if (kind === "long") {
    top(0, ".aa..aa./.ai..ia./.ai..ia./.ai..ia./.ab..ba./.ab..ba.");
    s.stamp("head", "outer", "back", 1, 0, "aa..aa/ab..ba/ab..ba/b....b", k);
  }
  if (kind === "side") side(2, "aaab/.bb.", "baaa/.bb.");
  if (kind === "nub") {
    top(4, "ab....ba");
    side(0, "..b", "b..");
  }
  if (kind === "flop") side(1, "aabb/aabb/aabb/aabb/.bb.", "bbaa/bbaa/bbaa/bbaa/.bb.");
}
function beast(s, p) {
  const n = p.one(Object.keys(BEASTS));
  const B = BEASTS[n];
  if (!B) throw new Error(`${s.id}: no such beast`);
  const [a, w] = [p.c(0, "#coal"), p.c(1, "#ash")];
  const m = cloth(s, { ...p, c: (i) => p.colors[i], one: () => null });
  const [A, D, H] = [paper(s, a), black(s, a), white(s, a)];
  for (const q of ["head", "body", "arms", "legs"]) lay(s, q, "base", 0, 11, m, both);
  // Fur is short dashes rather than hatching.
  if (!B.bony && !B.sheet && !B.stone && !B.stem && !B.frame && !B.flame)
    for (const q of ["head", "body", "arms", "legs"])
      lay(s, q, "base", 0, 11, (c) =>
        hash(s.seed, c.x, c.y >> 1, 21) > 0.9
          ? blend(A, H, 0.5)
          : hash(s.seed, c.x, (c.y + 1) >> 1, 22) > 0.9
            ? D
            : null,
      );
  s.fur = A;
  // On dark fur the pits would vanish, so they smoulder.
  const night = A[0] + A[1] + A[2] < 330 && !B.bony && !B.stem && !B.frame && !B.gears;
  const k = {
    K: night ? blend(s.x, PIT, 0.62) : PIT,
    x: blend(s.x, [255, 255, 255], night ? 0.25 : 0),
    l: parse("#f4efe2"),
    d: night ? blend(A, H, 0.4) : D,
    w: paper(s, B.bony ? a : w),
    h: H,
    b: paper(s, w),
    p: blend(A, parse("#a8606c"), 0.7),
    a: A,
  };
  if (!B.bony && !B.sheet && !B.frame && !B.stem)
    front(
      s,
      1,
      1,
      ".wwww./wwwwww/wwdwww/wwwwdw/wdwwww/wwwwww/.wdww./.wwww.",
      { w: k.w, d: black(s, w) },
      "base",
    );
  if (B.sheet) {
    lay(s, "arms", "outer", 0, 11, torn(s, 11, 3, m, 1), cap);
    lay(s, "legs", "outer", 0, 11, torn(s, 11, 6, m, 2));
    lay(s, "body", "outer", 6, 11, m);
    lay(s, "legs", "base", 5, 11, "#ink", { bottom: true });
    lay(s, "arms", "base", 9, 11, "#ink", { bottom: true });
  }
  if (B.bony) {
    for (const q of ["body", "arms", "legs"]) lay(s, q, "base", 0, 11, "#ink", both);
    P.bones(s, { c: () => a });
  }
  if (B.feathers) {
    const f = (c) => (mod(c.x + mod(c.y, 4) * 2, 4) === 0 ? H : mod(c.y, 4) === 3 ? D : A);
    for (const q of ["arms", "body"])
      lay(s, q, "base", 0, 11, f, { faces: ["left", "right", "back"] });
    lay(s, "arms", "outer", 0, 11, torn(s, 11, 3, f, 6), cap);
    lay(s, "legs", "base", 8, 11, w, { bottom: true });
    s.stamp("body", "outer", "back", 2, 8, "adda/adad/d.a.", k);
  }
  if (B.ruff) {
    lay(
      s,
      "body",
      "outer",
      0,
      2,
      torn(s, 2, 1, (c) => (mod(c.x + c.y, 3) ? k.w : H), 7),
      cap,
    );
  }
  if (B.scales)
    for (const q of ["body", "arms", "legs"])
      lay(s, q, "base", 0, 11, (c) => (mod(c.y, 2) && mod(c.x + (c.y >> 1), 2) ? D : null));
  if (B.warts)
    for (const q of ["body", "arms", "legs", "head"])
      lay(s, q, "base", 0, 11, (c) =>
        hash(s.seed, c.x, c.y, 31) > 0.9 && !(c.part === "head" && c.face === "front") ? H : null,
      );
  if (B.straw) {
    lay(s, "arms", "outer", 9, 11, (c) => (mod(c.x, 2) ? parse("#d9cba6") : parse("#75684f")));
    lay(s, "legs", "outer", 10, 11, (c) => (mod(c.x, 2) ? parse("#d9cba6") : null));
    lay(s, "body", "outer", 0, 0, (c) => (mod(c.x, 2) ? parse("#d9cba6") : null));
  }
  if (B.fat) {
    lay(s, "body", "outer", 3, 11, m);
    front(s, 1, 4, ".wwww./wwwwww/wwwwdw/wwdwww/wwwwww/wwwwww/.wwww.", { w: k.w, d: black(s, w) });
    lay(s, "legs", "outer", 0, 4, m);
    lay(s, "arms", "outer", 0, 5, m, cap);
  }
  if (B.legs) {
    front(s, 0, 4, "a......a/.a....a./a......a/.a....a.", { a: H });
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      1,
      "h..dd..h/.hdxxdh./h.dxxd.h/.hddddh./h..dd..h/.h....h.",
      k,
    );
  }
  if (B.gears) {
    front(s, 1, 2, "..ww../.wKKw./wKxxKw/wKxxKw/.wKKw./..ww..", k, "base");
    for (const q of ["arms", "legs"]) lay(s, q, "base", 5, 5, w);
    lay(s, "arms", "base", 9, 9, w);
  }
  if (B.claws) {
    lay(s, "arms", "outer", 9, 11, (c) => (c.y === 11 && mod(c.x, 2) ? k.w : k.p), {
      bottom: true,
    });
  }
  s.stamp("head", "base", "front", 0, 0, B.f, k);
  if (B.muzzle) s.stamp("head", "outer", "front", 2, 5, B.muzzle, k);
  if (B.muzzle8) {
    s.stamp("head", "outer", "front", 0, 4, B.muzzle8, k);
    s.stamp("head", "outer", "right", 5, 4, "aaa/aaa/aaa/ddd", k);
    s.stamp("head", "outer", "left", 0, 4, "aaa/aaa/aaa/ddd", k);
  }
  if (B.beak) s.stamp("head", "outer", "front", 2, 4, B.beak, k);
  if (B.ears) ears(s, B.ears, A, k.p, D);
  if (B.tail)
    s.stamp(
      "body",
      "outer",
      "back",
      3,
      6,
      n === "rat" || n === "mouse" ? "p./p./.p/.p/p./p." : "aa/ah/ah/aa/dw/.w",
      k,
    );
  if (B.wings) P.wings(s, { c: () => a, one: () => B.wings });
  if (B.feelers) {
    s.stamp(
      "head",
      "outer",
      "top",
      1,
      2,
      "w....w/.w..w./w.ww.w/.w..w./..ww..".replace("..ww..", ".w..w."),
      k,
    );
    s.stamp("head", "outer", "front", 2, 0, "w..w/w..w", k);
  }
  if (B.antlers) P.antlers(s, { c: (_, or) => or });
  if (B.horn) P.horns(s, { c: (_, or) => or, has: () => true });
  if (B.beard) front(s, 3, 0, "ww/ww/.w", k);
  if (B.stem) {
    s.stamp("head", "outer", "top", 3, 3, "gg/gd", { g: parse("#63736a"), d: parse("#2b3630") });
    lay(s, "head", "base", 0, 7, (c) => (c.face !== "front" && mod(c.x, 3) === 0 ? D : null));
    for (const q of ["body", "arms", "legs"]) lay(s, q, "base", 0, 11, w, both);
  }
  if (B.flame) {
    s.stamp("head", "outer", "top", 2, 2, ".aa./axxa/axxa/.aa.".replaceAll("a", "h"), {
      h: blend(s.x, [255, 255, 255], 0.65),
      x: s.x,
    });
    lay(
      s,
      "head",
      "outer",
      0,
      5,
      torn(s, 5, 5, () => H, 11),
    );
    lay(
      s,
      "body",
      "outer",
      0,
      6,
      torn(s, 6, 6, () => H, 12),
    );
  }
  if (B.frame)
    lay(s, "head", "base", 0, 7, (c) => (c.face !== "front" ? pen(mix(s, w))(c) : null), cap);
}

function draw(s, { who, wear }) {
  s.x = parse(who.c(0, "#c83848"));
  const tone = who.one(Object.keys(SKIN));
  if (tone) {
    const m = pen(SKIN[tone]);
    lay(s, "body", "base", 0, 11, m, both);
    lay(s, "arms", "base", 0, 11, m, both);
    lay(s, "legs", "base", 0, 11, "#ink", both);
    const flat = parse(SKIN[tone][0]);
    lay(
      s,
      "head",
      "base",
      0,
      7,
      (q) => (q.face === "front" ? (q.fx === 0 && q.y > 4 ? parse(SKIN[tone][2]) : flat) : m(q)),
      both,
    );
    face(s, who, SKIN[tone]);
  }
  const late = new Set([
    "cloak",
    "shawl",
    "satchel",
    "wings",
    "candles",
    "tophat",
    "brim",
    "hood",
    "veil",
    "bonnet",
    "bow",
    "crown",
    "halo",
    "antlers",
    "horns",
    "spectacles",
    "plaguemask",
    "mask",
    "lantern",
    "chains",
    "emblem",
  ]);
  const go = (p) => {
    if (!P[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    P[p.name](s, p);
  };
  for (const p of wear) if (!late.has(p.name)) go(p);
  for (const p of wear) if (p.name === "hair") hair(s, p);
  for (const p of wear) if (late.has(p.name)) go(p);
}

const CAST = `
Candle Widow | s girl halloween | pale #e8a040 sunken lips | hair #ink bun; gown #ink #slate damask tiers; veil #ink; candles
Graveyard Gardener | c boy job | umber #5aa870 tired beard | hair #smoke mop; shirt #ash; waistcoat #moss #ash worn; trousers #rust patched; boots #rust tall; brim #straw #moss; belt #ink keys
Lamplight Moth Keeper | c girl nature | wan #d8b848 round | hair #fawn plait; coat #slate #x moth; shirt #bone jabot; stockings #coal #bone bars; boots #rust; spectacles
Raven Postman | c animal job | #c84050 | beast raven #ink #slate; coat #navy #x short; satchel #rust #x; brim #navy #x
Fancy Mouse | c animal fancy | #a03848 | beast mouse #ash #bone; shirt #chalk jabot; coat #blood #x damask; trousers #coal knee; boots #ink buckle; tophat #ink #x
Mourning Hippo | c animal | #7a68b8 | beast hippo #slate #smoke; tie #x bow; veil #ink; sash #ink
Clockwork Butler | c robot job | #d0a050 | beast clock #coal #bone; coat #blood #bone open; trousers #ash pinstripe; tie #x bow; gloves #chalk
Violet Bat | c animal night | #9a60e0 | beast bat #plum #smoke; cloak #ash #x high webs; trousers #plum
Bone Fiddler | c monster music | #50c8b8 | beast skeleton #bone; waistcoat #plum #x worn; trousers #ink torn; tophat #ink #x
Lady Of The Lake | s girl sea fantasy | drowned #48b8c8 lit none | hair #moss curtain; gown #slate #ash worn; crown #ash thorns; chains
Attic Ghost | c halloween | #78c8e8 | beast ghost #chalk; chains #slate; emblem key
Owl At Midnight | c animal night | #f0b040 | beast owl #fawn #bone; waistcoat #navy #x stars; spectacles #ash; trousers #navy
Rose Thorn Duchess | s girl fancy | wan #d03858 narrow lips | hair #blood ringlets; gown #ink #x damask tiers rose; crown #ash thorns; gloves #ink long lace; shawl #coal lace
Lighthouse Keeper Silas | c boy sea job | sallow #f0c050 tired beard | hair #ash crop; coat #navy #bone short ship; shirt #ash bars; trousers #slate; boots #ink tall; lantern
Black Cat Landlady | c animal | #60c878 | beast cat #ink #coal; gown #moss #bone knee; apron #bone fish; bow #x; belt keys
Wolf In A Good Coat | c animal fancy | #e0a838 | beast wolf #slate #ash; coat #rust #x long tartan; shirt #bone; tie #x; trousers #ink; boots
Grey Doll | c girl toy | pale #c86888 buttons stitched cheeks seam | hair #rust curls; gown #ash #bone knee patched heart; stockings #bone #coal bars; boots #ink buckle; bow
Bell Ringer | c boy job | dusk #c8a048 stare thin | hair #ink tuft; shroud #ash rope bell; hood #blood; trousers #coal; boots #rust
Pumpkin Sexton | c monster autumn | #f0b838 | beast pumpkin #rust #ink; coat #slate #x long tartan; belt keys; boots #rust tall; brim #ink #x
Tea With Spiders | c girl animal | umber #a880d8 arch smirk | hair #ink bun; gown #plum #ash webs tiers; shawl #ash lace; spectacles #x; bow #x back
Plague Doctor On Break | c boy job | wan #58b890 | coat #ink #rust long; plaguemask #bone; brim #ink #rust; gloves #rust long; trousers #coal; boots #ink tall; belt #rust vials
Stag Of The Old Wood | c animal nature | #88c060 | beast stag #rust #fawn; cloak #moss #x leaf; belt #rust
Pale Violinist | c boy music | pale #8868d0 closed thin | hair #ash curtain; shirt #chalk jabot; coat #plum #x open damask; trousers #smoke pinstripe; boots; bow #x back
Moth Queen | c animal fantasy | #f0c878 | beast moth #ash #bone; gown #fawn #bone damask; crown #straw; shawl #bone lace
Toad Of The Crypt | c animal | #a8d048 | beast toad #moss #straw; waistcoat #blood #x; tie #x bow; trousers #ink knee; tophat #moss #blood
Night Nurse Agnes | s girl job | wan #c84050 tired thin | hair #ash bun; gown #slate #bone short; apron #chalk heart; bonnet #chalk #x; stockings #bone; lantern
Chimney Hare | c animal job | #f08038 | beast hare #coal #ash; shirt #smoke patched; trousers #ink patched torn; belt; brim #ink #smoke; chains #rust
Iron Gate | c robot | #60a8d8 | beast gargoyle #slate #ash; bones #smoke; chains #ink; emblem key
Little Reaper | c halloween | pale #58c0a0 hollow smile | shroud #smoke rope skull; hood #ink; bones #ash; gloves #bone; lantern
Rat King Of Cellar Five | c animal | #d8b040 | beast rat #rust #fawn; cloak #blood #x damask high; crown #straw; waistcoat #coal; trousers #ink patched
Frost Bride | c girl winter | drowned #a0d8f0 stare lips | hair #chalk parted; gown #bone #chalk lace tiers; veil #chalk; crown #ash
Swan Ballet | s girl dance | dusk #d8d0f0 closed lips | hair #ink bun; gown #chalk #ash knee short; wings #chalk feather; stockings #chalk; boots #ash; bow #x back
Black Swan | c animal dance | #e04848 | beast swan #ink #coal; gown #ink #x knee damask; crown #coal
Undertaker Mole | c animal job | #c89058 | beast mole #coal #smoke; waistcoat #slate; shirt #ash; spectacles #straw; trousers #ink pinstripe; boots; tophat #ink #ash
Mirror Man | c monster | #b0e0f0 | beast mirror #coal #straw; coat #ink #straw open; shirt #bone; trousers #ink; gloves #chalk; boots
Melting Candle | c monster | #f8a030 | beast candle #bone #ash; chains #straw; sash #x
Marrow The Hound | c animal | #b04050 | beast hound #ash #bone; bones #chalk; belt #x; emblem bone behind
Scarecrow Without A Field | c autumn | #d87830 | beast scarecrow #straw #fawn; coat #coal #rust patched open; trousers #rust patched torn; brim #rust #x feather; tie #x
Night Train Conductor | c boy job | umber #e0b840 stare moustache | hair #ink crop; coat #navy #straw clock; trousers #navy pinstripe; boots; tophat #navy #straw; lantern
Ink Witch | c girl fantasy | grey #7850d0 lit smirk | hair #navy wild; gown #plum #x bars eye; brim #ink #x; boots tall; belt vials; wings #ink feather
Paper Lantern Fox | c animal night | #f0a048 | beast fox #rust #bone; shroud #straw rope moon; lantern; hood #straw
Bramble Goat | c animal nature | #90a848 | beast goat #bone #ash; shawl #moss webs; belt #rust; trousers #rust worn; crown #moss thorns
Crypt Librarian | c girl books | sallow #58a8a0 round thin | hair #ash blunt; shirt #bone jabot; waistcoat #navy damask; trousers #navy; boots; spectacles #straw; satchel #rust #x
Winter Vampire | c boy halloween | pale #d02840 narrow fangs | hair #ink peak; shirt #chalk jabot; waistcoat #ash damask; trousers #blood; cloak #x #ink high bat; boots tall
Snake Charmer Gone | c animal | #e8d040 | beast snake #moss #straw; sash #blood damask; chains #straw; trousers #blood
Haunted Doll Maker | c boy job | wan #d87898 lone thin | hair #fawn mop; shirt #ash; apron #rust hand; trousers #coal; boots #rust; spectacles #ash monocle; belt vials
Seven Keys | c neutral | grey #d8b050 hollow none | shroud #navy rope key; hood #navy deep; belt #rust keys; chains #straw; lantern
Mushroom Mourner | c girl nature | wan #d06048 weeping sunken | hair #bone blunt; gown #moss #bone mush patched; brim #blood #bone; boots #rust; satchel #fawn
Badger Judge | c animal job | #b83848 | beast badger #slate #chalk; cloak #blood #bone; shirt #chalk jabot; trousers #ink; boots; emblem bell behind
Storm Glass Sailor | c boy sea | dusk #58b0c8 stare smirk | hair #ink curls; shirt #bone #navy bars; coat #slate #x short fish; trousers #navy; boots #ink tall; belt #rust keys
Weeping Statue | c neutral | grey #8898a8 closed weeping | hair #ash curls; shroud #ash; wings #ash feather; halo #smoke; stockings #ash; sash #moss; emblem moth #chalk behind; bow #moss
Cobweb Sister | s girl | pale #9880c0 sunken lips | hair #ink curtain; gown #coal #ash webs spider; boots #ink buckle; bow
Cobweb Brother | c boy | pale #9880c0 tired thin | hair #ink mop; shirt #bone; waistcoat #coal #ash webs; trousers #coal knee; stockings #bone low; boots buckle; tie #x bow
Gargoyle Off Duty | c monster | #d89050 | beast gargoyle #ash #smoke; waistcoat #navy bars; trousers #navy patched
Raven Queen | c girl fantasy | dusk #c03860 narrow lips sigil | hair #ink curtain; gown #ink #slate damask; cloak #ink #x feathers high raven; crown #ash thorns; gloves #ink long
Bat Librarian | c animal books | #e0b050 | beast bat #fawn #bone; shirt #slate; cloak #moss #x; tie #x bow; trousers #fawn; spectacles #ink
Hourglass Monk | c boy | umber #e0c878 closed thin | hair #ink tuft; shroud #fawn rope hourglass; hood #rust; boots #rust; satchel
Red Umbrella | c girl weather | sallow #d83040 stare thin | hair #coal blunt; coat #ash #ink; tie #x; stockings #ink; boots #ink; brim #x #ink; gloves #x
Spider Weaver | c animal job | #b060d0 | beast spider #coal #plum; shawl #ash webs; apron #slate web; bow back
Bone Collector Hound | c animal | #60b0a0 | beast hound #slate #ash; coat #moss #bone long bone; belt #rust; boots #rust
Opera Mouse | c animal music | #e0b048 | beast mouse #fawn #bone; gown #navy #x tiers moon; mask #chalk half; bow back; gloves #chalk long
Hippo Undertaker | c animal job | #90b0c8 | beast hippo #ash #bone; coat #ink #x; tophat #ink #x; tie #x bow; trousers #coal pinstripe
Hippo At The Opera | c animal fancy | #d84868 | beast hippo #plum #smoke; shawl #ink lace; crown #straw; bow; gloves #bone long lace
Clock Tower Girl | c girl robot | sallow #c89040 lit thin crack | hair #rust tail; gown #rust #straw knee clock; stockings #coal; boots #ink tall; crown #straw; gloves #ink
Fog Lamp Owl | c animal weather | #e8d890 | beast owl #slate #ash; cloak #smoke #bone; lantern; belt #ink
Last Rose | c nature | grey #e03858 closed none | hair #moss wild; gown #moss #blood worn rose; crown #moss thorns; stockings #moss
Bog Hermit | c boy nature | sallow #90b850 hollow beard | hair #moss thin; shroud #moss leaf patched #fawn; hood #fawn; belt #rust vials; boots #rust; antlers
Pocket Watch Hare | c animal fancy | #d0a848 | beast hare #bone #chalk; waistcoat #blood #x clock; tie #x bow; coat #slate #x short open; trousers #ink; spectacles #straw monocle
Silent Film Star | s girl | pale #b8b8c0 arch lips | hair #ink blunt; gown #ash #chalk knee short stars; bow #chalk; gloves #ink long; stockings #coal; boots #ink buckle
Magician Without Rabbit | c boy | umber #a050c8 lit moustache | hair #ink peak; shirt #chalk; waistcoat #x; cloak #ink #x star; trousers #bone pinstripe #coal; boots; tophat #ink #x; gloves #chalk
Drowned Diver | c sea | drowned #f0b860 hollow o | waistcoat #rust #straw; shirt #slate; hood #straw; trousers #slate; boots #ink tall; belt #ink; gloves #rust long; emblem fish; chains #straw
Sugar Skull Baker | c girl food | umber #e878a0 round smile spots sigil | hair #ink plait; shirt #bone; apron #chalk skull; trousers #blood; boots; bow #x; gloves #chalk
Crow Baron | c animal fancy | #88a0f0 | beast raven #navy #slate; cloak #ink #x feathers; shirt #ash jabot; trousers #ink knee; crown #ash
Velvet Fox | c animal fancy | #c8a040 | beast fox #slate #bone; coat #plum #x damask; shirt #chalk jabot; trousers #ink; boots buckle
Stitched Rabbit | c toy | #e06070 | beast hare #fawn #straw; gown #blood #straw knee tartan; belt; emblem heart
Baker Of Small Hours | c boy food | dusk #f0a850 tired smile | hair #ink curls; shirt #chalk; apron #ash candle; trousers #slate pinstripe; boots; bonnet #chalk #ash
Telegraph Ghost | c halloween | #f0e078 | beast ghost #slate; tie #x; brim #coal #x; satchel #rust #x
Orchid Poisoner | s girl fantasy | sallow #c860d8 arch smirk | hair #plum parted; gown #plum #x lace; belt #ink vials; gloves #ink long; brim #plum #x roses; boots
Skeleton Gardener | c monster nature | #80c050 | beast skeleton #bone; apron #moss leaf; brim #straw #x; gloves #rust; boots #rust tall
Skeleton Bride | c girl halloween | #e890a0 | beast skeleton #chalk; gown #bone #chalk lace short; veil #bone; emblem heart
Chess Bishop | c boy games | grey #e8e4d8 narrow none | shroud #chalk #ink; cloak #chalk #ink; hood #ink; emblem eye; boots #ink
Chess Knight In Black | c boy games | dusk #c8c8d0 stare grim | hair #ink crop; coat #ink #ash; chains #ash; gloves #ash; trousers #ink; boots #ash tall; cloak #ink #ash; crown #coal
Moonmoth Boy | c boy night | wan #a8d8a0 round thin | hair #ash wild; shirt #navy stars; trousers #navy; wings #ash mothwing; horns #bone; boots #slate
Aunt Of Many Cats | c girl animal | pale #e0b048 stare smile | hair #smoke wild; gown #slate #ash worn; shawl #ink; emblem mask; stockings #ink #ash bars; boots; satchel #coal
Cathedral Window | c art | grey #4888d8 closed none | hair #ink parted; gown #navy #x tartan; halo #straw; cloak #ink #straw star
Old Wolf Captain | c animal sea | #c84038 | beast wolf #ash #bone; coat #navy #straw ship; belt #rust; trousers #ink; boots tall; brim #navy #straw feather; spectacles #ink monocle
Grave Robber Raccoon | c animal | #d8c050 | beast badger #coal #ash; shirt #rust worn; belt #ink keys; satchel #fawn; trousers #slate patched; lantern; brim #coal
Silver Bell Choir | s girl music winter | dusk #d04050 closed o | hair #ink ringlets; gown #blood #chalk short bell; stockings #chalk; bow #chalk; candles
Phantom Pianist | c boy music | wan #c8b070 stare thin | hair #straw peak; shirt #chalk jabot; coat #slate #x open pinstripe; trousers #ink; mask #chalk half; gloves #ink; tie #x bow
Tarot Moon | c neutral fantasy | drowned #f0d878 closed smile | hair #navy curtain; gown #navy #x stars moon; halo #x; gloves #ash
Tarot Sun | c neutral fantasy | umber #f0a030 lit smile | hair #straw wild; gown #straw #bone damask star; crown #x; boots #rust
Cinder Boy | c boy fire | dusk #f07028 lit smirk | hair #ink wild streak; shirt #coal worn; trousers #ink torn; chains #rust; gloves #x worn; boots #rust
Wax Seal Clerk | c girl job | wan #c03040 tired thin | hair #rust bun; gown #fawn #coal pinstripe; tie #x; emblem drop; satchel #ink #x; spectacles; boots
Harvest Moon Pumpkin | c halloween autumn | #f8d060 | beast pumpkin #straw #moss; cloak #rust #x moon; gloves #straw; chains #moss
Birdcage Aunt | s girl | sallow #70b0d8 arch thin | hair #ash bun; gown #slate #x tiers cage; bonnet #slate #x; shawl #ink lace; gloves #bone lace
Clock Mouse | c animal robot | #58b0b0 | beast mouse #slate #ash; waistcoat #straw #ink; trousers #rust; belt #ink keys; emblem clock; spectacles #straw monocle
Gravel Troll | c monster | #b8d860 | beast gargoyle #fawn #straw; shroud #moss rope mush; shawl #moss worn
Black Lace Twin | s girl | umber #e05878 sunken lips | hair #ink ringlets; gown #ink #ash lace knee; stockings #ink lace; boots #ink buckle; bow #x; emblem moon
Midnight Goat Cellist | c animal music | #6088e0 | beast goat #coal #ash; shirt #bone jabot; coat #navy #x open damask; trousers #ash; boots
Coffin Carpenter | c girl job | dusk #d8a860 tired smirk | hair #rust tail; shirt #slate bars #ash; apron #fawn; trousers #coal; boots #rust; belt #rust keys; gloves #fawn
`;

export default cast(CAST, draw);
