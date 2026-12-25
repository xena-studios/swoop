// Cottage, garden, sport, summer and outdoor work.

import {
  at,
  backpack,
  belt,
  bow,
  brimHat,
  cloth,
  face,
  flesh,
  gloves,
  hair,
  hijab,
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
  sprinkle,
  stripes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#F4F1EA");
const INK = ramp("#2E2E3A");
const GOLD = ramp("#E0A93A");

export default [
  {
    id: "strawberry-picnic",
    name: "Strawberry Picnic",
    model: "slim",
    tags: ["cottagecore", "summer", "dress"],
    draw(s) {
      person(s, TONE.rose);
      const r = ramp("#E0586A");
      const ging = tile("aabb aabb bbcc bbcc", {
        a: cloth(r, { soft: 0.3 }),
        b: cloth("#F0A0A6", { soft: 0.3 }),
        c: cloth("#FBEDE8", { soft: 0.3 }),
      });
      shirt(s, cloth(WHITE, { tex: "fold" }), { neck: "wide", sleeve: 3 });
      s.put("arms", "outer", 0, 2, cloth(WHITE, { tex: "fold", soft: 0.8 }), { top: true });
      s.put("arms", "outer", 2, 2, tile("wW", { w: at(WHITE, 0), W: at(WHITE, 3) }));
      s.put("body", "base", 3, 8, ging);
      s.stamp("body", "base", "front", 1, 1, ["g....g", "gg..gg"], { g: ging });
      skirt(s, ging, { waist: 8, len: 7, hem: tile("wW", { w: at(WHITE, 0), W: at(WHITE, 2) }) });
      s.put("body", "outer", 7, 7, cloth("#6DAE5A"));
      bow(s, "#6DAE5A", "body", "outer", "back", 2, 7, { big: true });
      s.stamp("body", "outer", "front", 3, 3, ["ll", "rR", "R."], {
        l: at("#5C9A48", 1),
        r: at("#D8323E", 1),
        R: at("#D8323E", 3),
      });
      socks(s, cloth(WHITE), { top: 9, cuff: tile("wW", { w: at(WHITE, 0), W: at(WHITE, 2) }) });
      shoes(s, cloth("#B8404C", { tex: "leather" }), { h: 2 });
      const h = ramp("#8E5A34");
      hair(s, h, {
        style: "wavy",
        part: 4,
        b: { f: "44333344" },
        o: { f: "00000000", r: "00088888", l: "00088888", k: "88888888", top: false },
        body: { f: "57000075", r: "5566", l: "5566", k: "78888887" },
      });
      const st = cloth("#EBCB86", { tex: "straw" });
      brimHat(s, st, {
        crown: 2,
        band: r,
        brimMat: cloth("#EBCB86", { tex: "straw", lift: -0.6 }),
      });
      s.stamp("head", "outer", "front", 0, 1, ["....wyw."], {
        w: pin("#FFFFFF", 0),
        y: pin("#F4C83E", 1),
      });
      s.stamp("head", "outer", "front", 0, 3, ["ab....ba", "b......b"], {
        a: at(h, 1),
        b: at(h, 3),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "fcf..fcf", "...oo..."], {
        eye: "#6E8E3E",
        brow: "#6A3E24",
        lash: "#4A2A20",
      });
    },
  },
  {
    id: "honey-keeper",
    name: "Honey Keeper",
    model: "classic",
    tags: ["beekeeper", "farm", "work"],
    draw(s) {
      person(s, TONE.umber);
      const su = ramp("#F0E6CC");
      const m = cloth(su, { tex: "fold", soft: 0.8 });
      shirt(s, m, { neck: "high" });
      trousers(s, m, { len: 9, waist: 9 });
      s.stamp("body", "base", "front", 3, 0, new Array(11).fill("z."), { z: at(GOLD, 2) });
      belt(s, "#8A5A38", { y: 8 });
      gloves(s, cloth("#C98A44", { tex: "leather" }), {
        from: 8,
        cuff: cloth("#C98A44", { lift: -1 }),
      });
      shoes(s, cloth("#6E5A3E", { tex: "leather" }), { h: 4, cuff: "#8E7652", sole: "#33281F" });
      const bee = { y: pin("#F6C23E", 1), k: pin(INK, 3), w: pin("#FFFFFF", 0) };
      s.stamp("body", "outer", "front", 5, 3, ["w.", "yk"], bee);
      s.stamp("arms", "outer", "right", 1, 3, ["ww", "ky"], bee);
      s.stamp("legs", "outer", "right", 1, 3, ["w.", "yk"], bee);
      s.stamp("body", "outer", "back", 1, 2, ["w.....", "yk....", "....w.", "...yk."], bee);
      s.stamp("body", "outer", "front", 0, 7, ["jjj", "hHj", "hHj", "HHj"], {
        j: at("#E9EEF0", 1),
        h: pin("#F6B02E", 1),
        H: pin("#F6B02E", 3),
      });
      hair(s, "#3A2724", {
        style: "coily",
        b: { f: "33222233", r: "55555666", l: "55555666", k: "66666666" },
      });
      const net = tile("ab ba", { a: at("#C9C3AE", 1), b: at("#C9C3AE", 3) });
      s.put("head", "outer", 4, 6, net);
      s.put("head", "outer", 7, 7, m);
      const st = cloth("#D9B46A", { tex: "straw" });
      brimHat(s, st, {
        crown: 2,
        band: "#8A5A38",
        brimMat: cloth("#D9B46A", { tex: "straw", lift: -0.6 }),
      });
      s.stamp("head", "outer", "front", 1, 3, ["------", "------", "------", "------"], {});
      s.put("body", "outer", 0, 0, m, { top: true });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "HHHnnHHH", ".HHmmHH."], {
        eye: "#5A3A20",
        brow: "#231614",
        pal: { H: at("#3A2724", 2) },
      });
    },
  },
  {
    id: "harvest-hand",
    name: "Harvest Hand",
    model: "classic",
    tags: ["farmer", "farm", "boy"],
    draw(s) {
      person(s, TONE.honey);
      const f = plaid("#D9A23C", "#8A5A2A", "#F6EAC8");
      shirt(s, f, { sleeve: 7, neck: "v" });
      s.put("arms", "outer", 6, 6, cloth("#D9A23C", { lift: 1.2 }));
      const d = ramp("#4E6A94");
      const dm = cloth(d, { tex: "denim" });
      trousers(s, dm, { len: 8, waist: 8 });
      s.stamp(
        "body",
        "outer",
        "front",
        1,
        0,
        ["d....d", "d....d", "b....b", "dddddd", "dsssDd", "dDDDDd", "dddddd"],
        { d: dm, D: at(d, 3), s: at(d, 1), b: pin(GOLD, 0) },
      );
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        0,
        ["d....d", ".d..d.", "..dd..", ".d..d.", "d....d", "dddddd", "dddddd"],
        { d: dm },
      );
      s.stamp("body", "outer", "right", 0, 9, ["rrr.", "RrR.", ".R.."], {
        r: at("#C2473A", 1),
        R: at("#C2473A", 3),
      });
      shoes(s, cloth("#6E7A4A", { tex: "leather" }), {
        h: 5,
        cuff: cloth("#6E7A4A", { lift: -1 }),
        sole: "#33331F",
      });
      s.stamp("legs", "outer", "front", 0, 10, ["..mm", "m.mm"], { m: at("#6A4A34", 3) });
      hair(s, "#7E5230", {
        style: "wavy",
        b: { f: "33333333", r: "44445667", l: "44445667", k: "77777777" },
        o: { f: "00000000", r: "00005566", l: "00005566", k: "77777777", top: false },
      });
      const st = ramp("#E8C878");
      brimHat(s, cloth(st, { tex: "straw" }), {
        crown: 2,
        band: "#4E6A94",
        brimMat: cloth(st, { tex: "straw", lift: -0.5 }),
      });
      s.stamp("head", "outer", "front", 0, 3, ["s.....s.", "........"], { s: at(st, 3) });
      s.stamp("head", "outer", "front", 5, 6, ["ww", "..w".slice(0, 2)], { w: at(st, 0) });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "fc.nn.cf", "..mWWm.."], {
        eye: "#5E8A4A",
        brow: "#5A361E",
      });
    },
  },
  {
    id: "ridge-climber",
    name: "Ridge Climber",
    model: "classic",
    tags: ["hiking", "adventure", "girl"],
    draw(s) {
      person(s, TONE.caramel);
      const tq = ramp("#2E9AA0");
      const or = ramp("#F08A3A");
      const fl = (c) =>
        cloth(c.y < 4 ? or : c.y < 5 ? "#F6E6C8" : tq, { soft: 0.7, tex: "fur" })(c);
      shirt(s, fl, { neck: "high" });
      s.stamp("body", "base", "front", 3, 0, ["zZ", "z.", "z.", "z."], {
        z: at(INK, 1),
        Z: at(INK, 3),
      });
      s.stamp("body", "base", "front", 5, 2, ["pp", "PP"], { p: at(tq, 1), P: at(tq, 3) });
      trousers(s, cloth("#5A5648", { soft: 0.7 }), { len: 9 });
      s.put("body", "outer", 9, 9, cloth("#D8433A"));
      s.stamp("legs", "outer", "front", 0, 0, ["r..r", "r..r", "rrrr"], { r: at("#D8433A", 2) });
      s.put("legs", "outer", 2, 2, cloth("#D8433A"));
      s.stamp("body", "outer", "left", 0, 9, ["c.c.", "cC.c", ".cc."], {
        c: at("#C9CEDC", 1),
        C: at("#C9CEDC", 3),
      });
      shoes(s, cloth("#8A5434", { tex: "leather" }), {
        h: 3,
        sole: "#33241F",
        lace: or,
        cuff: cloth("#C9C2AE", { tex: "rib" }),
      });
      backpack(s, "#5E7A44", { strap: "#33402E", pocket: "#5E7A44" });
      s.stamp("body", "outer", "back", 0, 0, ["bBbBbBbB", "BbBbBbBb"], {
        b: at(or, 1),
        B: at(or, 3),
      });
      const h = ramp("#3A2624");
      hair(s, h, {
        style: "straight",
        part: 3,
        b: { f: "44333344", r: "66667777", l: "66667777" },
        o: { f: "53000035", r: "00045666", l: "00045666", k: "77777777", top: false },
      });
      s.put(
        "head",
        "outer",
        0,
        2,
        tile("oooo wtwo twow", { o: cloth(or), w: cloth("#F6E6C8"), t: cloth(tq) }),
        { top: true },
      );
      plait(s, h, "body", "outer", "front", 6, 1, 6, { tie: tq });
      s.stamp("head", "outer", "left", 1, 5, ["ad", "bc", "da"], {
        a: at(h, 0),
        b: at(h, 1),
        c: at(h, 3),
        d: at(h, 4),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".C.nn.C.", "...mm..."], {
        eye: "#6A4422",
        brow: "#241614",
        lash: "#1E1214",
      });
    },
  },
  {
    id: "sunset-hoops",
    name: "Sunset Hoops",
    model: "classic",
    tags: ["basketball", "sporty", "boy"],
    draw(s) {
      person(s, TONE.cocoa);
      const pu = ramp("#6A3E9A");
      const or = ramp("#F7923A");
      shirt(s, cloth(pu, { tex: "satin", soft: 0.6 }), { sleeve: 0, neck: "scoop", trim: or });
      s.stamp("body", "base", "right", 0, 0, [".oo.", ".oo.", ".o..", "oo..", "oo.."], {
        o: at(or, 2),
      });
      s.stamp("body", "base", "left", 0, 0, [".oo.", ".oo.", "..o.", "..oo", "..oo"], {
        o: at(or, 2),
      });
      s.stamp("body", "base", "front", 2, 4, ["w.ww", "w..w", "w.ww", "w.w.", "w.ww"], {
        w: at(WHITE, 1),
      });
      s.stamp("body", "base", "back", 1, 3, ["ww.www", ".w...w", ".w.www", ".w.w..", "ww.www"], {
        w: at(WHITE, 1),
      });
      trousers(s, cloth(pu, { tex: "satin", soft: 0.6 }), { len: 5, waist: 9 });
      s.put("legs", "outer", 0, 5, cloth(pu, { tex: "satin", soft: 0.6 }));
      s.stamp("legs", "outer", "right", 1, 0, ["ow", "ow", "ow", "ow", "ow", "ow"], {
        o: at(or, 1),
        w: at(WHITE, 1),
      });
      s.put("legs", "outer", 5, 5, cloth(or));
      s.put("arms", "base", 4, 8, cloth(WHITE, { soft: 0.7 }), {});
      s.put("armL", "base", 4, 8, flesh(s.tone));
      s.put("armL", "outer", 9, 9, cloth(or));
      socks(s, WHITE, { top: 7, cuff: or });
      shoes(s, cloth(or), { h: 3, sole: WHITE, toe: WHITE, lace: pu });
      hair(s, "#3A2826", {
        style: "coily",
        b: { f: "33333333", r: "44333444", l: "44333444", k: "55555555" },
        o: { f: "33333333", r: "32222222", l: "32222222", k: "33333333" },
      });
      s.put("head", "outer", 2, 3, cloth(or, { tex: "rib", fall: 0.4 }));
      s.stamp("head", "outer", "front", 3, 2, ["ww"], { w: at(WHITE, 0) });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "...nn...", "..mWWm.."], {
        eye: "#5A3218",
        brow: "#1E1212",
      });
    },
  },
  {
    id: "morning-runner",
    name: "Morning Runner",
    model: "classic",
    tags: ["hijab", "sporty", "running"],
    draw(s) {
      person(s, TONE.olive);
      const pl = ramp("#4A5AA8");
      const cor = ramp("#F2705E");
      shirt(s, cloth(cor, { tex: "satin", soft: 0.5 }), {
        neck: "high",
        sleeve: 11,
        sleeveMat: cloth(pl, { tex: "satin", soft: 0.5 }),
      });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        5,
        ["w.......", "ww......", ".www....", "..wwwww.", "....wwww"],
        { w: at(WHITE, 1) },
      );
      s.stamp("body", "base", "back", 1, 7, ["wwwwww", "......", "wwwwww"], {
        w: pin("#F6F7B8", 0),
      });
      s.stamp("arms", "base", "right", 1, 2, ["w.", "w.", "w.", "w.", "w.", "w."], {
        w: at(WHITE, 1),
      });
      s.stamp("armL", "outer", "left", 0, 3, ["kkkk", "kbbk", "kkkk"], {
        k: at(INK, 2),
        b: pin("#7FD0F0", 1),
      });
      skirt(s, cloth(pl, { tex: "fold" }), { waist: 10, len: 3, hem: cor });
      trousers(s, cloth(INK, { soft: 0.6 }), { len: 10, waist: 12 });
      s.stamp("legs", "base", "right", 1, 3, ["c.", "c.", "c.", ".c", ".c", ".c"], {
        c: at(cor, 1),
      });
      shoes(s, cloth(cor), { h: 2, sole: WHITE, toe: "#F6F7B8", chunky: true });
      hijab(s, cloth(pl, { tex: "satin", soft: 0.5 }), {
        front: "23333332",
        back: "24555542",
        side: 2,
        under: "#2E3868",
      });
      s.put("head", "outer", 1, 1, cloth(cor));
      face(s, [".b....b.", "LwD..DwL", ".WI..IW.", ".cs..sc.", "...oO..."], {
        eye: "#6B7A3A",
        brow: "#4A3228",
        lash: "#2A1C1E",
      });
    },
  },
  {
    id: "long-tide",
    name: "Long Tide",
    model: "classic",
    tags: ["surfer", "summer", "beach"],
    draw(s) {
      person(s, TONE.tan);
      const nv = ramp("#27466E");
      const su = ramp("#F6C04A");
      shirt(
        s,
        (c) =>
          cloth(c.y < 5 ? nv : c.y < 6 ? su : c.y < 7 ? "#F2704E" : c.y < 8 ? "#F4F0E4" : nv, {
            tex: "satin",
            soft: 0.5,
          })(c),
        { neck: "high", sleeve: 7 },
      );
      s.stamp("body", "outer", "front", 1, 0, ["sbsbsb", ".s..b.", "..tw.."], {
        s: at("#F4ECDC", 1),
        b: at("#8A5A38", 2),
        t: at("#F4ECDC", 0),
        w: at("#F4ECDC", 2),
      });
      const hib = sprinkle(cloth("#2FA39A", { soft: 0.5 }), ["#FBE9D0", "#F6C04A", "#F2704E"], {
        every: 3,
        seed: 9,
      });
      trousers(s, hib, { len: 5, waist: 10 });
      s.put("legs", "outer", 0, 5, hib);
      s.stamp("body", "base", "front", 2, 10, [".ww.", ".w.w"], { w: at(WHITE, 1) });
      s.put("legs", "base", 11, 11, cloth("#C9A24A"), { bottom: true });
      s.stamp("legs", "base", "front", 0, 10, ["b..b", ".bb."], { b: at("#5A3A2C", 2) });
      s.stamp("arms", "base", "right", 0, 9, ["bcbc"], {
        b: at("#F2704E", 1),
        c: at("#F4ECDC", 1),
      });
      s.stamp("legR", "outer", "front", 0, 9, ["kkkk"], { k: at(INK, 1) });
      const h = ramp("#C9974E");
      hair(s, h, {
        style: "wavy",
        part: 4,
        tips: "#F0D596",
        dip: 6,
        b: { f: "44322344", r: "77788888", l: "77788888" },
        o: { f: "64200246", r: "66778888", l: "66778888", k: "88888888" },
        body: { f: "20000002", r: "1222", l: "1222", k: "23434332" },
      });
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", "...ww...", "XX.mmmXX"], {
        eye: "#3E8EA0",
        brow: "#8A5E2C",
        pal: { w: at("#F8F4EC", 1), X: at(mixRamp(s.tone, h, 0.45), 3) },
      });
    },
  },
  {
    id: "paint-splash",
    name: "Paint Splash",
    model: "classic",
    tags: ["artist", "creative", "casual"],
    draw(s) {
      person(s, TONE.ebony);
      const sm = ramp("#DCD3E4");
      shirt(
        s,
        stripes([
          [INK, 1],
          [WHITE, 2],
        ]),
        { neck: "wide" },
      );
      trousers(s, cloth("#4E5E86", { tex: "denim" }), { len: 10, waist: 11, cuff: "#8094BC" });
      const splat = (c) => {
        const q = (c.x * 13 + c.y * 29 + 400) % 37;
        const p = { 0: "#F2704E", 9: "#F6C83E", 17: "#4EB0A0", 24: "#5A7AE0", 31: "#E05A9A" }[q];
        return p ? { r: ramp(p), i: 1.5 } : cloth(sm, { tex: "fold", soft: 0.8 })(c);
      };
      jacket(s, splat, { gap: "..XXXX..", sleeve: 8, tails: 4, cuff: cloth(sm, { lift: -0.8 }) });
      s.stamp("body", "outer", "front", 0, 0, ["ccc..ccc", ".cC..Cc."], {
        c: at(sm, 0),
        C: at(sm, 2),
      });
      s.stamp("body", "outer", "front", 5, 5, ["r.b", "ppp", "PPP"], {
        r: at("#F2704E", 1),
        b: at("#5A7AE0", 1),
        p: at(sm, 1),
        P: at(sm, 3),
      });
      s.put("legs", "base", 0, 9, (c) =>
        (c.x * 11 + c.y * 23 + 300) % 41 === 0
          ? { r: ramp("#F6C83E"), i: 1 }
          : (c.x * 7 + c.y * 19 + 300) % 43 === 0
            ? { r: ramp("#E05A9A"), i: 1 }
            : null,
      );
      s.stamp("arms", "base", "right", 1, 9, ["y.", ".t"], {
        y: at("#F6C83E", 1),
        t: at("#4EB0A0", 1),
      });
      shoes(s, cloth("#F6C83E"), { h: 2, sole: WHITE, toe: WHITE });
      const h = ramp("#4A3230");
      hair(s, h, {
        style: "curly",
        part: 3,
        b: { f: "44333344" },
        o: { f: "53212135", r: "77777788", l: "77777788", k: "88888888" },
        body: { r: "1222", l: "1222", k: "23333332" },
      });
      const be = ramp("#C2423E");
      s.put("head", "outer", 0, 1, cloth(be, { soft: 0.8 }), { top: true });
      s.stamp("head", "outer", "left", 0, 2, ["rrrrrrrr", "RRrrrRR."], {
        r: at(be, 2),
        R: at(be, 3),
      });
      s.stamp("head", "outer", "front", 4, 2, ["rrrr", "..RR"], { r: at(be, 2), R: at(be, 3) });
      s.stamp("head", "outer", "top", 3, 3, ["rR"], { r: at(be, 0), R: at(be, 5) });
      s.stamp("head", "outer", "right", 4, 2, ["yyyb"], {
        y: at("#D9A25A", 1),
        b: at("#5A7AE0", 1),
      });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".t.nn.c.", "...oO..."], {
        eye: "#6A4020",
        brow: "#1E1214",
        lash: "#160E12",
        lip: "#B04650",
        pal: { t: at("#4EB0A0", 1) },
      });
    },
  },
];
