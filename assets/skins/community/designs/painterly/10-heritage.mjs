// Clothes inspired by traditional dress from different places, worn for a festival or a good day.

import {
  at,
  belt,
  bun,
  cloth,
  face,
  flowerCrown,
  hair,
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
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#F6F2EA");
const INK = ramp("#2E2E3A");
const GOLD = ramp("#E0A93A");

export default [
  {
    id: "spring-hanbok",
    name: "Spring Hanbok",
    model: "slim",
    tags: ["hanbok", "traditional", "spring"],
    draw(s) {
      person(s, TONE.porcelain);
      const pk = ramp("#E8798E");
      const mint = ramp("#BFE3D0");
      shirt(s, cloth(mint, { tex: "fold", soft: 0.6 }), { neck: "high", sleeve: 10 });
      s.stamp("body", "base", "front", 0, 0, ["..wwWw..", "...wWw..", "....wW..", ".....w.."], {
        w: at(WHITE, 0),
        W: at(WHITE, 2),
      });
      s.put("arms", "outer", 5, 9, cloth(mint, { tex: "fold", soft: 0.6 }));
      s.put("arms", "outer", 9, 9, tile("wW", { w: at(WHITE, 0), W: at(WHITE, 1) }));
      s.put(
        "arms",
        "outer",
        8,
        8,
        tile("rybg", {
          r: at(pk, 1),
          y: at("#F2CE5A", 1),
          b: at("#6E9AD0", 1),
          g: at("#7DB47A", 1),
        }),
      );
      skirt(s, cloth(pk, { tex: "fold", soft: 0.9 }), {
        waist: 4,
        len: 11,
        hem: cloth(pk, { lift: 1 }),
      });
      s.put("body", "base", 4, 4, cloth(WHITE));
      s.put(
        "legs",
        "outer",
        8,
        9,
        tile(
          "w.g. .g.w",
          { w: at("#FBE3E4", 0), g: at(GOLD, 1) },
          { none: cloth(pk, { tex: "fold" }) },
        ),
      );
      s.stamp(
        "body",
        "outer",
        "front",
        3,
        3,
        ["rrR.", ".rR.", ".rR.", ".r.R", ".r.R", ".r..", ".r.."],
        { r: at("#C2304A", 1), R: at("#C2304A", 3) },
      );
      s.stamp("body", "outer", "front", 1, 6, ["j", "J", "t", "t"], {
        j: pin("#4EB08A", 1),
        J: pin("#4EB08A", 3),
        t: at("#F2CE5A", 2),
      });
      shoes(s, cloth("#F2EDE4"), { h: 1 });
      const h = ramp("#2C2226");
      hair(s, h, {
        part: 3,
        b: { f: "44322344", r: "77778888", l: "77778888" },
        o: { f: "43211234", r: "55667788", l: "55667788", k: "88888888" },
      });
      plait(s, h, "body", "outer", "back", 3, 0, 7, { tie: "#C2304A", w: 3, end: 0 });
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        8,
        ["rrRr.", "r..R.", "r..R."].map((r) => r.slice(0, 5)),
        { r: at("#C2304A", 1), R: at("#C2304A", 3) },
      );
      s.stamp("head", "outer", "top", 0, 3, ["gfgfgfgf"], { g: at(GOLD, 1), f: at(pk, 1) });
      s.stamp("head", "outer", "right", 4, 0, ["g", "f"], { g: at(GOLD, 2), f: at(pk, 2) });
      s.stamp("head", "outer", "left", 3, 0, ["g", "f"], { g: at(GOLD, 2), f: at(pk, 2) });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".C....C.", "...oo..."], {
        eye: "#6A4430",
        brow: "#3A2A2C",
        lash: "#2A1C20",
      });
    },
  },
  {
    id: "summer-yukata",
    name: "Summer Yukata",
    model: "classic",
    tags: ["yukata", "traditional", "summer"],
    draw(s) {
      person(s, TONE.sand);
      const ind = ramp("#344A80");
      const wave = tile(
        [
          "aabaaaba",
          "abcbabcb",
          "bcdcbcdc",
          "aaaaaaaa",
          "baaabaaa",
          "cbabcbab",
          "dcbcdcbc",
          "aaaaaaaa",
        ],
        {
          a: cloth(ind, { soft: 0.6 }),
          b: at("#8FB2DC", 1),
          c: at("#8FB2DC", 3),
          d: cloth(ind, { lift: 1 }),
        },
      );
      shirt(s, wave, { neck: "high", sleeve: 8 });
      s.put("arms", "outer", 3, 8, wave);
      s.put("arms", "outer", 8, 8, cloth(ind, { lift: 1 }));
      s.stamp("body", "base", "front", 1, 0, ["wssssw", ".wssw.", "..ww..", "...ww.", "....ww"], {
        w: at(WHITE, 1),
        s: at(s.tone, 2),
      });
      skirt(s, wave, { waist: 9, len: 10, hem: cloth(ind, { lift: 1.2 }) });
      s.stamp("legR", "outer", "front", 3, 0, new Array(10).fill("e"), { e: at(ind, 4) });
      s.put("body", "outer", 7, 8, tile("ooOo oOoo", { o: at("#C9553A", 1), O: at("#C9553A", 3) }));
      s.stamp("body", "outer", "back", 2, 5, [".oo.", "oOOo", "oOOo", ".oo."], {
        o: at("#C9553A", 0),
        O: at("#C9553A", 3),
      });
      s.stamp("body", "outer", "left", 1, 8, [".g", "yy", "yY"], {
        g: at("#7A5234", 2),
        y: at("#F2DFA8", 1),
        Y: at("#F2DFA8", 3),
      });
      s.put("legs", "base", 11, 11, cloth("#9A6A42", { tex: "leather" }), { bottom: true });
      s.stamp("legs", "base", "front", 0, 10, ["r..r", "brrb"], {
        r: at("#C9553A", 3),
        b: at("#9A6A42", 1),
      });
      hair(s, "#2A2630", {
        part: 2,
        b: { f: "33344444", r: "55556777", l: "55556777", k: "77777777" },
        o: { f: "42133542", r: "44445566", l: "44445566", k: "66666666" },
      });
      s.stamp("head", "outer", "left", 1, 1, ["wwwww", "wkwkw", "wwrww", ".www."], {
        w: at(WHITE, 1),
        k: at("#C2404A", 2),
        r: at(INK, 2),
      });
      s.stamp("head", "outer", "left", 1, 0, ["r...r"], { r: at("#C2404A", 1) });
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "...nn...", "...mm..."], {
        eye: "#5A4032",
        brow: "#2A2024",
      });
    },
  },
  {
    id: "marigold-sari",
    name: "Marigold Sari",
    model: "slim",
    tags: ["sari", "traditional", "festival"],
    draw(s) {
      person(s, TONE.bronze);
      const mg = ramp("#C2307A");
      const mar = ramp("#F2A02E");
      shirt(s, cloth(mar, { tex: "satin", soft: 0.6 }), { neck: "crew", sleeve: 5 });
      s.put("arms", "outer", 4, 4, GOLD);
      const silk = cloth(mg, { tex: "satin", soft: 0.9 });
      s.put("body", "base", 5, 11, silk);
      skirt(s, cloth(mg, { tex: "fold", soft: 0.7 }), {
        waist: 8,
        len: 12,
        hem: tile("gGgr rgrg", { g: at(GOLD, 1), G: at(GOLD, 3), r: at(mg, 3) }),
        hemRows: 2,
      });
      const dr = { p: silk, g: at(GOLD, 1), G: at(GOLD, 3), d: at(mg, 4) };
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        [
          ".....Gpp",
          "....Gppp",
          "...Gpppd",
          "..Gppppg",
          ".Gppppdp",
          "Gppppdpp",
          "gppppppp",
          "gpppdppp",
          ".gpppppp",
          "...ggppp",
        ],
        dr,
      );
      s.put("body", "outer", 0, 8, silk, { faces: ["left"] });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        0,
        [
          "pppp....",
          "pppppG..",
          "ppppppG.",
          "pppdppG.",
          "ppppppG.",
          "gpppppG.",
          "ppppdpG.",
          "ppppppG.",
          "GgGgGgG.",
        ],
        dr,
      );
      s.put("armL", "outer", 0, 4, silk, { top: true });
      s.put("armL", "outer", 4, 4, GOLD);
      s.put("arms", "base", 9, 9, tile("gr", { g: pin(GOLD, 0), r: at("#C2303E", 1) }));
      s.stamp("arms", "outer", "right", 0, 8, ["gggg"], { g: at(GOLD, 1) });
      shoes(s, GOLD, { h: 1 });
      const h = ramp("#33262A");
      hair(s, h, {
        part: 3,
        b: { f: "44322344", r: "66677788", l: "66677788" },
        o: { f: "43211234", r: "55566677", l: "55566677", k: "88888888" },
      });
      plait(s, h, "body", "outer", "back", 5, 0, 8, { tie: mar, w: 2 });
      const fl = { o: at(mar, 0), O: at(mar, 2), w: at(WHITE, 0) };
      s.stamp("head", "outer", "back", 1, 5, ["oOwOoO", "OowoOo"], fl);
      s.stamp("head", "outer", "front", 3, 0, ["g", "g", "y"], {
        g: at(GOLD, 1),
        y: pin("#C2304A", 1),
      });
      for (const [f, x] of [
        ["right", 3],
        ["left", 4],
      ])
        s.stamp("head", "outer", f, x, 6, ["g", "G"], { g: pin(GOLD, 0), G: pin(GOLD, 2) });
      face(s, [".bbrrbb.", "LLD..DLL", ".WI..IW.", ".c.nn.c.", "...oO..."], {
        eye: "#5A3420",
        brow: "#241819",
        lash: "#1A1014",
        lip: "#B8364A",
        pal: { r: at(s.tone, 1) },
      });
    },
  },
  {
    id: "lantern-kurta",
    name: "Lantern Kurta",
    model: "classic",
    tags: ["kurta", "traditional", "festival"],
    draw(s) {
      person(s, TONE.caramel);
      const ku = ramp("#EFE3C6");
      const ve = ramp("#1F7A72");
      const m = cloth(ku, { tex: "fold", soft: 0.6 });
      shirt(s, m, { neck: "high", sleeve: 11 });
      s.stamp("body", "base", "front", 3, 0, ["gg", "g.", "gb", "g.", "gb", "g."], {
        g: at(GOLD, 1),
        b: pin(GOLD, 0),
      });
      skirt(s, m, {
        waist: 10,
        len: 6,
        under: false,
        hem: tile("gG", { g: at(GOLD, 1), G: at(GOLD, 3) }),
      });
      s.stamp("legs", "outer", "right", 1, 2, ["-", "-", "-", "-"], {});
      s.put(
        "body",
        "outer",
        0,
        8,
        tile("vvvvvv vvgvvv vgvgvv vvgvvv", {
          v: cloth(ve, { tex: "satin", soft: 0.3 }),
          g: at(GOLD, 1),
        }),
        { top: true },
      );
      s.stamp("body", "outer", "front", 3, 0, new Array(9).fill("--"), {});
      s.stamp("body", "outer", "front", 2, 0, new Array(9).fill("g..g"), { g: at(GOLD, 2) });
      s.put("arms", "outer", 10, 10, tile("gG", { g: at(GOLD, 1), G: at(GOLD, 3) }));
      trousers(s, cloth(WHITE, { tex: "fold" }), { len: 11, waist: 12 });
      shoes(s, cloth("#A85A2E", { tex: "leather" }), { h: 1 });
      s.stamp("legs", "outer", "front", 0, 11, [".gg."], { g: at(GOLD, 1) });
      scarf(s, cloth("#B8344A", { tex: "satin" }), { end: 0, rows: 1 });
      s.stamp("body", "outer", "front", 0, 1, ["r", "r", "r", "r", "r", "r", "r", "g"], {
        r: cloth("#B8344A", { tex: "satin" }),
        g: at(GOLD, 1),
      });
      s.stamp("body", "outer", "front", 7, 1, ["r", "r", "r", "r", "r", "r", "r", "g"], {
        r: cloth("#B8344A", { tex: "satin" }),
        g: at(GOLD, 1),
      });
      hair(s, "#2A1F20", {
        style: "wavy",
        part: 5,
        b: { f: "44333223", r: "44445666", l: "44445666", k: "77777777" },
        o: { f: "44432112", r: "33334455", l: "33334455", k: "66666666" },
      });
      face(s, ["BBB..BBB", ".WD..DW.", ".WI..IW.", "X.HHHH.X", "X.HmmH.X"], {
        eye: "#5A3820",
        brow: "#231618",
        pal: { H: at("#2A1F20", 2), X: at(mixRamp(s.tone, "#2A1F20", 0.5), 3) },
      });
    },
  },
  {
    id: "highland-poncho",
    name: "Highland Poncho",
    model: "classic",
    tags: ["poncho", "traditional", "mountain"],
    draw(s) {
      person(s, TONE.bronze);
      const pal = {
        r: cloth("#B8343C"),
        d: cloth("#7A2440"),
        y: cloth("#F0B03A"),
        t: cloth("#2E8E8A"),
        w: cloth("#F4E8D0"),
        k: cloth("#3A2A40"),
      };
      const w = tile(
        [
          "rrrrrrrr",
          "yyyyyyyy",
          "tkttktkt",
          "ttkkttkk",
          "yyyyyyyy",
          "rrrrrrrr",
          "wrrwwrrw",
          "rwwrrwwr",
          "yyyyyyyy",
          "dddddddd",
          "kkkkkkkk",
        ],
        pal,
      );
      shirt(s, cloth("#E9DCC2", { tex: "fold" }), { neck: "crew" });
      s.put("body", "outer", 0, 10, w, { top: true, t0: 0 });
      s.put("body", "outer", 11, 11, tile("f.", { f: at("#F0B03A", 2) }));
      s.put("arms", "outer", 0, 7, w, { top: true });
      s.put("arms", "outer", 8, 8, tile("f.", { f: at("#F0B03A", 2) }));
      s.stamp("body", "outer", "front", 3, 0, ["--", "kk"], { k: at("#3A2A40", 2) });
      trousers(s, cloth("#5A4A44"), { len: 9 });
      s.put("legs", "base", 9, 9, stripes([["#B8343C", 1]]));
      shoes(s, cloth("#7A4E32", { tex: "leather" }), { h: 2, sole: "#33241F" });
      hair(s, "#2A2024", {
        b: { f: "44333344", r: "66666677", l: "66666677", k: "77777777" },
        o: null,
      });
      const hat = tile(["rrrrrrrr", "ywywywyw", "tktttktt", "wrwrwrwr"], pal);
      s.put("head", "outer", 0, 3, hat, { top: true });
      s.stamp("head", "outer", "front", 1, 3, ["------"], {});
      s.stamp("head", "outer", "right", 3, 4, ["rrrrr", ".ywy.", ".rtr.", "..y.."], pal);
      s.stamp("head", "outer", "left", 0, 4, ["rrrrr", ".ywy.", ".rtr.", "..y.."], pal);
      bun(s, "#F0B03A", 2, 2, { size: 4 });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "cC.nn.Cc", "..mWWm.."], {
        eye: "#4A2E1C",
        brow: "#241618",
      });
    },
  },
  {
    id: "sunday-headwrap",
    name: "Sunday Headwrap",
    model: "classic",
    tags: ["headwrap", "traditional", "print"],
    draw(s) {
      person(s, TONE.cocoa);
      const pr = tile(["ooyoooyo", "oybyoyby", "ybwbybwb", "oybyoyby", "ooyoooyo", "tootttoo"], {
        o: cloth("#E8692E", { soft: 0.5 }),
        y: cloth("#F7C53C"),
        b: cloth("#23408E"),
        w: cloth("#F6F2EA"),
        t: cloth("#1F8A80"),
      });
      shirt(s, pr, { neck: "wide", sleeve: 4 });
      s.put("arms", "outer", 0, 4, pr, { top: true });
      s.put("arms", "outer", 4, 5, tile("tttt t.tt", { t: cloth("#1F8A80") }));
      s.put("body", "base", 7, 7, cloth("#23408E"));
      skirt(s, pr, { waist: 8, len: 11, hem: cloth("#1F8A80") });
      s.put("body", "outer", 9, 9, tile("ttT", { t: at("#1F8A80", 1), T: at("#1F8A80", 3) }));
      s.stamp("body", "outer", "front", 1, 1, ["g.gg.g", ".gyyg."], {
        g: at(GOLD, 1),
        y: pin("#F2704E", 1),
      });
      s.stamp("arms", "base", "right", 0, 8, ["gbgb", "yyyy"], {
        g: pin(GOLD, 0),
        b: at("#23408E", 1),
        y: at(GOLD, 2),
      });
      shoes(s, cloth("#8A4E2C", { tex: "leather" }), { h: 1 });
      hair(s, "#33241F", {
        style: "coily",
        b: { f: "33222233", r: "55554444", l: "55554444", k: "55555555" },
        o: null,
      });
      const wr = (c) => {
        const d = (c.x + c.y * 2 + 60) % 8;
        const p = pr(c);
        return { ...p, i: p.i + (d === 0 ? 1.5 : d === 1 ? -0.6 : 0) };
      };
      s.put("head", "outer", 0, 3, wr, { top: true });
      s.stamp("head", "outer", "front", 0, 3, ["o------t"], {
        o: at("#E8692E", 3),
        t: at("#1F8A80", 3),
      });
      s.stamp(
        "head",
        "outer",
        "top",
        1,
        3,
        [".bb.bb.", "bybkbyb", ".bbkbb.", "...b..."].map((r) => r.slice(0, 7)),
        { b: at("#23408E", 1), y: at("#F7C53C", 1), k: at("#23408E", 4) },
      );
      s.stamp("head", "outer", "front", 2, 0, ["bybb", ".bK."], {
        b: at("#23408E", 1),
        y: at("#F7C53C", 1),
        K: at("#23408E", 4),
      });
      s.stamp("head", "outer", "right", 3, 5, ["g", "g", "y"], {
        g: pin(GOLD, 0),
        y: pin("#F2704E", 1),
      });
      s.stamp("head", "outer", "left", 4, 5, ["g", "g", "y"], {
        g: pin(GOLD, 0),
        y: pin("#F2704E", 1),
      });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".c.nn.c.", "..oOOo.."], {
        eye: "#5A3218",
        brow: "#1E1212",
        lash: "#160E10",
        lip: "#B0344A",
      });
    },
  },
  {
    id: "folk-dancer",
    name: "Folk Dancer",
    model: "slim",
    tags: ["folk", "traditional", "embroidery"],
    draw(s) {
      person(s, TONE.peach);
      const em = {
        r: at("#C2303A", 1),
        b: at("#2E3F7E", 1),
        g: at("#4E8E4A", 1),
        y: at("#F2C03E", 1),
        R: at("#C2303A", 3),
      };
      const lin = cloth(WHITE, { tex: "fold", soft: 0.8 });
      shirt(s, lin, { neck: "crew", sleeve: 10 });
      s.put("arms", "outer", 0, 8, lin, { top: true });
      s.put("arms", "outer", 1, 3, tile("r.r. brby r.r.".split(" "), em, { none: lin }));
      s.put("arms", "outer", 8, 8, tile("rb", em));
      s.put("body", "base", 2, 9, cloth("#2E2C3E", { tex: "satin", soft: 0.4 }));
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["r.wwww.r", ".rwwwwr.", "grwyywrg", ".y.yy.y.", "r.gyyg.r", "brg..grb", ".r.yy.r."],
        { ...em, w: lin },
      );
      s.stamp("body", "base", "back", 1, 3, [".r..r.", "rygyyr", ".gRRg.", "rygyyr", ".r..r."], em);
      const rows = [
        "dddddddd",
        "dddddddd",
        "drddddrd",
        "ryrddryr",
        "grgddgrg",
        "rrrrrrrr",
        "yyyyyyyy",
      ];
      skirt(s, tile(rows, { ...em, d: cloth("#A82C3A", { tex: "pleat" }) }, { oy: 0 }), {
        waist: 9,
        len: 7,
      });
      s.stamp("body", "outer", "front", 1, 9, ["wwwwww", "wrwwrw", "wbrrbw"], { ...em, w: lin });
      s.stamp("legs", "outer", "front", 0, 0, [".www", ".wrw", ".bwb", ".rrr", ".w.w"], {
        ...em,
        w: lin,
      });
      belt(s, "#C2303A", { y: 9, buckle: null });
      socks(s, lin, { top: 7 });
      shoes(s, cloth("#8E2C34", { tex: "leather" }), {
        h: 4,
        cuff: cloth("#C2505A"),
        lace: "#F2C03E",
        sole: "#33201F",
      });
      const h = ramp("#E0B25E");
      hair(s, h, {
        part: 3,
        b: { f: "44322344", r: "77778888", l: "77778888" },
        o: { f: "00100100", r: "00056677", l: "00056677", k: "88888888", top: true },
      });
      flowerCrown(s, "#5E9A4E", ["#D8404A", "#F6F2EA", "#4E6AC0"], { y: 0 });
      for (const x of [0, 6])
        plait(s, h, "body", "outer", "front", x, 0, 7, { tie: "#C2303A", mirror: x > 0 });
      s.stamp("body", "outer", "back", 2, 0, ["rb.g", "yr.b", "y..b", "r..g", "r..."], em);
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".C....C.", "...oo..."], {
        eye: "#4E86C0",
        brow: "#B08038",
        lash: "#6A4426",
      });
    },
  },
];
