// Style 8, forged. Paints miniatures. Every piece goes on as a flat basecoat that remembers what
// it's made of; then one pass over the whole figure washes the recesses, dry-brushes every raised
// edge, scratches the metal and works dirt up from the boots. Faces are carved: brow, nose,
// cheekbones, and small eyes set back under them.

import { blend, cast, fromLch, hash, mod, parse, toLch } from "../uv.mjs";

const DIRT = parse("#4a3c30");
const coats = new Map();
/** A basecoat: a colour that carries its material, for the finishing pass. */
function coat(hex, kind) {
  const key = hex + kind;
  if (!coats.has(key)) {
    const [L, C, H] = toLch(parse(hex));
    const metal = kind === "iron" || kind === "mail";
    const px = parse(hex);
    px.mat = {
      kind,
      wash: fromLch(L * 0.72, C * 0.85 + 0.004, metal ? 60 : H - 4),
      low: fromLch(L * 0.86, C * 0.97, H - 3),
      brush: fromLch(Math.min(0.93, L + 0.06), C * 0.92, H + 4),
      edge: fromLch(Math.min(0.95, L + (metal ? 0.17 : 0.105)), C * 0.78, H + 6),
      id: key,
    };
    coats.set(key, px);
  }
  return coats.get(key);
}
const KIND = {
  iron: "iron",
  brass: "iron",
  plate: "iron",
  mail: "mail",
  hide: "leather",
  leather: "leather",
  fur: "fur",
  wool: "wool",
  cloth: "cloth",
  wood: "wood",
  stone: "stone",
  skin: "skin",
  scale: "scale",
  hair: "fur",
};
const tone = (px, k) => {
  const c = px.mat[k];
  return Object.assign([...c], { mat: undefined });
};

/** The finishing pass. */
function finish(s) {
  s.retouch((c, q, near) => {
    const m = c.mat;
    if (!m) return null;
    const same = (n) => n?.mat?.id === m.id;
    const [up, dn, lf, rt] = [near(0, -1), near(0, 1), near(-1, 0), near(1, 0)];
    const r = hash(s.seed, q.x, q.y, q.part.charCodeAt(3) ?? 0, q.layer === "base" ? 1 : 2);
    let k = "base";
    // Volume: the flanks and the underside turn away.
    if (q.face === "left" || (q.face === "back" && q.fx === 0)) k = "low";
    if (m.kind === "fur")
      k =
        mod(q.x * 5 + (q.y >> 1) * 3, 7) < 2
          ? "brush"
          : mod(q.x * 3 + q.y, 5) === 0
            ? "low"
            : r > 0.94
              ? "wash"
              : k;
    if (m.kind === "mail") k = mod(q.x + q.y, 2) ? (mod(q.y, 4) === 1 ? "edge" : "brush") : "wash";
    if (m.kind === "wood") k = mod(q.x, 3) === 0 ? "low" : r > 0.88 ? "wash" : k;
    if (m.kind === "scale")
      k = mod(q.y, 2) && mod(q.x + (q.y >> 1), 2) ? "wash" : mod(q.x + (q.y >> 1), 2) ? k : "brush";
    if (m.kind === "wool")
      k = mod(q.x + mod(q.y >> 1, 2), 3) === 0 ? "low" : r > 0.86 ? "brush" : k;
    if (m.kind === "cloth")
      k =
        mod(q.x + 40, 4) === 3 && q.y > 2
          ? "low"
          : mod(q.x + 40, 4) === 1 && q.y > 3 && r > 0.35
            ? "brush"
            : k;
    if (m.kind === "leather") k = r > 0.9 ? "brush" : r < 0.1 ? "wash" : k;
    if (m.kind === "stone")
      k =
        Math.sin(q.x * 1.7 + s.seed) + Math.cos(q.y * 1.3 + q.x * 0.6) > 1.1
          ? "wash"
          : r > 0.8
            ? "brush"
            : r < 0.15
              ? "low"
              : k;
    if (m.kind === "iron")
      k =
        r > 0.93
          ? "edge"
          : r < 0.07
            ? "wash"
            : q.face === "front" && (q.fx === 1 || q.fx === 2) && q.part !== "head"
              ? "brush"
              : k;
    if (m.kind === "skin")
      k = q.part === "head" ? k : q.face === "front" && q.fx === 1 ? "brush" : k;
    // Raised edges catch the brush, undersides keep the wash.
    if (q.y > 0 || q.layer === "outer") {
      if (!same(up) && !same(dn) && m.kind !== "skin")
        k = r > 0.75 ? "edge" : r < 0.2 ? "low" : "brush";
      else if (!same(up) && m.kind !== "skin") k = "edge";
      else if (!same(dn) && q.y < q.h - 1 && m.kind !== "skin") k = "wash";
      else if (!same(lf) && lf) k = m.kind === "fur" ? k : "brush";
      else if (!same(rt) && rt) k = m.kind === "skin" ? "low" : "wash";
    }
    let out = k === "base" ? [...c] : m[k];
    if (q.part.startsWith("leg") && q.y > 6)
      out = blend(out, DIRT, Math.min(0.6, (q.y - 6) * 0.1 * (0.5 + r)));
    if (m.kind === "iron" && r > 0.8 && r < 0.86) out = blend(out, parse("#8a5a3a"), 0.4);
    return out;
  });
}

const on = (s, part, layer, y0, y1, hex, kind, o) =>
  s.wrap(part, layer, y0, y1, hex ? coat(hex, KIND[kind]) : null, o);
const cap = { top: true };
const both = { top: true, bottom: true };
const bright = (hex) => tone(coat(hex, "iron"), "edge");
const dull = (hex) => tone(coat(hex, "iron"), "wash");
const stampB = (s, x, y, rows, pal, face = "front") =>
  s.stamp("body", "outer", face, x, y, rows, pal);
const stampH = (s, x, y, rows, pal, face = "front", layer = "outer") =>
  s.stamp("head", layer, face, x, y, rows, pal);
const c = (p, i, kind, or) => coat(p.c(i, or), KIND[kind]);

// Badges beaten or painted on.
const BADGE = {
  hammer: "aaa/aaa/.b./.b./.b.",
  anvil: "aaaaa/.aaaa/..aa./.aaaa",
  tree: "..a../.aaa./aaaaa/..b../..b..",
  sun: "a.a.a/.aaa./aabaa/.aaa./a.a.a",
  anchor: ".aa./.aa./a..a/aaaa/.aa.",
  mount: "...a../..aba./.aa.aa/aaaaaa".replace(".aa.aa", ".aaaaa"),
  paw: "a.a.a/...../.aaa./.aaa.",
  wheel: ".aaa./a.a.a/aaaaa/a.a.a/.aaa.",
  ram: "aa.aa/a.a.a/.aaa./..a..",
  fish: "a.aaa./aaabaa/a.aaa.",
  bird: "a...a/aa.aa/.aaa./..a..",
  flame: "..a./.aa./aaba/abba/.bb.",
  star: "..a../.aaa./aaaaa/.a.a.",
  moon: ".aa/aa./aa./.aa",
  leaf: "...a/.aaa/aaba/.b..",
  crown: "a.a.a/aaaaa/aaaaa",
  bar: "aaaaaa/bbbbbb",
  cross: ".aa./aaaa/aaaa/.aa.",
  bee: "a.a.a/.bab./.bab./..b..",
  key: ".aa/.aa/.a./.aa",
  boat: "..a../.aab./.aab./bbbbb/.bbb.",
};
function badge(s, p, k, face = "front", y = 3) {
  const n = p.one(Object.keys(BADGE));
  if (!n) return;
  const r = BADGE[n];
  const w = Math.max(...r.split("/").map((v) => v.length));
  const f = p.has("behind") ? "back" : face;
  s.stamp("body", "top", f, Math.floor((8 - w) / 2), y, r, {
    a: parse(p.c(k, "#d8c8a0")),
    b: tone(coat(p.c(k, "#d8c8a0"), "cloth"), "wash"),
  });
}

const SKIN = {
  pale: "#d8b49c",
  ruddy: "#c88e70",
  tawny: "#b07a54",
  brown: "#855440",
  dark: "#5c3a30",
  ashen: "#a8a090",
  moss: "#7c8c58",
  slate: "#6c7c88",
  clay: "#a87250",
};
function visage(s, who, skin) {
  const m = coat(skin, "skin").mat;
  const pal = {
    b: m.wash,
    l: m.low,
    h: m.edge,
    m: m.brush,
    K: parse("#1e1814"),
    w: parse("#d8d0c0"),
    e: parse(who.c(0, "#5a7a90")),
    r: blend(parse(skin), parse("#7a2a28"), 0.55),
    s: parse(skin),
    t: parse("#e0d8c0"),
    p: parse(who.c(1, "#7a3030")),
  };
  s.stamp(
    "head",
    "base",
    "front",
    0,
    0,
    "ssssssss/smhhhhms/lmmhhmml/bbbmmbbb/bwebbewb/lhhmmhhl/lmsbbsml/llslllll".replace(
      "bwebbewb",
      "bKesseKb",
    ),
    pal,
  );
  const e = who.one(
    ["keen", "tired", "fierce", "blind", "squint", "young", "glare", "calm"],
    "keen",
  );
  s.stamp(
    "head",
    "base",
    "front",
    0,
    3,
    {
      keen: "bbbmmbbb/bwehhewb",
      tired: "lllmmlll/bbbhhbbb/lKehheKl",
      fierce: "KbbmmbbK/bKehheKb",
      blind: "bbbmmbbb/bwwhhKKb/lhhmhKhl",
      squint: "llbmmbll/bbKhhKbb",
      young: "lbbmmbbl/lwehhewl/lwehhewl",
      glare: "KKbbbbKK/bbehhebb",
      calm: "lbblbbbl/bbbhhbbb".replace("lbblbbbl", "llllllll"),
    }[e],
    pal,
  );
  s.stamp("head", "base", "front", 3, 4, "hh/hm/bb", pal);
  s.stamp(
    "head",
    "base",
    "front",
    2,
    6,
    {
      stern: ".rr./llll",
      grin: "rwwr/llll",
      scowl: "rrrr/r..r",
      soft: ".rr./.ll.",
      tusks: "wrrw/w..w",
      tight: "rrr./.lll",
      smirk: ".rrr/ll..",
    }[who.one(["stern", "grin", "scowl", "soft", "tusks", "tight", "smirk"], "stern")],
    pal,
  );
  if (who.has("scar"))
    s.stamp("head", "base", "front", 5, 2, ".h/.h/h./h./r.".replaceAll("h", "r"), pal);
  if (who.has("paint")) s.stamp("head", "base", "front", 0, 5, "pp....pp/p......p", pal);
  if (who.has("stripe")) s.stamp("head", "base", "front", 0, 4, "pp.pp.pp", pal);
  if (who.has("soot")) s.stamp("head", "base", "front", 1, 5, "b...b./.b..b.", pal);
  if (who.has("freckles")) s.stamp("head", "base", "front", 1, 5, "l.ll.l", pal);
}

const HAIR = {
  crop: ["33222233", 3, 5],
  long: ["53222235", 8, 8, 6],
  braids: ["43222234", 7, 7, 0, 1],
  topknot: ["22111122", 2, 3, 0, 0, 1],
  shag: ["64333346", 7, 8, 2],
  tail: ["32111123", 4, 6, 0, 2],
  bald: ["........", 0, 0],
  fringe: ["44444444", 6, 7],
  mohawk: ["...22...", 0, 0, 0, 0, 2],
  curls: ["54444445", 7, 8, 1],
  swept: ["12234443", 5, 7],
  balding: ["1......1", 5, 7],
};
const W = {
  hair(s, p) {
    const n = p.one(Object.keys(HAIR));
    if (!n) throw new Error(`${s.id}: no hair`);
    const [f, side, back, fall, braid, top] = HAIR[n];
    const h = c(p, 0, "hair");
    if (n === "bald") return;
    const bare = n === "mohawk" || n === "balding";
    const fn = (q) =>
      q.face === "top"
        ? bare
          ? n === "mohawk" && (q.fx === 3 || q.fx === 4)
            ? h
            : null
          : h
        : q.y <
            (q.face === "front"
              ? Number(f[q.fx]) || 0
              : q.face === "back"
                ? n === "mohawk"
                  ? q.fx === 3 || q.fx === 4
                    ? 6
                    : 0
                  : back
                : side)
          ? n === "balding" && q.y < 2 && q.face !== "back"
            ? null
            : h
          : null;
    s.wrap("head", "base", 0, 7, fn, cap);
    s.wrap("head", "outer", 0, 7, fn, cap);
    if (fall) {
      s.wrap("body", "outer", 0, fall - 1, h, { faces: ["back"] });
      if (fall > 3) stampB(s, 0, 0, "h......h/h......h/h......h/h......h", { h });
    }
    if (braid === 1) {
      const t = parse(p.c(1, "#c8a048"));
      for (const x of [0, 6]) stampB(s, x, 0, "hd/dh/hd/dh/tt/hd", { h, d: tone(h, "wash"), t });
    }
    if (braid === 2)
      stampB(
        s,
        3,
        0,
        "hd/dh/hd/dh/hd/tt/hd",
        { h, d: tone(h, "wash"), t: parse(p.c(1, "#c8a048")) },
        "back",
      );
    if (top === 1) {
      stampH(s, 2, 1, ".hh./hhhh/hhhh/.hh.", { h }, "top");
    }
  },
  beard(s, p) {
    const h = c(p, 0, "hair");
    const n = p.has("huge") ? 6 : p.has("long") ? 4 : p.has("short") ? 0 : 2;
    s.wrap("head", "outer", 5, 7, (q) =>
      q.face === "front"
        ? q.y === 5
          ? q.fx < 1 || q.fx > 6
            ? h
            : null
          : q.y === 6 && (q.fx === 3 || q.fx === 4) && !p.has("full")
            ? null
            : h
        : (
              q.face === "right"
                ? q.fx > 5 - (q.y - 5)
                : q.face === "left"
                  ? q.fx < 2 + (q.y - 5)
                  : false
            )
          ? h
          : null,
    );
    for (let y = 0; y < n; y++) {
      const w = Math.max(1, 3 - Math.floor((y * 3) / n));
      s.stamp("body", "outer", "front", 4 - w, y, "h".repeat(w * 2), { h });
    }
    if (p.has("plaited") && n)
      stampB(s, 3, n, "tt/hd", { h, d: tone(h, "wash"), t: parse(p.c(1, "#c8a048")) });
    if (p.has("moustache")) stampH(s, 1, 5, ".hhhh./hh..hh", { h });
  },
  tunic(s, p) {
    const k = p.has("wool") ? "wool" : p.has("hide") ? "leather" : "cloth";
    const [a, t] = [p.c(0), p.c(1, p.c(0))];
    on(s, "body", "base", 0, 11, a, k, both);
    on(s, "arms", "base", 0, p.has("sleeveless") ? 1 : p.has("short") ? 4 : 9, a, k, cap);
    on(s, "legs", "outer", 0, p.has("long") ? 5 : 2, a, k, cap);
    on(s, "legs", "outer", p.has("long") ? 5 : 2, p.has("long") ? 5 : 2, t, "cloth");
    if (!p.has("sleeveless"))
      on(s, "arms", "outer", p.has("short") ? 4 : 9, p.has("short") ? 4 : 9, t, "cloth");
    s.stamp("body", "base", "front", 2, 0, "tKKt/.tt./.tt.", { t: parse(t), K: s.under });
    badge(s, p, 2);
  },
  shirt(s, p) {
    const a = p.c(0);
    on(s, "body", "base", 0, 11, a, "cloth", both);
    on(s, "arms", "base", 0, p.has("rolled") ? 5 : 10, a, "cloth", cap);
    on(s, "arms", "outer", p.has("rolled") ? 4 : 9, p.has("rolled") ? 5 : 10, a, "cloth");
    s.stamp("body", "base", "front", 3, 0, "KK/KK/.K", { K: s.under });
  },
  mail(s, p) {
    const a = p.c(0, "#7c828c");
    on(s, "body", "base", 0, 11, a, "mail", both);
    on(s, "arms", "base", 0, p.has("short") ? 5 : 9, a, "mail", cap);
    on(s, "legs", "outer", 0, 3, a, "mail", cap);
    on(
      s,
      "arms",
      "outer",
      p.has("short") ? 5 : 9,
      p.has("short") ? 5 : 9,
      p.c(1, "#b08840"),
      "brass",
    );
    on(s, "legs", "outer", 3, 3, p.c(1, "#b08840"), "brass");
    if (p.has("coif")) {
      s.wrap(
        "head",
        "outer",
        0,
        7,
        (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : coat(a, "mail")),
        cap,
      );
      on(s, "body", "outer", 0, 1, a, "mail", cap);
    }
  },
  plate(s, p) {
    const [a, t] = [p.c(0, "#8a909a"), p.c(1, "#b08840")];
    on(s, "body", "outer", 0, 8, a, "iron");
    const k = { t: coat(t, "iron"), r: bright(a), d: dull(a), a: coat(a, "iron") };
    stampB(
      s,
      0,
      0,
      "tttddttt/r.addd.r/..addd../..addd../r.addd.r/tt.dd.tt"
        .replaceAll("addd", ".dd.")
        .replaceAll(".dd.", "..d."),
      k,
    );
    stampB(s, 0, 0, "tttttttt/r..dd..r/...dd.../...dd.../r..dd..r/tttttttt", k, "back");
    on(s, "body", "outer", 8, 8, t, "brass");
    if (p.has("fauld")) {
      on(s, "legs", "outer", 0, 3, a, "iron");
      on(s, "legs", "outer", 2, 2, t, "brass");
      on(s, "body", "outer", 9, 11, a, "iron");
    }
    badge(s, p, 2, "front", 2);
  },
  scales(s, p) {
    const a = p.c(0);
    on(s, "body", "outer", 0, 9, a, "scale");
    on(s, "arms", "outer", 0, 3, a, "scale", cap);
    on(s, "body", "outer", 10, 10, p.c(1, "#6a4830"), "hide");
    if (p.has("skirt")) on(s, "legs", "outer", 0, 4, a, "scale");
    badge(s, p, 2);
  },
  brig(s, p) {
    const [a, t] = [p.c(0), p.c(1, "#b8a070")];
    on(s, "body", "outer", 0, 10, a, "hide");
    s.wrap("body", "outer", 1, 9, (q) =>
      mod(q.x, 2) === 0 && mod(q.y, 3) === 1 ? bright(t) : null,
    );
    on(s, "arms", "outer", 0, 2, a, "hide", cap);
    stampB(s, 3, 0, Array(10).fill("dd").join("/").replaceAll("dd", "d."), { d: dull(a) });
    badge(s, p, 2);
  },
  apron(s, p) {
    const a = p.c(0, "#6a4630");
    const m = coat(a, "leather");
    stampB(s, 1, 0, `s....s/s....s/${Array(10).fill("mmmmmm").join("/")}`, {
      m,
      s: tone(m, "low"),
    });
    s.stamp(
      "body",
      "outer",
      "back",
      0,
      0,
      "s......s/.s....s./..s..s../...ss.../..s..s../.s....s./ssssssss",
      { s: tone(m, "low") },
    );
    s.wrap("legs", "outer", 0, 6, m, { faces: ["front"] });
    if (p.has("tools"))
      stampB(s, 1, 6, "mddddm/mwmwbm/mwmwbm/mmmmmm", {
        m,
        d: tone(m, "wash"),
        w: bright("#9098a0"),
        b: parse("#b8905a"),
      });
    else stampB(s, 2, 6, "dddd/m..m", { m: tone(m, "edge"), d: tone(m, "wash") });
    badge(s, p, 1, "front", 3);
  },
  coat(s, p) {
    const k = p.has("hide") ? "leather" : "wool";
    const [a, t] = [p.c(0), p.c(1, "#b8a888")];
    const open = (q) => q.face === "front" && (q.fx === 3 || q.fx === 4);
    const n = p.has("long") ? 8 : 4;
    s.wrap("body", "outer", 0, 11, (q) => (open(q) ? null : coat(a, k)), cap);
    on(s, "arms", "base", 0, 10, a, k, cap);
    on(s, "arms", "outer", 0, 9, a, k, cap);
    s.wrap("legs", "outer", 0, n, (q) => (q.face === "front" && q.fx === 3 ? null : coat(a, k)));
    on(s, "arms", "outer", 9, 9, t, "cloth");
    stampB(s, 2, 0, "t..t/t..t/t..t/t..t/t..t/t..t", {
      t: coat(t, p.has("fur") ? "fur" : "cloth"),
    });
    if (p.has("fur")) {
      on(s, "body", "outer", 0, 1, t, "fur", cap);
      on(s, "arms", "outer", 8, 10, t, "fur");
      on(s, "legs", "outer", n - 1, n, t, "fur");
    }
    for (const y of [3, 6, 9]) stampB(s, 1, y, "b", { b: bright(p.c(2, "#b08840")) });
    badge(s, p, 2, "back", 3);
  },
  robe(s, p) {
    const [a, t] = [p.c(0), p.c(1, p.c(0))];
    on(s, "body", "base", 0, 11, a, "cloth", both);
    on(s, "arms", "base", 0, 10, a, "cloth", cap);
    on(s, "arms", "outer", 4, 10, a, "cloth");
    on(s, "arms", "outer", 10, 10, t, "cloth");
    on(s, "legs", "outer", 0, 9, a, "cloth", cap);
    on(s, "legs", "outer", 9, 9, t, "cloth");
    stampB(s, 3, 0, Array(12).fill("tt").join("/"), { t: coat(t, "cloth") });
    badge(s, p, 2, "front", 3);
  },
  tabard(s, p) {
    const [a, t] = [p.c(0), p.c(1)];
    const f = (q) =>
      p.has("split") && (q.face === "front" ? q.fx > 3 : q.fx < 4)
        ? coat(t, "cloth")
        : coat(a, "cloth");
    s.wrap("body", "outer", 0, 11, f, { faces: ["front", "back"] });
    s.wrap(
      "legs",
      "outer",
      0,
      5,
      (q) => (p.has("split") && q.part === "legL" ? coat(t, "cloth") : coat(a, "cloth")),
      { faces: ["front", "back"] },
    );
    s.wrap("legR", "outer", 0, 5, coat(a, "cloth"), { faces: ["front"] });
    if (p.has("split"))
      s.wrap("legL", "outer", 0, 5, coat(t, "cloth"), { faces: ["front", "back"] });
    badge(s, p, 2, "front", 3);
  },
  vest(s, p) {
    const k = p.has("fur") ? "fur" : p.has("wool") ? "wool" : "leather";
    const a = p.c(0);
    s.wrap(
      "body",
      "outer",
      0,
      10,
      (q) => (q.face === "front" && q.fx > 2 && q.fx < 5 ? null : coat(a, k)),
      cap,
    );
    on(s, "arms", "outer", 0, 0, a, k, cap);
    if (p.colors[1])
      stampB(s, 2, 3, "t..t/tttt/..../tttt".replace("t..t/", ""), { t: parse(p.c(1)) });
    badge(s, p, 1, "back", 3);
  },
  mantle(s, p) {
    const a = p.c(0);
    on(s, "body", "outer", 0, 2, a, "fur", cap);
    s.wrap("arms", "outer", 0, 3, (q) => (q.y === 3 && mod(q.x, 2) ? null : coat(a, "fur")), cap);
    s.wrap("body", "outer", 3, 3, (q) => (mod(q.x, 2) ? coat(a, "fur") : null));
    if (p.has("chain")) stampB(s, 1, 2, "b....b/.bbbb.", { b: bright(p.c(1, "#b08840")) });
  },
  cloak(s, p) {
    const a = p.c(0);
    const k = p.has("fur") ? "fur" : p.has("hide") ? "leather" : "cloth";
    s.wrap("body", "outer", 0, 11, coat(a, k), { faces: ["back"], top: true });
    s.wrap("body", "outer", 0, 11, (q) =>
      (q.face === "right" && q.fx < 2) || (q.face === "left" && q.fx > 1) ? coat(a, k) : null,
    );
    s.wrap("legs", "outer", 0, 8, (q) => (q.y === 8 && mod(q.x, 3) === 0 ? null : coat(a, k)), {
      faces: ["back"],
    });
    on(s, "arms", "outer", 0, 1, a, k, cap);
    stampB(s, 0, 0, "aa....aa/.baaaab.".replace("baaaab", "b....b"), {
      a: coat(a, k),
      b: bright(p.c(1, "#b08840")),
    });
    badge(s, p, 2, "back", 3);
  },
  pauldrons(s, p) {
    const [a, t] = [p.c(0, "#8a909a"), p.c(1, "#b08840")];
    on(s, "arms", "outer", 0, 3, a, p.has("hide") ? "hide" : "iron", cap);
    on(s, "arms", "outer", 3, 3, t, "brass");
    s.stamp("arms", "outer", "front", 1, 1, "r", { r: bright(t) });
    s.stamp("arms", "outer", "right", 1, 1, "rr", { r: bright(a) });
    if (p.has("one")) s.wrap("armL", "outer", 0, 3, () => null);
  },
  gauntlets(s, p) {
    const a = p.c(0, "#8a909a");
    on(s, "arms", "outer", 7, 11, a, p.has("hide") ? "hide" : p.has("fur") ? "fur" : "iron", both);
    on(s, "arms", "outer", 7, 7, p.c(1, a), "brass");
  },
  bracers(s, p) {
    on(s, "arms", "outer", 6, 9, p.c(0, "#6a4630"), "hide");
    s.stamp("arms", "outer", "front", 1, 7, "bb/..".slice(0, 2), { b: bright(p.c(1, "#9098a0")) });
    s.stamp("arms", "outer", "right", 0, 7, "bbbb", { b: bright(p.c(1, "#9098a0")) });
  },
  wraps(s, p) {
    s.wrap(p.has("legs") ? "legs" : "arms", "base", 5, 9, (q) =>
      mod(q.y + (q.x >> 1), 2)
        ? coat(p.c(0, "#b8a888"), "cloth")
        : tone(coat(p.c(0, "#b8a888"), "cloth"), "low"),
    );
  },
  trousers(s, p) {
    on(
      s,
      "legs",
      "base",
      0,
      11,
      p.c(0),
      p.has("hide") ? "hide" : p.has("mail") ? "mail" : "wool",
      both,
    );
    on(s, "body", "base", 10, 11, p.c(0), "wool", { bottom: true });
    if (p.has("patched"))
      s.stamp("legR", "base", "front", 0, 3, "ppp/ppp/ppp", { p: coat(p.c(1), "cloth") });
    if (p.has("knee")) {
      on(s, "legs", "outer", 4, 5, p.c(1, "#8a909a"), "iron");
    }
  },
  kilt(s, p) {
    const [a, t] = [p.c(0), p.c(1)];
    s.wrap(
      "legs",
      "outer",
      0,
      4,
      (q) => (mod(q.x + 40, 4) === 1 || q.y === 2 ? parse(t) : coat(a, "wool")),
      cap,
    );
    on(s, "body", "outer", 10, 11, a, "wool");
  },
  greaves(s, p) {
    on(s, "legs", "outer", 4, 11, p.c(0, "#8a909a"), "iron", both);
    on(s, "legs", "outer", 4, 4, p.c(1, "#b08840"), "brass");
    on(s, "legs", "outer", 9, 9, p.c(1, "#b08840"), "brass");
  },
  boots(s, p) {
    const y = p.has("tall") ? 5 : 8;
    on(s, "legs", "base", y, 11, p.c(0, "#4a3428"), "hide", both);
    on(s, "legs", "outer", y, 11, p.c(0, "#4a3428"), "hide", { bottom: true });
    if (p.has("fur")) on(s, "legs", "outer", y - 1, y, p.c(1, "#b0a08a"), "fur");
    else if (p.colors[1])
      s.stamp("legs", "outer", "front", 0, 9, "sbbs", { s: dull(p.c(0)), b: bright(p.c(1)) });
    if (p.has("toe"))
      s.wrap("legs", "outer", 10, 11, coat("#8a909a", "iron"), { faces: ["front"] });
  },
  belt(s, p) {
    const a = p.c(0, "#4a3428");
    on(s, "body", "outer", p.has("wide") ? 7 : 8, 9, a, "hide");
    stampB(s, 3, p.has("wide") ? 7 : 8, "bb/bb", { b: coat(p.c(1, "#b08840"), "iron") });
    if (p.has("pouch"))
      stampB(s, 0, 9, "pp/pP/pp", { p: coat(a, "leather"), P: bright(p.c(1, "#b08840")) });
    if (p.has("bottles"))
      stampB(s, 5, 9, "w.w/g.o/g.o", {
        w: parse("#c8b898"),
        g: parse("#5a8a68"),
        o: parse("#b86838"),
      });
    if (p.has("rope")) stampB(s, 5, 9, "r./rr/.r", { r: parse("#b8a070") });
    if (p.has("keys")) stampB(s, 6, 9, "bb/b./b.", { b: bright(p.c(1, "#b08840")) });
  },
  strap(s, p) {
    const k = { s: coat(p.c(0, "#5a3c2a"), "leather"), b: bright(p.c(1, "#b08840")) };
    stampB(
      s,
      0,
      0,
      "s......./ss....../.ss...../..sb..../...ss.../....ss../.....ss./......ss/.......s",
      k,
    );
    stampB(
      s,
      0,
      0,
      "s......./ss....../.ss...../..ss..../...ss.../....ss../.....ss./......ss/.......s"
        .split("/")
        .map((r) => [...r].reverse().join(""))
        .join("/"),
      k,
      "back",
    );
  },
  pack(s, p) {
    const a = coat(p.c(0, "#7a5a3c"), "leather");
    const r = coat(p.c(1, "#8a8058"), "wool");
    stampB(
      s,
      0,
      1,
      "rrrrrrrr/dRRRRRRd/.aaaaaa./.assssa./.aabbaa./.aaaaaa./.dddddd.",
      { a, r, R: tone(r, "wash"), d: tone(a, "wash"), s: tone(a, "wash"), b: bright("#b08840") },
      "back",
    );
    stampB(s, 1, 0, "s....s/s....s/s....s/s....s/s....s", { s: a });
  },
  keg(s, p) {
    const a = coat(p.c(0, "#8a6038"), "wood");
    stampB(
      s,
      1,
      0,
      "aaaaaa/iiiiii/aaaaaa/aaaaaa/aaddaa/aaaaaa/iiiiii/aaaaaa",
      { a, i: coat(p.c(1, "#7c828c"), "iron"), d: dull("#5a4030") },
      "back",
    );
    stampB(s, 1, 0, "s....s/s....s/s....s/s....s", { s: coat("#4a3428", "leather") });
  },
  lantern(s, p) {
    stampB(s, 5, 7, "iii/igi/iGi/iii", {
      i: coat("#5a5a60", "iron"),
      g: parse("#ffe8a0"),
      G: parse(p.c(0, "#f0a040")),
    });
  },
  scarf(s, p) {
    on(s, "body", "outer", 0, 1, p.c(0), "wool", cap);
    stampB(s, 5, 2, "ss/ss/s.", { s: coat(p.c(0), "wool") });
    if (p.has("up")) s.wrap("head", "outer", 6, 7, coat(p.c(0), "wool"));
  },
  beads(s, p) {
    stampB(s, 1, 0, "a.b..a/.a..b./..ab..", { a: parse(p.c(0)), b: parse(p.c(1, "#d8c8a0")) });
  },
  chain(s, p) {
    const k = {
      a: bright(p.c(0, "#b08840")),
      b: coat(p.c(0, "#b08840"), "iron"),
      g: parse(p.c(1, "#a03838")),
    };
    stampB(s, 0, 0, "b......b/.a....a./.b....b./..abba../...gg.../...gg...", k);
  },
  // Headgear.
  helm(s, p) {
    const [a, t] = [p.c(0, "#8a909a"), p.c(1, "#b08840")];
    const n = p.one(
      ["nasal", "visor", "kettle", "crested", "great", "cap", "spiked", "winged"],
      "cap",
    );
    const m = coat(a, "iron");
    const b = coat(t, "iron");
    s.wrap("head", "outer", 0, n === "great" ? 7 : 2, m, cap);
    if (n !== "great") on(s, "head", "outer", 2, 2, t, "brass");
    if (["nasal", "visor", "crested", "spiked", "winged"].includes(n))
      s.wrap("head", "outer", 3, 7, (q) =>
        q.face === "front"
          ? null
          : q.face === "back" || (q.face === "right" ? q.fx < 7 : q.fx > 0)
            ? m
            : null,
      );
    if (n === "nasal") stampH(s, 3, 3, "mm/mm/m.", { m });
    if (n === "visor")
      stampH(s, 0, 3, "mmmmmmmm/mKKmmKKm/mmmmmmmm/mKmKmKmm/mmmmmmmm", { m, K: parse("#14100e") });
    if (n === "great") {
      stampH(s, 0, 2, "...bb.../bbbbbbbb/KKKbbKKK/...bb.../.K.bb.K./K..bb..K", {
        b,
        K: parse("#14100e"),
      });
    }
    if (n === "kettle") s.wrap("head", "outer", 3, 3, (q) => (mod(q.x, 2) ? m : tone(m, "low")));
    if (n === "crested") {
      const h = coat(p.c(2, "#8a3030"), "fur");
      stampH(s, 3, 0, Array(8).fill("hh").join("/"), { h }, "top");
      stampH(s, 3, 0, Array(7).fill("hh").join("/"), { h }, "back");
      stampH(s, 3, 0, "hh/hh", { h });
    }
    if (n === "spiked") stampH(s, 2, 2, ".bb./bwwb/bwwb/.bb.", { b, w: bright(t) }, "top");
    if (n === "winged")
      for (const f of ["left", "right"])
        stampH(
          s,
          f === "left" ? 1 : 2,
          0,
          f === "left" ? "wwwww/.www./..w.." : "wwwww/.www./..w..",
          { w: coat("#c8c0b0", "fur") },
          f,
        );
  },
  crown(s, p) {
    const k = {
      a: coat(p.c(0, "#c09a48"), "iron"),
      g: parse(p.c(1, "#a03838")),
      h: bright(p.c(0, "#c09a48")),
    };
    for (const f of ["front", "left", "right", "back"])
      stampH(s, 0, 0, "h.h..h.h/aagaagaa/aaaaaaaa", k, f);
  },
  hood(s, p) {
    const k = p.has("fur") ? "fur" : p.has("hide") ? "leather" : "cloth";
    const m = coat(p.c(0), k);
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (q) => (q.face === "front" && q.y > 1 && q.fx > 0 && q.fx < 7 ? null : m),
      cap,
    );
    on(s, "body", "outer", 0, 1, p.c(0), k === "leather" ? "hide" : k, cap);
    if (p.has("ears")) {
      stampH(s, 0, 4, "mm....mm/dm....md", { m, d: tone(m, "wash") }, "top");
      stampH(s, 0, 0, "md....dm", { m, d: tone(m, "wash") });
    }
    if (p.has("lined")) stampH(s, 1, 1, "tttttt/t....t", { t: coat(p.c(1), "fur") });
  },
  hat(s, p) {
    const n = p.one(["wide", "wool", "fur", "tricorn", "flat", "tall"], "wool");
    const kind = {
      wide: "leather",
      wool: "wool",
      fur: "fur",
      tricorn: "leather",
      flat: "wool",
      tall: "cloth",
    }[n];
    const m = coat(p.c(0), kind);
    s.wrap("head", "outer", 0, n === "tall" ? 2 : 1, m, cap);
    const t = coat(p.c(1, p.c(0)), n === "fur" ? "fur" : "cloth");
    s.wrap("head", "outer", n === "tall" ? 2 : 1, n === "tall" ? 2 : 1, t);
    if (n === "wide" || n === "tricorn")
      s.wrap("head", "outer", 2, 2, (q) =>
        n === "tricorn" && q.face === "front" && (q.fx < 1 || q.fx > 6) ? null : m,
      );
    if (n === "flat") stampH(s, 0, 2, "mmmmmmmm", { m });
    if (n === "fur")
      s.wrap("head", "outer", 2, 6, (q) =>
        q.face === "front"
          ? null
          : q.face === "back" || (q.face === "right" ? q.fx > 1 && q.fx < 7 : q.fx > 0 && q.fx < 6)
            ? t
            : null,
      );
    if (p.has("feather"))
      stampH(s, 2, 0, "...ff/..ff./.ff..", { f: parse(p.c(2, "#d8d0c0")) }, "left");
  },
  goggles(s, p) {
    stampH(s, 0, 1, "lbbllbbl/lbgllbgl/.bb..bb.".replace("/.bb..bb.", ""), {
      l: coat("#4a3428", "leather"),
      b: coat(p.c(0, "#b08840"), "iron"),
      g: parse(p.c(1, "#8ac0c8")),
    });
    s.wrap("head", "outer", 1, 1, coat("#4a3428", "leather"), { faces: ["left", "right", "back"] });
  },
  kerchief(s, p) {
    on(s, "head", "outer", 0, 2, p.c(0), "cloth", cap);
    stampH(s, 5, 3, "kk/k./k.", { k: coat(p.c(0), "cloth") }, "back");
  },
  patch(s, _p) {
    stampH(s, 4, 3, ".kkk/.kkk", { k: parse("#241c18") });
    on(s, "head", "outer", 2, 2, "#2c221c", "hide");
  },
  pipe(s) {
    stampH(s, 5, 6, "ww./.wb", { w: parse("#7a5038"), b: parse("#e08038") });
  },
  spectacles(s, p) {
    stampH(s, 0, 4, "bggbbggb", {
      b: coat(p.c(0, "#b08840"), "iron"),
      g: blend(parse("#c8d8d8"), parse("#8aa0a8"), 0.4),
    });
  },
  badge(s, p) {
    badge(s, p, 0);
  },
};

// Beasts and built things. The head is carved in three depths: "h" raised, "." the coat, "d" cut in.
const B = {
  bear: {
    f: "......../..h..h../.hh..hh./dddhhddd/.Ke..eK./........",
    m: "hNNh/hhhh/dKKd",
    e: "round",
  },
  wolf: {
    f: "......../.h....h./dhhhhhhd/ddd..ddd/.KehheK./h......h",
    m: "hNNh/hhhh/tdKt",
    e: "point",
    ruff: 1,
    tail: 1,
  },
  boar: {
    f: "......../..hhhh../dhh..hhd/ddd..ddd/.Ke..eK./........",
    m: "hhhh/NhhN/hhhh",
    e: "point",
    tusk: 1,
    ridge: 1,
  },
  ram: {
    f: "......../...hh.../.hhhhhh./dd.hh.dd/.Ke..eK./...hh...",
    m: "hhhh/NhhN/.dd.",
    e: "side",
    horn: "curl",
  },
  badger: {
    f: "..wwww../wKKwwKKw/wKKwwKKw/wKKwwKKw/wKewweKw/w.KwwK.w",
    m: "wNNw/wwww/.dd.",
    e: "nub",
  },
  mouse: {
    f: "......../..h..h../.hh..hh./.ddhhdd./.Ke..Ke./h......h",
    m: ".NN./hhhh/.tt.",
    e: "big",
    tail: 2,
  },
  hippo: { f: "......../.hh..hh./.dd..dd./.Ke..eK./........", m: "x", e: "nub", fat: 1 },
  rhino: {
    f: "......../..h..h../dhhhhhhd/ddd..ddd/.Ke..eK./........",
    m: "hwwh/hwwh/dhhd",
    e: "side",
    fat: 1,
    plated: 1,
  },
  bull: {
    f: "......../..hhhh../.hhhhhh./dd.hh.dd/.Ke..eK./...hh...",
    m: "hhhh/NhhN/.bb.",
    e: "side",
    horn: "up",
    tail: 1,
  },
  crow: {
    f: "......../..h..h../dd.hh.dd/ddd..ddd/.Ke..eK./........",
    m: "bbbb/dbbd/.bb.",
    feather: 1,
  },
  owl: {
    f: "h......h/hh....hh/hwwddwwh/wwwwwwww/wKewweKw/hwwwwwwh",
    m: ".bb./.bb./....",
    feather: 1,
    e: "point",
  },
  toad: { f: "hh....hh/eK....Ke/hh....hh/......../......../dddddddd", m: "", wart: 1 },
  lizard: {
    f: "......../.h....h./dh....hd/dd....dd/eK....Ke/........",
    m: "hhhh/NhhN/tKKt",
    ridge: 1,
    scale: 1,
    tail: 3,
  },
  turtle: { f: "......../..h..h../.dd..dd./.Ke..eK./......../..N..N..", m: "", shell: 1 },
  walrus: {
    f: "......../..h..h../.dd..dd./.Ke..eK./........",
    m: "hNNh/hhhh/thht",
    tusk: 2,
    fat: 1,
  },
  hound: {
    f: "......../..h..h../dhh..hhd/ddd..ddd/.Ke..eK./........",
    m: "hNNh/hhhh/dppd",
    e: "flop",
    tail: 1,
  },
  otter: {
    f: "......../..h..h../......../.dd..dd./.Ke..Ke./.h....h.",
    m: "hNNh/wwww/.dd.",
    e: "nub",
    tail: 3,
  },
  goat: {
    f: "...hh.../..h..h../.h....h./dd....dd/.Ke..eK./...hh...",
    m: "hhhh/NhhN/.ww.",
    e: "side",
    horn: "back",
    goatee: 1,
  },
  yeti: {
    f: "hhhhhhhh/..h..h../.bbbbbb./bdbbbbdb/bKebbeKb/bbbbbbbb",
    m: "bNNb/bKKb/tddt",
    shag: 1,
  },
  elk: {
    f: "......../...hh.../..hhhh../dd.hh.dd/.Ke..eK./...hh...",
    m: "hhhh/hNNh/.dd.",
    e: "side",
    horn: "antler",
  },
  golem: { f: "hhhhhhhh/......../dddddddd/dKKddKKd/deKddKed/........", m: "", stone: 1 },
  boiler: { f: "rh....hr/......../dddddddd/deedded./deedded.", m: "", boiler: 1 },
  treant: {
    f: "h..h.h../..h...h./.dd..dd./dKK..KKd/.Ke..eK./...hh...",
    m: ".dd./dKKd/....",
    tree: 1,
  },
  troll: {
    f: "......../..hhhh../dhhhhhhd/dddddddd/.Ke..eK./..hhhh..",
    m: "h..h/hNNh/tddt",
    e: "side",
    wart: 1,
  },
  goblin: {
    f: "......../..h..h../dhh..hhd/dd.hh.dd/eK....Ke/..hhhh..",
    m: ".hh./.hh./dtdt",
    e: "far",
  },
  fox: {
    f: "......../.h....h./.hh..hh./dd....dd/.Ke..eK./ww....ww",
    m: "wNNw/wwww/.dd.",
    e: "point",
    tail: 1,
  },
  hedgehog: {
    f: "......../..h..h../.wwwwww./wddwwddw/wKewweKw/wwwwwwww",
    m: ".NN./wwww/.dd.",
    quill: 1,
  },
  dragonet: {
    f: "......../.h....h./hhd..dhh/dd....dd/eK....Ke/........",
    m: "hhhh/NhhN/tKKt",
    horn: "back",
    ridge: 1,
    scale: 1,
    tail: 3,
    wing: 1,
  },
};
function beast(s, p) {
  const n = p.one(Object.keys(B));
  const D = B[n];
  if (!D) throw new Error(`${s.id}: no beast`);
  const [a, w, e] = [p.c(0), p.c(1, "#c8b498"), p.c(2, "#d8a040")];
  const kind = D.stone
    ? "stone"
    : D.boiler
      ? "iron"
      : D.tree
        ? "wood"
        : D.scale
          ? "scale"
          : D.fat || D.wart
            ? "leather"
            : "fur";
  const m = coat(a, kind);
  const v = coat(w, D.scale ? "cloth" : kind === "fur" ? "fur" : kind);
  s.under = m;
  for (const q of ["body", "arms", "legs"]) s.wrap(q, "base", 0, 11, m, both);
  const flat = coat(a, D.stone ? "stone" : "skin");
  s.wrap("head", "base", 0, 7, (q) => (q.face === "front" ? flat : m), both);
  s.stamp(
    "body",
    "base",
    "front",
    1,
    1,
    ".vvvv./vvvvvv/vvvvvv/vvvvvv/vvvvvv/vvvvvv/.vvvv./.vvvv.",
    { v },
  );
  const k = {
    h: tone(m, "edge"),
    d: tone(m, "wash"),
    K: parse("#16100e"),
    e: parse(e),
    w: parse(w),
    N: parse("#2c2220"),
    t: parse("#e8e0c8"),
    b: parse(w),
    p: parse("#a85858"),
    r: bright("#b08840"),
    x: m,
    a: m,
    l: tone(m, "low"),
    v,
  };
  s.stamp("head", "base", "front", 0, 0, D.f, k);
  if (D.m === "x") {
    stampH(s, 0, 4, "aaaaaaaa/aNNaaNNa/llllllll/dtddddtd".replace("aaaaaaaa", "hhhhhhhh"), k);
    for (const f of ["left", "right"])
      stampH(s, f === "left" ? 0 : 4, 4, "hhhh/aaaa/llll/dddd", k, f);
  } else if (D.m) stampH(s, 2, 5, D.m, k);
  const ear = (_f, l, r, y) => {
    stampH(s, 8 - r.split("/")[0].length, y, r, k, "right");
    stampH(s, 0, y, l, k, "left");
  };
  if (D.e === "round") {
    stampH(s, 0, 3, "ah....ha/ad....da", k, "top");
    ear(0, "aa/dd", "aa/dd", 0);
  }
  if (D.e === "point") {
    stampH(s, 0, 4, "aa....aa/hd....dh", k, "top");
    stampH(s, 0, 0, "ad....da/a......a", k);
    ear(0, "ab/a.".replace("b", "a"), "aa/.a", 0);
  }
  if (D.e === "side") ear(0, "aaah/.dd.", "haaa/.dd.", 2);
  if (D.e === "nub") {
    stampH(s, 0, 3, "a......a/d......d", k, "top");
    ear(0, "a./d.", ".a/.d", 0);
  }
  if (D.e === "big") {
    stampH(s, 0, 2, "aaa..aaa/hhh..hhh", k, "top");
    stampH(s, 0, 0, "hph..hph/apa..apa", k);
    ear(0, "aaaa/aaaa/.dd.", "aaaa/aaaa/.dd.", 0);
  }
  if (D.e === "flop") ear(0, "aaaa/aaaa/dadd/.dd.", "aaaa/aaaa/ddad/.dd.", 1);
  if (D.e === "far") ear(0, "aaaaah/.dddd.", "haaaaa/.dddd.", 3);
  const hk = {
    a: coat("#b8a888", "wood"),
    b: tone(coat("#b8a888", "wood"), "wash"),
    h: tone(coat("#b8a888", "wood"), "edge"),
  };
  if (D.horn === "curl") {
    stampH(s, 2, 1, ".hha./h.bba/ab.ha/.aab.", hk, "right");
    stampH(s, 1, 1, ".ahh./abb.h/ah.ba/.baa.", hk, "left");
  }
  if (D.horn === "up") {
    stampH(s, 0, 2, "h......h/ab....ba/aa....aa", hk, "top");
    for (const f of ["left", "right"]) stampH(s, 2, 0, "hhaa/.aab", hk, f);
    stampH(s, 0, 0, "a......a", hk);
  }
  if (D.horn === "back") {
    stampH(s, 1, 1, "h....h/a....a/a....a/b....b", hk, "top");
    stampH(s, 1, 0, "h....h/a....a", hk, "back");
  }
  if (D.horn === "antler") {
    stampH(s, 0, 1, "h.h..h.h/.ah..ha./a.a..a.a/..b..b..", hk, "top");
    for (const f of ["left", "right"]) stampH(s, 1, 0, "h.h.hh/.aaaa.", hk, f);
  }
  if (D.ruff) {
    s.wrap("body", "outer", 0, 2, (q) => (q.y === 2 && mod(q.x, 2) ? null : v), cap);
    s.wrap("head", "outer", 6, 7, (q) =>
      q.face === "front"
        ? null
        : q.face === "back" || (q.face === "right" ? q.fx > 3 : q.fx < 4)
          ? m
          : null,
    );
  }
  if (D.tusk) {
    stampH(s, 1, 6, D.tusk === 1 ? "t....t/t....t" : "......", k);
    if (D.tusk === 2) {
      stampH(s, 2, 7, "t..t", k);
      stampB(s, 2, 0, "t..t/t..t/t..t", k);
    }
  }
  if (D.ridge) {
    const r = coat(w, "fur");
    stampH(s, 3, 0, Array(8).fill("rr").join("/"), { r }, "top");
    stampH(s, 3, 0, Array(8).fill("rr").join("/"), { r }, "back");
    stampB(s, 3, 0, Array(8).fill("rr").join("/"), { r }, "back");
  }
  if (D.fat) {
    s.wrap("body", "outer", 3, 11, m);
    stampB(s, 1, 4, ".vvvv./vvvvvv/vvvvvv/vvvdvv/vvvvvv/vvvvvv/.vvvv.", { v, d: tone(v, "wash") });
    s.wrap("legs", "outer", 0, 4, m);
    s.wrap("arms", "outer", 0, 5, m, cap);
  }
  if (D.plated) {
    for (const [q, y] of [
      ["arms", 3],
      ["arms", 7],
      ["legs", 5],
    ])
      s.wrap(q, "outer", y, y, tone(m, "wash"));
    s.wrap("body", "outer", 0, 3, m, cap);
  }
  if (D.feather) {
    const f = (q) =>
      mod(q.y, 3) === 2
        ? tone(m, "wash")
        : mod(q.x + ((q.y / 3) | 0), 3) === 0
          ? tone(m, "brush")
          : m;
    s.wrap("arms", "outer", 0, 11, (q) => (q.y > 11 - mod(q.x, 3) ? null : f(q)), cap);
    s.wrap("body", "base", 0, 11, f, { faces: ["back", "left", "right"] });
    s.wrap("legs", "base", 7, 11, coat("#8a6a40", "leather"), { bottom: true });
    stampB(s, 2, 9, "aaaa/dada/a.a.", k, "back");
  }
  if (D.wart)
    for (const q of ["body", "arms", "legs", "head"])
      s.wrap(
        q,
        "base",
        0,
        11,
        (g) =>
          hash(s.seed, g.x, g.y, 9) > 0.9 && !(q === "head" && g.face === "front") ? k.h : null,
        cap,
      );
  if (D.shell) {
    const sh = coat(w, "stone");
    s.wrap("body", "outer", 0, 10, sh, { faces: ["back"] });
    stampB(
      s,
      0,
      1,
      "...dd.../.dhhhhd./d.h..h.d/d.h..h.d/.dhhhhd./...dd.../..d..d..",
      { d: tone(sh, "wash"), h: tone(sh, "edge") },
      "back",
    );
    s.wrap("body", "outer", 0, 10, (q) =>
      (q.face === "right" && q.fx < 2) || (q.face === "left" && q.fx > 1) ? sh : null,
    );
  }
  if (D.shag) {
    for (const q of ["body", "arms", "legs"])
      s.wrap(q, "outer", 0, 10, (g) => (hash(s.seed, g.x, g.y >> 1, q.length) > 0.45 ? m : null));
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (g) => (g.face === "front" ? (g.y < 2 || g.fx === 0 || g.fx === 7 ? m : null) : m),
      cap,
    );
  }
  if (D.stone) {
    const ck = tone(m, "wash");
    stampB(s, 0, 0, "hhhhhhhh/..d...../..dd..../...d..e./..dd..e./..d..eee/......e.", {
      ...k,
      d: ck,
    });
    s.wrap("arms", "outer", 0, 3, m, cap);
    s.wrap("arms", "outer", 7, 11, m, both);
    s.wrap("legs", "outer", 7, 11, m, both);
    s.wrap("head", "outer", 0, 1, coat("#6a7a48", "fur"), cap);
    s.wrap("arms", "outer", 0, 0, coat("#6a7a48", "fur"), cap);
  }
  if (D.boiler) {
    const br = coat("#b08840", "iron");
    s.wrap("body", "outer", 0, 0, br, cap);
    s.wrap("body", "outer", 10, 11, br);
    stampB(s, 1, 2, "bbbbbb/bKKKKb/bGgGgb/bgGgGb/bKKKKb/bbbbbb", {
      b: br,
      K: parse("#1c1412"),
      g: parse("#f09030"),
      G: parse("#ffd070"),
    });
    for (const q of ["arms", "legs"]) for (const y of [0, 5]) s.wrap(q, "outer", y, y, br);
    s.wrap("arms", "outer", 8, 11, br, both);
    stampH(s, 2, 2, ".bb./bKKb/bKKb/.bb.", { b: br, K: parse("#1c1412") }, "top");
    stampH(s, 1, 6, "KKKKKK", k, "front", "base");
    s.wrap("head", "outer", 7, 7, br);
    stampB(s, 2, 2, "bb.b/b..b/b..b/bbbb", { b: br }, "back");
  }
  if (D.tree) {
    const lf = coat(w, "fur");
    s.wrap(
      "head",
      "outer",
      0,
      2,
      (g) => (g.face !== "top" && g.y > mod(g.x * 3, 4) ? null : lf),
      cap,
    );
    s.wrap("arms", "outer", 0, 2, (g) => (g.face !== "top" && g.y > mod(g.x, 3) ? null : lf), cap);
    stampB(s, 1, 3, "l...../ll..../......l", { l: lf });
    s.wrap("legs", "outer", 9, 11, (g) => (mod(g.x, 3) ? m : null));
    s.stamp(
      "body",
      "base",
      "front",
      1,
      1,
      "aadaaa/adaada/aadada/adadaa/aaddaa/adaada/aaaada/aadaaa",
      k,
    );
  }
  if (D.quill) {
    const qf = (g) => [m, tone(m, "edge"), tone(m, "wash")][mod(g.x * 2 + g.y, 3)];
    s.wrap(
      "head",
      "outer",
      0,
      7,
      (g) => (g.face === "front" ? (g.y < 1 + mod(g.fx, 2) ? qf(g) : null) : qf(g)),
      cap,
    );
    s.wrap("body", "outer", 0, 9, qf, { faces: ["back"] });
  }
  if (D.goatee) stampB(s, 3, 0, "ww/ww/.w", { w: v });
  if (D.wing) {
    stampB(s, 0, 0, "h......h/ah....ha/aah..haa/adahhada/adadadda/d.d..d.d", k, "back");
  }
  if (D.tail)
    stampB(
      s,
      3,
      7,
      { 1: "aa/ah/aa/ah/.h", 2: "p./p./.p/.p/p.", 3: "hh/aa/ad/aa/.d" }[D.tail],
      k,
      "back",
    );
}
W.beast = beast;

function draw(s, { who, wear }) {
  const t = who.one(Object.keys(SKIN));
  if (t) {
    const m = coat(SKIN[t], "skin");
    s.under = tone(m, "low");
    for (const q of ["body", "arms", "legs"]) s.wrap(q, "base", 0, 11, m, both);
    s.wrap("head", "base", 0, 7, (q) => (q.face === "front" ? null : m), both);
    visage(s, who, SKIN[t]);
    if (who.has("ears"))
      for (const f of ["left", "right"])
        stampH(
          s,
          f === "left" ? 0 : 5,
          3,
          f === "left" ? "aab/.a." : "baa/.a.",
          { a: m, b: tone(m, "edge") },
          f,
        );
  }
  const late = [
    "hair",
    "beard",
    "mantle",
    "cloak",
    "pauldrons",
    "belt",
    "strap",
    "pack",
    "keg",
    "lantern",
    "scarf",
    "beads",
    "chain",
    "crown",
    "helm",
    "hood",
    "hat",
    "goggles",
    "kerchief",
    "patch",
    "pipe",
    "spectacles",
    "badge",
  ];
  const go = (p) => {
    if (!W[p.name]) throw new Error(`${s.id}: no piece "${p.name}"`);
    W[p.name](s, p);
  };
  for (const p of wear) if (!late.includes(p.name)) go(p);
  for (const n of late.slice(0, 2)) for (const p of wear) if (p.name === n) go(p);
  for (const p of wear) if (late.indexOf(p.name) > 1) go(p);
  finish(s);
}

const CAST = `
Anvil Sister | s girl job | tawny #5a8068 keen smirk soot | hair #7a3828 braids #b08840; shirt #b8a888 rolled; apron #6a4630 tools; trousers #4a4038; boots #3a2a22 tall #8a909a; gauntlets #5a3c2a hide; kerchief #8a4030
Old Mountain King | c boy fantasy | ruddy #6a90a0 tired stern | tunic #5a3038 #b08840 long; plate #7c8490 #b08840; hair #b8b0a4 long; beard #b8b0a4 huge plaited; mantle #6a5a48 chain; crown; cloak #5a3038; boots #3a2a22 tall
Mouse Smith | c animal job | | beast mouse #8a7868 #c8b498 #3a3028; shirt #a89878 rolled; apron #5a3c2a; boots #3a2a22; hat #6a5038 flat
Hippo Ironclad | c animal | | beast hippo #78707a #a89098 #d8a040; pauldrons #8a909a #b08840; belt #4a3428 wide; greaves; helm kettle
Moss Golem | c monster nature | | beast golem #7a7a74 #8a8a80 #80c8a0
Harpooner Emeritus | c boy sea | dark #a0a890 squint stern scar | hair #a8a098 balding; beard #a8a098 full; coat #3a4a58 #b8a888; tunic #a89878 wool; trousers #4a4038; boots #2c2420 tall; pipe; belt #4a3428 rope
Snowline Tracker | c girl winter | brown #7a5a38 fierce tight | hair #2c2420 tail; tunic #6a5a48 hide; hood #a89880 fur ears; mantle #a89880; bracers; trousers #5a4a3c hide; boots #4a3428 fur; pack
Boiler Man | c robot | | beast boiler #5a6068 #8a909a #f09030
Badger Quartermaster | c animal | | beast badger #4a4844 #c8c0b0 #c89040; brig #6a3a30 #b8a070; belt #3a2a22 pouch keys; trousers #4a4a40; boots #3a2a22 tall; strap
Gate Warden | c boy knight | pale #5a6a78 glare scowl | mail coif; tabard #3a4a68 #b8a888 split tree; helm nasal; pauldrons; gauntlets; greaves; belt
Fancy Mouse Knight | c animal knight fancy | | beast mouse #b8a898 #e0d4c0 #3a3028; plate #a8a498 #c09a48 fauld; tabard #7a3040 #7a3040 crown #d8c080; cloak #7a3040; pauldrons #a8a498 #c09a48; greaves #a8a498 #c09a48; hat #7a3040 #c09a48 #e0d4c0 tricorn feather
Bear Woodcutter | c animal job | | beast bear #6a4a34 #a8886a #3a2c20; shirt #8a4038 rolled; vest #4a5a48 wool; belt #3a2a22 wide; trousers #4a4a58; boots #3a2a22 tall
Wolf Of The Pass | c animal winter | | beast wolf #7c8088 #b8b8b4 #d8b050; strap; mantle #4a4c54 chain; belt #4a3428 pouch; bracers; trousers #4a4038 hide
Bull Blacksmith | c animal job | | beast bull #5a3c30 #8a6a54 #d08840; apron #7a5a3c tools; gauntlets #4a3428 hide; belt #2c2420 #8a909a wide; trousers #4a4a50
Treant Shepherd | c nature monster | | beast treant #6a5440 #6a8048 #c8d870; beads #8a4038 #c8b080; lantern #c8e070; scarf #8a6a48
Troll Under No Bridge | c monster | | beast troll #6c7c64 #98a080 #d8c050; vest #6a5038 fur; kilt #5a3c34 #8a6a48; belt #3a2a22 keys; beads #c8b498 #8a909a
Goblin Merchant | c monster job | | beast goblin #7a8a4c #a8ac74 #d85838; coat #6a3a48 #c0a058 long; hat #6a3a48 #c0a058 tall; pack #7a5a3c #8a4a38; belt #3a2a22 bottles; boots #3a2a22 #b08840
Walrus Icebreaker | c animal sea | | beast walrus #7a5c50 #b89880 #2c2420; coat #3a5068 #c8bca8 fur; belt #4a3428 rope; hat #3a5068 #c8bca8 fur; boots #2c2420
Ram Bell Tower | c animal | | beast ram #a89c88 #d0c4ac #c08840; robe #4a5a50 #b08840 mount #b08840; belt #5a3c2a rope; chain
Crow Clockmaker | c animal job | | beast crow #34363e #54586a #b8c0d0; vest #6a4a3a #b08840; shirt #a8a090; goggles #b08840 #a8d0c0; belt #4a3428 pouch; trousers #4a4a50; boots
Yeti Cook | c monster food winter | | beast yeti #c8ccd0 #98a4b0 #5a90b8; apron #8a5a40; kerchief #8a4038; belt #4a3428 bottles
Hedgehog Courier | c animal job | | beast hedgehog #5a4838 #b89c7c #3a2c20; tunic #6a7a4c #b08840 hide; strap #5a3c2a; bracers; trousers #5a4a3c; boots #4a3428 tall; scarf #a05038
Dragonet Squire | c animal fantasy | | beast dragonet #6a8058 #b8a878 #e09030; mail short; tabard #8a4030 #8a4030 flame #d8a848; belt; boots #4a3428
Turtle Mason | c animal job | | beast turtle #7a8858 #8a6a48 #3a3020; apron #8a7a60; belt #4a3428 pouch; hat #a89878 flat; gauntlets #6a4a34 hide
Otter Boatwright | c animal sea job | | beast otter #6a5040 #c0a888 #2c2420; shirt #7a98a0 rolled; apron #5a4a38; trousers #4a5058; belt #4a3428 rope; kerchief #a04838
Elk Druid | c animal nature | | beast elk #7a5c44 #b89c78 #90b060; robe #56684a #a89458 leaf #c0c880; mantle #4a5038; beads #b88040
Goat Alchemist | c animal | | beast goat #9a9488 #d0c8b8 #b0a040; coat #54446a #b08840 long; spectacles; belt #4a3428 bottles; trousers #4a4038; strap #4a3428
Owl Cartographer | c animal | | beast owl #8a7050 #d0bc94 #d89030; coat #4a5a6a #c0a878 star #d8c080; strap #5a3c2a; hat #5a4030 wide; spectacles
Toad Brewer | c animal food | | beast toad #7a7448 #b8a870 #d8a838; vest #7a4038 #b08840; keg; belt #4a3428 wide; trousers #5a4a3c; hat #5a4a3c flat
Lizard Lamplighter | c animal night | | beast lizard #5a7a78 #a8b498 #e8a040; coat #5a4a38 hide #b08840; lantern; belt; hat #4a3a30 tall; boots #2c2420
Rhino Porter | c animal | | beast rhino #7c7a78 #a09890 #3a3028; vest #8a5a3c; pack #6a4a34 #7a3a34; belt #4a3428 wide; wraps legs
Boar Baker | c animal food | | beast boar #5c4438 #94745c #3a2820; shirt #b8ac98 rolled; apron #c8bca4; hat #c8bca4 wool; belt #6a4a34; trousers #6a5a4a
Hound Of The Night Watch | c animal night | | beast hound #6a5644 #a88c6c #4a3420; brig #3a4454 #8a909a; helm kettle; lantern; belt #2c2420 keys; trousers #3a3a40; boots #2c2420 tall
Fox Falconer | c animal | | beast fox #a85c34 #d8c8ac #4a3420; tunic #4a5a44 #b08840 short; gauntlets #5a3c2a hide; vest #6a4a34; belt pouch; boots #4a3428 tall; hat #4a5a44 #b08840 #b04838 tricorn feather
Hippo Potter | c animal job art | | beast hippo #8a7468 #b89c88 #3a3028; apron #a86c4c; belt #6a4a34; kerchief #c0a078; wraps
Hippo Mountain Guard | c animal knight | | beast hippo #6a7468 #98a088 #d8a040; pauldrons #6a5a48 #a89060 hide; mantle #8a7a64 chain; helm #6c7078 #a89060 spiked; belt #3a2a22 wide; boots #3a2a22 fur
Slate Golem | c monster | | beast golem #586068 #6a7278 #e0a040; chain #8a909a #e0a040; belt #4a3428
Brass Attendant | c robot | | beast boiler #a88448 #5a6068 #70c8c0; helm #5a6068 #a88448 cap; tabard #3a5a60 #3a5a60 wheel #a88448
Lighthouse Smith | s girl sea job | dark #a88050 keen smirk | hair #241c1c mohawk; shirt #5a7078 rolled; apron #4a4a50 tools; trousers #3a3a44 patched #8a5a48; boots #2c2420; goggles; bracers
Reindeer Herder | c girl winter | tawny #4a5a48 calm soft freckles | hair #2c2220 braids #a04838; coat #40587a #c0504a fur; hat #40587a #d0c4b0 fur; belt #6a4a34; trousers #5a4a3c; boots #8a6a4c fur
Clifftop Beekeeper | c boy farm | brown #6a5030 squint soft | hair #3a2c24 curls; beard #3a2c24 short; coat #c0b090 #8a7a5c; badge #c08828 bee; hat #c8b078 wide; gauntlets #8a6a48 hide; trousers #6a5a48; boots #4a3428
Quarry Foreman | c boy job | ruddy #6a7a80 glare scowl soot | hair #6a4030 crop; beard #6a4030 full moustache; shirt #8a8478 rolled; vest #5a4a40; belt #3a2a22 wide pouch; trousers #4a4a50 knee; boots #3a2a22 toe; helm kettle
Ferry Captain Odile | c girl sea job | ruddy #5a8088 tired smirk | hair #c0bcb4 tail; coat #34485a #b08840 long anchor #c8b080; shirt #b8ac98; belt rope; trousers #4a4038; boots #2c2420 tall; hat #34485a #b08840 tricorn
Winter Queen In Mail | s girl fantasy knight | pale #6a8ab0 keen stern | hair #b8a478 long; mail #98a0ac #c0c4cc; plate #a0a8b4 #c0c4cc star #6a8ab0; crown #c0c4cc #6a8ab0; cloak #5a7090 fur; boots #4a4a58 tall; belt #5a5a68
Charcoal Burner | c boy forest job | brown #b89050 tired tight soot | hair #1c1818 shag; tunic #4a4038 wool; vest #3a3430 fur; hood #2c2824; trousers #3a3430 patched #6a5a48; boots #2c2420; belt rope
Shieldless Captain | c girl knight | tawny #5a6840 fierce stern scar | hair #5a3424 braids; brig #4a5a3c #a89060 mount #c0b080; mail; pauldrons #6c7078 #a89060; gauntlets #6c7078; trousers #4a4038; boots #3a2a22 toe tall; belt
Hermit With A Kettle | c boy | clay #7a6040 squint grin | hair #8a8478 balding; beard #8a8478 huge; robe #7a6448 #5a4a38; belt #6a5a40 rope; pack #6a5a48 #5a6a50; wraps; hat #6a5a48 wide
Orchard Knight | c girl knight nature | brown #6a8040 calm soft | hair #3a2820 curls; plate #8a9078 #a86848 leaf #a86848; mail #7a8078 #a86848 short; kilt #5a6a40 #a86848; greaves #8a9078 #a86848; scarf #a86848
Salt Miner | c boy job | dark #a0a8a0 tired stern | hair #241c1c crop; shirt #a8a498 rolled; trousers #5a5a5c; belt #3a2a22; helm #a8885a #6a5030 cap; lantern; bracers #5a4a3c; boots #3a3230 tall; scarf #5a7078
Stone Bridge Keeper | c boy | ashen #5a6a5a glare tight | hair #5a5a54 swept; beard #5a5a54 long; coat #5a5e58 #8a8a7c long wheel #a8a088; belt keys; boots; hat #4a4c48 wool; tunic #6a5a4a
Glacier Guide | s girl winter | clay #3a5a70 squint grin | hair #241c20 tail; coat #a04838 #d0c4b0 fur; goggles #6a5038 #8ac0d0; trousers #4a4a54; pack #4a5a6a #a04838; boots #5a4a3c fur; belt rope; gauntlets #5a4a3c hide
Bell Founder | c boy job music | ruddy #4a6078 keen smirk | hair #a86838 mohawk; beard #a86838 long plaited; apron #5a4034; shirt #6a7078 rolled; gauntlets #8a6a48 hide; trousers #4a4038; boots #2c2420 toe; badge #c09a48 crown behind
Lantern Monk | c boy night | tawny #6a5030 blind soft | robe #8a5a30 #5a3828; beads #3a2a22 #c0a058; belt #5a3828 rope; lantern; hair #2c2420 topknot; boots; strap
Ogre Gardener | c monster nature | moss #c0a040 squint tusks ears | hair #3a4028 topknot; tunic #8a7a54 sleeveless; apron #5a6a44; belt #4a3428 wide pouch; trousers #5a4a38; wraps; hat #b09c68 wide
Orc Librarian | c monster books girl | moss #d0b050 calm tusks ears | hair #28241c braids #b08840; robe #54344a #b08840 star #c0a868; spectacles; belt keys; chain #b08840 #6a9a80
River Troll Ferryman | c monster sea | slate #d8c060 tired tusks ears | hair #3a5048 shag; vest #4a4a40; kilt #5a5040 #8a7a58; beads #b8ac90 #6a9aa0; belt #3a2a22 rope; bracers
Ashen Giant | c monster | ashen #d05a30 glare scowl stripe #a03828 | hair #3a3634 long; beard #3a3634 huge plaited #8a909a; mantle #54483c; kilt #4a3a34 #7a5a48; belt #2c2420 #8a909a wide; bracers; boots #3a3028 fur
Copper Diver | c sea | dark #6ac0b8 young tight | tunic #8a7a5c wool; plate #a86c40 #c09a58; helm #a86c40 #c09a58 great; gauntlets #6a5038 hide; trousers #8a7a5c; boots #5a5a60 toe tall; belt #3a2a22 wide rope
Chimney Knight | c boy knight | pale #a05838 tired tight soot | mail #54545a #6a6a70 coif; plate #54545a #8a5a3a flame #c06830; tabard #3a3436 #3a3436; helm #54545a #8a5a3a visor; gauntlets #54545a; greaves #54545a #8a5a3a
Knight Of The Green Hill | c knight | pale #4a7048 calm stern | plate #6a8068 #b8a060 fauld; tabard #4a6a44 #b8a060 ram #c8b070; helm #6a8068 #b8a060 crested #8a6a3c; pauldrons #6a8068 #b8a060; gauntlets #6a8068; greaves #6a8068 #b8a060; mail
Knight Of The Red Mill | c knight | brown #5a3a28 fierce grin | mail #8a8a90; brig #8a3a30 #c8b890 wheel #d8c8a0; helm #8a8a90 #a89060 nasal; pauldrons #8a8a90; kilt #8a3a30 #c8b890; boots #3a2a22 toe tall; belt; beard #4a2c20 short
Knight Of No Roads | c knight | clay #8a909a squint stern | mail #6a6058 #8a7a60; cloak #7a6a50 fur; hood #6a5a44; belt #3a2a22 pouch; trousers #5a5044; boots #3a2a22 tall; pauldrons #6a6058 #8a7a60 one; pack
Blue Banner Bearer | s girl knight | dark #7aa0c8 young smirk | hair #2c2020 fringe; tabard #3a5a88 #c8bca4 split bird #d0b060; mail short; belt; trousers #4a4a54; boots #3a2a22 tall; bracers; cloak #3a5a88 #d0b060
Tallow Candlemaker | c girl job | pale #7a6048 calm soft | hair #a88848 braids #8a4038; tunic #6a5a70 #a89870 long; apron #b8a888; belt #5a4030 keys; kerchief #b8a888; boots
Cartwright | c boy job | tawny #4a4030 keen grin | hair #4a3020 curls; shirt #6a7a58 rolled; apron #6a4c34 wheel #a88858; trousers #6a5a44; belt #3a2a22; boots; scarf #a86040
Net Mender | c girl sea | brown #5a7a80 squint soft | hair #3a2a28 tail; tunic #6a8a90 #b8a888 wool; mail #a89c78 #a89c78 short; belt rope; trousers #5a5048; boots #2c2420 tall; kerchief #b06848
Hilltop Piper | c boy music | ruddy #5a7048 keen grin freckles | hair #a85c30 shag; shirt #b8ac98; vest #4a5a44; kilt #7a3a34 #b8a060; wraps legs #b8a888; boots; belt #4a3428 pouch; hat #4a5a44 #b8a060 #c8c0b0 flat feather
Gold Panner | c boy desert | clay #5a4a30 squint grin | hair #5a4a40 shag; beard #5a4a40 full; shirt #a86850; vest #6a5238; trousers #5a6470 patched #a88a50; belt #3a2a22 #d0a040 pouch; hat #8a6c48 wide; boots #4a3428 tall; kerchief #c0a060
Desert Caravaneer | s girl desert | brown #c09050 calm tight | hair #1c1616 long; robe #b07840 #5a3a48 sun #e0c070; scarf #5a3a48 up; belt #4a3428 bottles; hood #b07840; boots #6a4a34; bracers
Mountain Postwoman | c girl job winter | tawny #405a68 young grin | hair #3a2820 crop; coat #6a3a34 #b8a070 key #d0b870; strap; pack #6a4c34 #6a3a34; trousers #4a4a50; boots #3a2a22 fur; hat #6a3a34 #b8a070 flat; scarf #b8a070
Astronomer In Iron | c boy night | dark #90b0d0 calm stern | hair #a8a8b0 curls; beard #a8a8b0 long; robe #34405c #b0a070 moon #d8c888; pauldrons #6a7080 #b0a070; chain #b0a070 #7aa0d0; crown #6a7080 #7aa0d0; belt
Old Sailmaker | c boy sea | clay #6a8a90 blind grin | hair #d0c8bc tail; beard #d0c8bc short moustache; shirt #a8a490; vest #44566a; trousers #6a5a48; belt #3a2a22 rope; pipe; boots #2c2420; patch
Peat Cutter | c girl nature job | ruddy #6a5838 tired stern | hair #7a4a30 swept; tunic #5a5a44 #8a7a58 hide; hood #4a4a38 hide; bracers #4a3a2c; trousers #4a4034; boots #2c241c tall; belt pouch
Gear Cutter Imre | c boy robot job | pale #5a6a48 keen tight | hair #2c2622 swept; shirt #8a8074 rolled; vest #5a4a3a #b08840; gauntlets #a88448; pauldrons #a88448 #6a7078 one; goggles; trousers #44424a; boots #2c2420 toe; belt keys
Chieftain Of The Fens | c girl fantasy | tawny #6a8a60 fierce stern | hair #6a4a30 long; scales #6a7a58 #8a6a40 skirt; mantle #8a8064; crown #8a7a50 #6a9a78; belt #4a3428; boots #4a3a2c tall; bracers
Frost Smith | c monster winter job | slate #a0e0f0 glare stern | hair #c8d8e0 braids; beard #c8d8e0 huge; apron #4a5a68 tools; shirt #7a8a98 rolled; gauntlets #5a6a78; trousers #44505c; boots #344048 fur; belt #344048
Lava Smith | c monster fire job | clay #ffb030 fierce grin stripe #e06820 | hair #3a2420 mohawk; beard #3a2420 full; apron #3a2c28 flame #e07828; gauntlets #5a4a48; trousers #3a3030; boots #2c2020 toe; belt #2c2020 #e07828 wide
Rust Pilgrim | c robot | ashen #c06830 blind | scales #8a5438 #5a4a40; hood #6a5a4c; cloak #6a5a4c; greaves #8a5a40 #6a6a6c; belt rope; strap
Scale Merchant | s girl desert | dark #d0a850 keen smirk | hair #3a2430 topknot; coat #7a4858 #c8a860 long; tunic #b89868 long; belt #c8a860 keys; chain #c8a860 #58988a; trousers #5a4048; boots #5a3a34
Wall Mason | c boy job | dark #7a6040 squint stern | hair #28201e fringe; shirt #a89c88 rolled; apron #7a7468; belt #4a3428 pouch; trousers #54504a patched #7a6a54; boots #3a3028 toe; kerchief #5a7078; gauntlets #6a5a48 hide
Tea Road Porter | c girl | clay #4a3a28 tired soft | hair #1c1818 braids #a04838; tunic #8a4a3c #c0a060 wool; vest #5a5444 wool; pack #7a5c3c #54684c; trousers #4a4a4c; wraps legs; boots #4a3428; hat #b8a070 wide
Mammoth Rider | s girl winter fantasy | ruddy #5a7a90 fierce grin paint #a04838 | hair #b87840 braids #8a909a; brig #6a5444 #b0a890; mantle #8a6a50 chain; kilt #6a5444 #a88a60; bracers; boots #5a4434 fur; belt wide; helm #6a7078 #b0a890 winged
Queen Of The Low Forge | c girl fantasy | brown #d08840 calm stern | hair #a89890 long; plate #6a5a54 #c08848 fauld flame #e09848; crown #c08848 #e06838; cloak #5a3430 fur; pauldrons #6a5a54 #c08848; greaves #6a5a54 #c08848; robe #5a3430
Little Squire Bo | c boy knight | tawny #5a4830 young grin freckles | hair #6a4830 fringe; mail #8a8c90 short; tunic #a87840; belt #4a3428; trousers #5a5a48; boots #4a3428; helm #8a8c90 #a87840 kettle; scarf #587080
Woad Weaver | c girl art | pale #5a78a0 calm soft paint #4a689a | hair #8a5434 long; tunic #4a688a #c8bca4 long wool; mantle #8a8478; belt #6a4a34 pouch; beads #4a689a #c8bca4; boots #5a4434
Oarmaster | c boy sea | brown #4a3a28 glare scowl | hair #2c2420 bald; beard #2c2420 long plaited; tunic #6a3a34 sleeveless; belt #3a2a22 #8a909a wide; bracers #3a2a22; trousers #54584c; boots #2c2420; chain #8a909a #6a3a34
Iron Lung Tuba Player | c boy music | dark #8a6a40 young grin | hair #2c2020 curls; coat #7a3438 #c8a048 crown #c8a048; shirt #b8ac98; trousers #3a3a48; boots #2c2420 tall; hat #7a3438 #c8a048 tall; pauldrons #c8a048 #7a3438; belt
Barrow Watcher | c night | ashen #90d0a0 blind tight | mail #5a6460 #6a7a5a coif; cloak #44504a; helm #5a6460 #6a7a5a spiked; tabard #44504a #44504a moon #a8b898; boots #34403a tall; belt #34403a; lantern #90e0a0
Saddler | s girl job farm | clay #5a6a40 keen soft | hair #5a3424 tail #b08840; shirt #c0b090 rolled; vest #6a4028; apron #8a5c38; trousers #5a5648; boots #4a2c20 tall; belt #4a2c20
Mouse Rope Maker | c animal sea job | | beast mouse #6c6460 #a89c90 #3a3028; tunic #7a8a90 #b8a888 short; belt #4a3428 rope; strap #b8a070; trousers #5a4a3c; kerchief #a04838; bracers
Bull Harbour Master | c animal sea | | beast bull #3a3234 #6a5c5c #c09040; coat #44566a #c09a48 long anchor #c8b080; belt; boots #2c2420; chain #c09a48
Wolf Grandmother | c animal | | beast wolf #a8a098 #d0c8bc #6a90a0; robe #6a4a54 #b8a888; mantle #7a6858; spectacles; belt #4a3428 bottles
Bear In Scale | c animal knight | | beast bear #3a302c #6a5a50 #b89048; scales #8a6a3c #4a3428 skirt; pauldrons #8a6a3c #6a5030; belt #2c2420 wide; bracers; boots #2c2420 fur
Crow In Mail | c animal knight | | beast crow #22242a #3e424c #d0a040; mail #6a7078 #a89060 short; tabard #44344c #44344c moon #a8a0b0; belt; helm #6a7078 #a89060 cap
Sandstone Golem | c monster desert | | beast golem #b09468 #c0a478 #50a8b0; tabard #8a4a38 #8a4a38 sun #d8b870; belt #6a4a34 #c09a48
Autumn Treant | c nature monster autumn | | beast treant #5a4438 #b06a34 #f0c060; belt #4a3428 rope; mantle #a85c30
Copper Drum Major | c robot music | | beast boiler #a86a48 #8a909a #e8c060; coat #3a4a5a #c8b080; crown #8a909a #3a7a80; belt
Badger Beekeeper | c animal farm | | beast badger #5a5048 #d0c4ac #3a3028; tunic #6a4a5a #a89870 hide bee #c08828; hat #c8b078 wide; gauntlets #8a6a48 hide; trousers #4a5058; boots #3a2a22 tall; belt #3a2a22 bottles; scarf #a86838
Tall Tale Teller | s girl books | dark #b08850 young grin | hair #3a2c28 curls; coat #4a5a50 #c09a58 long star #c8b080; tunic #a0584a; belt #4a3428 pouch; trousers #4a4048; boots #3a2a22 tall; hat #4a5a50 #c09a58 #b04838 tricorn feather
Hearth Keeper | s girl job | ruddy #6a5a48 calm soft soot | hair #6a4a38 tail; tunic #8a5a40 #c0a878 long wool; apron #b0a48c; belt #4a3428 keys; mantle #6a5c4c; boots
`;

export default cast(CAST, draw);
