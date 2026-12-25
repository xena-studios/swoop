// Fantasy folk.

import {
  apron,
  at,
  belt,
  bow,
  brimHat,
  cape,
  cloth,
  face,
  gloves,
  hair,
  hood,
  mixRamp,
  person,
  pin,
  plait,
  ramp,
  scarf,
  shirt,
  shoes,
  skirt,
  socks,
  sprinkle,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#F2EEE6");
const GOLD = ramp("#E0A93A");
const STEEL = ramp("#97A0B4");

/** Long pointed ears on the outer layer, sweeping back from the face. */
const elfEars = (s) => {
  const e = { e: at(s.tone, 0), m: at(s.tone, 2), x: at(s.tone, 4) };
  s.stamp("head", "outer", "right", 1, 2, ["e.....", ".ee...", ".mxee.", "..mme."], e);
  s.stamp("head", "outer", "left", 1, 2, [".....e", "...ee.", ".eexm.", ".emm.."], e);
};

export default [
  {
    id: "thicket-scout",
    name: "Thicket Scout",
    model: "classic",
    tags: ["elf", "fantasy", "forest"],
    draw(s) {
      person(s, TONE.sand);
      const lf = ramp("#5E7F3C");
      const lea = ramp("#8A5A38");
      shirt(s, cloth("#D9CDA8", { tex: "fold" }), { neck: "v", sleeve: 8 });
      s.put("body", "base", 2, 9, cloth(lea, { tex: "leather" }));
      s.stamp("body", "base", "front", 2, 2, ["d..d", ".ss.", ".sS.", ".ss.", ".Ss.", ".ss."], {
        d: at(lea, 4),
        s: at("#E9D9A8", 1),
        S: at("#E9D9A8", 3),
      });
      s.put("arms", "base", 7, 10, cloth(lea, { tex: "leather" }));
      s.stamp(
        "arms",
        "outer",
        "right",
        1,
        7,
        ["s.s", ".s.", "s.s"].map((r) => r.slice(0, 3)),
        { s: at("#E9D9A8", 2) },
      );
      const leaf = tile(["aAab", "bAbB", ".b.B"], {
        a: at(lf, 0),
        A: at(lf, 2),
        b: at(lf, 1),
        B: at(lf, 3),
      });
      s.put("body", "outer", 0, 2, leaf, { top: true });
      s.stamp("body", "outer", "front", 2, 0, ["----", "----", "----"], {});
      s.put("arms", "outer", 0, 2, leaf, { top: true });
      skirt(
        s,
        tile(["aAbB", "aAbB", "AabB", "a.bB", "..b."], {
          a: at(lf, 1),
          A: at(lf, 2),
          b: at(lf, 2),
          B: at(lf, 4),
        }),
        { waist: 10, len: 5, under: false },
      );
      trousers(s, cloth("#4E4A34"), { len: 7, waist: 12 });
      belt(s, "#5A3826", { y: 9 });
      shoes(s, cloth("#6E4A30", { tex: "leather" }), { h: 6, cuff: lf, lace: "#E9D9A8" });
      s.stamp(
        "body",
        "outer",
        "back",
        4,
        0,
        ["f.f.", "F.fF", "qqqq", "pqqr", "pqqr", "pqqr", ".pqr", ".pq."],
        { f: at("#E8E2D0", 0), F: at("#C24A3A", 1), p: at(lea, 1), q: at(lea, 2), r: at(lea, 4) },
      );
      const h = ramp("#E2C27A");
      hair(s, h, {
        part: 4,
        b: { f: "44322344", r: "77888888", l: "77888888" },
        o: { f: "53000035", r: "66667888", l: "66667888", k: "88888888" },
        body: { k: "8aaa0000" },
      });
      plait(s, h, "body", "outer", "front", 0, 0, 6, { tie: lf });
      elfEars(s);
      s.stamp("head", "outer", "front", 3, 1, ["ll", ".g"], { l: at(lf, 1), g: pin("#7FE0B0", 1) });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", "f.c..c.f", "...oo..."], {
        eye: "#5AA04E",
        brow: "#A8803E",
        lash: "#4A3424",
      });
    },
  },
  {
    id: "old-oak-spirit",
    name: "Old Oak",
    model: "classic",
    tags: ["spirit", "forest", "nature"],
    draw(s) {
      const bark = ramp("#7E6248");
      const moss = ramp("#7FA046");
      const w = cloth(bark, {
        tex: (c) =>
          (Math.sin(c.x * 2.1 + Math.sin(c.y * 0.6) * 1.2) > 0.3 ? 1.1 : -0.4) +
          ((c.x * 5 + c.y * 3) % 11 === 0 ? 1.2 : 0),
        fold: 0,
      });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, w, { top: true, bottom: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        [".oo..oo.", "okkookko", "oyKoOyKo", ".oo.O.oo", "..okkko.", "...ooo.."],
        {
          o: at(bark, 1),
          O: at(bark, 0),
          k: pin("#2A2420", 4),
          y: pin("#F9E27A", 0),
          K: pin("#E8A63C", 1),
        },
      );
      s.stamp("body", "base", "front", 2, 3, [".oOo", "oOkO", "okkO", "OkOo", ".Oo."], {
        o: at(bark, 4),
        O: at(bark, 1),
        k: pin("#2A2420", 3),
      });
      s.stamp("body", "base", "front", 4, 5, ["y"], { y: pin("#F9E27A", 0) });
      const leaf = (dense) => (c) => {
        const n = Math.sin(c.x * 1.9 + c.y * 2.7) + Math.cos(c.y * 1.3 - c.x * 0.8);
        return n > dense
          ? {
              r: (c.x + c.y * 3) % 9 === 0 ? ramp("#E0A23E") : moss,
              i: 1 + ((c.x * 3 + c.y * 5 + 60) % 4),
            }
          : null;
      };
      s.put("head", "outer", 0, 1, leaf(-1.4), { top: true });
      s.put("head", "outer", 2, 3, leaf(0.4));
      s.put("head", "outer", 4, 7, leaf(0.7), { faces: ["back", "right", "left"] });
      s.put("body", "outer", 0, 2, leaf(-0.4), { top: true });
      s.put("arms", "outer", 0, 2, leaf(-0.6), { top: true });
      s.put("arms", "outer", 3, 9, leaf(1.1));
      s.put("legs", "outer", 7, 11, leaf(0.7), { bottom: true });
      s.stamp("head", "outer", "front", 1, 1, ["f....."], { f: at("#F2B8D0", 0) });
      s.stamp("body", "outer", "back", 2, 4, ["mm..", "MMm.", "..mm"], {
        m: at("#E8D9B0", 1),
        M: at("#C98A5A", 2),
      });
    },
  },
  {
    id: "teacup-witch",
    name: "Teacup Witch",
    model: "slim",
    tags: ["witch", "fantasy", "cozy"],
    draw(s) {
      person(s, TONE.porcelain);
      const pl = ramp("#6A4A86");
      const mus = ramp("#E0A848");
      shirt(s, cloth(pl, { tex: "fold", soft: 0.8 }), { neck: "high", sleeve: 10 });
      s.stamp("body", "outer", "front", 0, 0, ["wWw..wWw", ".w.oO.w.", "...Oo..."], {
        w: at(WHITE, 0),
        W: at(WHITE, 2),
        o: at(mus, 1),
        O: at(mus, 3),
      });
      s.stamp("body", "outer", "back", 0, 0, ["wWwWwWwW", ".w.w.w.w"], {
        w: at(WHITE, 0),
        W: at(WHITE, 2),
      });
      skirt(
        s,
        sprinkle(cloth(pl, { tex: "fold" }), [at(mus, 1), at("#F6E6A8", 0)], { every: 6, seed: 4 }),
        { waist: 8, len: 8, hem: mus },
      );
      s.stamp("body", "outer", "front", 1, 7, [".aaaa.", "aaaaaa", "aabbaa", "aaaaaa", "aaaaaa"], {
        a: cloth(WHITE, { soft: 0.6 }),
        b: at(mus, 1),
      });
      s.stamp("legs", "outer", "front", 0, 0, [".aaa", ".aaa", ".aaA", ".A.A"], {
        a: cloth(WHITE),
        A: at(WHITE, 3),
      });
      s.put("body", "outer", 7, 7, cloth("#4A3260"));
      bow(s, "#4A3260", "body", "outer", "back", 2, 7, { big: true });
      s.put("arms", "outer", 8, 9, tile("wWwW", { w: at(WHITE, 0), W: at(WHITE, 2) }));
      socks(
        s,
        stripes([
          ["#3E3450", 1],
          [mus, 1],
        ]),
        { top: 5 },
      );
      shoes(s, cloth("#4A3038", { tex: "leather" }), { h: 3, lace: mus });
      const h = ramp("#C2562E");
      hair(s, h, {
        style: "wavy",
        part: 3,
        b: { f: "44433444" },
        o: { f: "00000000", r: "00088888", l: "00088888", k: "88888888", top: false },
        body: { f: "8a0000b9", r: "6677", l: "6677", k: "899aa998" },
      });
      const hat = cloth("#4A3660", { soft: 0.8 });
      brimHat(s, hat, { crown: 2, band: mus, brimMat: cloth("#4A3660", { lift: -0.8 }) });
      s.stamp("head", "outer", "front", 0, 1, ["....gGg.", "BBBBBBBB"], {
        g: at("#86B05A", 1),
        G: at("#F2B8D0", 1),
        B: cloth("#4A3660", { lift: -0.8 }),
      });
      s.stamp("head", "outer", "front", 0, 3, ["ab....ba", "b......b"], {
        a: at(h, 1),
        b: at(h, 2),
      });
      s.stamp("head", "outer", "top", 2, 2, ["hhhh", "hHHs", "hHds", "hsss"], {
        h: at("#4A3660", 0),
        H: at("#4A3660", 1),
        s: at("#4A3660", 3),
        d: at("#4A3660", 5),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "fcf..fcf", "...oo..."], {
        eye: "#5E9A5A",
        brow: "#8E3E22",
        lash: "#5A2A22",
      });
    },
  },
  {
    id: "moon-acolyte",
    name: "Moon Acolyte",
    model: "classic",
    tags: ["fantasy", "mage", "moon"],
    draw(s) {
      person(s, TONE.cocoa);
      const mid = ramp("#2F3C6E");
      const sil = ramp("#C8D3EA");
      shirt(s, cloth(sil, { tex: "fold" }), { neck: "high", sleeve: 10 });
      trousers(s, cloth(sil, { tex: "fold", lift: 0.6 }), { len: 12 });
      shoes(s, cloth("#8E7A5A"), { h: 1 });
      const robe = (c) =>
        (c.x * 7 + c.y * 5 + 80) % 23 === 0
          ? { r: sil, i: 0 }
          : cloth(mid, { tex: "fold", soft: 0.8 })(c);
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        [
          "mm....mm",
          "mm....mm",
          "mmm..mmm",
          ".mmmmmm.",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
          "..mmmm..",
        ],
        { m: robe },
      );
      s.stamp("body", "outer", "front", 2, 3, [".ss.", "s..s", "s...", "s..s", ".ss."], {
        s: pin(sil, 0),
      });
      s.put("body", "outer", 0, 11, robe, { faces: ["back"], top: true });
      s.stamp("body", "outer", "back", 2, 3, [".ss.", "s..s", "s...", "s..s", ".ss."], {
        s: pin(sil, 0),
      });
      s.stamp("legR", "outer", "front", 2, 0, new Array(9).fill("mm").concat(["ss"]), {
        m: robe,
        s: sil,
      });
      s.stamp("legL", "outer", "front", 0, 0, new Array(9).fill("mm").concat(["ss"]), {
        m: robe,
        s: sil,
      });
      s.put("legs", "outer", 0, 8, robe, { faces: ["back"] });
      s.put("legs", "outer", 9, 9, sil, { faces: ["back"] });
      s.put("arms", "outer", 0, 2, robe, { top: true });
      s.put("arms", "outer", 3, 3, sil);
      s.put("arms", "outer", 9, 10, tile("mmmm ssss", { m: robe, s: sil }, { oy: 1 }));
      belt(s, "#8E7A5A", { y: 9, layer: "outer" });
      const h = ramp("#DCD8E6");
      hair(s, h, {
        style: "locs",
        b: { f: "33333333", r: "77888888", l: "77888888" },
        o: { f: "40000004", r: "66778888", l: "66778888", k: "88888888", top: false },
        body: { k: "57867685", f: "40000004" },
      });
      s.put("head", "outer", 1, 1, cloth("#8E7A5A"));
      s.stamp("head", "outer", "front", 2, 0, [".ss.", "s.ys", ".ss."], {
        s: pin(sil, 0),
        y: pin("#F6E9A8", 0),
      });
      face(s, ["BB....BB", ".WD..DW.", ".WI..IW.", "...nn...", "...mm..."], {
        eye: "#7FA8E0",
        brow: "#B8B2C4",
        white: "#FAF6F0",
      });
    },
  },
  {
    id: "roadside-bard",
    name: "Roadside Bard",
    model: "classic",
    tags: ["fantasy", "bard", "music"],
    draw(s) {
      person(s, TONE.olive);
      const red = ramp("#C24632");
      const tl = ramp("#2E8088");
      const half = (c) => {
        const mid =
          c.part === "body"
            ? c.face === "front"
              ? c.fx < 4
              : c.face === "back"
                ? c.fx >= 4
                : c.face === "right"
            : c.part.endsWith("R");
        return cloth(mid ? red : tl, { tex: "fold", soft: 0.8 })(c);
      };
      const inv = (c) => {
        const r = c.part.endsWith("R");
        return cloth(r ? tl : red, { tex: "fold", soft: 0.6 })(c);
      };
      shirt(s, half, { neck: "high", sleeve: 11 });
      s.put("arms", "outer", 0, 3, tile("rywy rywy ryry yyyy", { r: half, y: GOLD, w: half }), {
        top: true,
      });
      skirt(s, half, { waist: 9, len: 2, under: false });
      s.put("legs", "outer", 2, 2, tile("h.", { h: half }));
      trousers(s, inv, { len: 10, waist: 12 });
      belt(s, "#5A3A2C", { y: 8 });
      s.stamp("body", "outer", "front", 0, 0, ["wWwWwWwW", ".w.w.w.w"], {
        w: at(WHITE, 0),
        W: at(WHITE, 2),
      });
      s.stamp("body", "outer", "back", 0, 0, ["wWwWwWwW", ".w.w.w.w"], {
        w: at(WHITE, 0),
        W: at(WHITE, 2),
      });
      s.stamp("body", "outer", "front", 3, 3, ["g", ".", "g", ".", "g"], { g: pin(GOLD, 0) });
      shoes(s, cloth("#7A4E32", { tex: "leather" }), { h: 2, cuff: "#A8744A" });
      const lu = ramp("#B87A42");
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        1,
        ["....kk", "....kk", "..lls.", ".llsl.", "llkkll", "lkkksL", "llkslL", ".lsLL.", "..LL.."],
        { k: at("#3A2622", 3), l: at(lu, 1), L: at(lu, 3), s: at("#F2E6C8", 0) },
      );
      for (let i = 0; i < 6; i++)
        s.stamp("body", "outer", "front", 1 + i, 2 + i, ["s"], { s: at("#5A3A2C", 2) });
      hair(s, "#6E4A2C", {
        style: "wavy",
        part: 5,
        b: { f: "33322234", r: "66667777", l: "66667777" },
        o: { f: "00000324", r: "00566677", l: "00566677", k: "88888888", top: false },
        body: { k: "01111110" },
      });
      s.put("head", "outer", 0, 1, cloth(red, { tex: "satin" }), { top: true });
      s.put("head", "outer", 2, 2, cloth(tl), { t0: 1, t1: 4 });
      s.stamp("head", "outer", "left", 0, 0, ["ffw...", ".fFwww", "..FFf.", "....ff"], {
        f: at("#F6EAC8", 1),
        F: at("#F6EAC8", 3),
        w: at("#FFFFFF", 1),
      });
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "..cnnc..", "HmmmmH.."], {
        eye: "#3E8A7C",
        brow: "#4E321E",
        pal: { H: at("#6E4A2C", 2) },
      });
    },
  },
  {
    id: "bottle-alchemist",
    name: "Bottle Alchemist",
    model: "classic",
    tags: ["alchemist", "fantasy", "science"],
    draw(s) {
      person(s, TONE.bronze);
      const lea = ramp("#6E4632");
      const cream = ramp("#E9DBBE");
      shirt(s, cloth(cream, { tex: "fold" }), { neck: "high", sleeve: 8 });
      s.put("arms", "outer", 6, 7, cloth(cream, { lift: 0.8 }));
      gloves(s, cloth(lea, { tex: "leather" }), { from: 8, cuff: null });
      trousers(s, cloth("#50614A"), { len: 7, waist: 9 });
      shoes(s, cloth("#4E342C", { tex: "leather" }), {
        h: 6,
        cuff: "#8A5E40",
        cuffRows: 2,
        sole: "#2A1C1E",
      });
      apron(s, cloth(lea, { tex: "leather", soft: 0.8 }), { bib: 1, len: 5, strap: "#8A5E40" });
      s.stamp("legs", "outer", "front", 0, 1, ["d...", ".d..", "...."], { d: at("#7FD06A", 2) });
      const vial = (x, c) =>
        s.stamp("body", "outer", "front", x, 6, ["k", "g", "c", "C"], {
          k: at("#C99A62", 1),
          g: pin("#E8F6F0", 0),
          c: pin(c, 1),
          C: pin(c, 3),
        });
      s.stamp("body", "outer", "front", 0, 8, ["bbbbbbbb"], { b: at("#3E2822", 3) });
      vial(1, "#5CE07A");
      vial(3, "#E85AA0");
      vial(5, "#5AB6F0");
      s.stamp("body", "outer", "back", 2, 7, ["kkkk"], { k: at("#3E2822", 2) });
      scarf(s, cloth("#C8763A", { tex: "knit" }), { end: 0, rows: 1 });
      const h = ramp("#44506E");
      hair(s, h, {
        part: 3,
        b: { f: "44333444", r: "77788888", l: "77788888" },
        o: { f: "54222345", r: "66677788", l: "66677788", k: "88888888" },
      });
      s.stamp("head", "outer", "back", 5, 3, ["acb", "bac", "abc"], {
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 4),
      });
      s.put("head", "outer", 1, 2, cloth("#5A3A2E"));
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        1,
        ["kgGgkgGg", "kGcCkGcC"].map((r) => `${r.slice(0, 4)}${r.slice(4)}`),
        {
          k: at("#5A3A2E", 3),
          g: at(GOLD, 1),
          G: at(GOLD, 2),
          c: pin("#9FF0D0", 0),
          C: pin("#4EB89A", 2),
        },
      );
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".cknn.c.", "...oO..."], {
        eye: "#8A6A2E",
        brow: "#2E364C",
        lash: "#221A24",
        pal: { k: at("#50614A", 4) },
      });
    },
  },
  {
    id: "hearth-dragon",
    name: "Hearth Dragonling",
    model: "classic",
    tags: ["dragon", "fantasy", "creature"],
    draw(s) {
      const sc = ramp("#C8473C");
      const be = ramp("#F0C982");
      const hn = ramp("#EFE3C6");
      const scale = cloth(sc, {
        tex: (c) => ((c.x + (c.y & 1) * 1) % 2 === 0 ? (c.y & 1 ? 0.7 : -0.5) : 0.1),
        fold: 0,
        soft: 0.8,
      });
      const bel = cloth(be, { tex: "quilt", fold: 0, soft: 0.3 });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, scale, { top: true, bottom: true });
      s.stamp("body", "base", "front", 1, 0, new Array(12).fill("bbbbbb"), { b: bel });
      s.stamp("legs", "base", "front", 1, 0, ["bb", "bb", "b."], { b: bel });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        ["d......d", "kGd..dGk", "kgK..Kgk", "........", ".bNbbNb.", "bwbbbbwb"],
        {
          d: at(sc, 4),
          k: at(sc, 5),
          G: pin("#F7D64A", 1),
          g: pin("#F0A03A", 2),
          K: pin("#2A1A1C", 4),
          b: at(be, 1),
          N: at(sc, 5),
          w: pin("#FFFFFF", 0),
        },
      );
      s.stamp("head", "outer", "front", 1, 5, [".bbbb.", "bNbbNb"], { b: at(be, 0), N: at(sc, 4) });
      s.stamp(
        "head",
        "outer",
        "top",
        1,
        1,
        ["h....h", "h....h", "HaaaaH", "..sS..", "..sS..", "..sS.."],
        { h: at(hn, 0), H: at(hn, 3), a: at(sc, 1), s: at("#F2A23C", 1), S: at("#F2A23C", 3) },
      );
      s.stamp("head", "outer", "right", 1, 0, ["hhh.", "..Hh", ".cc.", "cCc.", ".Cc."], {
        h: at(hn, 1),
        H: at(hn, 3),
        c: at("#F2A23C", 1),
        C: at("#F2A23C", 3),
      });
      s.stamp("head", "outer", "left", 3, 0, [".hhh", "hH..", ".cc.", ".cCc", ".cC."], {
        h: at(hn, 1),
        H: at(hn, 3),
        c: at("#F2A23C", 1),
        C: at("#F2A23C", 3),
      });
      s.stamp("head", "outer", "back", 3, 0, ["sS", "S.", "sS", ".s", "sS", "S.", "sS"], {
        s: at("#F2A23C", 1),
        S: at("#F2A23C", 3),
      });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        1,
        [
          "k..sS..k",
          "wk.S..kw",
          "wWksSkWw",
          "wWkS.kWw",
          "WwksSkwW",
          "Wwk..kwW",
          "w.k..k.w",
          "...sS...",
          "...S....",
          "...sS...",
        ],
        {
          k: at(sc, 4),
          w: at("#F2A23C", 1),
          W: at("#F2A23C", 3),
          s: at("#F2A23C", 1),
          S: at("#F2A23C", 3),
        },
      );
      s.put("arms", "base", 11, 11, tile("hs", { h: at(hn, 1), s: scale }));
      s.stamp("arms", "outer", "right", 1, 0, ["sS", "S.", "sS", "S."], {
        s: at("#F2A23C", 1),
        S: at("#F2A23C", 3),
      });
      s.put("legs", "outer", 9, 11, scale, { bottom: true });
      s.stamp("legs", "outer", "front", 0, 11, ["hshh"], { h: at(hn, 1), s: at(sc, 3) });
      scarf(s, cloth("#3E7F8A", { tex: "knit" }), { end: 3, x: 5, rows: 1, fringe: "#8FD0CC" });
    },
  },
  {
    id: "anvil-smith",
    name: "Anvil Smith",
    model: "classic",
    tags: ["dwarf", "smith", "fantasy"],
    draw(s) {
      person(s, TONE.peach);
      const lea = ramp("#7A4C32");
      shirt(s, cloth("#8C8F78", { tex: "fold" }), { sleeve: 3, neck: "crew" });
      s.put("arms", "outer", 2, 2, cloth("#A8AA90"));
      s.put("arms", "outer", 8, 10, cloth(lea, { tex: "leather" }));
      s.put("arms", "outer", 8, 8, tile("sg", { s: at(STEEL, 1), g: at(lea, 1) }));
      s.stamp("arms", "base", "right", 0, 5, ["x.x.", ".x.x"], { x: at("#4E6E86", 2) });
      trousers(s, cloth("#5A4E5E"), { len: 7 });
      shoes(s, cloth("#4A302A", { tex: "leather" }), {
        h: 6,
        cuff: cloth("#C0A27A", { tex: "fur" }),
        cuffRows: 2,
        sole: "#2A1C1E",
      });
      s.stamp("legs", "outer", "front", 0, 10, ["ssss", "SSSS"], {
        s: at(STEEL, 1),
        S: at(STEEL, 3),
      });
      apron(s, cloth(lea, { tex: "leather" }), { bib: 1, len: 4, strap: "#4A302A" });
      belt(s, "#3E2822", { y: 8, layer: "outer" });
      s.stamp(
        "body",
        "outer",
        "right",
        0,
        8,
        ["....", "SssS", ".ww.", ".wW."].map((r) => r),
        { s: at(STEEL, 1), S: at(STEEL, 3), w: at("#B8824E", 1), W: at("#B8824E", 3) },
      );
      const h = ramp("#D9702C");
      hair(s, h, {
        part: 3,
        b: { f: "11000011", r: "33344455", l: "33344455", k: "77777777" },
        o: { top: false, f: "00000000", r: "00033444", l: "00033444", k: "66666666" },
      });
      const b = {
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 2),
        d: at(h, 4),
        g: pin(GOLD, 1),
        G: pin(GOLD, 3),
        m: at("#8A3A34", 3),
      };
      s.stamp("head", "base", "right", 5, 4, ["bcb", "abc", "bcd", "cbd"], b);
      s.stamp("head", "base", "left", 0, 4, ["bcb", "cba", "dcb", "dbc"], b);
      face(s, ["BBB..BBB", ".WD..DW.", "bcannacb", "abbccbba", "babmmbcb"], {
        eye: "#4E7E9A",
        brow: "#B4541E",
        pal: { b: b.b, a: b.a, c: b.c },
      });
      s.stamp("head", "outer", "front", 0, 6, ["bacddbab", "abdaabcb"], b);
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        0,
        ["bacbca", "abcabc", "bcabdb", ".gG.gG", ".bc.bc", ".c...c"].map((r) => r.slice(0, 6)),
        b,
      );
      s.put("head", "outer", 0, 1, cloth(lea, { tex: "leather" }), { top: true });
      s.stamp(
        "head",
        "outer",
        "front",
        1,
        0,
        ["kSSkSS", "SccScc"].map((r) => r),
        { k: at(lea, 4), S: at(STEEL, 2), c: pin("#4A5E70", 2) },
      );
    },
  },
  {
    id: "tide-caller",
    name: "Tide Caller",
    model: "slim",
    tags: ["mermaid", "ocean", "fantasy"],
    draw(s) {
      const aqua = mixRamp(TONE.rose, ramp("#74C4C0"), 0.78);
      person(s, aqua);
      const dp = ramp("#1F6F96");
      const co = ramp("#F08A72");
      const pearl = ramp("#F4ECEA");
      const sc = tile("abab cdcd baba dcdc", {
        a: at(dp, 1),
        b: at(dp, 2),
        c: at(dp, 3),
        d: at("#3FB6A8", 1),
      });
      shirt(s, cloth(dp, { tex: "satin" }), { sleeve: 0, neck: "crew" });
      s.put("body", "base", 5, 11, sc);
      s.stamp("body", "base", "front", 0, 1, ["c.pppp.c", "ccCppCcc", ".cCccCc.", "..cppc.."], {
        c: at(co, 1),
        C: at(co, 3),
        p: at(pearl, 1),
      });
      s.put("arms", "base", 5, 11, sc, { bottom: true });
      s.put("arms", "base", 4, 4, tile("p.", { p: at(pearl, 0) }));
      s.stamp("arms", "outer", "right", 0, 5, ["..ff", ".ffF", "ffF.", ".fF.", "..f."], {
        f: at("#7FE0CC", 1),
        F: at("#7FE0CC", 3),
      });
      trousers(s, sc, { len: 12, waist: 12 });
      skirt(s, cloth("#3FB6A8", { tex: "satin" }), { waist: 9, len: 5, under: false });
      s.put("legs", "outer", 5, 6, tile("aa.b a..b", { a: at("#7FE0CC", 1), b: at("#3FB6A8", 3) }));
      s.put("body", "outer", 9, 9, tile("pc", { p: at(pearl, 0), c: at(co, 2) }));
      s.put(
        "legs",
        "outer",
        10,
        11,
        tile("f.ff ffFf", { f: at("#7FE0CC", 1), F: at("#3FB6A8", 3) }),
        { bottom: true },
      );
      const h = ramp("#5A6AC8");
      hair(s, h, {
        style: "wavy",
        part: 4,
        tips: "#58C8D8",
        dip: 10,
        b: { f: "44332344" },
        o: { f: "65310136", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "9b0000a8", r: "6778", l: "6778", k: "9ababab9" },
      });
      for (const f of ["right", "left"])
        s.stamp(
          "head",
          "outer",
          f,
          f === "right" ? 3 : 1,
          2,
          f === "right" ? ["f..f", ".fF.", "ffFf", ".fF."] : ["f..f", ".Ff.", "fFff", ".Ff."],
          { f: at("#7FE0CC", 0), F: at("#7FE0CC", 3) },
        );
      s.stamp("head", "outer", "front", 1, 0, ["cp.Cp.", ".cc..c"], {
        c: at(co, 1),
        C: at(co, 2),
        p: pin(pearl, 0),
      });
      s.stamp("head", "outer", "top", 1, 5, ["c..c..", "cC.cc.", ".cccC."], {
        c: at(co, 0),
        C: at(co, 2),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "..c..c..", "...oo..."], {
        eye: "#E0A840",
        brow: "#3E4A94",
        lash: "#26305E",
        blush: "#F07A9A",
        lip: "#C85A7A",
      });
    },
  },
  {
    id: "sunrise-paladin",
    name: "Sunrise Paladin",
    model: "classic",
    tags: ["knight", "armor", "fantasy"],
    draw(s) {
      person(s, TONE.ebony);
      const iv = ramp("#E9E3D6");
      const pl = cloth(iv, { tex: "metal", fold: 0 });
      const blue = cloth("#3C6EA8", { tex: "fold", soft: 0.8 });
      shirt(s, cloth("#5C6478", { tex: "knit" }), { neck: "high", sleeve: 12 });
      trousers(s, cloth("#5C6478", { tex: "knit" }), { len: 12 });
      s.put("body", "outer", 0, 6, pl, { top: true });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        ["..gggg..", "........", "..g..g..", "...gg...", ".gGyyGg.", "...gg...", "..g..g.."],
        { g: at(GOLD, 1), G: at(GOLD, 3), y: pin("#FFF3B8", 0) },
      );
      s.put("body", "outer", 7, 7, GOLD);
      s.stamp("body", "outer", "back", 2, 2, [".gg.", "gyyg", ".gg."], {
        g: at(GOLD, 1),
        y: pin("#FFF3B8", 0),
      });
      skirt(s, blue, { waist: 8, len: 7, under: false, hem: GOLD });
      s.stamp("legs", "outer", "right", 0, 0, ["pppp", "pppp", "pppd", "dddd"], {
        p: pl,
        d: at(GOLD, 2),
      });
      s.put("arms", "outer", 0, 3, pl, { top: true });
      s.stamp("arms", "outer", "right", 0, 0, ["....", "gggg", "....", "gggg"], { g: at(GOLD, 2) });
      s.put("arms", "outer", 7, 10, pl);
      s.put("arms", "outer", 7, 7, GOLD);
      s.put("arms", "base", 11, 11, cloth("#6B4634"), { bottom: true });
      s.put("legs", "outer", 8, 11, pl, { bottom: true });
      s.put("legs", "outer", 8, 8, GOLD);
      const h = ramp("#3E2C2C");
      hair(s, h, { style: "cornrow", b: { f: "22222222", r: "77777777", l: "77777777" } });
      s.put("head", "outer", 1, 2, GOLD);
      s.stamp("head", "outer", "front", 0, 0, ["g..yy..g", "GgGyyGgG", "...gg..."], {
        g: at(GOLD, 1),
        G: at(GOLD, 3),
        y: pin("#FFF3B8", 0),
      });
      for (const f of ["right", "left"])
        s.stamp(
          "head",
          "outer",
          f,
          1,
          0,
          f === "right"
            ? ["ww...", "wwww.", "WWwww", "..WWw"]
            : ["...ww", ".wwww", "wwwWW", "wWW.."],
          { w: at(iv, 0), W: at(iv, 3) },
        );
      s.stamp("head", "outer", "back", 2, 3, ["abca", "bcab", "cabc", "abca", "bcab"], {
        a: at(h, 0),
        b: at(h, 2),
        c: at(h, 4),
      });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".c.nn.c.", "...oO..."], {
        eye: "#A8742C",
        brow: "#1E1414",
        lash: "#160E12",
        lip: "#9C4048",
      });
    },
  },
  {
    id: "raven-ranger",
    name: "Raven Ranger",
    model: "classic",
    tags: ["ranger", "fantasy", "masked"],
    draw(s) {
      person(s, TONE.sand);
      const ch = ramp("#6A7E9A");
      const fe = ramp("#2C2F3E");
      const cl = cloth(ch, { tex: "fold", soft: 0.9 });
      shirt(s, cloth("#6A5A48", { tex: "leather" }), { neck: "high" });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        3,
        ["s......s", ".s....s.", "..s..s..", "...ss...", "...bB...", "..s..s.."],
        { s: at("#3A2A24", 3), b: pin("#C9CEDC", 0), B: pin("#C9CEDC", 3) },
      );
      trousers(s, cloth("#3E3A3C"), { len: 8 });
      shoes(s, cloth("#5A4232", { tex: "leather" }), {
        h: 5,
        cuff: "#7A5C44",
        lace: "#2A2024",
        sole: "#2A2024",
      });
      belt(s, "#3A2A24", { y: 9, buckle: "#C9CEDC" });
      s.put("arms", "outer", 7, 10, cloth("#5A4232", { tex: "leather" }));
      cape(s, cl, { len: 8, shoulders: 3, clasp: null });
      const feather = tile(["aAbB", "aAbB", "A.b."], {
        a: at(fe, 0),
        A: at(fe, 2),
        b: at(fe, 1),
        B: at(fe, 4),
      });
      s.put("arms", "outer", 0, 2, feather, { top: true });
      s.stamp("body", "outer", "front", 0, 0, ["ffffffff", "FfFffFfF", "f.f..f.f"], {
        f: at(fe, 1),
        F: at(fe, 3),
      });
      s.put("legs", "outer", 6, 7, tile("ab .b", { a: cl, b: cl }), { faces: ["back"] });
      s.stamp("legs", "outer", "back", 0, 7, [".f.f"], { f: at(ch, 4) });
      hair(s, "#2E2A34", { b: { f: "44333344" }, o: null });
      hood(s, cl, { lining: fe, neck: false });
      s.stamp("head", "outer", "front", 0, 0, ["........", "..kKKk..", "..kKKk..", "...yy..."], {
        k: at(fe, 1),
        K: at(fe, 3),
        y: at("#D9A03C", 1),
      });
      s.stamp("head", "outer", "right", 6, 1, ["ff", "Ff", "f."], { f: at(fe, 1), F: at(fe, 3) });
      s.stamp("head", "outer", "left", 0, 1, ["ff", "fF", ".f"], { f: at(fe, 1), F: at(fe, 3) });
      face(s, ["........", ".WD..DW.", "........", "........", "........"], {
        eye: "#D9A03C",
        lash: "#241E28",
      });
      s.put("head", "base", 5, 7, cloth("#7A3440", { tex: "fold", soft: 0.6 }), {
        faces: ["front"],
        t0: 4,
      });
      const w = { w: at("#C9D3E0", 1), W: at("#C9D3E0", 3), k: at(fe, 2) };
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        3,
        ["w......w", "Ww.kk.wW", ".WwkkwW.", "..WkkW..", "...kk...", "..k..k.."],
        w,
      );
      s.put("legs", "outer", 5, 5, at("#C9D3E0", 3), { faces: ["back"] });
    },
  },
];
