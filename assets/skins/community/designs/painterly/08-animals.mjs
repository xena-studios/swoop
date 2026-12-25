// Animals, animal hoodies, and mascots of our own.

import {
  at,
  belt,
  bow,
  brimHat,
  cloth,
  ears,
  face,
  hair,
  hood,
  hoodDown,
  jacket,
  person,
  pin,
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

const WHITE = ramp("#F6F1E8");
const INK = ramp("#2E2B36");
const GOLD = ramp("#E0A93A");
/** One material over the whole body. */
const whole = (s, m) => {
  for (const p of ["head", "body", "arms", "legs"])
    s.put(p, "base", 0, 11, m, { top: true, bottom: true });
};

export default [
  {
    id: "fox-hoodie",
    name: "Fox Hoodie",
    model: "slim",
    tags: ["fox", "hoodie", "autumn"],
    draw(s) {
      person(s, TONE.sand);
      const fx = ramp("#E0752C");
      const m = cloth(fx, { soft: 0.8 });
      shirt(s, m, { neck: "high" });
      s.stamp("body", "base", "front", 1, 1, ["wwwwww", "wwwwww", ".wwww.", ".wwww.", "..ww.."], {
        w: cloth(WHITE, { tex: "fur" }),
      });
      s.put("arms", "base", 8, 9, cloth("#4E2E2A"));
      s.put("arms", "outer", 10, 10, cloth("#4E2E2A", { tex: "rib" }));
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        8,
        [".ppp..", "ppppp."].map((r) =>
          r.replace(/^\.ppp\.\.$/, ".pppp.").replace(/^ppppp\.$/, "pqqqqp"),
        ),
        { p: at(fx, 1), q: at(fx, 3) },
      );
      s.stamp("body", "outer", "back", 2, 6, [".oo.", "ooOo", "oOOo", "wwWw", ".wW.", "..w."], {
        o: at(fx, 0),
        O: at(fx, 2),
        w: at(WHITE, 0),
        W: at(WHITE, 2),
      });
      skirt(s, cloth("#5E3A34", { tex: "pleat" }), { waist: 10, len: 4 });
      trousers(s, cloth("#4A3A40", { tex: "rib" }), { len: 11, waist: 12 });
      shoes(s, cloth("#A8552E", { tex: "leather" }), {
        h: 4,
        cuff: cloth(WHITE, { tex: "fur" }),
        lace: WHITE,
        sole: "#3E2624",
      });
      const h = ramp("#5A3428");
      hair(s, h, { part: 3, b: { f: "44333344" }, o: null });
      hood(s, m, { lining: WHITE });
      s.stamp("head", "outer", "front", 1, 1, [".h.hh.", "hh..hh"], { h: at(h, 2) });
      ears(s, fx, "#F6D9C0", "cat");
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, f === "right" ? 6 : 0, 5, ["ww", "ww", "ww"], {
          w: cloth(WHITE, { tex: "fur" }),
        });
      s.stamp("body", "outer", "front", 0, 0, [".h....h.", ".h....h.", ".a....a."], {
        h: at(h, 2),
        a: at(h, 3),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "fc....cf", "...oo..."], {
        eye: "#4E8E6A",
        brow: "#4A2A20",
        lash: "#33201E",
      });
    },
  },
  {
    id: "bear-onesie",
    name: "Bear Onesie",
    model: "classic",
    tags: ["bear", "onesie", "cozy"],
    draw(s) {
      person(s, TONE.peach);
      const b = ramp("#9A6A42");
      const m = cloth(b, { tex: "fur", soft: 0.6, fold: 0.4 });
      shirt(s, m, { neck: "high", sleeve: 12 });
      trousers(s, m, { len: 12, waist: 9 });
      s.stamp(
        "body",
        "base",
        "front",
        1,
        3,
        [".cccc.", "cccccc", "cccccc", "cccccc", "cccccc", ".cccc."],
        { c: cloth("#E9CFA0", { tex: "fur", soft: 0.3 }) },
      );
      s.stamp("body", "outer", "front", 3, 1, ["zZ", ".z", ".z"], {
        z: at(GOLD, 2),
        Z: at(GOLD, 1),
      });
      s.put("arms", "outer", 9, 11, m, { bottom: true });
      s.stamp("arms", "outer", "front", 0, 11, ["p.pp"], { p: at("#E9CFA0", 2) });
      s.put("legs", "outer", 9, 11, m, { bottom: true });
      s.stamp("legs", "outer", "front", 0, 10, [".pp.", "pppp"], { p: at("#D9917A", 2) });
      s.stamp("body", "outer", "back", 3, 9, ["oo", "oO"], {
        o: at("#E9CFA0", 1),
        O: at("#E9CFA0", 3),
      });
      hair(s, "#4A2E26", { part: 4, b: { f: "44333334" }, o: null });
      hood(s, m, { lining: "#E9CFA0" });
      s.stamp("head", "outer", "front", 1, 1, ["......", "hhh.hh"], { h: at("#4A2E26", 1) });
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        2,
        ["e......e", "e......E", "e......E", "e......E", "E......E"],
        { e: at("#E9CFA0", 2), E: at("#E9CFA0", 4) },
      );
      const hc = ramp("#F2B23C");
      scarf(
        s,
        stripes(
          [
            [hc, 2],
            ["#C9553A", 1],
          ],
          { vertical: true },
        ),
        { end: 4, x: 5, fringe: "#C9553A", rows: 1 },
      );
      s.stamp("body", "outer", "back", 1, 3, ["tpt...", "ppp...", "tpt..."], {
        t: at("#F6E6C0", 1),
        p: at("#6E9AB8", 2),
      });
      s.stamp("legL", "outer", "front", 1, 3, ["tp", "pt"], {
        t: at("#F6E6C0", 1),
        p: at("#6E9AB8", 2),
      });
      s.stamp("head", "outer", "back", 2, 1, ["cc", "cc"], { c: at(b, 0) });
      ears(s, b, "#E9CFA0", "bear");
      s.stamp("head", "outer", "front", 3, 0, ["cc", "kk"], {
        c: at("#E9CFA0", 1),
        k: pin(INK, 3),
      });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "cc.nn.cc", "...mm..."], {
        eye: "#7A4E2A",
        brow: "#33201C",
      });
    },
  },
  {
    id: "alley-cat",
    name: "Alley Cat",
    model: "classic",
    tags: ["cat", "animal", "streetwear"],
    draw(s) {
      const g = ramp("#7E8494");
      const m = cloth(g, {
        tex: (c) =>
          (c.y + (c.fx < 2 || c.fx > c.fw - 3 ? 0 : 1)) % 3 === 0 && c.face !== "front" ? 1.6 : 0,
        soft: 0.6,
        fold: 0,
      });
      whole(s, m);
      s.stamp(
        "head",
        "base",
        "front",
        0,
        1,
        [".d.dd.d.", "...dd...", "eee..eee", "ykY..Yky", "yky..yky", "wwwppwww", "wwmwwmww"].slice(
          0,
          7,
        ),
        {
          d: at(g, 4),
          e: pin(INK, 3),
          y: pin("#F2D04A", 1),
          Y: pin("#FFF0A0", 0),
          k: pin(INK, 5),
          w: cloth(WHITE, { soft: 0.3 }),
          p: pin("#E88A94", 1),
          m: pin("#8A5A64", 3),
        },
      );
      s.stamp("head", "outer", "front", 0, 0, ["g......g", "gp....pg"], {
        g: at(g, 1),
        p: at("#E88A94", 2),
      });
      s.stamp("head", "outer", "top", 0, 5, ["g......g", "gg....gg", "gg....gg"], { g: at(g, 1) });
      s.stamp("head", "outer", "right", 6, 0, [".g", "gg"], { g: at(g, 2) });
      s.stamp("head", "outer", "left", 0, 0, ["g.", "gg"], { g: at(g, 2) });
      s.stamp("head", "outer", "right", 5, 6, ["w.w", ".w."], { w: at(WHITE, 0) });
      s.stamp("head", "outer", "left", 0, 6, ["w.w", ".w."], { w: at(WHITE, 0) });
      const b = ramp("#C9553A");
      s.put("body", "outer", 0, 10, cloth(b, { soft: 0.8 }), { top: true });
      s.stamp("body", "outer", "front", 3, 0, new Array(11).fill("--"), {});
      s.put("body", "base", 0, 11, cloth("#EFE8DA"));
      s.stamp("body", "base", "front", 3, 3, ["kk", "kk", ".."], { k: at(g, 3) });
      s.put("arms", "outer", 0, 8, cloth(b, { soft: 0.8 }), { top: true });
      s.put("arms", "outer", 8, 8, cloth(b, { tex: "rib", lift: 1 }));
      s.put("body", "outer", 10, 10, cloth(b, { tex: "rib", lift: 1 }));
      s.stamp("body", "outer", "front", 3, 10, ["--"], {});
      hoodDown(s, cloth(b), { lining: "#5A2A30" });
      trousers(s, cloth("#40465C", { tex: "denim" }), { len: 8, waist: 11, cuff: "#6E7894" });
      s.put("legs", "base", 9, 11, cloth(WHITE, { tex: "fur" }), { bottom: true });
      s.stamp("legs", "base", "front", 0, 11, [".x.x"], { x: at(WHITE, 4) });
      s.put("arms", "base", 10, 11, cloth(WHITE, { tex: "fur" }), { bottom: true });
      s.stamp("body", "outer", "back", 6, 7, ["gg", "Dg", "gg", "gD"], {
        g: at(g, 1),
        D: at(g, 4),
      });
    },
  },
  {
    id: "clover-bunny",
    name: "Clover Bunny",
    model: "classic",
    tags: ["bunny", "cute", "spring"],
    draw(s) {
      person(s, TONE.porcelain);
      const cr = ramp("#F3E4D4");
      const gr = ramp("#8DB87A");
      const m = cloth(cr, { tex: "fur", soft: 0.4 });
      shirt(s, cloth("#FBF6EE", { tex: "fold" }), { neck: "wide", sleeve: 4 });
      s.put("arms", "outer", 0, 3, cloth("#FBF6EE", { tex: "fold" }), { top: true });
      s.put("arms", "outer", 3, 3, tile("ww.", { w: at(WHITE, 0) }));
      const gd = sprinkle(cloth(gr, { tex: "fold", soft: 0.4 }), ["#F6F1E8"], { every: 4 });
      skirt(s, gd, { waist: 5, len: 5, hem: tile("wW", { w: at(WHITE, 0), W: at(WHITE, 2) }) });
      s.stamp("body", "base", "front", 1, 1, ["g....g", "g....g", "gggggg", "gggggg"], { g: gd });
      s.stamp("body", "base", "back", 1, 1, ["g....g", ".g..g.", "..gg..", "gggggg"], { g: gd });
      s.stamp("body", "outer", "back", 3, 8, ["ff", "fF"], { f: at(WHITE, 0), F: at(WHITE, 2) });
      socks(s, m, { top: 6, cuff: tile("wW", { w: at(WHITE, 0), W: at(WHITE, 2) }) });
      shoes(s, cloth("#C98A7A", { tex: "leather" }), { h: 2 });
      s.stamp("legs", "base", "front", 0, 10, ["cccc", ".cc."], { c: at("#C98A7A", 1) });
      const h = ramp("#A8687C");
      hair(s, h, {
        part: 3,
        b: { f: "44433444" },
        o: { f: "64322346", r: "77788888", l: "77788888", k: "88888888" },
        body: { f: "50000005", r: "3344", l: "3344", k: "56666665" },
      });
      const lop = { e: at(cr, 0), E: at(cr, 2), d: at(cr, 4), i: at("#F2A9B0", 2) };
      for (const f of ["right", "left"]) {
        const rows = ["eeeE", "eiiE", "eiiE", "eiiE", "eiiE", "eiiE", "eeEd", ".Ed."];
        const flip = f === "right" ? rows.map((r) => [...r].reverse().join("")) : rows;
        s.stamp("head", "outer", f, f === "right" ? 3 : 1, 0, flip, lop);
      }
      s.stamp("head", "outer", "top", 0, 2, ["Ee....eE", "ee....ee", "ee....ee", "Ee....eE"], lop);
      s.stamp("head", "outer", "front", 4, 2, ["ll", "lL"], {
        l: at("#6DAE5A", 1),
        L: at("#6DAE5A", 3),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".C.pp.C.", "...oo..."], {
        eye: "#B85A74",
        brow: "#C98A94",
        lash: "#7A3E4C",
        pal: { p: at("#F2A9B0", 2) },
      });
    },
  },
  {
    id: "puddle-duck",
    name: "Puddle Duck",
    model: "classic",
    tags: ["duck", "funny", "rain"],
    draw(s) {
      const y = ramp("#F9D23C");
      const o = ramp("#F08A2E");
      whole(s, cloth(y, { tex: "fur", soft: 0.4, fold: 0 }));
      s.stamp(
        "head",
        "base",
        "front",
        0,
        3,
        [".WW..WW.", ".kW..Wk.", "poooooop", "oOOOOOOo", ".rrrrrr."],
        {
          W: pin("#FFFFFF", 0),
          k: pin(INK, 4),
          p: at("#F7AE5A", 1),
          o: at(o, 1),
          O: at(o, 3),
          r: at("#C24A3A", 2),
        },
      );
      s.stamp("head", "outer", "front", 1, 5, ["oooooo", "oOOOOo"], { o: at(o, 0), O: at(o, 2) });
      const bl = ramp("#3E78B8");
      const coat = cloth(bl, { tex: "satin", soft: 0.5 });
      jacket(s, coat, { gap: "........", sleeve: 9, tails: 3, cuff: cloth(bl, { lift: -1 }) });
      s.put("body", "base", 0, 11, coat);
      s.stamp(
        "body",
        "outer",
        "front",
        3,
        1,
        ["bz", ".z", ".z", "bz", ".z", ".z", "bz", ".z", ".z", "bz"],
        { b: pin("#F6EEDC", 0), z: at(bl, 4) },
      );
      s.stamp("body", "outer", "front", 0, 7, [".www.www".slice(0, 8)], { w: at(bl, 4) });
      s.put("body", "outer", 0, 0, cloth(bl, { lift: -1 }), { top: true });
      s.stamp("body", "outer", "back", 1, 4, [".d....", "dd..d.", "....dd", ".d....", "dd...."], {
        d: at("#A9D6F2", 0),
      });
      s.put("arms", "outer", 9, 11, tile("yyyy yyyy y.yy", { y: cloth(y) }));
      s.put("head", "outer", 0, 1, coat, { top: true });
      s.put("head", "outer", 2, 2, cloth(bl, { lift: -1 }));
      s.stamp("head", "outer", "back", 0, 3, ["cccccccc", ".cccccc."], {
        c: cloth(bl, { lift: 0.4 }),
      });
      s.put("legs", "base", 0, 7, cloth(o, { tex: "rib" }));
      s.put("legs", "outer", 7, 11, cloth("#D8463A", { tex: "leather" }), { bottom: true });
      s.put("legs", "base", 7, 11, cloth("#D8463A"), { bottom: true });
      s.put("legs", "outer", 7, 7, cloth("#D8463A", { lift: -1.2 }));
      s.put("legs", "outer", 11, 11, cloth("#7C2A2C"), { bottom: true });
    },
  },
  {
    id: "axolotl-pal",
    name: "Axolotl Pal",
    model: "classic",
    tags: ["axolotl", "cute", "creature"],
    draw(s) {
      const p = ramp("#F4B4C4");
      const g = ramp("#D94E7C");
      const be = ramp("#FBE3E0");
      whole(s, cloth(p, { soft: 1, fold: 0 }));
      s.stamp(
        "head",
        "base",
        "front",
        0,
        3,
        [".kk..kk.", ".kw..kw.", "g......g", ".m....m.", "..mmmm.."],
        { k: pin("#3A2433", 3), w: pin("#FFFFFF", 0), g: at(g, 0), m: pin("#B8486C", 2) },
      );
      for (const f of ["right", "left"]) {
        const rows = ["..ab..ab", ".abc.abc", "abc.abc.", ".ab..ab.", "..abcabc", ".abcabc."];
        s.stamp(
          "head",
          "outer",
          f,
          0,
          0,
          f === "right" ? rows.map((r) => [...r].reverse().join("")) : rows,
          { a: at(g, 0), b: at(g, 2), c: at(g, 3) },
        );
      }
      s.stamp("head", "outer", "top", 0, 2, ["a......a", "b......b", "........", "a......a"], {
        a: at(g, 1),
        b: at(g, 3),
      });
      s.stamp(
        "body",
        "base",
        "front",
        1,
        1,
        [".bbbb.", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", ".bbbb."],
        { b: cloth(be, { soft: 0.4, fold: 0 }) },
      );
      const sp = { d: at(g, 1), D: at(g, 2) };
      s.stamp(
        "body",
        "base",
        "back",
        0,
        1,
        [
          "d..DD..d",
          "...DD...",
          ".d.DD.d.",
          "...DD...",
          "d..DD..d",
          "...DD...",
          ".d.DD.d.",
          "...DD...",
          "...DD...",
        ],
        sp,
      );
      s.stamp("arms", "base", "right", 0, 2, [".d..", "...d", "d...", "..d."], sp);
      s.stamp("legs", "base", "right", 0, 1, ["..d.", "d...", "...d", ".d.."], sp);
      s.put("arms", "base", 10, 11, cloth(g, { lift: -1 }), { bottom: true });
      s.put("legs", "base", 10, 11, cloth(g, { lift: -1 }), { bottom: true });
      const bl = ramp("#4E9AB8");
      scarf(
        s,
        stripes(
          [
            [bl, 1],
            ["#F6EEDC", 1],
          ],
          { vertical: true },
        ),
        { end: 3, x: 1, fringe: "#F6EEDC" },
      );
      s.put("legs", "outer", 0, 4, cloth(bl, { tex: "fold" }));
      s.put("body", "base", 9, 11, cloth(bl, { tex: "fold" }), { bottom: true });
      s.put("body", "outer", 9, 9, cloth("#F6EEDC"));
      s.put("legs", "outer", 4, 4, cloth("#F6EEDC"));
      s.stamp("body", "outer", "back", 2, 9, ["gGGg", ".GG.", ".gG."], {
        g: at(g, 0),
        G: at(g, 2),
      });
    },
  },
  {
    id: "spa-capybara",
    name: "Spa Capybara",
    model: "classic",
    tags: ["capybara", "funny", "relaxed"],
    draw(s) {
      const c = ramp("#A87850");
      whole(s, cloth(c, { tex: "fur", soft: 0.7, fold: 0 }));
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        ["........", ".LL..LL.", "........", "..aaaa..", ".akaaka.", ".aammaa."],
        { L: pin(INK, 3), a: at(c, 3), k: pin(INK, 4), m: pin(INK, 3) },
      );
      s.stamp("head", "outer", "front", 1, 5, [".aaaa.", "akaaka", "aammaa"], {
        a: cloth(c, { lift: 1.2 }),
        k: pin(INK, 4),
        m: pin(INK, 3),
      });
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, f === "right" ? 2 : 4, 1, ["ee", "eE"], {
          e: at(c, 1),
          E: at(c, 4),
        });
      const t = ramp("#F0EDE8");
      s.put("head", "outer", 0, 0, cloth(t, { tex: "fold" }), { top: true });
      s.stamp("head", "outer", "top", 2, 2, [".ggl", "ooOg", "oOOo", ".oo."], {
        g: at("#6DAE4A", 1),
        l: at("#6DAE4A", 3),
        o: at("#F5A23A", 0),
        O: at("#F5A23A", 2),
      });
      s.stamp("head", "outer", "front", 2, 0, [".oO."], {
        o: at("#F5A23A", 1),
        O: at("#F5A23A", 3),
      });
      const rb = ramp("#6FB0C4");
      const m = cloth(rb, { tex: "fold", soft: 0.8 });
      jacket(s, m, { gap: "..XXXX..", sleeve: 10, tails: 5, cuff: cloth(t) });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        [
          "mtt--ttm",
          "mmt--tmm",
          "mmmt.tmm",
          "mmmtttmm",
          "mmmmttmm",
          "mmmmmtmm",
          "mmmmmtmm",
          "bbbbbbbb",
          "mmbBbmmm",
          "mmb.bmmm",
          "mmb.Bmmm",
          "mmmmmmmm",
        ],
        { m, t: at(t, 1), b: at(t, 2), B: at(t, 3) },
      );
      s.put("body", "outer", 7, 7, cloth(t));
      s.stamp("legR", "outer", "front", 3, 0, new Array(5).fill("m"), { m });
      s.stamp("body", "outer", "back", 2, 2, ["w.w.", ".w.w", "wwww", ".ww."], { w: at(t, 0) });
      s.put("legs", "outer", 10, 11, cloth(t, { tex: "fur" }), { bottom: true });
      s.stamp("legs", "outer", "front", 1, 10, ["cc"], { c: at(c, 2) });
      s.put("arms", "base", 11, 11, cloth(c, { lift: 1.6 }), { bottom: true });
    },
  },
  {
    id: "midnight-raccoon",
    name: "Midnight Raccoon",
    model: "classic",
    tags: ["raccoon", "hoodie", "boy"],
    draw(s) {
      person(s, TONE.honey);
      const g = ramp("#6E7482");
      const dk = ramp("#33343F");
      const m = cloth(g, { soft: 0.8 });
      shirt(s, m, { neck: "high" });
      s.put(
        "arms",
        "base",
        6,
        10,
        stripes([
          [dk, 2],
          [g, 1],
        ]),
      );
      s.put("arms", "outer", 10, 10, cloth(dk, { tex: "rib" }));
      s.stamp("body", "base", "front", 1, 3, [".kkkk.", "kwkkwk", "kWkkWk", ".kwwk.", "..kk.."], {
        k: at(dk, 2),
        w: at(WHITE, 1),
        W: pin("#F2D04A", 1),
      });
      s.stamp("body", "outer", "front", 1, 9, [".pppp.", "pqqqqp"], { p: at(g, 1), q: at(g, 3) });
      s.stamp("body", "outer", "back", 3, 5, ["gg", "kk", "gg", "kk", "gg", "kk", ".k"], {
        g: at(g, 0),
        k: at(dk, 2),
      });
      trousers(s, cloth("#3E3A46"), { len: 9, waist: 12 });
      s.stamp("legs", "outer", "front", 0, 4, ["w..w", ".ww."], { w: at("#6E6878", 1) });
      shoes(s, cloth("#5E8A5A"), { h: 3, sole: WHITE, toe: WHITE, lace: WHITE });
      const h = ramp("#2E2420");
      hair(s, h, { b: { f: "44333334" }, o: null });
      hood(s, m, { lining: dk });
      s.stamp("head", "outer", "front", 1, 0, ["......", "wkkkkw", "h.hhh."], {
        w: at(WHITE, 1),
        k: at(dk, 2),
        h: at(h, 1),
      });
      ears(s, g, dk, "bear");
      s.stamp("head", "outer", "front", 3, 0, ["gg", "ww"], { g: at(g, 1), w: at(WHITE, 1) });
      s.stamp("head", "outer", "front", 3, 1, ["kk"], { k: at(dk, 2) });
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, f === "right" ? 4 : 0, 4, ["kkkk", "wwww"], {
          k: at(dk, 2),
          w: at(WHITE, 2),
        });
      face(s, ["........", ".WD..DW.", "xxx..xxx", "...nn...", "...mmm.."], {
        eye: "#7A5A2A",
        brow: "#2A1E1C",
      });
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        4,
        ["gggg", "kkkk", "gggg", "kkkk", "gggg", "kkkk", ".gg.", ".kk."],
        { g: at("#A9AEBA", 1), k: at(dk, 2) },
      );
      s.stamp("head", "outer", "back", 1, 2, ["gg..gg", ".g..g."], { g: at("#A9AEBA", 2) });
    },
  },
  {
    id: "reef-shark",
    name: "Reef Shark Hoodie",
    model: "classic",
    tags: ["shark", "hoodie", "ocean"],
    draw(s) {
      person(s, TONE.bronze);
      const b = ramp("#5E8FB4");
      const m = cloth(b, { soft: 0.8 });
      shirt(s, m, { neck: "high" });
      s.stamp(
        "body",
        "base",
        "front",
        1,
        0,
        ["wwwwww", "wwwwww", "wwwwww", "wwwwww", "wwwwww", "wwwwww", ".wwww."],
        { w: cloth("#E9EEF0", { soft: 0.6 }) },
      );
      s.stamp(
        "body",
        "base",
        "left",
        1,
        2,
        ["d.d", "d.d", "d.d"].map((r) => r),
        { d: at(b, 4) },
      );
      s.stamp("body", "base", "right", 0, 2, ["d.d", "d.d", "d.d"], { d: at(b, 4) });
      s.put("body", "base", 9, 11, m, { bottom: true });
      s.stamp("body", "outer", "back", 3, 0, ["ff", "ff", "fF", "fF", "Ff", ".F"], {
        f: at(b, 0),
        F: at(b, 3),
      });
      s.put("arms", "outer", 9, 10, tile("bbbb bb.b", { b: cloth(b, { lift: 0.8 }) }));
      trousers(s, cloth("#EFE2C2", { soft: 0.7 }), {
        len: 5,
        waist: 12,
        cuff: cloth("#EFE2C2", { lift: 1 }),
      });
      socks(s, WHITE, { top: 8, cuff: tile("bw", { b, w: WHITE }) });
      shoes(s, cloth("#E8604A"), { h: 2, sole: WHITE, toe: WHITE });
      const h = ramp("#4A2E28");
      hair(s, h, { style: "curly", b: { f: "44333344" }, o: null });
      hood(s, m, { lining: "#C24A50" });
      const tooth = {
        t: pin("#FFFFFF", 0),
        r: at("#C24A50", 2),
        k: pin(INK, 4),
        w: pin("#FFFFFF", 0),
        g: at(b, 4),
      };
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        1,
        ["rtrttrtr", "t......t", "........", "t......t", "........", "t......t", "rttrrttr"],
        tooth,
      );
      s.stamp("head", "outer", "right", 5, 1, ["kw", "kk"], tooth);
      s.stamp("head", "outer", "left", 1, 1, ["wk", "kk"], tooth);
      s.stamp("head", "outer", "right", 1, 4, ["g.g", "g.g", "g.g"], tooth);
      s.stamp("head", "outer", "left", 4, 4, ["g.g", "g.g", "g.g"], tooth);
      s.stamp("head", "outer", "top", 3, 1, ["fF", "fF", "fF", ".F"], { f: at(b, 0), F: at(b, 4) });
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".c.nn.c.", "..mWWm.."], {
        eye: "#5E3E22",
        brow: "#33201C",
        lash: "#22151A",
      });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        0,
        [
          "...WW...",
          "...ff...",
          "..ffFF..",
          "..ffFF..",
          ".fffFFF.",
          ".ff..FF.",
          "........",
          "ww....ww",
          ".wwwwww.",
        ],
        { f: at(b, 0), F: at(b, 4), w: at("#E9EEF0", 1), W: at("#E9EEF0", 2) },
      );
      s.stamp("legs", "outer", "back", 0, 1, [".FF.", "FF.."], { F: at(b, 3) });
    },
  },
  {
    id: "gooseberry-slime",
    name: "Gooseberry",
    model: "classic",
    tags: ["slime", "creature", "cute"],
    draw(s) {
      const g = ramp("#7CCB6E");
      const jelly = cloth(g, {
        tex: (c) => ((c.x * 5 + c.y * 7 + 90) % 19 === 0 ? -1.8 : 0),
        soft: 1.1,
        fold: 0,
        round: 1.5,
      });
      whole(s, jelly);
      s.stamp(
        "head",
        "base",
        "front",
        0,
        1,
        [".hh.....", ".hkk.kk.", "..kw.kw.", "..kk.kk.", "p......p", "..kkkk..", "...rr..."].map(
          (r) => r.slice(0, 8),
        ),
        {
          h: pin("#E9FFE0", 0),
          k: pin("#1F4A3A", 4),
          w: pin("#FFFFFF", 0),
          p: at("#F29AA8", 1),
          r: at("#E0607A", 1),
        },
      );
      s.put(
        "head",
        "outer",
        0,
        7,
        (c) => {
          const drip = [2, 1, 3, 1, 2, 4, 1, 2][((c.x + 40) * 3) % 8];
          return c.y < drip ? { r: g, i: c.y === drip - 1 ? 3 : 0.6 + (c.fx % 3) * 0.5 } : null;
        },
        { top: true },
      );
      const hat = "#3A3450";
      s.stamp(
        "head",
        "outer",
        "top",
        1,
        1,
        ["bbbbbb", "bhhhhb", "bhHHhb", "bhHHhb", "bhhhhb", "bbbbbb"],
        { b: at(hat, 3), h: at(hat, 1), H: at(hat, 0) },
      );
      s.stamp("head", "outer", "front", 1, 0, ["rrrrrr"], { r: at("#E0506A", 1) });
      s.stamp("head", "outer", "back", 1, 0, ["rrrrrr"], { r: at("#E0506A", 2) });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        2,
        ["........", "..CcC...", ".CccO...", "..OO....", ".....bb.", ".....bB.", "..o....."],
        {
          C: at("#F6C23E", 0),
          c: at("#F6C23E", 1),
          O: at("#F6C23E", 3),
          b: at("#8A5ACB", 1),
          B: at("#8A5ACB", 3),
          o: at(g, 0),
        },
      );
      s.stamp("body", "base", "back", 1, 3, ["..ww..", ".w....", "....o.", ".o...."], {
        w: at(g, 0),
        o: at(g, 0),
      });
      bow(s, "#E0506A", "body", "outer", "front", 1, 0, { big: true });
      s.put("body", "outer", 9, 11, (c) => {
        const drip = [2, 1, 3, 2, 1, 3][(c.x + 60) % 6];
        return c.y - 9 < drip ? { r: g, i: 1 + (c.y - 9) * 0.9 } : null;
      });
      s.put(
        "arms",
        "outer",
        0,
        3,
        (c) => (c.y < [2, 3, 1, 4][(c.x + 40) % 4] ? { r: g, i: 0.8 + c.y * 0.6 } : null),
        { top: true },
      );
      s.put(
        "legs",
        "outer",
        9,
        11,
        (c) => (11 - c.y < [2, 3, 1, 2][(c.x + 40) % 4] ? { r: g, i: 1 + (c.y - 9) * 0.7 } : null),
        { bottom: true },
      );
      s.stamp(
        "body",
        "base",
        "back",
        1,
        2,
        [".OOO..", "O.wwO.", "O.w.O.", "O...O.", ".OOO.o", "....o."],
        { O: at(g, 4), w: at(g, 0), o: at(g, 4) },
      );
      s.stamp("head", "base", "back", 2, 3, [".OO.", "Ow.O", ".OO."], { O: at(g, 4), w: at(g, 0) });
    },
  },
  {
    id: "toadstool-tom",
    name: "Toadstool",
    model: "classic",
    tags: ["mushroom", "forest", "creature"],
    draw(s) {
      const cp = ramp("#CF3F34");
      const st = ramp("#F2E4C8");
      const stem = cloth(st, { tex: "rib", soft: 0.5, fold: 0 });
      whole(s, stem);
      s.stamp("head", "base", "front", 0, 4, [".kk..kk.", ".kw..kw.", "p..mm..p"], {
        k: pin(INK, 3),
        w: pin("#FFFFFF", 0),
        p: at("#EE9A86", 2),
        m: pin("#8A5A48", 3),
      });
      const cap2 = cloth(cp, { fold: 0, soft: 0.7, fall: 1.2 });
      s.put("head", "outer", 0, 3, cap2, { top: true });
      s.put("head", "outer", 3, 3, tile("gG", { g: at(st, 2), G: at(st, 4) }));
      const dot = { w: at("#FFF9EC", 0), W: at("#FFF9EC", 2) };
      s.stamp("head", "outer", "front", 0, 0, ["...ww..w", ".w.wW...", "......w."], dot);
      s.stamp("head", "outer", "right", 1, 0, ["..ww..", "..wW..", "w...w."], dot);
      s.stamp("head", "outer", "left", 1, 0, [".ww...", ".wW..w", "....w."], dot);
      s.stamp("head", "outer", "back", 0, 0, ["..ww....", "..wW..w.", ".......w"], dot);
      s.stamp(
        "head",
        "outer",
        "top",
        0,
        0,
        [
          ".ww.....",
          ".wW...w.",
          "........",
          "...ww...",
          "...wW...",
          "w.....w.",
          "........",
          "...ww..w",
        ],
        dot,
      );
      const mo = ramp("#6E8E4A");
      const tn = cloth(mo, { tex: "fold", soft: 0.8 });
      shirt(s, tn, { neck: "high", sleeve: 7 });
      s.put("body", "outer", 0, 0, tile("mM.m", { m: at(mo, 0), M: at(mo, 2) }), { top: true });
      s.stamp("body", "base", "front", 3, 2, ["bB", "..", "bB", "..", "bB"], {
        b: at("#A8703E", 1),
        B: at("#A8703E", 3),
      });
      skirt(s, tn, { waist: 9, len: 3, under: false });
      s.put("legs", "outer", 3, 3, tile("t.t.", { t: tn }));
      belt(s, "#7A5234", { y: 8 });
      s.stamp("body", "outer", "left", 0, 8, ["bbb", "bcb", "bbb"], {
        b: at("#A8703E", 2),
        c: at(cp, 1),
      });
      s.put("arms", "outer", 6, 6, tile("t.", { t: tn }));
      s.put("legs", "base", 9, 11, cloth("#7A5234", { tex: "leather" }), { bottom: true });
      s.put("legs", "outer", 9, 9, cloth("#A8703E"));
      s.stamp("body", "outer", "back", 2, 3, ["rr..", "ww..", ".rrr", "..w."], {
        r: at(cp, 1),
        w: at(st, 1),
      });
    },
  },
  {
    id: "prickle-cactus",
    name: "Prickle",
    model: "classic",
    tags: ["cactus", "desert", "funny"],
    draw(s) {
      const g = ramp("#4E9A58");
      const m = cloth(g, {
        tex: (c) => (((c.x % 4) + 4) % 4 === 0 ? 1.4 : ((c.x % 4) + 4) % 4 === 2 ? -0.8 : 0),
        soft: 0.4,
        fold: 0,
      });
      whole(s, (c) =>
        ((c.x % 4) + 4) % 4 === 2 &&
        (c.y + (c.x >> 2)) % 3 === 0 &&
        c.face !== "top" &&
        c.face !== "bottom"
          ? { r: ramp("#F2EBC2"), i: 1 }
          : m(c),
      );
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        ["BBB..BBB", ".kw..wk.", ".kk..kk.", "HHHHHHHH", "H.HmmH.H"],
        {
          B: pin("#33241F", 3),
          k: pin(INK, 4),
          w: pin("#FFFFFF", 0),
          H: at("#5A3A26", 2),
          m: pin("#A8463E", 3),
        },
      );
      const st = cloth("#E3BE72", { tex: "straw" });
      brimHat(s, st, {
        crown: 2,
        band: "#C24A3A",
        brimMat: cloth("#E3BE72", { tex: "straw", lift: -0.5 }),
      });
      s.stamp("head", "outer", "left", 2, 0, ["pq", "Pp"], {
        p: at("#F07AA8", 1),
        P: at("#F07AA8", 3),
        q: at("#F07AA8", 0),
      });
      const po = (c) => {
        const y =
          c.y +
          (c.face === "front" || c.face === "back" ? Math.round(Math.abs(c.fx - 3.5) * -0.5) : -2);
        const b = [
          ["#C24A3A", 0],
          ["#C24A3A", 0],
          ["#F2C24E", 0],
          ["#2E8088", 0],
          ["#2E8088", 0],
          ["#F6EEDC", 0],
          ["#E07A3E", 0],
        ][((y % 7) + 7) % 7][0];
        const len =
          c.face === "front" || c.face === "back" ? 8 - Math.round(Math.abs(c.fx - 3.5)) : 4;
        if (c.y > len) return null;
        return cloth(b, { soft: 0.4, fold: 0 })(c);
      };
      s.put("body", "outer", 0, 9, po, { top: true });
      s.put(
        "arms",
        "outer",
        0,
        4,
        (c) => cloth(["#C24A3A", "#F2C24E", "#2E8088", "#F6EEDC", "#E07A3E"][c.y], { fold: 0 })(c),
        { top: true },
      );
      s.put("arms", "outer", 5, 5, tile("f.", { f: at("#F6EEDC", 2) }));
      s.put("legs", "base", 9, 11, cloth("#8A5434", { tex: "leather" }), { bottom: true });
      s.put("legs", "outer", 8, 9, cloth("#A86E44", { tex: "leather" }));
      s.stamp("legs", "outer", "front", 1, 9, ["y."], { y: pin(GOLD, 0) });
    },
  },
];
