// The first ten: a spread of what the set covers.

import {
  at,
  beanie,
  belt,
  bow,
  cape,
  cloth,
  face,
  hair,
  hijab,
  hood,
  jacket,
  mixRamp,
  person,
  pin,
  plait,
  ramp,
  satchel,
  shirt,
  shoes,
  skirt,
  socks,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const GOLD = ramp("#E0A93A");

export default [
  {
    id: "snowberry-knit",
    name: "Snowberry Knit",
    model: "slim",
    tags: ["winter", "knitwear", "cozy"],
    draw(s) {
      person(s, TONE.porcelain);
      const navy = ramp("#2F4A78");
      const cream = ramp("#F1E6CE");
      const berry = ramp("#C2324A");
      const wool = cloth(navy, { tex: "knit" });
      const rows = tile("nnnn ncnn cbcn ncnn nnnn bbbb cbcb bcbc bbbb nnnn nnnn nnnn", {
        n: wool,
        c: cream,
        b: berry,
      });
      shirt(s, rows, { sleeve: 11, neck: "high", cuff: cloth(cream, { tex: "rib" }) });
      s.put("body", "outer", 0, 0, cloth(cream, { tex: "rib" }), { top: true });
      trousers(s, cloth("#54525F", { tex: "rib" }), { len: 12 });
      skirt(s, tile("aaab", { a: cloth("#A83347", { tex: "pleat" }), b: cloth("#D9707A") }), {
        waist: 9,
        len: 4,
        hem: cream,
      });
      shoes(s, cloth("#8A5638", { tex: "leather" }), {
        h: 4,
        sole: "#5A3A2C",
        cuff: cloth(cream, { tex: "fur" }),
      });
      s.stamp("legs", "base", "front", 0, 9, [".LL.", ".ll."], {
        L: at(cream, 2),
        l: at(cream, 4),
      });
      hair(s, "#D9893F", {
        style: "wavy",
        part: 5,
        b: { f: "44333334" },
        o: { f: "65432345", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "7a00009a", r: "7643", l: "9654", k: "66789876" },
      });
      face(
        s,
        "...bb... .b....b. LwDssDwL LWIasIWL".split(" ").slice(1).concat([".cCaaCc.", "...oo..."]),
        { eye: "#4C8C6A", brow: "#8E4A2A" },
      );
      beanie(s, tile("nnnn cncn ncnc", { n: cloth(navy, { tex: "knit" }), c: cream }), {
        rows: 3,
        brim: cloth(cream, { tex: "rib" }),
        brimRows: 1,
        pom: berry,
      });
    },
  },
  {
    id: "corduroy-boy",
    name: "Corduroy",
    model: "classic",
    tags: ["casual", "autumn", "boy"],
    draw(s) {
      person(s, TONE.caramel);
      const rust = ramp("#B4622F");
      shirt(s, cloth("#EFE3C8", { tex: "rib" }), { sleeve: 11, neck: "high" });
      trousers(s, cloth("#4A5A78", { tex: "denim" }), { len: 10, cuff: "#8FA3C2" });
      belt(s, "#5B3A2A");
      shoes(s, "#E9E2D2", { h: 2, sole: "#F5F1E6", toe: "#CFC6B4" });
      jacket(s, cloth(rust, { tex: "rib" }), {
        gap: "..XXXX..",
        sleeve: 11,
        hem: "#8A4524",
        cuff: "#8A4524",
        pocket: "#8A4524",
      });
      s.stamp("body", "outer", "front", 0, 0, ["FFF..FFF", "fFF..FFf", ".FF..FF.", "..F..F.."], {
        F: cloth("#F2E2BE", { tex: "fur" }),
        f: at("#F2E2BE", 4),
      });
      s.stamp("body", "outer", "back", 0, 0, ["FFFFFFFF", "fFFFFFFf", "..ffff.."], {
        F: cloth("#F2E2BE", { tex: "fur" }),
        f: at("#F2E2BE", 4),
      });
      hair(s, "#3A2620", {
        style: "curly",
        part: 2,
        b: { f: "33222233", r: "44434567", l: "44434567" },
        o: { f: "34323243", r: "33322344", l: "33322344", k: "66777766" },
      });
      face(s, [".bb..bb.", ".WD..DW.", ".WI..IW.", "...nn...", "...mm..."], {
        eye: "#7A4A26",
        brow: "#2A1A18",
        white: "#F6EFE4",
      });
    },
  },
  {
    id: "moss-hijab",
    name: "Moss Garden",
    model: "classic",
    tags: ["hijab", "everyday", "nature"],
    draw(s) {
      person(s, TONE.honey);
      const linen = ramp("#E9DCC0");
      shirt(s, cloth(linen, { tex: "fold" }), { sleeve: 11, neck: "high", cuff: "#B98A54" });
      skirt(s, cloth("#8C5A3C", { tex: "fold" }), {
        waist: 8,
        len: 11,
        hem: tile("ab", { a: "#D9A45A", b: "#6E3F2C" }),
      });
      s.stamp("legs", "outer", "front", 0, 5, ["f...", "...g", ".f..", "...."], {
        f: at("#E8C06A", 1),
        g: at("#B8C46A", 1),
      });
      shoes(s, "#5B3A30", { h: 2 });
      hijab(s, cloth("#6F8B4E", { tex: "satin", soft: 0.8 }), {
        front: "57887654",
        back: "68999986",
        under: "#3F5A3A",
        pin: "#F0C95A",
      });
      face(s, [".b....b.", "LwD..DwL", "lWI..IWl", ".csaasc.", "...oO..."], {
        eye: "#7B4B2A",
        brow: "#4A2B22",
      });
      satchel(s, "#A9713F", { strap: "#7D4E30", side: "left" });
    },
  },
  {
    id: "lantern-mage",
    name: "Lantern Mage",
    model: "classic",
    tags: ["fantasy", "mage", "magic"],
    draw(s) {
      person(s, TONE.sand);
      const robe = ramp("#4B3B7C");
      const inner = ramp("#2C6E7E");
      shirt(s, cloth(inner, { tex: "fold" }), { sleeve: 9, neck: "v", trim: GOLD });
      trousers(s, "#39324F", { len: 12 });
      shoes(s, cloth("#5A3E36", { tex: "leather" }), { h: 5, cuff: GOLD, sole: "#33232A" });
      jacket(s, cloth(robe, { tex: "fold" }), {
        gap: "...XX...",
        sleeve: 10,
        tails: 9,
        edge: GOLD,
        cuff: tile("gGgr", { g: GOLD, G: at(GOLD, 0), r: robe }),
      });
      s.put("legs", "outer", 8, 8, tile("gg.g", { g: GOLD }, { none: robe }));
      s.stamp("legR", "outer", "front", 3, 8, ["-"], {});
      s.stamp("legL", "outer", "front", 0, 8, ["-"], {});
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        3,
        ["...gg...", "..g..g..", ".g.yy.g.", "..g..g..", "...gg..."].map((r) => r.slice(1, 7)),
        { g: at(GOLD, 2), y: at("#FFE9A0", 0) },
      );
      s.stamp("arms", "outer", "right", 1, 4, [".g", "gy", ".g"], {
        g: at(GOLD, 2),
        y: at(GOLD, 0),
      });
      belt(s, "#6B4630");
      s.stamp("body", "outer", "left", 0, 8, [".kk.", "kyyk", "kYyk", ".kk."], {
        k: at("#3A2E33", 2),
        y: pin("#FFD766", 1),
        Y: pin("#FFF3C4", 0),
      });
      hair(s, "#C9CCD8", {
        part: 5,
        b: { f: "44322234", r: "77788888", l: "77788888" },
        o: { f: "65300246", r: "66677888", l: "66677888", k: "88888888" },
        body: { k: "24555542" },
      });
      face(s, [".bb..bb.", ".wD..Dw.", ".WI..IW.", "..snns..", "...mo..."], {
        eye: "#8A5FD0",
        brow: "#7E8294",
        lash: "#3B3142",
        wt: "#BFD0EC",
      });
      hood(s, cloth(robe, { tex: "fold" }), {
        open: ["RRRRRRRR"].map(() => "........"),
        neck: false,
      });
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        1,
        ["gggggggg", "g------g", "R------R", "R------R", "R------R", "R------R", "R------R"],
        { g: at(GOLD, 2), R: cloth(robe, { lift: 0.5 }) },
      );
      s.stamp(
        "head",
        "outer",
        "front",
        1,
        2,
        ["hh..hhh.", "h.....h."].map((r) => r.slice(0, 6)),
        { h: at("#C9CCD8", 2) },
      );
    },
  },
  {
    id: "pond-frog",
    name: "Pond Frog",
    model: "classic",
    tags: ["frog", "onesie", "cute"],
    draw(s) {
      person(s, TONE.rose);
      const g = ramp("#7DB548");
      const belly = ramp("#E9EDB4");
      const suit = cloth(g, { tex: "fur", soft: 0.4, lift: 0 });
      shirt(s, suit, { neck: "high", sleeve: 12 });
      s.put("arms", "base", 0, 11, suit, { top: true, bottom: true });
      trousers(s, suit, { len: 12, waist: 9 });
      s.stamp(
        "body",
        "base",
        "front",
        1,
        2,
        [".bbbb.", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", ".bbbb."],
        { b: cloth(belly, { soft: 0.4 }) },
      );
      s.stamp("body", "outer", "front", 3, 3, ["y.", "..", "y.", "..", "y."], {
        y: pin("#F2C14E", 1),
      });
      s.stamp("arms", "base", "right", 0, 2, ["..d.", ".dD.", "....", "d...", "...."], {
        d: at(g, 4),
        D: at(g, 3),
      });
      s.stamp("legs", "base", "right", 0, 2, [".d..", "dD..", "...d", "...."], {
        d: at(g, 4),
        D: at(g, 3),
      });
      s.stamp(
        "body",
        "base",
        "back",
        1,
        2,
        [".d...d", "dD....", "...dD.", "....d.", ".d....", ".D..d."],
        { d: at(g, 4), D: at(g, 3) },
      );
      s.put("arms", "outer", 10, 10, cloth(g, { lift: -1 }));
      s.put("legs", "outer", 10, 11, cloth(g, { lift: -0.5 }), { bottom: true });
      s.stamp("legs", "outer", "front", 0, 11, ["y.yy"], { y: at("#F2C14E", 1) });
      s.stamp("arms", "base", "front", 0, 11, ["yy.."], { y: at("#F2C14E", 2) });
      hair(s, "#5A3226", { part: 3, b: { f: "43223344" }, o: null });
      hood(s, suit, { lining: g });
      s.stamp("head", "outer", "front", 0, 0, ["WWggggWW", "WKg..gKW", "gg....gg"], {
        W: pin("#FBFBEF", 1),
        K: pin("#26331F", 4),
        g: suit,
      });
      s.stamp("head", "outer", "front", 2, 1, ["dgg.", "...."], { d: at(g, 3), g: suit });
      s.stamp("head", "outer", "right", 6, 0, ["WW", "WW"], { W: pin("#FBFBEF", 2) });
      s.stamp("head", "outer", "left", 0, 0, ["WW", "WW"], { W: pin("#FBFBEF", 2) });
      s.stamp("head", "outer", "top", 0, 5, ["LL....LL", "LL....LL", "LL....LL"], {
        L: cloth(g, { lift: -1.4 }),
      });
      s.stamp("head", "outer", "back", 2, 3, ["dD..", "..d.", "d..."], {
        d: at(g, 4),
        D: at(g, 3),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".c.mm.c.", "........"], {
        eye: "#7A5230",
        lash: "#3A2320",
      });
      s.stamp("body", "outer", "back", 1, 3, [".llll.", "llLllp", "lLlLPp", "llLlll", ".llll."], {
        l: at("#3F8A4E", 1),
        L: at("#3F8A4E", 3),
        p: at("#F6B6CC", 0),
        P: at("#F6B6CC", 2),
      });
    },
  },
  {
    id: "midnight-lace",
    name: "Midnight Lace",
    model: "slim",
    tags: ["goth", "alt", "dark"],
    draw(s) {
      person(s, TONE.porcelain);
      const black = ramp("#34303E");
      const plum = ramp("#7C2A54");
      shirt(s, cloth(plum, { tex: "satin" }), { sleeve: 0, neck: "square" });
      s.put(
        "arms",
        "base",
        1,
        10,
        tile("kp pk", { k: at(black, 3), p: cloth(mixRamp(TONE.porcelain, black, 0.55)) }),
      );
      s.put("arms", "outer", 0, 2, cloth(black, { tex: "fold" }), { top: true });
      s.put("arms", "outer", 3, 3, tile("wk", { w: "#D9CFE0", k: black }));
      s.put("arms", "outer", 10, 10, tile("wk", { w: "#D9CFE0", k: black }));
      s.stamp(
        "body",
        "base",
        "front",
        0,
        2,
        ["kpppppPk", "kpPLLPpk", "kppLLppk", "kpPLLPpk", "kkpLLpkk", "kkkkkkkk"],
        { k: cloth(black), p: cloth(plum, { tex: "satin" }), P: at(plum, 4), L: at("#D9CFE0", 3) },
      );
      s.put("body", "base", 2, 8, cloth(black, { tex: "rib" }), {
        faces: ["right", "left", "back"],
      });
      skirt(s, cloth(black, { tex: "pleat" }), {
        waist: 8,
        len: 5,
        hem: tile("wk", { w: "#D9CFE0", k: black }),
      });
      socks(s, tile("kkkk kpkk", { k: at(black, 3), p: at(black, 1) }), { top: 5 });
      shoes(s, cloth(black, { tex: "leather" }), {
        h: 5,
        sole: "#1E1B25",
        lace: "#A8A0B4",
        chunky: true,
      });
      s.put("body", "outer", 0, 0, null);
      s.stamp("body", "base", "front", 2, 0, ["kkkk"], { k: at(black, 4) });
      s.stamp("body", "outer", "front", 3, 0, ["sS"], {
        s: pin("#C9CBD6", 1),
        S: pin("#C9CBD6", 3),
      });
      hair(s, "#2B2836", {
        part: 3,
        streak: { c: "#B23A6E", at: ["f0", "r7", "r6", "f7"] },
        b: { f: "44444444" },
        o: { f: "64233345", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "ba00000a", r: "7777", l: "7777", k: "aabbbbaa" },
      });
      face(s, ["........", "LLD..DLL", "LWI..IWL", ".x.aa.x.", "...Oo..."], {
        eye: "#9C4A86",
        lash: "#1D1722",
        blush: "#C95C86",
        lip: "#6E1B44",
        wt: "#C9BCDD",
      });
      bow(s, plum, "head", "outer", "front", 5, 0);
    },
  },
  {
    id: "harbour-pirate",
    name: "Harbour Pirate",
    model: "classic",
    tags: ["pirate", "adventure", "sea"],
    draw(s) {
      person(s, TONE.tan);
      const red = ramp("#A83232");
      shirt(s, cloth("#EDE3CD", { tex: "fold" }), { sleeve: 11, neck: "v" });
      trousers(
        s,
        stripes(
          [
            ["#EADFC8", 1],
            ["#46608A", 1],
          ],
          { vertical: true },
        ),
        { len: 8 },
      );
      shoes(s, cloth("#4A3029", { tex: "leather" }), {
        h: 6,
        cuff: "#7A4E36",
        cuffRows: 2,
        sole: "#2C1D1C",
      });
      s.stamp("legs", "outer", "front", 1, 9, ["gG"], { g: pin(GOLD, 1), G: pin(GOLD, 3) });
      jacket(s, cloth("#2F4F5E", { tex: "fold" }), {
        gap: "..XXXX..",
        sleeve: 10,
        tails: 6,
        edge: GOLD,
        cuff: GOLD,
      });
      s.put("arms", "outer", 8, 8, cloth("#24404E"));
      s.stamp("arms", "outer", "right", 1, 8, ["g.g"], { g: pin(GOLD, 1) });
      s.stamp("arms", "outer", "right", 0, 0, ["gGgG", "y.y."], {
        g: at(GOLD, 0),
        G: at(GOLD, 2),
        y: at(GOLD, 3),
      });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        3,
        ["g......g", "........", "g......g", "........", "g......g"],
        { g: pin(GOLD, 0) },
      );
      s.put("body", "base", 8, 9, cloth(red, { tex: "fold" }));
      s.stamp("body", "base", "front", 2, 10, ["rR..", "r..."], { r: at(red, 1), R: at(red, 3) });
      s.stamp("legR", "base", "front", 2, 0, ["rR", "rR", ".R"], { r: at(red, 2), R: at(red, 4) });
      hair(s, "#6B3A25", {
        style: "wavy",
        b: { f: "33333333", r: "77777888", l: "77777888" },
        body: { k: "02333320" },
        o: { f: "00000000", r: "77776666", l: "77776666", k: "88888888", top: false },
      });
      s.put("head", "outer", 0, 2, cloth(red, { tex: "fold", soft: 0.9 }), { top: true });
      s.stamp("head", "outer", "front", 0, 1, [".w..w..w", "rrRRrrRr"], {
        w: at("#F2E6CC", 1),
        r: at(red, 2),
        R: at(red, 3),
      });
      s.stamp("head", "outer", "top", 1, 1, ["w..w..", "......", ".w..w.", "......", "w..w.."], {
        w: at("#F2E6CC", 1),
      });
      s.stamp("head", "outer", "left", 2, 2, ["RrR.", ".rr.", ".r.r", "...r"], {
        r: at(red, 1),
        R: at(red, 4),
      });
      face(s, ["bbk.BBB.", "kkkkWDW.", "kkk.wI..", ".n.nn.X.", "XBBBBBBX"], {
        eye: "#3E7E8C",
        brow: "#4A281F",
        pal: { k: pin("#2A2028", 3), X: at("#6B3A25", 3), B: at("#6B3A25", 2) },
      });
      s.stamp("head", "base", "right", 5, 3, ["kkk"], { k: pin("#2A2028", 3) });
      s.stamp("head", "outer", "right", 3, 6, ["g"], { g: pin(GOLD, 0) });
    },
  },
  {
    id: "copper-robot",
    name: "Copper Robot",
    model: "classic",
    tags: ["robot", "sci-fi", "machine"],
    draw(s) {
      const cu = ramp("#C27845");
      const teal = ramp("#5FB3A1");
      const iron = ramp("#5B606C");
      const plate = cloth(cu, { tex: "metal", fold: 0, soft: 0.7 });
      const dark = cloth(iron, { tex: "rib", fold: 0 });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, plate, { top: true, bottom: true });
      const patina = (c) =>
        Math.sin(c.x * 1.3 + c.y * 0.9) + Math.cos(c.y * 1.7 - c.x * 0.6) > 1.05
          ? cloth(teal)(c)
          : null;
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, patina, { top: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        1,
        ["rttttttr", "tkkkkkkt", "kcCkkcCk", "kCckkCck", "tkkkkkkt", "rttttttr", ".gGgGgG."],
        {
          t: at(cu, 1),
          r: at(cu, 0),
          k: pin("#1F2A33", 3),
          c: pin("#8FF5E2", 0),
          C: pin("#3FC9BD", 2),
          g: at(iron, 1),
          G: at(iron, 5),
        },
      );
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, 2, 2, [".dd.", "dllD", "dlDD", ".DD."], {
          d: at(iron, 1),
          D: at(iron, 4),
          l: at(cu, 0),
        });
      s.stamp("head", "outer", "top", 2, 2, [".aa.", "abBa", "aBBa", ".aa."], {
        a: at(iron, 2),
        b: pin("#FFE08A", 0),
        B: pin("#F2B23C", 1),
      });
      s.stamp("head", "base", "back", 1, 2, ["vvvvvv", "VVVVVV", "vvvvvv", "VVVVVV"], {
        v: at(iron, 2),
        V: at(iron, 5),
      });
      s.put("body", "base", 0, 0, dark);
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        2,
        ["rppppr", "pkkkkp", "pkGykp", "pkykkp", "pkkkkp", "rppppr"],
        {
          r: at(cu, 0),
          p: at(cu, 2),
          k: pin("#22333B", 3),
          G: pin("#8FF5E2", 0),
          y: pin("#F2B23C", 1),
        },
      );
      s.stamp("body", "base", "front", 1, 9, ["b.o.g."], {
        b: pin("#4FA8E0", 1),
        o: pin("#E8663C", 1),
        g: pin("#7CCB5C", 1),
      });
      s.put("body", "base", 10, 10, dark);
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        1,
        [".tttt.", "tppppd", "tpiipd", "tpIIpd", "tpiipd", "tpIIpd", "tppppd", ".dddd."],
        { t: at(cu, 0), p: at(cu, 2), d: at(cu, 4), i: at(iron, 2), I: at(iron, 5) },
      );
      for (const [p, y] of [
        ["arms", 4],
        ["legs", 5],
      ])
        s.put(p, "base", y, y + 1, dark);
      s.put("arms", "outer", 0, 2, plate, { top: true });
      s.stamp("arms", "outer", "right", 0, 2, ["r..r"], { r: at(cu, 0) });
      s.put("arms", "outer", 7, 9, cloth(teal, { tex: "metal", fold: 0 }));
      s.put("arms", "base", 10, 11, dark, { bottom: true });
      s.put("legs", "outer", 9, 11, plate, { bottom: true });
      s.put("legs", "outer", 9, 9, cloth(teal, { fold: 0 }));
      s.stamp("legs", "outer", "front", 0, 10, [".tt.", "tttt"], { t: at(cu, 0) });
    },
  },
  {
    id: "marigold-braids",
    name: "Marigold Braids",
    model: "classic",
    tags: ["cottagecore", "farm", "spring"],
    draw(s) {
      person(s, TONE.umber);
      const mari = ramp("#EFA62E");
      const denim = ramp("#5778A6");
      shirt(
        s,
        stripes([
          ["#F6EAD0", 2],
          [mari, 1],
        ]),
        { sleeve: 5, neck: "scoop" },
      );
      s.put(
        "arms",
        "outer",
        0,
        4,
        stripes([
          ["#F6EAD0", 2],
          [mari, 1],
        ]),
        { top: true },
      );
      const d = cloth(denim, { tex: "denim" });
      trousers(s, d, { len: 9, waist: 7, cuff: "#A9C0DC" });
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        3,
        ["bddddb", ".dddd.", ".DwwD.", ".DwwD.", ".dddd.", "dddddd"],
        { b: pin("#E9C15A", 1), d, D: at(denim, 3), w: at(denim, 1) },
      );
      s.stamp("body", "outer", "front", 1, 0, ["d....d", "d....d", "d....d"], { d });
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        0,
        ["d....d", ".d..d.", "..dd..", "..dd..", ".d..d.", "dddddd", "dddddd"],
        { d },
      );
      s.stamp(
        "legs",
        "outer",
        "right",
        1,
        1,
        ["ddd", "DDD", "DDD"].map((r) => r.slice(0, 2)),
        { d: at(denim, 1), D: at(denim, 3) },
      );
      s.stamp("legR", "outer", "front", 1, 4, ["pp", "pq"], { p: at(mari, 1), q: at(mari, 3) });
      shoes(s, cloth("#8E4A32", { tex: "leather" }), { h: 3, sole: "#4C2A24", lace: "#F2D9A0" });
      hair(s, "#45302C", {
        style: "cornrow",
        b: { f: "22222222" },
        o: { f: "11000011", r: "00000000", l: "00000000", k: "00000000", top: false },
      });
      for (const x of [0, 6]) {
        plait(s, "#4A322D", "body", "outer", "front", x, 0, 6, { tie: mari, mirror: x > 0 });
        s.stamp("head", "outer", x ? "left" : "right", x ? 1 : 5, 4, ["ad", "bc", "da", "cb"], {
          a: at("#4A322D", 0),
          b: at("#4A322D", 1),
          c: at("#4A322D", 3),
          d: at("#4A322D", 4),
        });
      }
      s.stamp("head", "outer", "front", 0, 0, ["fLf.....", "yfL....."], {
        f: at(mari, 1),
        y: at("#8A4A20", 1),
        L: at("#6E9A44", 2),
      });
      s.stamp("head", "outer", "right", 6, 0, ["fL", "Lf"], {
        f: at(mari, 2),
        L: at("#6E9A44", 3),
      });
      s.stamp("head", "outer", "top", 0, 6, ["fL..", "yf.."], {
        f: at(mari, 0),
        y: at("#8A4A20", 1),
        L: at("#6E9A44", 1),
      });
      face(s, [".bb..bb.", "LwDaaDwL", ".WIssIW.", ".C.nn.C.", "...oO..."], {
        eye: "#6B4420",
        brow: "#1E1214",
        lash: "#1A1013",
        white: "#F7EFE2",
        lip: "#B0413E",
      });
    },
  },
  {
    id: "ember-knight",
    name: "Ember Knight",
    model: "classic",
    tags: ["fantasy", "knight", "armor"],
    draw(s) {
      person(s, TONE.olive);
      const steel = ramp("#8A93A6");
      const ember = ramp("#D2512B");
      const m = cloth(steel, { tex: "metal", fold: 0 });
      const mail = tile("ab ba", { a: at(steel, 3), b: at(steel, 5) });
      shirt(s, mail, { sleeve: 12, neck: "high" });
      trousers(s, mail, { len: 12 });
      s.put("body", "base", 1, 7, cloth(ember, { tex: "fold" }));
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        1,
        ["hHmmmmmd", "hmmmmmmd", "mmmggmmd", ".mmggmd.", ".mmmmmd.", "..mddd.."],
        { h: at(steel, 0), H: at(steel, 1), m, d: at(steel, 4), g: at(GOLD, 1) },
      );
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        1,
        ["hmmmmmmd", "hmmddmmd", "mmmddmmd", ".mmddmd.", ".mmmmmd."],
        { h: at(steel, 0), m, d: at(steel, 4) },
      );
      belt(s, "#5A3830", { y: 8 });
      skirt(s, cloth(ember, { tex: "fold" }), { waist: 9, len: 4, hem: GOLD, under: false });
      s.put("arms", "outer", 0, 3, m, { top: true });
      s.put("arms", "outer", 3, 3, GOLD);
      s.stamp("arms", "outer", "right", 0, 1, ["....", "dddd"], { d: at(steel, 4) });
      s.put("arms", "outer", 8, 10, m);
      s.put("arms", "base", 9, 11, cloth("#4A3430", { tex: "leather" }), { bottom: true });
      s.put("legs", "outer", 5, 11, m, { bottom: true });
      s.stamp("legs", "outer", "front", 0, 5, [".hh.", "hmmd", "dddd"], {
        h: at(steel, 0),
        m: at(steel, 2),
        d: at(steel, 4),
      });
      s.put("legs", "outer", 9, 9, cloth(steel, { lift: 2 }));
      cape(s, cloth(ember, { tex: "fold", soft: 0.9 }), {
        len: 9,
        shoulders: 0,
        edge: GOLD,
        clasp: null,
      });
      s.put("body", "outer", 1, 6, null);
      hair(s, "#A8452A", {
        style: "wavy",
        part: 2,
        b: { f: "33322344", r: "55556788", l: "55556788" },
        o: { f: "42201344", r: "44455677", l: "44455677", k: "77888877" },
      });
      face(s, [".bb..bb.", ".WD..DW.", ".WI..IW.", ".f.nn.f.", "...mm..."], {
        eye: "#4F7F52",
        brow: "#6E2A1E",
      });
      s.put("body", "outer", 0, 0, m, { top: true });
      s.stamp("body", "outer", "front", 2, 0, ["dddd"], { d: at(steel, 4) });
    },
  },
];
