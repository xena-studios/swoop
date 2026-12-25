// Space, machines, and masked or headset characters.

import {
  at,
  belt,
  bow,
  bun,
  cloth,
  face,
  gloves,
  hair,
  headphones,
  hood,
  jacket,
  mixRamp,
  person,
  pin,
  ramp,
  satchel,
  shirt,
  shoes,
  TONE,
  tile,
  trousers,
} from "./kit.mjs";

const WHITE = ramp("#EEF0F2");
const STEEL = ramp("#8E97A8");
const INK = ramp("#2E303C");
const GOLD = ramp("#E0A93A");

export default [
  {
    id: "orbit-walker",
    name: "Orbit Walker",
    model: "classic",
    tags: ["astronaut", "space", "sci-fi"],
    draw(s) {
      const su = cloth(WHITE, { tex: "quilt", soft: 0.5, fold: 0.6 });
      const or = ramp("#EE7A3A");
      for (const p of ["head", "body", "arms", "legs"])
        s.put(p, "base", 0, 11, su, { top: true, bottom: true });
      s.put("head", "base", 0, 7, cloth(INK), { top: true, bottom: true });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        1,
        ["kbbbbbbk", "bboppobb", "bopyypob", "boyyppob", "bbopopbb", "kbbbbbbk"],
        {
          k: pin(INK, 3),
          b: pin("#3A3570", 2),
          o: pin("#B8563E", 1),
          p: pin("#EE8F3E", 1),
          y: pin("#FFD97A", 0),
        },
      );
      s.stamp("head", "base", "front", 1, 2, ["ww", "w."], { w: pin("#FFFFFF", 0) });
      s.put("head", "outer", 0, 7, cloth(WHITE, { fold: 0, soft: 0.5 }), { top: true });
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        0,
        ["........", "gGGGGGGg", "G------g", "G------g", "G------g", "G------g", "gggggggg"],
        { g: at(STEEL, 2), G: at(STEEL, 1) },
      );
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, 2, 2, [".oo.", "osSo", "oSSo", ".oo."], {
          o: at(or, 2),
          s: at(STEEL, 0),
          S: at(STEEL, 3),
        });
      s.stamp("head", "outer", "top", 3, 0, new Array(8).fill("oO"), {
        o: at(or, 1),
        O: at(or, 2),
      });
      s.stamp("head", "outer", "back", 3, 0, new Array(6).fill("oO"), {
        o: at(or, 1),
        O: at(or, 2),
      });
      s.put("body", "outer", 0, 0, cloth(STEEL, { tex: "metal", fold: 0 }), { top: true });
      s.stamp("body", "outer", "front", 1, 3, ["ssssss", "skkrgs", "skkyys", "sSSSSs"], {
        s: at(STEEL, 1),
        S: at(STEEL, 3),
        k: pin("#5FD0E8", 1),
        r: pin("#E8483C", 1),
        g: pin("#6FCF5C", 1),
        y: pin("#F4C83E", 1),
      });
      s.stamp("body", "base", "front", 1, 7, ["o....o", ".o..o.", "..oo.."], { o: at(or, 2) });
      s.put("body", "base", 10, 10, cloth(or));
      s.stamp(
        "body",
        "outer",
        "back",
        0,
        1,
        [
          ".hhhhhh.",
          "hwwwwwwd",
          "hwoooowd",
          "hwwwwwwd",
          "hsswwssd",
          "hsSwwsSd",
          "hsSwwsSd",
          "hwwwwwwd",
          ".dddddd.",
        ],
        {
          h: at(WHITE, 0),
          w: at(WHITE, 2),
          d: at(WHITE, 4),
          o: at(or, 2),
          s: at(STEEL, 1),
          S: at(STEEL, 4),
        },
      );
      s.put("arms", "outer", 2, 2, cloth(or));
      s.stamp("arms", "outer", "right", 1, 4, ["bb", "yb"], {
        b: at("#4A6AC0", 1),
        y: at("#F4C83E", 1),
      });
      s.put("arms", "outer", 9, 9, cloth(STEEL, { tex: "metal", fold: 0 }));
      s.put("arms", "base", 10, 11, cloth(or, { lift: 0.4 }), { bottom: true });
      s.put(
        "legs",
        "outer",
        4,
        6,
        tile("wwww wssw wwww", { w: cloth(WHITE, { lift: 0.4 }), s: at(STEEL, 1) }),
        { faces: ["front"] },
      );
      s.put("legs", "outer", 9, 11, cloth(STEEL, { fold: 0 }), { bottom: true });
      s.put("legs", "outer", 9, 9, cloth(or));
    },
  },
  {
    id: "neon-courier",
    name: "Neon Courier",
    model: "classic",
    tags: ["cyberpunk", "sci-fi", "girl"],
    draw(s) {
      person(s, TONE.tan);
      const cy = "#3FE0E8";
      const mg = "#F0489C";
      const suit = cloth(INK, { tex: "satin", soft: 0.4 });
      shirt(s, suit, { neck: "high" });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["c......c", ".c....c.", "..c..c..", "..c..c..", ".c....c.", ".c....c."],
        { c: pin(cy, 1) },
      );
      trousers(s, suit, { len: 12 });
      s.stamp("legs", "base", "right", 1, 0, ["c.", "c.", "c.", ".c", ".c", ".c", "c."], {
        c: pin(cy, 1),
      });
      jacket(s, cloth("#E9C93A", { tex: "satin", soft: 0.6 }), {
        gap: ".XXXXXX.",
        to: 7,
        sleeve: 9,
        edge: INK,
        cuff: INK,
        hem: INK,
      });
      s.put("body", "outer", 0, 0, cloth("#E9C93A", { lift: -1 }), {
        faces: ["back", "left", "right"],
        top: true,
      });
      s.stamp("body", "outer", "back", 1, 2, ["mmmmm.", "m...m.", "mmmmmm", ".....m", "..mmmm"], {
        m: pin(mg, 1),
      });
      s.stamp("arms", "outer", "right", 1, 2, ["kk", "km", "kk"], { k: at(INK, 2), m: pin(mg, 1) });
      s.stamp("arms", "base", "right", 0, 9, ["kcck", "kkkk"], { k: at(INK, 1), c: pin(cy, 0) });
      satchel(s, "#5A5E70", { strap: mg, clasp: cy, side: "right" });
      shoes(s, WHITE, { h: 4, sole: cy, chunky: true, cuff: cloth(mg), lace: INK });
      const h = ramp("#3A3450");
      hair(s, h, {
        part: 2,
        streak: { c: cy, at: ["f0", "f1", "r7", "r6", "r5"] },
        b: { f: "66433333", r: "77765444", l: "44444444", k: "66666666" },
        o: { f: "76521000", r: "77654333", l: "22222222", k: "55555555" },
      });
      s.put("head", "base", 3, 5, cloth(mixRamp(s.tone, h, 0.7)), { faces: ["left"] });
      s.stamp("head", "outer", "left", 3, 3, ["kk", "kc", "kk"], { k: at(INK, 1), c: pin(cy, 0) });
      s.stamp("head", "outer", "front", 3, 3, ["kkkkk", "mMmMm"], {
        k: at(INK, 1),
        m: pin(mg, 1),
        M: pin(mg, 0),
      });
      s.stamp("head", "outer", "left", 0, 3, ["kkk", "mM."], {
        k: at(INK, 1),
        m: pin(mg, 1),
        M: pin(mg, 2),
      });
      face(s, ["........", "LwD..DwL", ".WI..IW.", "...nn.d.", "...oo..."], {
        eye: "#2E8FA8",
        brow: "#2A2438",
        lash: "#1E1A2A",
        pal: { d: pin(cy, 0) },
      });
    },
  },
  {
    id: "lumen-unit",
    name: "Lumen Unit",
    model: "classic",
    tags: ["android", "robot", "sci-fi"],
    draw(s) {
      const sh = ramp("#E6E9EE");
      const gl = "#6FB8FF";
      person(s, mixRamp(TONE.porcelain, sh, 0.7));
      const pl = cloth(sh, { tex: "satin", soft: 0.3, fold: 0 });
      const jt = cloth(INK, { tex: "rib", fold: 0 });
      s.put("body", "base", 0, 11, pl, { top: true, bottom: true });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        0,
        [
          "ssjjjjss",
          "sssjjsss",
          "ssssssss",
          "ssgGGgss",
          "ssGwwGss",
          "ssgGGgss",
          ".ssssss.",
          "jj.ss.jj",
          "jjj..jjj",
          "jjjjjjjj",
          ".ssssss.",
          "ss.ss.ss",
        ],
        { s: pl, j: jt, g: pin(gl, 2), G: pin(gl, 1), w: pin("#FFFFFF", 0) },
      );
      s.put("body", "base", 8, 9, jt, { faces: ["left", "right", "back"] });
      s.stamp("body", "base", "back", 2, 1, ["jGGj", ".jj.", ".jj.", ".Gj.", ".jj.", ".jG."], {
        j: jt,
        G: pin(gl, 1),
      });
      for (const p of ["arms", "legs"]) {
        s.put(p, "base", 0, 11, pl, { top: true, bottom: true });
        s.put(p, "base", 5, 5, jt);
      }
      s.put("arms", "base", 0, 0, jt, { top: true });
      s.stamp("arms", "base", "right", 1, 2, ["g.", "g.", "g."], { g: pin(gl, 1) });
      s.stamp("arms", "base", "right", 1, 7, ["g.", "g.", "gg"], { g: pin(gl, 1) });
      s.put("arms", "base", 10, 11, jt, { bottom: true });
      s.put("arms", "outer", 1, 3, tile("ss.s", { s: cloth(sh, { lift: -0.8 }) }));
      s.stamp("legs", "base", "right", 1, 7, ["g.", "g.", "g."], { g: pin(gl, 1) });
      s.put("legs", "outer", 6, 9, cloth(sh, { lift: -0.5, fold: 0 }), {
        faces: ["front", "right", "left"],
      });
      s.put("legs", "base", 10, 11, jt, { bottom: true });
      const h = ramp("#A9B4D8");
      hair(s, h, {
        part: 5,
        b: { f: "44433333", r: "66667777", l: "66667777", k: "77777777" },
        o: { f: "54432100", r: "44556666", l: "44445555", k: "66666666" },
      });
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, 3, 3, ["jj", "jg", "jj"], { j: at(INK, 1), g: pin(gl, 0) });
      face(s, ["........", ".jG..Gj.", ".Gw..wG.", "j......j", "j..mm..j"], {
        pal: { j: pin(sh, 4), G: pin(gl, 2), w: pin("#E8FAFF", 0), m: pin(STEEL, 3) },
      });
      s.stamp("head", "base", "front", 5, 6, ["j"], { j: pin(gl, 1) });
    },
  },
  {
    id: "space-mechanic",
    name: "Space Mechanic",
    model: "classic",
    tags: ["mechanic", "space", "work"],
    draw(s) {
      person(s, TONE.umber);
      const or = ramp("#D96C34");
      shirt(s, cloth("#D8DADF", { soft: 0.7 }), { sleeve: 4, neck: "crew" });
      s.stamp("arms", "base", "right", 1, 5, ["o.", ".o"], { o: at(INK, 4) });
      trousers(s, cloth(or, { soft: 0.9 }), { len: 10, waist: 7, cuff: cloth(or, { lift: 1.2 }) });
      s.put("body", "outer", 7, 8, cloth(or, { tex: "fold", lift: -0.4 }));
      s.stamp("body", "outer", "front", 2, 7, ["oOOo", "oooo", "O..o", "o..O", "o..."], {
        o: at(or, 1),
        O: at(or, 3),
      });
      s.stamp("body", "outer", "back", 1, 7, ["......", "tttttt"], { t: at(or, 4) });
      s.put("body", "outer", 9, 9, cloth("#5A4238"), { faces: ["right", "left", "back"] });
      s.stamp("body", "outer", "right", 0, 9, ["bbbb", "SsyB", "s.y."], {
        b: at("#5A4238", 1),
        B: at("#5A4238", 3),
        s: at(STEEL, 0),
        S: at(STEEL, 2),
        y: pin("#F4C83E", 1),
      });
      s.stamp("legs", "outer", "front", 0, 4, ["pppp", "pqqp", "pppp"], {
        p: at(INK, 1),
        q: at(INK, 3),
      });
      s.stamp("legs", "base", "right", 1, 0, new Array(9).fill("w."), { w: at("#F2E3C8", 1) });
      shoes(s, cloth(INK), { h: 2, sole: STEEL, toe: STEEL, chunky: true });
      gloves(s, cloth("#C9A24A", { tex: "leather" }), { from: 9, cuff: INK });
      const h = ramp("#4E3430");
      hair(s, h, {
        style: "coily",
        b: { f: "33222233", r: "55555666", l: "55555666", k: "66666666" },
        o: { f: "42000024", r: "33333333", l: "33333333", k: "33333333" },
      });
      bun(s, h, 1, 1, { size: 6 });
      s.put("head", "outer", 1, 2, tile("rrrr rwrr", { r: cloth("#B83E4A"), w: at("#F6E8D8", 1) }));
      s.stamp("head", "outer", "front", 5, 0, ["r.r", ".R."], {
        r: at("#B83E4A", 1),
        R: at("#B83E4A", 4),
      });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", "k..nn...", "k.mWWm.."], {
        eye: "#6E4A26",
        brow: "#241614",
        lash: "#1A1012",
        pal: { k: at(INK, 3) },
      });
      s.stamp("head", "base", "front", 0, 6, ["ac"], { a: at(s.tone, 1), c: at(INK, 3) });
    },
  },
  {
    id: "friendly-visitor",
    name: "Friendly Visitor",
    model: "classic",
    tags: ["alien", "space", "funny"],
    draw(s) {
      const sk = ramp("#8FCB6A");
      person(s, sk);
      const li = ramp("#9A7AD0");
      const m = cloth(li, { tex: "satin", soft: 0.4 });
      shirt(s, m, { neck: "high", sleeve: 10 });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        0,
        ["y......y", ".y....y.", "..yyyy..", "...oO...", "...Oo..."],
        { y: at("#F6D94E", 1), o: pin("#FF8AC0", 0), O: pin("#FF8AC0", 2) },
      );
      s.stamp("body", "base", "back", 0, 0, ["y......y", ".y....y.", "..yyyy.."], {
        y: at("#F6D94E", 1),
      });
      s.put("body", "base", 8, 8, cloth("#F6D94E"));
      s.put("arms", "outer", 8, 9, cloth("#F6D94E", { lift: 0.4 }));
      s.put("arms", "outer", 0, 0, cloth("#F6D94E"), { top: true });
      trousers(s, m, { len: 8, waist: 9 });
      shoes(s, cloth("#F6D94E", { tex: "leather" }), {
        h: 4,
        cuff: cloth("#F6D94E", { lift: -1 }),
        sole: "#C08A2A",
      });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        1,
        ["...ee...", "..eWWe..", ".kk..kk.", "kwKkkKwk", "kKKkkKKk", ".kk..kk.", "..mwwm.."].map(
          (r) => r.replace("kwKkkKwk", "kwK..Kwk").replace("kKKkkKKk", "kKk..kKk"),
        ),
        {
          e: at(sk, 3),
          W: at(sk, 0),
          k: pin("#20243A", 3),
          K: pin("#3E5A9A", 2),
          w: pin("#FFFFFF", 0),
          m: at(sk, 4),
        },
      );
      s.stamp("head", "outer", "top", 1, 3, ["pP..pP", "PP..PP"], {
        p: at("#FF8AC0", 0),
        P: at("#FF8AC0", 2),
      });
      s.stamp("head", "outer", "front", 1, 0, ["g....g"], { g: at(sk, 3) });
      for (const [f, x, y] of [
        ["back", 2, 2],
        ["back", 5, 4],
        ["back", 3, 6],
        ["right", 2, 2],
        ["left", 5, 3],
      ])
        s.stamp("head", "base", f, x, y, ["dd", "d."], { d: at(sk, 4) });
      s.stamp("arms", "base", "right", 1, 10, ["s.", ".s"], { s: at(sk, 4) });
      s.stamp("body", "outer", "left", 1, 8, ["kk", "kc", "kk"], {
        k: at(INK, 2),
        c: pin("#5FE0E8", 0),
      });
    },
  },
  {
    id: "rocket-pilot",
    name: "Rocket Pilot",
    model: "classic",
    tags: ["pilot", "retro", "adventure"],
    draw(s) {
      person(s, TONE.sand);
      const br = ramp("#8A5434");
      const cream = ramp("#F0E0BE");
      shirt(s, cloth("#5A6E7E", { tex: "knit" }), { neck: "high" });
      trousers(s, cloth("#A99A72", { soft: 0.8 }), { len: 8 });
      s.stamp(
        "legs",
        "outer",
        "right",
        0,
        2,
        ["hh..", "pp..", "pp.."].map((r) => r.replaceAll(".", "p")),
        { h: at("#A99A72", 0), p: at("#A99A72", 3) },
      );
      shoes(s, cloth("#4E342C", { tex: "leather" }), { h: 5, cuff: "#7A4E36", sole: "#2A1C1E" });
      jacket(s, cloth(br, { tex: "leather", soft: 0.9 }), {
        gap: "...XX...",
        to: 9,
        sleeve: 11,
        hem: cloth(cream, { tex: "fur" }),
        cuff: cloth(cream, { tex: "fur" }),
      });
      s.stamp("body", "outer", "front", 0, 0, ["fffwwfff", ".ffwwff.", "...WW..."], {
        f: cloth(cream, { tex: "fur" }),
        w: at("#F6F2EC", 1),
        W: at("#F6F2EC", 3),
      });
      s.put("body", "outer", 0, 1, cloth(cream, { tex: "fur" }), { faces: ["back"], top: true });
      s.stamp("body", "outer", "front", 5, 3, ["yry"], { y: pin(GOLD, 1), r: pin("#D8433A", 1) });
      s.stamp(
        "arms",
        "outer",
        "right",
        1,
        3,
        ["rrr", "ryr", ".r."].map((r) => r),
        { r: at("#C8443A", 1), y: at("#F4D05A", 0) },
      );
      s.stamp("body", "outer", "back", 2, 3, [".ww.", ".wr.", "wwrr", "wwrr", "o..o"], {
        w: at("#F6F2EC", 1),
        r: at("#C8443A", 2),
        o: at("#F2A23C", 1),
      });
      gloves(s, cloth("#4E342C", { tex: "leather" }));
      hair(s, "#C98A3E", {
        style: "wavy",
        part: 5,
        b: { f: "33222233", r: "44444444", l: "44444444", k: "66666666" },
        o: { f: "00000000", r: "0", l: "0", k: "0", top: false },
      });
      s.put("head", "outer", 0, 1, cloth(br, { tex: "leather" }), { top: true });
      s.put("head", "outer", 2, 7, cloth(br, { tex: "leather" }), {
        faces: ["back", "right", "left"],
      });
      s.stamp(
        "head",
        "outer",
        "front",
        0,
        2,
        ["b......b", "b......b", "b......b", "b......b", "b......b", "bb....bb"],
        { b: cloth(br, { lift: 0.8 }) },
      );
      s.stamp("head", "outer", "right", 3, 4, ["fff", "fFf", "fff"], {
        f: at(cream, 1),
        F: at(cream, 3),
      });
      s.stamp("head", "outer", "left", 2, 4, ["fff", "fFf", "fff"], {
        f: at(cream, 1),
        F: at(cream, 3),
      });
      s.stamp("head", "outer", "front", 0, 0, ["sggssggs", "sgGssgGs"], {
        s: at(STEEL, 1),
        g: pin("#9FE0EE", 0),
        G: pin("#4EA0C0", 2),
      });
      s.put("head", "outer", 1, 1, cloth(INK), { faces: ["back", "right", "left"] });
      face(s, [".BB..BB.", ".WD..DW.", ".WI..IW.", ".cHHHHc.", "...mm..."], {
        eye: "#4E86B0",
        brow: "#8E5A26",
        lash: "#5A3622",
        pal: { H: at("#C98A3E", 3) },
      });
    },
  },
  {
    id: "arena-visor",
    name: "Arena Visor",
    model: "classic",
    tags: ["pvp", "masked", "gamer"],
    draw(s) {
      person(s, TONE.rose);
      const rd = "#F6C93E";
      const ch = ramp("#3E5FA6");
      const m = cloth(ch, { soft: 0.8 });
      shirt(s, m, { neck: "high" });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        1,
        ["r......r", "rr....rr", ".rr..rr.", "..rrrr..", "...rr...", "........", "........"],
        { r: at(rd, 2) },
      );
      s.stamp(
        "body",
        "base",
        "back",
        0,
        2,
        [
          "rr....rr",
          ".rr..rr.",
          "..rrrr..",
          "...rr...",
          "rr....rr",
          ".rr..rr.",
          "..rrrr..",
          "...rr...",
        ],
        { r: at(rd, 2) },
      );
      s.stamp("arms", "base", "right", 0, 3, ["r..r", ".rr.", "r..r", ".rr."], { r: at(rd, 2) });
      s.put("arms", "outer", 8, 10, cloth("#22232C", { tex: "leather" }));
      s.put("arms", "outer", 8, 8, cloth(rd));
      s.put("arms", "base", 11, 11, cloth("#22232C"), { bottom: true });
      trousers(s, cloth("#22232C", { soft: 0.9 }), { len: 9 });
      s.put("legs", "outer", 4, 6, cloth(ch, { tex: "metal", fold: 0 }), { faces: ["front"] });
      s.stamp("legs", "outer", "front", 1, 5, ["rr"], { r: pin(rd, 1) });
      s.stamp("legs", "base", "right", 1, 0, new Array(9).fill("r."), { r: at(rd, 3) });
      belt(s, "#5A5E70", { y: 9, buckle: rd });
      shoes(s, cloth("#ECECF0"), { h: 3, sole: rd, chunky: true, toe: ch });
      hair(s, "#E9D9B8", { part: 4, b: { f: "44333344" }, o: null });
      hood(s, m, { lining: "#24305E", back: 2 });
      s.stamp("head", "outer", "front", 1, 1, [".hh.h.", "h.hh.h"], { h: at("#E9D9B8", 2) });
      face(s, ["........", ".WD..DW.", ".WI..IW.", "........", "........"], {
        eye: "#D98A2E",
        lash: "#3A2024",
      });
      s.stamp("head", "outer", "front", 1, 5, ["bbbbbb", "brbbrb", "bbrrbb"], {
        b: at("#22232C", 1),
        r: pin(rd, 1),
      });
      s.stamp("head", "outer", "front", 0, 3, ["r......r"], { r: at(rd, 3) });
      headphones(s, ch, { glow: rd });
    },
  },
  {
    id: "toasty-bot",
    name: "Toasty",
    model: "classic",
    tags: ["robot", "funny", "food"],
    draw(s) {
      const mt = ramp("#7FC4C8");
      const chrome = ramp("#C9D2DC");
      const pl = cloth(mt, { tex: "metal", fold: 0, soft: 0.4 });
      const cr = cloth(chrome, { tex: "metal", fold: 0, soft: 0.4 });
      const br = ramp("#C98444");
      const crumb = ramp("#F4D9A2");
      for (const p of ["head", "body"]) s.put(p, "base", 0, 11, pl, { top: true, bottom: true });
      for (const p of ["arms", "legs"])
        s.put(p, "base", 0, 11, tile("a b", { a: at(chrome, 1), b: at(chrome, 4) }), {
          top: true,
          bottom: true,
        });
      s.stamp(
        "head",
        "base",
        "top",
        0,
        0,
        [
          "cccccccc",
          "ckkkkkkc",
          "cbwwwwbc",
          "ckkkkkkc",
          "ckkkkkkc",
          "cbwwwwbc",
          "ckkkkkkc",
          "cccccccc",
        ],
        { c: at(chrome, 1), k: at(INK, 3), b: at(br, 1), w: at(crumb, 1) },
      );
      s.put("head", "outer", 0, 1, tile("tttttttt wwwwwwww", { t: cloth(br), w: cloth(crumb) }), {
        faces: ["front", "back"],
      });
      s.stamp("head", "outer", "front", 0, 0, ["-tttttt-", "-twwwwt-", "........"], {
        t: at(br, 2),
        w: at(crumb, 1),
      });
      s.stamp("head", "outer", "back", 0, 0, ["-tttttt-", "-twwwwt-", "........"], {
        t: at(br, 2),
        w: at(crumb, 2),
      });
      s.stamp(
        "head",
        "base",
        "front",
        0,
        2,
        ["cccccccc", ".kk..kk.", ".kw..kw.", "p......p", ".k.oo.k.", "..kkkk.."].map((r) => r),
        {
          c: at(chrome, 1),
          k: pin(INK, 3),
          w: pin("#FFFFFF", 0),
          p: at("#F29A94", 1),
          o: at(mt, 1),
        },
      );
      s.stamp("head", "outer", "right", 2, 3, ["ss.", "srs", ".ss", ".k.", "kkk"], {
        s: at(chrome, 2),
        r: pin("#E8483C", 1),
        k: at(INK, 2),
      });
      s.stamp(
        "body",
        "base",
        "front",
        0,
        0,
        [
          "cccccccc",
          "........",
          ".kkkkkk.",
          ".kooook.",
          ".kOoOok.",
          ".koOoOk.",
          ".kkkkkk.",
          "........",
          "..d..D..",
          "........",
          "cccccccc",
          "CCCCCCCC",
        ],
        {
          c: at(chrome, 1),
          C: at(chrome, 3),
          k: at(INK, 2),
          o: pin("#FF9A3E", 1),
          O: pin("#FFD06A", 0),
          d: pin("#E8483C", 1),
          D: pin("#F4C83E", 1),
        },
      );
      s.stamp("body", "outer", "front", 1, 2, ["cccccc", "-----c".replace("c", "-"), "------"], {
        c: at(chrome, 0),
      });
      s.stamp("body", "base", "back", 1, 3, ["kkkkkk", "......", "kkkkkk", "......", "kkkkkk"], {
        k: at(mt, 5),
      });
      s.stamp("body", "outer", "back", 5, 7, ["k.", "k.", "kk", ".k", "PP"], {
        k: at(INK, 2),
        P: at(chrome, 1),
      });
      s.put("arms", "outer", 8, 11, cloth("#D9503E", { tex: "quilt" }), { bottom: true });
      s.put("arms", "outer", 8, 8, cloth("#F6EEDC"));
      s.put("arms", "outer", 0, 1, pl, { top: true });
      s.put("legs", "base", 9, 11, cr, { bottom: true });
      s.put("legs", "outer", 10, 11, pl, { bottom: true });
      bow(s, "#D9503E", "body", "outer", "front", 2, 0);
    },
  },
];
