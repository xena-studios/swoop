// School, preppy, formal, and clothes for work.

import {
  apron,
  at,
  backpack,
  belt,
  brimHat,
  bun,
  cape,
  cloth,
  face,
  glasses,
  hair,
  jacket,
  mixRamp,
  person,
  pin,
  plaid,
  plait,
  ramp,
  shirt,
  shoes,
  skirt,
  socks,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#F4F1EA");
const GOLD = ramp("#E0A93A");
const NAVY = ramp("#2C3A66");

export default [
  {
    id: "autumn-term",
    name: "Autumn Term",
    model: "classic",
    tags: ["school", "preppy", "girl"],
    draw(s) {
      person(s, TONE.peach);
      const mus = ramp("#DDA13C");
      shirt(s, WHITE, { neck: "high" });
      s.put("body", "base", 1, 9, cloth(mus, { tex: "cable" }));
      s.put("arms", "base", 0, 9, cloth(mus, { tex: "cable" }), { top: true });
      s.stamp("body", "base", "front", 1, 0, ["wwttww", "gwtTwg", ".gtTg.", "..gg.."], {
        w: at(WHITE, 1),
        t: at("#8E2F3C", 1),
        T: at("#8E2F3C", 3),
        g: at(mus, 4),
      });
      s.stamp("body", "outer", "front", 1, 0, ["ww..ww", ".w..w."], { w: at(WHITE, 0) });
      s.put("arms", "outer", 9, 9, WHITE);
      skirt(s, plaid("#7E3140", "#33304F", "#E2B768"), { waist: 9, len: 4, hem: cloth("#33304F") });
      socks(s, cloth("#33304F", { tex: "rib" }), { top: 5, cuff: cloth("#33304F", { lift: -1 }) });
      shoes(s, cloth("#6B3A28", { tex: "leather" }), { h: 2, sole: "#2A1C1E", strap: null });
      s.stamp("legs", "base", "front", 1, 10, ["gg"], { g: pin(GOLD, 1) });
      backpack(s, "#5A7258", { strap: "#7A4C34", pocket: "#5A7258" });
      const h = ramp("#A84E2C");
      hair(s, h, {
        part: 3,
        b: { f: "44433444", r: "88888888", l: "88888888" },
        o: { f: "53321235", r: "66677888", l: "66677888", k: "88888888" },
      });
      for (const x of [0, 6])
        plait(s, h, "body", "outer", "front", x, 0, 5, { tie: "#8E2F3C", mirror: x > 0 });
      s.stamp("head", "outer", "top", 0, 4, ["rrrrrrrr"], { r: at("#8E2F3C", 1) });
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, f === "right" ? 3 : 4, 0, ["r", "r", "R", "R"], {
          r: at("#8E2F3C", 2),
          R: at("#8E2F3C", 3),
        });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "fcf..fcf", "...oo..."], {
        eye: "#4F9A7C",
        brow: "#7A3520",
        lash: "#5A261E",
      });
    },
  },
  {
    id: "house-captain",
    name: "House Captain",
    model: "classic",
    tags: ["school", "preppy", "boy"],
    draw(s) {
      person(s, TONE.tan);
      const bl = ramp("#5A2440");
      shirt(s, WHITE, { neck: "v" });
      s.stamp(
        "body",
        "base",
        "front",
        2,
        0,
        ["wccw", "wtTw", ".tT.", ".yy.", ".tT.", ".tT.", ".yy.", ".tT."],
        { w: at(WHITE, 1), c: at(s.tone, 2), t: at(NAVY, 1), T: at(NAVY, 3), y: at(GOLD, 1) },
      );
      s.put("body", "base", 8, 11, cloth("#6E7484"));
      trousers(s, cloth("#6E7484", { tex: "fold", soft: 0.4 }), { len: 11, waist: 10 });
      jacket(s, cloth(bl, { soft: 0.5 }), {
        gap: "..XXXX..",
        sleeve: 10,
        edge: cloth(GOLD, { lift: 0.4 }),
      });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        ["lll--lll", "lLl--lLl", ".ll--ll.", "..l--l..", "..e--e.."],
        { l: at(bl, 1), L: at(bl, 0), e: at(GOLD, 2) },
      );
      s.stamp(
        "body",
        "outer",
        "front",
        5,
        4,
        ["gg", "GG"].map((r) => r),
        { g: pin(GOLD, 0), G: pin(GOLD, 3) },
      );
      s.stamp("body", "outer", "front", 2, 8, ["bbbb", "bGbb", "bbbb", "b..b"], {
        b: cloth(bl),
        G: pin(GOLD, 0),
      });
      s.put("arms", "outer", 9, 9, stripes([[GOLD, 1]]));
      s.put("arms", "base", 10, 10, WHITE);
      shoes(s, cloth("#30242A", { tex: "leather" }), { h: 2, sole: "#1A1418" });
      hair(s, "#30242A", {
        style: "straight",
        part: 5,
        b: { f: "44432222", r: "44445667", l: "44445667", k: "77777777" },
        o: { f: "43332100", r: "33333444", l: "33333444", k: "55555555" },
      });
      glasses(s, "#3A3440");
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "...nn...", "...mm..."], {
        eye: "#5A3A28",
        brow: "#2A1C1E",
      });
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        2,
        ["gggggg", "gnnyng", "gnyyyg", "gynnyg", ".gnng.", "..gg.."],
        { g: at(GOLD, 1), n: at(NAVY, 2), y: at(WHITE, 1) },
      );
      s.stamp("body", "outer", "back", 3, 9, ["dd", "dd", "dd"], { d: at(bl, 5) });
    },
  },
  {
    id: "argyle-vest",
    name: "Argyle",
    model: "classic",
    tags: ["preppy", "smart", "boy"],
    draw(s) {
      person(s, TONE.porcelain);
      const v = ramp("#5E8AA8");
      const dia = tile(["aabccb", "abbccc", "bbabcc", "babbbc", "abbbbb", "aabbcb"], {
        a: cloth("#EADDBE"),
        b: cloth(v),
        c: cloth("#2F4C74"),
      });
      shirt(s, cloth(WHITE, { tex: "fold" }), { neck: "high", cuff: cloth(WHITE, { lift: 1 }) });
      s.put("body", "base", 1, 10, dia);
      s.put("body", "base", 9, 10, cloth("#2F4C74", { tex: "rib" }));
      s.stamp("body", "base", "front", 1, 0, ["wwkkww", "ewwwwe", ".ewwe.", "..ee.."], {
        w: at(WHITE, 1),
        k: at("#B8493E", 3),
        e: at("#2F4C74", 2),
      });
      s.stamp("body", "outer", "front", 2, 0, ["rkkr", "R..R"], {
        r: at("#D3564A", 1),
        R: at("#D3564A", 3),
        k: at("#D3564A", 4),
      });
      s.stamp("body", "outer", "front", 1, 0, ["w....w"], { w: at(WHITE, 0) });
      trousers(s, cloth("#C7AE86"), { len: 10, waist: 11, cuff: cloth("#C7AE86", { lift: -1 }) });
      shoes(s, cloth("#8E4E34", { tex: "leather" }), { h: 2, sole: "#3E2824", toe: "#F0E4CC" });
      hair(s, "#E9C16E", {
        style: "straight",
        part: 2,
        b: { f: "33233444", r: "55556677", l: "55556677", k: "77777777" },
        o: { f: "21123444", r: "44445566", l: "44445566", k: "66666666" },
      });
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "fc.nn.cf", "...mm..."], {
        eye: "#4F86A8",
        brow: "#B4843E",
        lash: "#7A5434",
      });
      s.stamp("arms", "outer", "right", 1, 9, ["gG"], { g: pin(GOLD, 1), G: pin("#3A3440", 2) });
    },
  },
  {
    id: "court-side",
    name: "Court Side",
    model: "classic",
    tags: ["tennis", "sporty", "girl"],
    draw(s) {
      person(s, TONE.umber);
      const mint = ramp("#7CC9A8");
      shirt(s, cloth(WHITE, { soft: 0.5 }), { sleeve: 4, neck: "v", trim: mint });
      s.put("arms", "outer", 3, 3, cloth(mint));
      s.stamp("body", "base", "front", 5, 3, ["m"], { m: at(mint, 1) });
      s.put("body", "base", 7, 7, cloth(mint));
      skirt(s, cloth(WHITE, { tex: "pleat" }), { waist: 8, len: 4, hem: mint });
      socks(s, cloth(WHITE, { tex: "rib" }), { top: 8, cuff: mint });
      shoes(s, WHITE, { h: 2, sole: mint, toe: "#D8D5D0" });
      s.put("arms", "outer", 8, 9, cloth(WHITE, { tex: "fur" }));
      const h = ramp("#3C2723");
      hair(s, h, {
        style: "cornrow",
        b: { f: "22222222" },
        o: { f: "00000000", r: "00000000", l: "00000000", k: "00000000", top: false },
      });
      s.put("head", "outer", 1, 2, cloth(WHITE), { faces: ["front", "right", "left"] });
      s.stamp("head", "outer", "front", 0, 3, ["mmmmmmmm"], { m: at(mint, 2) });
      s.stamp("head", "outer", "front", 1, 4, ["MMMMMM"], { M: at(mint, 4) });
      s.stamp("head", "outer", "front", 1, 4, ["------"], {});
      s.stamp(
        "head",
        "outer",
        "back",
        2,
        1,
        [".tt.", "abca", "bcab", "cabc", "abca", "bcab", "cabc"],
        { t: at(mint, 1), a: at(h, 0), b: at(h, 2), c: at(h, 4) },
      );
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        0,
        ["acba", "bacb", "cbac", "acba", "bacb", ".ba.", ".tt.", ".c.."],
        { t: at(mint, 1), a: at(h, 0), b: at(h, 2), c: at(h, 4) },
      );
      face(s, ["........", "LwD..DwL", ".WI..IW.", "...nn...", "..oWWo.."], {
        eye: "#5B3620",
        brow: "#241614",
        lash: "#1A1012",
        lip: "#A84446",
      });
    },
  },
  {
    id: "quiet-library",
    name: "Quiet Library",
    model: "classic",
    tags: ["librarian", "cozy", "vintage"],
    draw(s) {
      person(s, TONE.rose);
      const ol = ramp("#6C7448");
      shirt(s, cloth("#F0E4CC", { tex: "fold" }), { neck: "high" });
      s.stamp("body", "outer", "front", 1, 0, ["wW..Ww", "w.kk.w", "..kK..", ".k..K."], {
        w: at("#FBF3E2", 0),
        W: at("#FBF3E2", 2),
        k: at("#7C2F36", 1),
        K: at("#7C2F36", 3),
      });
      s.put("body", "outer", 0, 0, cloth("#FBF3E2"), { faces: ["back"], top: true });
      skirt(
        s,
        tile("aabaac aabaac", {
          a: cloth("#8A5C40", { tex: "fold" }),
          b: cloth("#6C4432"),
          c: cloth("#C8925C"),
        }),
        { waist: 8, len: 8, hem: cloth("#6C4432") },
      );
      belt(s, "#4E2E28", { y: 8 });
      jacket(s, cloth(ol, { tex: "knit" }), {
        gap: "..XXXX..",
        to: 10,
        sleeve: 10,
        hem: cloth(ol, { tex: "rib", lift: 0.8 }),
        cuff: cloth(ol, { tex: "rib", lift: 0.8 }),
        pocket: ol,
      });
      s.stamp("body", "outer", "front", 0, 0, ["wW....Ww", "w......w"], {
        w: at("#FBF3E2", 0),
        W: at("#FBF3E2", 2),
      });
      s.stamp("arms", "outer", "right", 1, 5, ["pp", "pP"], {
        p: at("#8A5C40", 1),
        P: at("#8A5C40", 3),
      });
      socks(s, cloth("#3E3438"), { top: 6 });
      shoes(s, cloth("#7C2F36", { tex: "leather" }), { h: 2, sole: "#33201F" });
      const h = ramp("#8C8490");
      hair(s, h, {
        part: 4,
        b: { f: "44332334", r: "66667777", l: "66667777", k: "77777777" },
        o: { f: "43211134", r: "44445566", l: "44445566", k: "66666666" },
      });
      bun(s, h, 2, 0, { size: 4 });
      s.stamp("head", "outer", "back", 2, 0, ["abba", "bcab", "dbcd", ".dd."], {
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 3),
        d: at(h, 4),
      });
      s.stamp("head", "outer", "back", 1, 1, ["p....p"], { p: pin("#C8925C", 1) });
      glasses(s, "#7C2F36");
      s.stamp("head", "outer", "right", 1, 6, ["g..."], { g: at(GOLD, 1) });
      face(s, [".bb..bb.", ".wD..Dw.", ".WI..IW.", ".cx..xc.", "...oo..."], {
        eye: "#5E7E94",
        brow: "#6E6470",
        lash: "#4A3A42",
      });
    },
  },
  {
    id: "opening-night",
    name: "Opening Night",
    model: "classic",
    tags: ["formal", "suit", "elegant"],
    draw(s) {
      person(s, TONE.bronze);
      const v = ramp("#6A4E9E");
      shirt(s, cloth(WHITE, { tex: "fold", soft: 0.3 }), { neck: "high" });
      s.stamp("body", "base", "front", 3, 3, ["k.", "..", "k.", "..", "k."], {
        k: pin("#26202E", 2),
      });
      s.put("body", "base", 8, 9, cloth("#26202E", { tex: "satin" }));
      trousers(s, cloth("#46425E", { soft: 0.6 }), {
        len: 11,
        waist: 10,
        stripe: { c: at("#5A4E70", 1), w: 1 },
      });
      shoes(s, cloth("#26202E", { tex: "leather" }), { h: 2, sole: "#141018" });
      jacket(s, cloth(v, { tex: "satin", soft: 0.5 }), { gap: "..XXXX..", sleeve: 10 });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        [
          ".ll--ll.",
          ".lL--Ll.",
          ".lL--Ll.",
          ".lL--Ll.",
          "..l--l..",
          "..lL.l..",
          "..vkvv..",
          "..vvvv..",
        ],
        { l: at("#26202E", 1), L: at("#26202E", 3), v: cloth(v), k: pin(GOLD, 1) },
      );
      s.stamp("body", "outer", "front", 2, 0, ["rkkr", "R--R"], {
        r: at("#26202E", 0),
        R: at("#26202E", 2),
        k: at("#26202E", 4),
      });
      s.stamp("body", "outer", "front", 6, 3, ["w"], { w: pin("#F2B8C6", 1) });
      s.put("arms", "base", 10, 10, WHITE);
      hair(s, "#2A1E20", {
        style: "coily",
        b: { f: "22222222", r: "33333334", l: "33333334", k: "55555555" },
        o: { f: "33333333", r: "22222222", l: "22222222", k: "22222222" },
      });
      s.put("head", "base", 3, 5, cloth(mixRamp(s.tone, "#2A1E20", 0.7)), {
        faces: ["right", "left"],
        x0: -8,
        x1: -5,
      });
      face(s, ["BBB..BBB", ".WD..DW.", ".xI..Ix.", "X..nn..X", "X.XmmX.X"], {
        eye: "#4A2A1A",
        brow: "#1C1216",
        pal: { X: at(mixRamp(s.tone, "#2A1E20", 0.6), 2) },
      });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        1,
        [
          "l..ll..l",
          ".l.ll.l.",
          "..l..l..",
          "...ll...",
          "l..ll..l",
          ".l....l.",
          "..l..l..",
          "...dd...",
          "...dd...",
          "...dd...",
        ],
        { l: at("#8E74C4", 1), d: at(v, 5) },
      );
    },
  },
  {
    id: "waltz-gown",
    name: "Last Waltz",
    model: "slim",
    tags: ["formal", "gown", "elegant"],
    draw(s) {
      person(s, TONE.honey);
      const e = ramp("#1F7A66");
      const sat = cloth(e, { tex: "satin", soft: 0.8 });
      shirt(s, sat, { sleeve: 0, neck: "crew" });
      s.put(
        "arms",
        "base",
        0,
        9,
        tile("ab ba", {
          a: at(mixRamp(TONE.honey, e, 0.35), 2),
          b: at(mixRamp(TONE.honey, e, 0.6), 2),
        }),
        { top: true },
      );
      s.put("arms", "outer", 0, 1, sat, { top: true });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["g..gg..g", ".g.gg.g.", "..gyyg..", ".g.gg.g.", "g..gg..g"],
        { g: at(GOLD, 2), y: pin(GOLD, 0) },
      );
      s.put("body", "base", 7, 7, GOLD);
      skirt(s, cloth(e, { tex: "fold", soft: 0.9 }), { waist: 8, len: 12, hem: GOLD });
      s.stamp("legs", "outer", "front", 0, 6, ["..g.", "g...", "..g.", ".g.g", "g.g."], {
        g: at(GOLD, 1),
      });
      s.stamp("legs", "outer", "right", 0, 6, [".g..", "...g", "g...", ".g.g", "g.g."], {
        g: at(GOLD, 2),
      });
      s.stamp("legs", "outer", "back", 0, 6, ["..g.", "g...", "..g.", ".g.g", "g.g."], {
        g: at(GOLD, 2),
      });
      shoes(s, cloth(GOLD), { h: 1 });
      const h = ramp("#241C24");
      hair(s, h, {
        part: 5,
        b: { f: "44433223", r: "66667777", l: "66667777" },
        o: { f: "54321001", r: "44445566", l: "44445566", k: "77777777" },
        body: { f: "00000000" },
      });
      bun(s, h, 2, 1, { size: 4 });
      s.stamp("head", "outer", "back", 2, 1, ["gyyg", "abba", "bcab", "abcb", ".cb."], {
        g: at(GOLD, 2),
        y: pin(GOLD, 0),
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 4),
      });
      s.stamp("head", "outer", "right", 3, 6, ["g", "y"], {
        g: pin(GOLD, 1),
        y: pin("#7FE0C4", 1),
      });
      s.stamp("head", "outer", "left", 4, 6, ["g", "y"], { g: pin(GOLD, 1), y: pin("#7FE0C4", 1) });
      face(s, [".bb..bb.", "LLD..DLL", ".WI..IW.", ".c....c.", "...oo..."], {
        eye: "#4E7A4E",
        brow: "#2A1E22",
        lash: "#1C141A",
        lip: "#C03A44",
      });
    },
  },
  {
    id: "pocket-watch",
    name: "Pocket Watch",
    model: "classic",
    tags: ["vintage", "formal", "steampunk"],
    draw(s) {
      person(s, TONE.sand);
      const br = ramp("#7E5238");
      const vest = tile("aab aab cab", {
        a: cloth("#8C3E3A", { tex: "satin", soft: 0.3 }),
        b: at("#8C3E3A", 4),
        c: at("#C98A5A", 2),
      });
      shirt(s, cloth("#EFE4CE", { tex: "fold" }), { neck: "high" });
      s.put("arms", "outer", 4, 4, cloth("#4A3430"));
      s.put("arms", "base", 8, 10, cloth("#5A3A2C", { tex: "leather" }));
      s.stamp("arms", "outer", "right", 1, 8, ["gG", "Gg"], { g: pin(GOLD, 0), G: pin(GOLD, 2) });
      s.put("body", "base", 1, 10, vest);
      s.stamp("body", "base", "front", 2, 0, ["wttw", "wtTw", ".Tt.", "..t."], {
        w: at("#EFE4CE", 1),
        t: at("#3E6A72", 1),
        T: at("#3E6A72", 3),
      });
      s.stamp("body", "outer", "front", 3, 4, ["b", ".", "b", ".", "b"], { b: pin(GOLD, 1) });
      s.stamp("body", "outer", "front", 4, 6, ["g...", ".g.g", "..g."], { g: pin(GOLD, 1) });
      s.stamp("body", "outer", "front", 5, 8, ["oO", "wo"], {
        o: pin(GOLD, 1),
        O: pin(GOLD, 3),
        w: pin("#FBF6E6", 0),
      });
      trousers(s, plaid("#6E5A48", "#4E3E36", "#A98A62"), { len: 8, waist: 11 });
      shoes(s, cloth(br, { tex: "leather" }), {
        h: 5,
        cuff: "#A8744A",
        lace: "#2E1E1C",
        sole: "#2E1E1C",
      });
      hair(s, "#5A3A2A", {
        style: "wavy",
        part: 2,
        b: { f: "32233344", r: "55556777", l: "55556777" },
        o: { f: "00000443", r: "00045666", l: "00045666", k: "77777777", top: false },
      });
      brimHat(s, cloth("#4E3A36", { soft: 0.5 }), { crown: 2, band: "#8C3E3A" });
      s.stamp("head", "outer", "front", 1, 1, ["gkgGkG"], {
        g: pin(GOLD, 1),
        G: pin(GOLD, 3),
        k: pin("#9FE0E0", 1),
      });
      face(s, ["BB...BB.", ".WD..DW.", ".WI..IW.", "..HHHH..", "...mm..."], {
        eye: "#4E7E88",
        brow: "#4A2C20",
        pal: { H: at("#5A3A2A", 2) },
      });
    },
  },
  {
    id: "young-queen",
    name: "Young Queen",
    model: "slim",
    tags: ["royal", "fantasy", "crown"],
    draw(s) {
      person(s, TONE.ebony);
      const ind = ramp("#33397E");
      const sil = ramp("#C9CEDC");
      const vel = cloth(ind, { tex: "satin", soft: 0.8 });
      shirt(s, vel, { neck: "square", trim: sil, sleeve: 10 });
      s.stamp("arms", "base", "right", 1, 1, ["ss", "..", "s.", ".s", "s.", ".s", "s."], {
        s: at(sil, 1),
      });
      s.put("arms", "outer", 8, 9, tile("ssss i.i.", { s: sil, i: vel }));
      s.stamp("body", "base", "front", 2, 3, ["s..s", ".ss.", ".pp.", ".ss.", "s..s"], {
        s: at(sil, 1),
        p: pin("#F06A9A", 1),
      });
      skirt(s, cloth(ind, { tex: "fold" }), { waist: 8, len: 11, hem: sil });
      s.stamp("legs", "outer", "front", 3, 0, new Array(10).fill("l"), { l: at("#8F9AE0", 1) });
      s.stamp("legL", "outer", "front", 0, 0, new Array(10).fill("L"), { L: at("#8F9AE0", 2) });
      belt(s, sil, { y: 8, buckle: "#F06A9A" });
      const ermine = tile("wwww wwkw wwww kwww", { w: WHITE, k: at("#2A2730", 2) });
      cape(s, cloth("#7A2450", { tex: "fold", soft: 0.8 }), {
        len: 11,
        edge: ermine,
        shoulders: 2,
        clasp: "#C9CEDC",
      });
      s.put("body", "outer", 0, 1, ermine, { faces: ["back", "left", "right"], top: true });
      s.put("arms", "outer", 0, 1, ermine, { top: true });
      shoes(s, sil, { h: 2 });
      const h = ramp("#3E2B2C");
      hair(s, h, {
        style: "coily",
        b: { f: "33222233" },
        o: { f: "44000044", r: "00888888", l: "00888888", k: "88888888", top: true },
        body: { f: "32000023", k: "00000000" },
      });
      s.put(
        "head",
        "outer",
        1,
        2,
        tile("ssss sbsp", { s: at(sil, 1), b: pin("#8F9AE0", 1), p: pin("#F06A9A", 1) }),
      );
      s.put(
        "head",
        "outer",
        0,
        0,
        tile("s-S-", { s: at(sil, 0), S: at(sil, 1), "-": cloth(h, { lift: 1 }) }),
      );
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", "...nn...", "...oO..."], {
        eye: "#6A4A2A",
        brow: "#1A1214",
        lash: "#140E12",
        lip: "#9C3450",
        white: "#F6EEE4",
      });
    },
  },
  {
    id: "corner-bakery",
    name: "Corner Bakery",
    model: "classic",
    tags: ["baker", "chef", "work"],
    draw(s) {
      person(s, TONE.olive);
      shirt(
        s,
        stripes([
          [WHITE, 1],
          ["#7FA3C4", 1],
        ]),
        { sleeve: 6, neck: "crew" },
      );
      s.put("arms", "outer", 5, 5, WHITE);
      trousers(s, cloth("#4A4650"), { len: 10 });
      shoes(s, cloth("#8A5A40"), { h: 2, sole: "#F0E8DA" });
      apron(s, cloth("#F0D9B0", { soft: 0.7 }), {
        bib: 2,
        len: 5,
        strap: "#C99A62",
        pocket: "#C99A62",
      });
      s.stamp("body", "outer", "front", 2, 3, [".bb.", "bBbB", "bbBb"], {
        b: at("#D98E44", 1),
        B: at("#D98E44", 3),
      });
      s.stamp("legs", "outer", "front", 0, 1, ["..w.", "w...", ".w.."], { w: at("#FFFDF6", 0) });
      s.stamp("arms", "base", "right", 1, 7, ["w..", ".ww", "w.."], { w: at("#FFFDF6", 1) });
      hair(s, "#6A4630", {
        style: "curly",
        b: { f: "33333333", r: "44445566", l: "44445566", k: "66666666" },
        o: { f: "00000000", r: "00033444", l: "00033444", k: "55555555", top: false },
      });
      s.put("head", "outer", 0, 1, cloth(WHITE, { tex: "fold", soft: 0.8 }), { top: true });
      s.put("head", "outer", 2, 2, cloth(WHITE, { lift: 0.8 }));
      s.stamp(
        "head",
        "outer",
        "top",
        1,
        1,
        ["w.WWw.", ".WwwW.", "W.wWww", "wW..Ww", ".wWWw.", "w.ww.W"],
        { w: at("#FFFDF6", 0), W: at(WHITE, 3) },
      );
      face(s, ["BB....BB", ".WD..DW.", ".WI..IW.", "HHHnnHHH", ".HmmmmH."], {
        eye: "#6A4A2C",
        brow: "#4E3022",
        pal: { H: at("#6A4630", 2) },
      });
    },
  },
  {
    id: "head-chef",
    name: "Head Chef",
    model: "classic",
    tags: ["chef", "work", "food"],
    draw(s) {
      person(s, TONE.porcelain);
      const tom = ramp("#D9402E");
      shirt(s, cloth(WHITE, { tex: "fold", soft: 0.5 }), { neck: "high" });
      s.put("body", "outer", 0, 0, cloth(WHITE), { top: true });
      s.stamp("body", "outer", "front", 2, 0, ["rRrR", ".rr.", ".R.."], {
        r: at(tom, 1),
        R: at(tom, 3),
      });
      s.stamp("body", "base", "front", 1, 3, ["b...b.", "....l.", "b...b.", "....l.", "b...b."], {
        b: pin("#3A3A44", 2),
        l: at(WHITE, 4),
      });
      s.put("arms", "outer", 9, 10, cloth(WHITE, { lift: 0.4 }));
      s.put("arms", "outer", 9, 9, cloth(tom));
      trousers(s, tile("ab ba", { a: "#4A4C5A", b: "#8E909C" }), { len: 10, waist: 11 });
      s.put("legs", "outer", 0, 3, cloth(WHITE, { tex: "fold" }), {
        faces: ["front", "right", "left"],
      });
      s.put("body", "outer", 9, 11, cloth(WHITE, { tex: "fold", lift: 0.4 }), {
        faces: ["front", "right", "left"],
      });
      s.put("body", "outer", 9, 9, cloth("#D8D2C6"));
      s.stamp("body", "outer", "left", 1, 9, ["tt", "tT", "Tt", "T."], {
        t: at(tom, 1),
        T: at(tom, 3),
      });
      shoes(s, cloth("#33313C", { tex: "leather" }), { h: 2 });
      const h = ramp("#4A2E3A");
      hair(s, h, {
        part: 5,
        b: { f: "33333333", r: "66666777", l: "66666777" },
        o: { f: "00000500", r: "00055566", l: "00055566", k: "77777777", top: false },
      });
      s.stamp("head", "outer", "front", 0, 3, ["ab....ba", "a......b"], {
        a: at(h, 1),
        b: at(h, 3),
      });
      s.stamp("head", "outer", "back", 2, 4, ["abba", "bcab", "dbcd", ".dd."], {
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 3),
        d: at(h, 4),
      });
      s.put("head", "outer", 0, 1, cloth(WHITE, { tex: "pleat" }), { top: true });
      s.put("head", "outer", 2, 2, cloth(WHITE, { lift: 0.3, fall: 0 }));
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".c....c.", "...oo..."], {
        eye: "#8A5638",
        brow: "#3A2230",
        lash: "#33202A",
      });
    },
  },
  {
    id: "village-doctor",
    name: "Village Doctor",
    model: "classic",
    tags: ["doctor", "work", "kind"],
    draw(s) {
      person(s, TONE.tan);
      const scrub = ramp("#4FA0A4");
      shirt(s, cloth(scrub, { soft: 0.5 }), { neck: "v" });
      trousers(s, cloth(scrub, { tex: "fold", soft: 0.4 }), { len: 10, waist: 10 });
      jacket(s, cloth(WHITE, { tex: "fold", soft: 0.4 }), {
        gap: "..XXXX..",
        sleeve: 10,
        tails: 5,
        collar: ["ccc..ccc", ".cc..cc.", "..c..c.."],
        collarC: "#FFFFFF",
      });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        5,
        ["......p.", "wwx..wpw", "sss..sss"].map((r) => r),
        { p: pin("#E0604E", 1), w: at(WHITE, 0), x: at(WHITE, 3), s: at(WHITE, 4) },
      );
      s.stamp("body", "outer", "front", 2, 0, ["g..g", "g..g", "g..g", "gggg", "..g.", "..o."], {
        g: pin("#3E4454", 1),
        o: pin("#C9CEDC", 0),
      });
      s.stamp("body", "outer", "back", 2, 0, [".gg."], { g: pin("#3E4454", 1) });
      s.stamp("body", "outer", "back", 2, 8, ["wwww", "s..s"], {
        w: at(WHITE, 3),
        s: at(WHITE, 4),
      });
      shoes(s, WHITE, { h: 2, sole: scrub });
      const h = ramp("#2E2226");
      hair(s, h, {
        part: 4,
        b: { f: "44432344", r: "77778888", l: "77778888" },
        o: { f: "43321234", r: "55667788", l: "55667788", k: "88888888" },
        body: { k: "00000000" },
      });
      s.stamp("head", "outer", "back", 2, 3, ["tTTt"], {
        t: at("#E0604E", 1),
        T: at("#E0604E", 3),
      });
      s.stamp("body", "outer", "back", 2, 0, ["abca", "bacb", "abca", ".acb", ".bc.", "..a."], {
        a: at(h, 0),
        b: at(h, 2),
        c: at(h, 4),
      });
      glasses(s, "#C9A24A");
      face(s, [".bb..bb.", ".wD..Dw.", ".WI..IW.", "...nn...", "...oO..."], {
        eye: "#5E3E28",
        brow: "#33242A",
        lash: "#231820",
      });
    },
  },
];
