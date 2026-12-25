// Goth, alt, e-girl and e-boy, and the spooky ones.

import {
  at,
  belt,
  bow,
  cape,
  cloth,
  ears,
  face,
  flesh,
  hair,
  hood,
  jacket,
  mixRamp,
  person,
  pin,
  plaid,
  ramp,
  scarf,
  shirt,
  shoes,
  skirt,
  socks,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#EFECEA");
const INK = ramp("#322E3B");
const GOLD = ramp("#E0A93A");
const SILVER = "#C6C9D4";

export default [
  {
    id: "static-heart",
    name: "Static Heart",
    model: "classic",
    tags: ["eboy", "alt", "boy"],
    draw(s) {
      person(s, TONE.porcelain);
      shirt(
        s,
        stripes([
          [INK, 1],
          ["#C9C4D2", 1],
        ]),
        {},
      );
      s.put("body", "base", 0, 11, cloth(INK, { soft: 0.9 }), { top: true });
      s.put("arms", "outer", 0, 3, cloth(INK, { soft: 0.9 }), { top: true });
      s.stamp(
        "body",
        "base",
        "front",
        2,
        0,
        [".ss.", "....", "....", "r.r.", "rrR.", ".R..", "...."],
        { s: at(s.tone, 2), r: at("#D8324A", 1), R: at("#D8324A", 3) },
      );
      s.stamp("body", "outer", "front", 2, 1, ["c..c", ".cC.", "..l."], {
        c: pin(SILVER, 1),
        C: pin(SILVER, 3),
        l: pin(SILVER, 0),
      });
      trousers(s, cloth("#4B4A58", { tex: "denim" }), { len: 10, waist: 10 });
      s.stamp("legs", "base", "front", 0, 4, [".ss.", "....", "...."], { s: at(s.tone, 2) });
      s.stamp("legR", "outer", "right", 0, 0, ["c..c", ".cc."], { c: pin(SILVER, 1) });
      s.stamp("arms", "base", "right", 0, 9, ["kckc"], { k: at(INK, 3), c: pin(SILVER, 1) });
      shoes(s, INK, { h: 3, sole: WHITE, toe: WHITE, lace: WHITE });
      const h = ramp("#3A2C30");
      hair(s, h, {
        part: 4,
        streak: { c: "#E8D6A8", at: ["f3", "f5", "f2"] },
        b: { f: "54322345", r: "55566777", l: "55566777" },
        o: { f: "65310136", r: "44445666", l: "44445666", k: "77777777" },
      });
      face(s, ["........", ".wD..Dw.", ".WI..IW.", ".cx..xc.", "...mm..."], {
        eye: "#5E7E8E",
        lash: "#2A2026",
        brow: "#3A2C30",
      });
      s.stamp("head", "outer", "right", 3, 5, ["g"], { g: pin(SILVER, 0) });
    },
  },
  {
    id: "cherry-soda",
    name: "Cherry Soda",
    model: "slim",
    tags: ["egirl", "alt", "pink"],
    draw(s) {
      person(s, TONE.rose);
      const pk = ramp("#F29BB8");
      shirt(
        s,
        stripes([
          [pk, 1],
          [WHITE, 1],
        ]),
        { neck: "high" },
      );
      s.put("body", "base", 1, 8, cloth(INK, { soft: 0.8 }));
      s.stamp(
        "body",
        "base",
        "front",
        1,
        0,
        [".pppp.", "k.pp.k", "k....k"].map((r) => r.replaceAll(".", "p")),
        {
          p: stripes([
            [pk, 1],
            [WHITE, 1],
          ]),
          k: cloth(INK),
        },
      );
      s.stamp("body", "base", "front", 3, 5, ["r.", ".r"], { r: pin("#E03A56", 1) });
      s.stamp("body", "base", "front", 3, 4, [".g"], { g: at("#6DAE5A", 1) });
      skirt(s, plaid("#D94A6C", "#3A2C40", "#F9D5DE"), { waist: 9, len: 4, hem: cloth("#3A2C40") });
      belt(s, INK, { y: 8, buckle: SILVER });
      s.stamp("body", "outer", "right", 0, 9, ["c..c", ".cc."], { c: pin(SILVER, 1) });
      socks(s, tile("kkkk pppp kkkk", { k: INK, p: pk }), { top: 6, cuff: INK });
      shoes(s, cloth(INK, { tex: "leather" }), { h: 2, sole: "#F29BB8", chunky: true });
      const h = ramp("#F4E3C4");
      hair(s, h, {
        part: 3,
        tips: pk,
        dip: 11,
        b: { f: "44433444", r: "66666666", l: "66666666", k: "77777777" },
        o: { f: "65432456", r: "55555555", l: "55555555", k: "55555555" },
      });
      for (const [f, x] of [
        ["right", 2],
        ["left", 2],
      ]) {
        s.stamp(
          "head",
          "outer",
          f,
          x,
          1,
          ["rRrR", "abca", "bacb", "abcb", "bcab", "acbc", "bacb"],
          { r: at(INK, 1), R: at(INK, 3), a: at(h, 0), b: at(h, 1), c: at(h, 3) },
        );
        s.stamp(
          "body",
          "outer",
          f,
          0,
          0,
          ["abcb", "bacb", "abca", "pqpr", "qprq", ".pqr", ".qr.", "..q."],
          { a: at(h, 0), b: at(h, 1), c: at(h, 3), p: at(pk, 1), q: at(pk, 2), r: at(pk, 4) },
        );
      }
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        ["b.....b", "a......a", "b......c", "p......q", "q......r", "p......q"].map((r) =>
          r.padEnd(8, "."),
        ),
        { a: at(h, 0), b: at(h, 1), c: at(h, 3), p: at(pk, 1), q: at(pk, 2), r: at(pk, 4) },
      );
      face(s, ["........", "LLD..DLL", ".WI..IW.", "rc....cr", "...oo..."], {
        eye: "#A84E7C",
        lash: "#30202C",
        brow: "#C9A884",
        pal: { r: pin("#E8506C", 1) },
      });
    },
  },
  {
    id: "riot-mohawk",
    name: "Riot",
    model: "classic",
    tags: ["punk", "alt", "mohawk"],
    draw(s) {
      person(s, TONE.olive);
      const g = ramp("#5FC24A");
      const lea = cloth(INK, { tex: "leather", soft: 0.8 });
      shirt(s, cloth("#E8E2D8", { soft: 0.8 }), { neck: "crew" });
      s.stamp("body", "base", "front", 2, 3, ["kk.k", ".kk.", "k.kk"], { k: at("#C23B3B", 2) });
      trousers(s, plaid("#A8323A", "#2E2838", "#E9D9B0"), { len: 9, waist: 9 });
      belt(s, INK, { y: 9, buckle: null });
      s.put("body", "base", 9, 9, tile("ks", { k: at(INK, 3), s: pin(SILVER, 1) }));
      jacket(s, lea, { gap: "..XXXX..", to: 8, sleeve: 0 });
      s.put("arms", "outer", 0, 1, tile("ksks tktk", { k: lea, s: pin(SILVER, 0), t: lea }), {
        top: true,
      });
      s.stamp("body", "outer", "front", 0, 0, ["sL----Ls", "LL----LL", "y.----.s", "s.----.g"], {
        s: pin(SILVER, 0),
        L: at(INK, 1),
        y: pin("#F2CE4A", 1),
        g: pin(g, 1),
      });
      s.stamp("body", "outer", "back", 1, 2, ["g.gg.g", "gggggg", ".g..g.", "gg..gg", ".gggg."], {
        g: at(g, 1),
      });
      s.put("arms", "base", 9, 9, tile("ks", { k: at(INK, 3), s: pin(SILVER, 1) }));
      s.stamp("arms", "base", "right", 1, 4, ["t.", ".t", "tt"], { t: at("#3E5A6E", 2) });
      shoes(s, cloth(INK, { tex: "leather" }), {
        h: 5,
        lace: "#E9D9B0",
        sole: "#1F1C26",
        chunky: true,
      });
      const stub = mixRamp(s.tone, "#3A3228", 0.62);
      hair(s, stub, {
        style: "fuzz",
        b: { f: "22222222", r: "44333555", l: "44333555", k: "66666666" },
      });
      s.stamp(
        "head",
        "outer",
        "top",
        2,
        0,
        new Array(8).fill(0).map((_, i) => ["aGbg", "gabG", "bgaG", "aGgb"][i % 4]),
        { a: at(g, 0), b: at(g, 1), g: at(g, 2), G: at(g, 4) },
      );
      s.stamp("head", "outer", "front", 2, 0, ["abgG", "bgaG", ".gG.", "..g."], {
        a: at(g, 0),
        b: at(g, 1),
        g: at(g, 2),
        G: at(g, 3),
      });
      s.stamp(
        "head",
        "outer",
        "back",
        2,
        0,
        ["abgG", "bgaG", "gabG", "abgG", "bgGa", ".gG.", ".ag.", "..G."],
        { a: at(g, 0), b: at(g, 1), g: at(g, 2), G: at(g, 4) },
      );
      face(s, ["BB...BBB", "LLD..DLL", ".WI..IW.", "....n.s.", "...oo..."], {
        eye: "#7A5A2C",
        lash: "#1E1A22",
        brow: "#33291F",
        lip: "#4A2236",
        pal: { s: pin(SILVER, 0) },
      });
      s.stamp("head", "outer", "left", 3, 4, ["s", "s"], { s: pin(SILVER, 0) });
    },
  },
  {
    id: "velvet-count",
    name: "Velvet Count",
    model: "classic",
    tags: ["vampire", "spooky", "formal"],
    draw(s) {
      const pale = mixRamp(TONE.porcelain, ramp("#C9C4DC"), 0.55);
      person(s, pale);
      const wine = ramp("#7E1F38");
      shirt(s, cloth(WHITE, { tex: "fold" }), { neck: "high" });
      s.stamp("body", "base", "front", 2, 0, ["wWwW", ".wW.", "wWwW", ".gG."], {
        w: at(WHITE, 0),
        W: at(WHITE, 3),
        g: pin("#D93A4A", 1),
        G: pin("#D93A4A", 3),
      });
      s.put(
        "body",
        "base",
        4,
        9,
        tile("aab aab cab", { a: cloth(wine, { tex: "satin" }), b: at(wine, 4), c: at(GOLD, 2) }),
      );
      trousers(s, cloth(INK, { soft: 0.6 }), { len: 8 });
      shoes(s, cloth(INK, { tex: "leather", lift: 0.6 }), { h: 5, cuff: GOLD });
      s.put("arms", "outer", 8, 9, tile("wWwW Ww.w", { w: at(WHITE, 0), W: at(WHITE, 3) }));
      s.put("arms", "base", 0, 7, cloth(INK, { tex: "satin", soft: 0.3 }), { top: true });
      cape(s, cloth(INK, { tex: "fold" }), {
        len: 10,
        shoulders: 3,
        edge: GOLD,
        lining: wine,
        clasp: "#D93A4A",
      });
      s.stamp("body", "outer", "front", 0, 0, ["rr....rr", "rR....Rr", "rR....Rr"], {
        r: at(wine, 1),
        R: at(wine, 3),
      });
      s.put("body", "outer", 0, 0, cloth(wine), { faces: ["back", "left", "right"] });
      s.put("head", "outer", 6, 7, cloth(INK), { faces: ["back", "right", "left"], x1: 10 });
      const h = ramp("#2E2834");
      hair(s, h, {
        b: { f: "43122134", r: "66667777", l: "66667777" },
        part: 3,
        o: { f: "10000001", r: "44455566", l: "44455566", k: "66666666" },
      });
      face(s, ["BB....BB", ".wD..Dw.", ".WI..IW.", "..xaax..", "..owwo.."], {
        eye: "#C42E3E",
        brow: "#2E2834",
        lash: "#2A1A26",
        wt: "#E3B8C0",
        pal: { w: pin("#FFFFFF", 0) },
        lip: "#8E2A3E",
      });
      s.put("head", "outer", 7, 7, cloth(INK, { lift: -1 }), { faces: ["back"] });
      const g = { g: at(GOLD, 1), r: at("#D93A4A", 1), R: at(wine, 1) };
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        2,
        [
          "R......R",
          "RR.gg.RR",
          ".RggggR.",
          "..grrg..",
          "...gg...",
          "........",
          "R..RR..R",
          "R..RR..R",
        ],
        g,
      );
      s.stamp("legs", "outer", "back", 0, 0, ["R..R", "R..R", "R...", "R..."], g);
    },
  },
  {
    id: "glowstick",
    name: "Glowstick",
    model: "classic",
    tags: ["scene", "alt", "neon"],
    draw(s) {
      person(s, TONE.peach);
      const lime = ramp("#B4E23C");
      const cy = ramp("#38BFE0");
      const mag = ramp("#E8439A");
      shirt(s, cloth(INK, { soft: 0.8 }), { sleeve: 4, neck: "scoop" });
      s.stamp("body", "base", "front", 1, 3, ["l....l", ".lccl.", "clkklc", ".cccc.", "m.mm.m"], {
        l: at(lime, 1),
        c: at(cy, 1),
        k: at(INK, 4),
        m: at(mag, 1),
      });
      s.put(
        "arms",
        "base",
        5,
        11,
        stripes([
          [mag, 1],
          [INK, 1],
        ]),
      );
      s.put(
        "arms",
        "outer",
        8,
        10,
        stripes([
          [lime, 1],
          [cy, 1],
          ["#F6D33E", 1],
        ]),
      );
      skirt(s, tile("mk km", { m: mag, k: INK }), {
        waist: 9,
        len: 3,
        hem: tile("ck", { c: cy, k: INK }),
      });
      belt(s, lime, { y: 8, buckle: SILVER });
      socks(
        s,
        stripes([
          [INK, 1],
          [cy, 1],
        ]),
        { top: 3 },
      );
      s.put("legs", "outer", 7, 11, cloth(lime, { tex: "fur", soft: 0.8 }), { bottom: true });
      s.stamp("legs", "outer", "front", 0, 10, ["....", "kkkk"], { k: at(INK, 2) });
      shoes(s, INK, { h: 2 });
      const h = ramp("#38303E");
      hair(s, h, {
        part: 6,
        b: { f: "55544333" },
        o: { f: "77654331", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "a900009b", r: "5555", l: "5555", k: "798a7a97" },
      });
      const rac = (c) =>
        ((c.y + (c.part === "body" ? 8 : 0)) >> 1) % 2
          ? { r: cy, i: 1 + (c.fx % 2) }
          : { r: h, i: 2 };
      s.stamp("head", "outer", "right", 1, 3, ["rr", "rr", "rr", "rr", "rr"], { r: rac });
      s.stamp("body", "outer", "front", 0, 0, new Array(9).fill("r"), { r: rac });
      s.stamp("head", "outer", "left", 1, 2, new Array(6).fill("m"), { m: cloth(mag) });
      s.stamp("body", "outer", "front", 7, 0, new Array(10).fill("m"), { m: cloth(mag) });
      s.stamp("head", "outer", "front", 2, 0, ["mg", "gm", "mg"], { m: at(mag, 1), g: at(mag, 3) });
      bow(s, lime, "head", "outer", "front", 5, 0);
      face(s, ["........", "LLD..DLL", "LWI..IWL", ".C.aa.C.", "..oOo..."], {
        eye: "#3E9A5C",
        lash: "#241A28",
        lip: "#E0508C",
      });
    },
  },
  {
    id: "bat-hoodie",
    name: "Bat Hoodie",
    model: "classic",
    tags: ["bat", "hoodie", "spooky"],
    draw(s) {
      person(s, TONE.tan);
      const p = ramp("#5B4A78");
      const m = cloth(p, { soft: 0.8 });
      const mem = ramp("#A24E74");
      shirt(s, m, { cuff: cloth(p, { lift: 1.6 }), neck: "high" });
      s.stamp(
        "body",
        "base",
        "front",
        1,
        3,
        ["b....b", "bb.kbb", "bbbbbb", ".b.b.."].map((r) => r.replaceAll("k", "b")),
        { b: at(INK, 3) },
      );
      s.stamp("body", "outer", "front", 1, 8, [".hhhh.", "hmmmmh", "mmmmmm"], { h: at(p, 1), m });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        1,
        ["k......k", "kk....kk", "bkk..kkb", "bmkkkkmb", "bmmkkmmb", "b.mbbm.b", "..b..b.."],
        { k: at(INK, 2), b: at(INK, 4), m: at(mem, 2) },
      );
      s.stamp("arms", "outer", "back", 0, 1, ["kkkk", "mmmk", "mmkk", ".mk.", "..k."], {
        k: at(INK, 2),
        m: at(mem, 2),
      });
      trousers(s, cloth("#3E3A4C"), { len: 10, waist: 12 });
      s.stamp("legs", "base", "right", 1, 0, new Array(10).fill("m"), { m: at(mem, 1) });
      shoes(s, cloth(mem), { h: 2, sole: WHITE, toe: WHITE });
      hair(s, "#3A2A34", { part: 5, b: { f: "44433223" }, o: null });
      hood(s, m, { lining: mem });
      s.stamp("head", "outer", "front", 1, 1, ["......", "hh.h.."], { h: at("#3A2A34", 2) });
      ears(s, p, mem, "fox");
      s.stamp("head", "outer", "front", 3, 0, ["pp", "pp"], { p: m });
      s.stamp("body", "outer", "front", 2, 0, ["l..l", "l..l", "l..."], { l: at(WHITE, 1) });
      face(s, ["........", ".BB..BB.", ".WD..DW.", "...nn...", "..mwmw.."], {
        eye: "#8A5A9A",
        brow: "#2A1E28",
        pal: { w: pin("#FFFFFF", 0) },
      });
    },
  },
  {
    id: "pumpkin-keeper",
    name: "Pumpkin Keeper",
    model: "classic",
    tags: ["pumpkin", "spooky", "autumn"],
    draw(s) {
      const pu = ramp("#EC8A2A");
      const straw = cloth("#E3BE62", { tex: "straw" });
      const glow = "#FFE27A";
      for (const p of ["body", "arms", "legs"])
        s.put(p, "base", 0, 11, straw, { top: true, bottom: true });
      s.put(
        "head",
        "base",
        0,
        7,
        (c) => {
          const rib = [1.7, 0.4, -0.6, 0.5][
            (c.face === "front" || c.face === "back" ? c.fx + 0 : c.fx + 2) % 4
          ];
          return cloth(pu, { fold: 0, soft: 0.4, lift: rib * 0.8 })(c);
        },
        { top: true, bottom: true },
      );
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        [".kk..kk.", ".gkk.kgk", ".ggk.kgg", "...kk...", "kgkggkgk", ".kkgkkk."],
        { g: pin(glow, 1), k: pin("#5E2A1C", 3) },
      );
      s.stamp("head", "outer", "top", 3, 2, ["ss", "sS", "ls"], {
        s: at("#7A8A3C", 1),
        S: at("#7A8A3C", 4),
        l: at("#7A8A3C", 2),
      });
      s.stamp("head", "outer", "front", 5, 0, ["lL", ".l"], {
        l: at("#7FA044", 1),
        L: at("#7FA044", 3),
      });
      s.stamp("head", "outer", "top", 5, 5, ["lL.", "Lll", ".Ll"], {
        l: at("#7FA044", 1),
        L: at("#7FA044", 3),
      });
      const f = plaid("#4E6A8C", "#2C3650", "#E3B25A");
      shirt(s, f, { neck: "high", sleeve: 10 });
      s.put(
        "arms",
        "outer",
        10,
        11,
        tile("s.sS Ss.s", { s: at("#E3BE62", 0), S: at("#E3BE62", 3) }),
      );
      trousers(s, cloth("#7C5A42", { tex: "denim" }), { len: 11, waist: 9 });
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        0,
        ["b....b", "b....b", "b....b", "b....b", "b....b", "b....b", "b....b", "bbbbbb", "y....y"],
        { b: at("#5E4030", 2), y: pin(GOLD, 1) },
      );
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        0,
        ["b....b", ".b..b.", "..bb..", ".b..b.", "b....b", "b....b", "b....b", "bbbbbb"],
        { b: at("#5E4030", 2) },
      );
      s.stamp("legR", "outer", "front", 0, 5, [".rr.", "rRrs", ".rr."], {
        r: at("#C2503A", 1),
        R: at("#C2503A", 3),
        s: at("#F2E2B8", 1),
      });
      s.put(
        "legs",
        "outer",
        10,
        11,
        tile("s.sS sSs.", { s: at("#E3BE62", 0), S: at("#E3BE62", 3) }),
      );
      scarf(s, cloth("#6E3A5C", { tex: "knit" }), { end: 4, x: 5, fringe: "#A8648E" });
    },
  },
  {
    id: "sheet-ghost",
    name: "Bedsheet Ghost",
    model: "classic",
    tags: ["ghost", "spooky", "funny"],
    draw(s) {
      const sh = ramp("#EDEBF2", { k: 0.85 });
      const m = cloth(sh, { tex: "fold", soft: 1, fold: 0.4 });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, m, { top: true, bottom: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        [".kk..kk.", ".kk..kk.", ".kK..kK.", "........", "...kk..."],
        { k: pin(INK, 4), K: pin("#6F8FD8", 1) },
      );
      const star = pin("#8FA6E0", 2);
      for (const [p, f, x, y] of [
        ["body", "front", 1, 3],
        ["body", "front", 5, 6],
        ["body", "front", 2, 9],
        ["body", "back", 2, 2],
        ["body", "back", 5, 5],
        ["body", "back", 1, 8],
        ["head", "back", 2, 3],
        ["head", "back", 5, 6],
        ["head", "right", 3, 3],
        ["head", "left", 4, 5],
        ["arms", "right", 1, 3],
        ["arms", "right", 2, 7],
        ["legs", "right", 1, 3],
        ["legR", "front", 1, 4],
        ["legL", "front", 2, 1],
      ])
        s.stamp(p, "base", f, x, y, ["s"], { s: star });
      s.put("head", "outer", 7, 7, tile("s.ss", { s: cloth(sh, { lift: 0.4 }) }));
      s.put("body", "outer", 11, 11, cloth(sh, { lift: 0.6 }));
      s.put("legs", "outer", 0, 7, m, { t0: -8, t1: 9 });
      s.put("legs", "outer", 8, 8, tile("s.sss..s", { s: cloth(sh, { lift: 1 }) }));
      s.put("legs", "base", 7, 11, cloth("#5C7396", { tex: "denim" }), { bottom: true });
      shoes(s, "#D8503E", { h: 2, sole: WHITE, toe: WHITE });
      s.put("arms", "outer", 9, 11, tile("ssss ssss s.ss", { s: cloth(sh) }));
      s.stamp("head", "outer", "top", 5, 5, ["rR", "Rr"], {
        r: at("#D8503E", 1),
        R: at("#D8503E", 3),
      });
      bow(s, "#D8503E", "body", "outer", "front", 2, 0);
    },
  },
  {
    id: "bandage-kid",
    name: "Bandage Kid",
    model: "classic",
    tags: ["mummy", "spooky", "boy"],
    draw(s) {
      person(s, TONE.honey);
      const b = ramp("#E6DABA");
      const wrap = (c) => {
        const v = (c.y * 2 + (((c.x + 40) >> 1) % 2) + (hash(c) ? 1 : 0)) % 5;
        return {
          r: b,
          i: 1.6 + (v === 0 ? 2.2 : v === 1 ? -1 : 0) + (c.face === "left" ? 0.5 : 0) + c.t * 0.6,
        };
      };
      const hash = (c) => ((c.x * 7 + c.y * 3) & 7) === 0;
      for (const p of ["body", "arms", "legs"])
        s.put(p, "base", 0, 11, wrap, { top: true, bottom: true });
      s.put("head", "base", 0, 7, wrap, { top: true, bottom: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        3,
        ["sssssss.", ".sssssss", ".sssssss", "...sssss", "....sss."],
        { s: flesh(s.tone) },
      );
      trousers(s, cloth("#5E7A5A", { soft: 0.8 }), { len: 6, waist: 9, cuff: "#8AA880" });
      s.put("body", "base", 2, 8, cloth("#C46A3C", { soft: 0.8 }), { t0: 0 });
      s.put("arms", "base", 0, 3, cloth("#C46A3C"), { top: true });
      s.stamp("body", "base", "front", 2, 4, [".bb.", "bkkb", ".bb."], {
        b: at(b, 1),
        k: at(INK, 3),
      });
      s.stamp("body", "outer", "front", 5, 1, ["bB", ".b", ".B", ".b"], {
        b: at(b, 1),
        B: at(b, 3),
      });
      s.stamp("arms", "outer", "right", 1, 9, ["bb", "B.", "b.", ".."].slice(0, 3), {
        b: at(b, 0),
        B: at(b, 3),
      });
      s.stamp("legs", "outer", "right", 0, 8, ["bbB.", "..b.", "..B."], {
        b: at(b, 0),
        B: at(b, 3),
      });
      s.put("legs", "base", 10, 11, cloth("#4A3E44"), { bottom: true });
      s.stamp("head", "outer", "back", 4, 5, ["bB..", ".bB.", "..b."], {
        b: at(b, 1),
        B: at(b, 3),
      });
      s.stamp("head", "outer", "front", 0, 1, ["bbbBbbb.", ".hh.hh.b"], {
        b: at(b, 0),
        B: at(b, 2),
        h: at("#33241F", 2),
      });
      s.stamp("head", "outer", "top", 2, 2, [".hh.", "hHhh", "hhHh", ".hh."], {
        h: at("#4A342A", 1),
        H: at("#4A342A", 3),
      });
      face(s, ["..B..BB.", ".WD..DW.", ".WI..IW.", ".....nc.", "...mmm.."], {
        eye: "#4E9A72",
        brow: "#33241F",
      });
      s.stamp("head", "base", "front", 0, 6, ["bbb.....", "BbBb...b"], {
        b: at(b, 1),
        B: at(b, 3),
      });
    },
  },
  {
    id: "bone-pyjamas",
    name: "Bone Pyjamas",
    model: "classic",
    tags: ["skeleton", "pyjamas", "cozy"],
    draw(s) {
      person(s, TONE.caramel);
      const n = ramp("#3C4470");
      const m = cloth(n, { soft: 0.8 });
      const bn = ramp("#EDE8D4");
      const o = { o: at(bn, 1), O: at(bn, 3) };
      shirt(s, m, { neck: "crew", trim: "#E88A5A" });
      trousers(s, m, { len: 11, waist: 12 });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        2,
        [
          "...oO...",
          ".oooooO.",
          "...oO...",
          ".oooooO.",
          "...oO...",
          "..oooO..",
          "...oO...",
          ".oOooOo.",
          ".OoooOO.",
        ],
        o,
      );
      s.stamp(
        "body",
        "base",
        "back",
        0,
        1,
        [
          "ooO..oOO",
          ".O.oO.O.",
          ".oooooO.",
          "...oO...",
          ".oooooO.",
          "...oO...",
          "..oooO..",
          "...oO...",
          ".oOooOo.",
        ],
        o,
      );
      s.stamp("arms", "base", "front", 1, 1, ["o", "o", "o", "o", ".", "o", "o", "o", "O"], o);
      s.stamp(
        "arms",
        "base",
        "right",
        1,
        1,
        ["oO", ".O", ".O", "oO", "..", "oO", ".O", ".O", "oO"],
        o,
      );
      s.stamp(
        "legs",
        "base",
        "front",
        1,
        0,
        ["oO", "o.", "o.", "oO", "..", "oO", "o.", "o.", "oO"],
        o,
      );
      s.put("arms", "outer", 10, 10, cloth("#E88A5A", { tex: "rib" }));
      s.put("legs", "outer", 9, 9, cloth("#E88A5A", { tex: "rib" }));
      s.put("legs", "outer", 10, 11, cloth("#F2EDE4", { tex: "fur" }), { bottom: true });
      s.stamp("legs", "outer", "front", 0, 10, ["k..k", ".pp."], {
        k: pin(INK, 3),
        p: at("#E88A5A", 2),
      });
      s.stamp("legs", "outer", "right", 3, 10, ["e"], { e: at("#E88A5A", 1) });
      const h = ramp("#4A2E2A");
      hair(s, h, {
        style: "curly",
        part: 5,
        b: { f: "44433223" },
        o: { f: "65432113", r: "77888888", l: "77888888", k: "88888888" },
        body: { f: "52000014", r: "4555", l: "4555", k: "56666665" },
      });
      s.stamp("head", "outer", "front", 5, 1, ["oko", ".o."], { ...o, k: pin(INK, 3) });
      s.stamp("head", "outer", "front", 0, 3, ["........"], {});
      face(s, ["........", "LLL..DwL", ".....IWL", ".c....c.", "..mMm..."], {
        eye: "#7A4A2A",
        lash: "#2A1A1C",
        blush: "#E8706A",
      });
      s.stamp("head", "base", "front", 1, 4, ["aa", "LL"], {
        a: at(s.tone, 2),
        L: pin("#2A1A1C", 3),
      });
    },
  },
];
