// Winter: knitwear, coats and holiday characters.

import {
  at,
  beanie,
  belt,
  bow,
  bun,
  cloth,
  ERASE,
  face,
  glasses,
  gloves,
  hair,
  hoodDown,
  jacket,
  mixRamp,
  person,
  pin,
  plaid,
  plait,
  ramp,
  scarf,
  shirt,
  shoes,
  skirt,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const GOLD = ramp("#E0A93A");
const CREAM = ramp("#F2E8D2");

export default [
  {
    id: "reindeer-jumper",
    name: "Reindeer Jumper",
    model: "classic",
    tags: ["winter", "holiday", "knitwear"],
    draw(s) {
      person(s, TONE.rose);
      const pine = ramp("#2F6B52");
      const w = cloth(pine, { tex: "knit" });
      const band = tile("ccgc gcgg gggg", { c: CREAM, g: w });
      shirt(s, w, { neck: "high" });
      s.put("body", "base", 1, 3, band);
      s.stamp(
        "body",
        "base",
        "front",
        0,
        4,
        ["g.c..c.g", "gccggccg", "ggbbbbgg", "gbbkkbkb", "gbbbbbbb", "ggbbbrrg"],
        {
          g: w,
          c: cloth("#C79A62"),
          b: cloth("#8C5A38"),
          k: pin("#2B1B1A", 3),
          r: pin("#E0402F", 1),
          ".": w,
        },
      );
      s.put("arms", "base", 3, 5, tile("rrrr crcr rrrr", { c: CREAM, r: cloth("#B23A34") }));
      s.put("arms", "outer", 10, 10, cloth(CREAM, { tex: "rib" }));
      s.put("body", "outer", 11, 11, cloth(CREAM, { tex: "rib" }));
      s.put("body", "outer", 0, 0, cloth(CREAM, { tex: "rib" }), { top: true });
      trousers(s, cloth("#6B5447", { tex: "rib" }), { len: 10, waist: 12 });
      shoes(s, cloth("#B98046", { tex: "leather" }), { h: 3, sole: "#E9DBBE", lace: "#B23A34" });
      hair(s, "#E3BE74", {
        part: 5,
        b: { f: "44332223", r: "44456777", l: "44456777" },
        o: { f: "43321012", r: "33344455", l: "33344455", k: "66677666" },
      });
      face(s, ["..BB.BB.", ".WD..DW.", ".WI..IW.", ".c.nn.c.", "...mm..."], {
        eye: "#4D86B8",
        brow: "#A9793C",
        lash: "#6B4630",
      });
    },
  },
  {
    id: "first-snow",
    name: "First Snow",
    model: "slim",
    tags: ["winter", "coat", "elegant"],
    draw(s) {
      person(s, TONE.porcelain);
      const ice = ramp("#A9C6E0");
      const fur = cloth("#F5F3F0", { tex: "fur", soft: 0.3 });
      shirt(s, cloth(ice, { tex: "fold" }), { neck: "high" });
      trousers(s, "#E9E4E6", { len: 12 });
      skirt(s, cloth(ice, { tex: "pleat" }), { waist: 8, len: 6, hem: fur, hemRows: 2 });
      jacket(s, cloth(ice, { tex: "satin", soft: 0.4 }), {
        gap: "........",
        sleeve: 10,
        cuff: fur,
      });
      s.put("body", "outer", 0, 1, fur, { top: true });
      s.stamp(
        "body",
        "outer",
        "front",
        3,
        2,
        ["fs", "fs", "fg", "fs", "fs", "fg", "fs", "fs", "fg", "fs"],
        { f: fur, s: at("#F5F3F0", 3), g: pin("#6D8FC0", 2) },
      );
      s.put("body", "outer", 7, 7, cloth("#6D8FC0", { tex: "satin" }));
      bow(s, "#6D8FC0", "body", "outer", "back", 2, 7, { big: true });
      s.put("arms", "outer", 11, 11, fur, { bottom: true });
      shoes(s, cloth("#F0ECEA", { tex: "leather" }), {
        h: 5,
        cuff: fur,
        lace: "#8FA9CC",
        sole: "#A5A9B8",
      });
      hair(s, "#5B4A4E", {
        part: 4,
        b: { f: "44433444" },
        o: { f: "65321236", r: "88888888", l: "88888888", k: "88888888" },
        body: { k: "02455420" },
      });
      plait(s, "#5B4A4E", "body", "outer", "front", 0, 1, 7, { tie: "#6D8FC0" });
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, 2, 3, [".ff.", "ffff", "fffs", ".ss."], {
          f: fur,
          s: at("#F5F3F0", 3),
        });
      for (let x = 0; x < 8; x++) s.cell("head", "outer", "top", x, 4, at("#6D8FC0", 1 + (x % 2)));
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, 3, 0, ["bB", "bB", "bB"], {
          b: at("#6D8FC0", 2),
          B: at("#6D8FC0", 3),
        });
      face(
        s,
        ["........", "LLwDDwLL", ".LWIIWL.", ".C....C.", "...oO..."].map((r, i) =>
          i === 1 ? "LwD..DwL" : i === 2 ? "LWI..IWL" : r,
        ),
        { eye: "#5B86C4", brow: "#4A3A40", lash: "#372A33" },
      );
    },
  },
  {
    id: "snowdrift-snowman",
    name: "Snowdrift",
    model: "classic",
    tags: ["snowman", "winter", "holiday"],
    draw(s) {
      const snow = ramp("#EDF3F8", { sh: 260, k: 0.75 });
      const m = cloth(snow, { soft: 1, fold: 0.4 });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, m, { top: true, bottom: true });
      const coal = "#33353F";
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        ["..kk.kk.", "..kK.kK.", ".p.oOo.p", "k....e.k", ".kkkkkk."].map((r) => r.slice(0, 8)),
        {
          k: pin(coal, 2),
          K: pin(coal, 4),
          p: at("#F3B9BE", 2),
          o: pin("#F08A34", 1),
          O: pin("#F08A34", 0),
          e: at("#F08A34", 3),
        },
      );
      s.stamp("head", "outer", "front", 3, 4, ["oOo", "..e"], {
        o: at("#F08A34", 2),
        O: at("#F08A34", 1),
        e: at("#F08A34", 4),
      });
      s.put("head", "outer", 0, 0, cloth("#3C3F55", { fall: 0 }), { top: true });
      s.put("head", "outer", 1, 1, cloth("#3C3F55", { lift: -0.5, fall: 0 }));
      s.stamp("head", "outer", "front", 5, 0, ["lb", "l."], {
        l: at("#5C9A54", 1),
        b: pin("#D8383C", 1),
      });
      s.stamp("head", "outer", "top", 1, 1, new Array(6).fill("rrrrrr"), {
        r: cloth("#3C3F55", { lift: 1 }),
      });
      s.stamp("head", "outer", "top", 2, 2, new Array(4).fill("hhhh"), {
        h: cloth("#3C3F55", { lift: -1 }),
      });
      scarf(
        s,
        stripes(
          [
            ["#3D8F83", 2],
            ["#E9C46A", 1],
          ],
          { vertical: true },
        ),
        { end: 6, x: 5, fringe: "#E9C46A" },
      );
      for (const y of [3, 6, 9])
        s.stamp("body", "outer", "front", 3, y, ["k"], { k: pin(coal, 2) });
      const twig = cloth("#7A5236", { tex: "rib" });
      s.put("arms", "base", 3, 8, twig);
      s.stamp("arms", "outer", "right", 1, 4, ["t.", ".t", "tt", "t."], { t: at("#7A5236", 1) });
      gloves(s, cloth("#C4473F", { tex: "knit" }), { from: 8, cuff: "#F2E8D2" });
      s.put("legs", "base", 0, 1, cloth(snow, { lift: 1.2 }));
      s.put("legs", "outer", 4, 11, m, { bottom: true });
      s.put("legs", "outer", 4, 4, tile("-s-s", { s: snow, "-": ERASE }));
      s.stamp(
        "body",
        "base",
        "back",
        1,
        3,
        ["..s...", ".s..s.", "....s.", ".ss...", "......", "..ss.."],
        { s: at(snow, 4) },
      );
    },
  },
  {
    id: "workshop-elf",
    name: "Workshop Elf",
    model: "classic",
    tags: ["holiday", "elf", "festive"],
    draw(s) {
      person(s, TONE.sand);
      const g = ramp("#4F9A4A");
      const red = ramp("#C6352F");
      shirt(s, cloth(g, { tex: "knit" }), {
        neck: "high",
        sleeveMat: stripes([
          [red, 2],
          [CREAM, 2],
        ]),
      });
      s.put("body", "base", 3, 3, cloth(CREAM));
      trousers(
        s,
        stripes([
          [red, 2],
          [CREAM, 2],
        ]),
        { len: 9, waist: 12 },
      );
      skirt(s, cloth(g, { tex: "fold" }), { waist: 9, len: 2, under: false });
      s.put("legs", "outer", 2, 2, tile("g.g.", { g: cloth(g, { lift: 1 }) }));
      belt(s, "#6A4128", { y: 8 });
      s.stamp("body", "outer", "front", 0, 0, ["rRr..rRr", ".r.rr.r.", "....r..."], {
        r: at(red, 1),
        R: at(red, 3),
      });
      s.stamp("body", "outer", "back", 0, 0, ["rRrRrRrR", ".r.r.r.r"], {
        r: at(red, 1),
        R: at(red, 3),
      });
      s.stamp("body", "outer", "front", 1, 9, ["hh", "mm", "m."], {
        h: at("#9A9DA8", 1),
        m: at("#8A5A38", 2),
      });
      shoes(s, cloth(g, { lift: 0.5 }), { h: 3, cuff: red, sole: "#2E5A3A" });
      s.stamp("legs", "outer", "front", 1, 10, ["gy", "gg"], { g: at(g, 1), y: pin(GOLD, 0) });
      gloves(s, CREAM, { cuff: g });
      hair(s, "#C9622E", {
        style: "curly",
        b: { f: "33333333", r: "44455666", l: "44455666" },
        o: { f: "33433343", r: "33300444", l: "33300444", k: "66666666" },
      });
      s.put("head", "outer", 0, 1, cloth(red, { tex: "knit" }), { top: true });
      s.put("head", "outer", 2, 2, cloth(CREAM, { tex: "fur" }));
      s.stamp("head", "outer", "back", 3, 3, ["rRR", "rRR", ".rR", ".ww", ".wW"], {
        r: at(red, 2),
        R: at(red, 3),
        w: at(CREAM, 0),
        W: at(CREAM, 3),
      });
      for (const f of ["right", "left"])
        s.stamp(
          "head",
          "outer",
          f,
          f === "right" ? 2 : 2,
          3,
          f === "right" ? ["e...", "ee..", "xee.", ".xe."] : ["...e", "..ee", ".eex", ".ex."],
          { e: at(s.tone, 1), x: at(s.tone, 3) },
        );
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "fc.nn.cf", "..mOOm.."], {
        eye: "#4F8E5C",
        brow: "#8E3F1E",
        lash: "#5A2C1C",
      });
    },
  },
  {
    id: "ski-racer",
    name: "Ski Racer",
    model: "classic",
    tags: ["winter", "sporty", "ski"],
    draw(s) {
      person(s, TONE.tan);
      const blue = ramp("#2E6FC0");
      const yel = ramp("#F4C53C");
      const suit = (c) => {
        const d = c.x + c.y;
        const kd = ((d % 12) + 12) % 12;
        return (
          kd < 6
            ? cloth(blue, { fold: 0.5 })
            : kd < 7
              ? cloth("#F4F4F2")
              : cloth("#24365E", { fold: 0.5 })
        )(c);
      };
      shirt(s, suit, { neck: "high" });
      trousers(s, cloth("#24365E"), { len: 9 });
      s.stamp("legs", "base", "right", 1, 0, new Array(9).fill("yw"), {
        y: cloth(yel),
        w: cloth("#F4F4F2"),
      });
      s.stamp("legs", "outer", "front", 0, 4, ["yyyy", "yYYy", ".yy."], {
        y: at(yel, 1),
        Y: at(yel, 3),
      });
      shoes(s, cloth("#F0EFEA", { tex: "metal", fold: 0 }), {
        h: 4,
        sole: "#3A3E4C",
        cuff: "#3A3E4C",
      });
      s.stamp("legs", "outer", "front", 0, 9, ["rkkr", "....", "rkkr"], {
        r: at("#D8433A", 1),
        k: at("#3A3E4C", 2),
      });
      gloves(s, cloth("#3A3E4C", { tex: "leather" }), { from: 9, cuff: yel });
      s.stamp("body", "outer", "front", 2, 2, ["wwww", "wwkw", "wkkk", "kkyk", "wwww"], {
        w: at("#F7F6F2", 1),
        y: at(yel, 1),
        k: pin("#24365E", 2),
      });
      s.stamp("body", "outer", "back", 1, 2, ["wwwwww", "wkwwkw", "wkwwkw", "wwwwww"], {
        w: at("#F7F6F2", 1),
        k: pin("#24365E", 2),
      });
      s.put("body", "outer", 0, 0, cloth(yel), { top: true });
      hair(s, "#2C2226", { b: { f: "33333333", r: "66666777", l: "66666777" } });
      s.put("head", "outer", 0, 2, cloth("#F0EFEA", { tex: "metal", fold: 0 }), { top: true });
      s.put("head", "outer", 3, 5, cloth("#F0EFEA", { tex: "metal", fold: 0 }), {
        faces: ["right", "left", "back"],
      });
      s.stamp("head", "outer", "top", 3, 0, new Array(8).fill("by"), {
        b: cloth(blue),
        y: cloth(yel),
      });
      s.stamp("head", "outer", "back", 3, 0, new Array(5).fill("by"), {
        b: cloth(blue),
        y: cloth(yel),
      });
      s.stamp("head", "outer", "front", 0, 2, ["kkkkkkkk", "kohhoppk", "koopppPk", ".kk..kk."], {
        k: pin("#2A2D38", 2),
        h: pin("#FFE3A0", 0),
        o: pin("#F2913A", 1),
        p: pin("#D94C5E", 2),
        P: pin("#8E3A78", 2),
      });
      s.put("head", "outer", 3, 4, cloth("#2A2D38"), { faces: ["right", "left", "back"] });
      face(s, ["........", ".WD..DW.", "........", "...nn...", "..MOOm.."], {
        eye: "#6A4526",
        pal: { M: pin("#FBF5EA", 1), O: pin("#FBF5EA", 1) },
      });
    },
  },
  {
    id: "cocoa-hoodie",
    name: "Cocoa Hoodie",
    model: "classic",
    tags: ["cozy", "hoodie", "girl"],
    draw(s) {
      person(s, TONE.bronze);
      const cocoa = ramp("#9A6A4C");
      const pink = ramp("#F0B8B4");
      const f = cloth(cocoa, { soft: 0.7 });
      shirt(s, f, { neck: "crew", cuff: cloth(cocoa, { tex: "rib", lift: 0.6 }) });
      s.put("body", "outer", 11, 11, cloth(cocoa, { tex: "rib", lift: 0.6 }));
      hoodDown(s, f, { lining: pink });
      s.stamp("body", "outer", "front", 3, 1, ["l.l"], { l: at(pink, 1) });
      s.stamp("body", "base", "front", 1, 4, ["bbffbb", "bbbbbb", "bkbbkb", "bbnnbb", "fbbbbf"], {
        b: at(CREAM, 1),
        n: at(pink, 3),
        k: pin("#3A2624", 3),
        f,
      });
      s.stamp("body", "outer", "front", 1, 9, [".pppp.", "pqqqqp"], {
        p: at(cocoa, 1),
        q: at(cocoa, 2),
      });
      trousers(s, plaid("#D98A92", "#8E4E60", "#F6DCC8"), {
        len: 10,
        waist: 12,
        cuff: cloth("#8E4E60"),
      });
      s.put("legs", "base", 10, 11, cloth(CREAM, { tex: "fur" }), { bottom: true });
      s.put("legs", "outer", 10, 11, cloth("#E8D3BE", { tex: "fur" }), { bottom: true });
      s.stamp("legs", "outer", "front", 0, 10, ["k..k", "..p."], {
        k: pin("#3A2624", 3),
        p: at(pink, 2),
      });
      hair(s, "#5A342A", {
        style: "coily",
        part: 3,
        b: { f: "44333344" },
        o: { f: "42212224", r: "77788888", l: "77788888", k: "88888888" },
        body: { r: "2333", l: "2333", k: "33444433", f: "21000012" },
      });
      s.put("head", "outer", 1, 1, cloth(pink, { tex: "satin" }));
      face(s, ["........", "LwD..DwL", "LWI..IWL", ".c.nn.c.", "...oO..."], {
        eye: "#5A3420",
        brow: "#2E1A18",
        lash: "#22141A",
        lip: "#C04A55",
        white: "#FAF2E6",
      });
    },
  },
  {
    id: "toy-drummer",
    name: "Toy Drummer",
    model: "classic",
    tags: ["holiday", "toy", "festive"],
    draw(s) {
      const wood = mixRamp(TONE.peach, ramp("#F0C08A"), 0.5);
      person(s, wood);
      const red = ramp("#B72F3A");
      const blue = ramp("#2D3F78");
      shirt(s, cloth(red, { tex: "satin", soft: 0.3 }), { neck: "high", sleeve: 12 });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["g.GggG.g", "g......g", "gGgggGgg", "g......g", "g.GggG.g", "g......g", "gGgggGgg"],
        { g: at(GOLD, 1), G: at(GOLD, 3) },
      );
      s.put("body", "base", 8, 8, cloth("#F4F0E8"));
      s.put("body", "base", 9, 9, GOLD);
      trousers(s, cloth(blue), { len: 8, waist: 10, stripe: { c: GOLD, w: 1 } });
      shoes(s, cloth("#2B2935", { tex: "leather" }), { h: 5, cuff: GOLD });
      s.put("arms", "outer", 0, 1, tile("gGgG .g.g", { g: at(GOLD, 0), G: at(GOLD, 2) }), {
        top: true,
      });
      s.put("arms", "outer", 8, 9, cloth(blue));
      s.stamp("arms", "outer", "right", 1, 8, ["gg"], { g: pin(GOLD, 0) });
      gloves(s, "#F6F2EA");
      s.put("body", "outer", 0, 0, cloth(blue), { top: true });
      s.stamp("body", "outer", "left", 0, 6, ["wwww", "brbr", "rbrb", "wwww"], {
        w: at(CREAM, 1),
        b: at(blue, 2),
        r: at(GOLD, 1),
      });
      hair(s, "#F4F1EA", {
        b: { f: "33333333", r: "55555666", l: "55555666", k: "66666666" },
        o: { f: "00000000", r: "00005666", l: "00005666", k: "66666666", top: false },
      });
      s.put("head", "outer", 0, 2, cloth("#34323F", { tex: "fur" }), { top: true });
      s.stamp("head", "outer", "front", 0, 1, ["...gG...", "gGgggGgG"], {
        g: pin(GOLD, 1),
        G: pin(GOLD, 3),
      });
      s.stamp("head", "outer", "right", 0, 2, ["gggggggg"], { g: at(GOLD, 2) });
      s.stamp("head", "outer", "left", 0, 2, ["gggggggg"], { g: at(GOLD, 2) });
      s.stamp("head", "outer", "left", 2, 0, ["rr", "rR", "rR"], { r: at(red, 1), R: at(red, 3) });
      face(s, [".kk..kk.", ".Wk..kW.", ".WD..DW.", "pkkkkkkp", "x.wwww.x"], {
        eye: "#3E6FA8",
        pal: { k: pin("#3A2A28", 3), p: at("#E88A7C", 2), w: pin("#FCF8EE", 1), x: at(wood, 4) },
      });
    },
  },
  {
    id: "waddle-penguin",
    name: "Waddle",
    model: "classic",
    tags: ["penguin", "winter", "animal"],
    draw(s) {
      const navy = ramp("#3A4560");
      const belly = ramp("#F3F1EA");
      const m = cloth(navy, { tex: "fur", soft: 0.5, fold: 0 });
      const b = cloth(belly, { soft: 0.5, fold: 0 });
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, m, { top: true, bottom: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        [".bb..bb.", "bbbbbbbb", "bkbbbbkb", "bbboobbb", "bpoooopb", ".bbOObb."],
        {
          b,
          k: pin("#22242F", 4),
          o: pin("#F5A63A", 1),
          O: pin("#F5A63A", 3),
          p: at("#F4B4AE", 2),
        },
      );
      s.stamp("head", "outer", "front", 3, 5, ["oo"], { o: at("#F5A63A", 0) });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        [
          "..bbbb..",
          ".bbbbbb.",
          "bbbbbbbb",
          "bbbbbbbb",
          "bbbbbbbb",
          "bbbbbbbb",
          "bbbbbbbb",
          "bbbbbbbb",
          ".bbbbbb.",
          ".bbbbbb.",
          "..bbbb..",
        ],
        { b },
      );
      s.stamp("legs", "base", "front", 0, 0, ["bbbb", ".bbb", "..bb"], { b });
      s.put("legs", "base", 8, 11, cloth("#F5A63A", { fold: 0 }), { bottom: true });
      s.put("legs", "outer", 10, 11, cloth("#F5A63A", { fold: 0, lift: -0.5 }), { bottom: true });
      s.stamp("legs", "outer", "front", 0, 11, [".x.x"], { x: at("#F5A63A", 4) });
      s.put("legs", "outer", 6, 7, tile("nnnn n.n.", { n: m }));
      s.put("arms", "outer", 8, 11, tile("nnnn nnnn nnnn n.nn", { n: m }));
      const mint = ramp("#5DAE9C");
      const kn = tile("mmcm mcmc", { m: cloth(mint, { tex: "knit" }), c: CREAM });
      beanie(s, kn, { rows: 2, brim: cloth(CREAM, { tex: "rib" }), brimRows: 1, pom: "#E8736A" });
      scarf(
        s,
        stripes(
          [
            [mint, 2],
            [CREAM, 1],
            ["#E8736A", 1],
          ],
          { vertical: true },
        ),
        { end: 5, x: 1, fringe: CREAM },
      );
      s.stamp("body", "outer", "back", 2, 9, [".nn.", "nnnn", ".nn."], {
        n: cloth(navy, { lift: -0.7 }),
      });
    },
  },
  {
    id: "duffle-coat",
    name: "Duffle Coat",
    model: "classic",
    tags: ["winter", "coat", "boy"],
    draw(s) {
      person(s, TONE.cocoa);
      const camel = ramp("#C99A5C");
      shirt(s, cloth("#7C3440", { tex: "cable" }), { neck: "high" });
      trousers(s, cloth("#3F4456"), { len: 12 });
      jacket(s, cloth(camel, { soft: 0.7 }), {
        gap: "........",
        sleeve: 11,
        tails: 4,
        cuff: cloth(camel, { lift: 1.2 }),
      });
      s.stamp("body", "outer", "front", 3, 2, new Array(10).fill("e"), { e: at(camel, 4) });
      for (const y of [3, 6, 9])
        s.stamp("body", "outer", "front", 2, y, ["wrRw"], {
          w: at("#5A3524", 2),
          r: pin("#F0E2C0", 1),
          R: pin("#F0E2C0", 3),
        });
      s.stamp("legs", "outer", "front", 0, 0, ["pppe", "pppe", "...e"], {
        p: at(camel, 3),
        e: at(camel, 4),
      });
      hoodDown(s, cloth(camel), { lining: "#7C3440" });
      scarf(s, plaid("#A8434B", "#5C2A3E", "#F0D9A8"), { end: 6, x: 0, fringe: "#F0D9A8", w: 2 });
      shoes(s, cloth("#6B4028", { tex: "leather" }), { h: 3, sole: "#30201E", lace: "#E6CE9C" });
      hair(s, "#33241F", {
        style: "coily",
        b: { f: "22222222", r: "44333555", l: "44333555", k: "66666666" },
        o: { f: "21111112", r: "22222333", l: "22222333", k: "44444444" },
      });
      glasses(s, "#C9A24A");
      face(s, ["........", ".WD..DW.", ".WI..IW.", "...nn...", "..mOOm.."], {
        eye: "#5A3420",
        brow: "#1E1412",
        white: "#F6EDE0",
      });
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        3,
        [
          "eeeeeeee",
          "........",
          "...dd...",
          "........",
          "bBBBBBBb",
          "...dd...",
          "...dd...",
          "...dd...",
          "...dd...",
        ],
        { e: at(camel, 4), d: at(camel, 4), B: at(camel, 1), b: pin("#F0E2C0", 1) },
      );
    },
  },
  {
    id: "ice-skater",
    name: "Ice Skater",
    model: "slim",
    tags: ["winter", "sporty", "ice"],
    draw(s) {
      person(s, TONE.sand);
      const teal = ramp("#2C8C94");
      const vel = cloth(teal, { tex: "satin" });
      shirt(s, vel, { neck: "high", sleeve: 10 });
      const spark = pin("#E6FBFF", 0);
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["...s....", "s..s..s.", ".s.ss...", "..s..s.s", "s...s..."],
        { s: spark },
      );
      s.stamp("arms", "base", "right", 0, 2, ["s..s", ".s..", "..s.", "s...", "...s"], {
        s: spark,
      });
      s.put("body", "outer", 0, 0, cloth("#F2F0EE", { tex: "fur" }), { top: true });
      s.put("arms", "outer", 9, 9, cloth("#F2F0EE", { tex: "fur" }));
      trousers(s, cloth(mixRamp(TONE.sand, "#8A6A6A", 0.25)), { len: 12, waist: 12 });
      skirt(s, cloth(teal, { tex: "pleat", lift: -0.4 }), {
        waist: 8,
        len: 3,
        hem: cloth("#BFE6E6", { tex: "rib" }),
        under: true,
      });
      s.put("body", "outer", 8, 8, cloth("#BFE6E6"));
      shoes(s, cloth("#FBFAF7", { tex: "leather" }), {
        h: 5,
        lace: "#7F97A8",
        cuff: cloth("#F2F0EE", { tex: "fur" }),
      });
      s.put("legs", "base", 11, 11, cloth("#AEB9C8", { tex: "metal" }), { bottom: true });
      gloves(s, cloth("#F2F0EE"));
      hair(s, "#3A2A30", {
        part: 6,
        b: { f: "44433332", r: "66677788", l: "66677788" },
        o: { f: "44322100", r: "44445566", l: "44445566", k: "77777777" },
      });
      bun(s, "#4C3840", 2, 1, { size: 4, tie: teal });
      s.stamp("head", "outer", "back", 2, 0, ["abba", "bccb", "tTTt"], {
        a: at("#4C3840", 0),
        b: at("#4C3840", 1),
        c: at("#4C3840", 3),
        t: at("#BFE6E6", 1),
        T: at("#BFE6E6", 3),
      });
      face(s, ["BB....BB", "LLD..DLL", ".WI..IW.", ".c....c.", "...oo..."], {
        eye: "#3F6E5C",
        brow: "#3A2A30",
        lash: "#2A1C24",
      });
    },
  },
];
