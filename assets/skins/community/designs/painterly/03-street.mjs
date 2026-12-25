// Everyday clothes: streetwear, hoodies, coats for the rain, retro.

import {
  at,
  beanie,
  belt,
  bun,
  cloth,
  face,
  flesh,
  glasses,
  gloves,
  hair,
  headphones,
  hood,
  hoodDown,
  jacket,
  mixRamp,
  person,
  pin,
  plaid,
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

const WHITE = ramp("#F1EEE8");

export default [
  {
    id: "half-pipe",
    name: "Half Pipe",
    model: "classic",
    tags: ["skater", "streetwear", "boy"],
    draw(s) {
      person(s, TONE.honey);
      const tee = ramp("#3E4A5E");
      shirt(
        s,
        stripes([
          [WHITE, 1],
          ["#C65A3E", 1],
        ]),
        { sleeve: 11 },
      );
      s.put("body", "base", 2, 11, cloth(tee, { soft: 0.8 }), { t0: 0 });
      s.put("arms", "outer", 0, 4, cloth(tee, { soft: 0.8 }), { top: true });
      s.put("body", "base", 0, 1, cloth(tee), { top: true });
      s.stamp("body", "base", "front", 3, 0, ["ss"], { s: at(s.tone, 2) });
      s.stamp("body", "base", "front", 2, 3, ["y..y", ".yy.", "yooy", ".oo."], {
        y: at("#F0C050", 1),
        o: at("#E07A3E", 2),
      });
      s.stamp("body", "base", "back", 1, 3, ["yy..yy", ".yooy.", "..oo..", ".yooy.", "yy..yy"], {
        y: at("#F0C050", 1),
        o: at("#E07A3E", 2),
      });
      trousers(s, cloth("#B49A72", { soft: 0.8 }), {
        len: 10,
        cuff: cloth("#B49A72", { lift: 1 }),
      });
      s.stamp(
        "legs",
        "outer",
        "right",
        1,
        4,
        ["ppp", "qqq", "qqq", "rrr"].map((r) => r.slice(0, 3)),
        { p: at("#B49A72", 1), q: at("#B49A72", 2), r: at("#B49A72", 4) },
      );
      s.stamp("legR", "base", "front", 1, 5, ["kk", ".k"], { k: at(s.tone, 3) });
      shoes(s, cloth("#2E2D35"), { h: 2, sole: WHITE, toe: "#454450" });
      hair(s, "#54362A", {
        style: "wavy",
        b: { f: "44333344", r: "66667788", l: "66667788" },
        o: { f: "00000000", r: "44556677", l: "44556677", k: "88888888", top: false },
        body: { k: "01222210" },
      });
      beanie(s, cloth("#D9923B", { tex: "rib" }), {
        rows: 3,
        brim: cloth("#D9923B", { tex: "rib", lift: 0.9 }),
        brimRows: 1,
      });
      s.stamp("head", "outer", "front", 1, 3, ["h.h..hh."], { h: at("#54362A", 2) });
      s.stamp("head", "outer", "front", 5, 2, ["ww"], { w: at(WHITE, 1) });
      face(s, ["........", ".BB..BB.", ".WD..DW.", "..snn...", "...mmm.."], {
        eye: "#4C7A4E",
        brow: "#3A241E",
      });
    },
  },
  {
    id: "violet-static",
    name: "Violet Static",
    model: "slim",
    tags: ["gamer", "headset", "hoodie"],
    draw(s) {
      person(s, TONE.rose);
      const v = ramp("#6D58B8");
      const f = cloth(v, { soft: 0.8 });
      shirt(s, f, { cuff: "#2E2A44" });
      s.put("arms", "base", 6, 9, cloth("#2E2A44"));
      s.put("arms", "outer", 6, 6, cloth("#52E0D0"));
      hoodDown(s, f, { lining: "#2E2A44" });
      s.stamp("body", "outer", "front", 2, 1, ["c..c", "c..c", "...c"], { c: at("#52E0D0", 1) });
      s.stamp("body", "base", "front", 2, 5, ["c..c", ".cc.", ".cc.", "c..c"], {
        c: pin("#52E0D0", 1),
      });
      s.put("body", "outer", 11, 11, cloth("#2E2A44", { tex: "rib" }));
      trousers(s, cloth("#34313F"), { len: 9, waist: 12 });
      s.stamp("legs", "base", "right", 1, 0, new Array(9).fill("cw"), {
        c: at("#52E0D0", 2),
        w: at("#DADCEB", 2),
      });
      s.put("legs", "base", 9, 9, WHITE);
      shoes(s, WHITE, { h: 2, sole: "#52E0D0", chunky: true, toe: "#D8D3EA" });
      hair(s, "#E58BB4", {
        part: 4,
        tips: "#7FB8F0",
        dip: 9,
        b: { f: "44333344" },
        o: { f: "64324346", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "8a0000a7", r: "4456", l: "4456", k: "79aaaa97" },
      });
      headphones(s, "#EDEAF4", { glow: "#52E0D0", mic: true });
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".c....c.", "...m...."], {
        eye: "#3E8FC8",
        lash: "#4A2A4E",
        brow: "#B4608C",
      });
    },
  },
  {
    id: "varsity-green",
    name: "Varsity Green",
    model: "classic",
    tags: ["varsity", "school", "boy"],
    draw(s) {
      person(s, TONE.ebony);
      const g = ramp("#2F6A4C");
      const rib = tile("wggw", { w: WHITE, g });
      shirt(s, cloth("#D8D6D2", { soft: 0.8 }), { sleeve: 6 });
      trousers(s, cloth("#7088B0", { tex: "denim" }), { len: 10 });
      s.stamp("legs", "base", "front", 1, 4, ["ww", "sw"], {
        w: at("#B9C8E2", 1),
        s: at(s.tone, 2),
      });
      jacket(s, cloth(g), {
        gap: "...XX...",
        sleeve: 11,
        sleeveMat: cloth(WHITE, { tex: "leather", soft: 0.8 }),
        hem: rib,
        cuff: rib,
      });
      s.put("body", "outer", 0, 0, rib, { top: true });
      s.stamp("body", "outer", "front", 3, 0, ["--"], {});
      s.stamp(
        "body",
        "outer",
        "front",
        5,
        3,
        ["yy.", "y..", "yy."].map((r) => r.slice(0, 2)),
        { y: at("#F0C44E", 1) },
      );
      s.stamp("body", "outer", "front", 1, 8, ["w....w", ".w..w."], { w: at(WHITE, 2) });
      s.stamp("body", "outer", "back", 1, 3, ["yyyyyy", "yggggy", "ygyygy", "yggggy", "yyyyyy"], {
        y: at("#F0C44E", 1),
        g: at(g, 3),
      });
      shoes(s, WHITE, { h: 2, sole: "#F6F2EA", toe: "#CDC8C0", lace: g });
      s.put("legs", "base", 10, 10, stripes([[g, 1]]), { faces: ["back"] });
      hair(s, "#33272A", {
        style: "coily",
        b: { f: "33333333", r: "33333444", l: "33333444", k: "55555555" },
        o: { f: "22222222", r: "22222222", l: "22222222", k: "33333333" },
      });
      s.put("head", "base", 3, 4, cloth(mixRamp(s.tone, "#33272A", 0.6)), {
        faces: ["back"],
        t0: 0,
      });
      s.put("head", "base", 5, 6, flesh(s.tone), { faces: ["back"] });
      face(s, [".BB..BB.", ".WD..DW.", ".WD..DW.", "...nn...", "..mWWm.."], {
        eye: "#4A2C1C",
        brow: "#171012",
        white: "#F4ECE0",
      });
    },
  },
  {
    id: "peach-puffer",
    name: "Peach Puffer",
    model: "classic",
    tags: ["streetwear", "winter", "girl"],
    draw(s) {
      person(s, TONE.olive);
      const p = ramp("#F0A583");
      shirt(s, cloth(WHITE, { tex: "rib" }), { neck: "high", to: 11 });
      trousers(s, cloth("#8A8FA3", { soft: 0.8 }), { len: 11, waist: 9 });
      s.stamp("legs", "base", "right", 1, 0, new Array(11).fill("ws"), {
        w: at(WHITE, 1),
        s: at("#8A8FA3", 3),
      });
      const q = cloth(p, { tex: "quilt", fold: 0, soft: 0.8 });
      jacket(s, q, {
        gap: "..XXXX..",
        to: 8,
        sleeve: 11,
        hem: cloth(p, { lift: 1.6 }),
        cuff: cloth(p, { lift: 1.6 }),
      });
      s.stamp("body", "outer", "front", 0, 0, ["qqq..qqq", "qq....qq"], {
        q: cloth(p, { lift: -1 }),
      });
      s.stamp("body", "outer", "front", 5, 3, ["w"], { w: pin(WHITE, 0) });
      shoes(s, cloth("#F4F1EC"), { h: 3, sole: "#EBB49C", chunky: true, lace: p });
      hair(s, "#2E2430", {
        part: 3,
        b: { f: "44333344", r: "77788888", l: "77788888" },
        o: { f: "43211234", r: "55567888", l: "55567888", k: "88888888" },
        body: { k: "00277200" },
      });
      s.stamp("head", "outer", "back", 2, 4, ["abba", "tTTt"], {
        a: at("#2E2430", 0),
        b: at("#2E2430", 2),
        t: at(p, 1),
        T: at(p, 3),
      });
      s.stamp(
        "body",
        "outer",
        "back",
        2,
        0,
        ["abca", "acba", "bbca", "abcb", ".bca", ".ac.", "..b."],
        { a: at("#2E2430", 0), b: at("#2E2430", 1), c: at("#2E2430", 3) },
      );
      for (const f of ["right", "left"])
        s.stamp("head", "outer", f, f === "right" ? 3 : 3, 6, ["g", "g"], { g: pin("#E9C15A", 1) });
      face(s, [".bb..bb.", "LLD..DLL", ".WI..IW.", ".c....c.", "...oo..."], {
        eye: "#6B4A30",
        lash: "#231823",
        brow: "#33262C",
        lip: "#D0605A",
      });
    },
  },
  {
    id: "bucket-hat",
    name: "Bucket Hat",
    model: "classic",
    tags: ["streetwear", "summer", "casual"],
    draw(s) {
      person(s, TONE.caramel);
      const c = ramp("#6FA38C");
      const sh = sprinkle(
        cloth("#F0DFC0", { tex: "fold", soft: 0.4 }),
        ["#D9704E", "#4C8C8C", "#E6B34A"],
        { every: 4, seed: 3 },
      );
      shirt(s, cloth("#FBF7EF"), { sleeve: 0, neck: "crew" });
      s.put("body", "outer", 0, 10, sh, { top: true });
      s.stamp("body", "outer", "front", 3, 0, new Array(11).fill("--"), {});
      s.stamp("body", "outer", "front", 0, 0, ["ccc..ccc", ".cc..cc.", "..c..c.."], {
        c: at("#F0DFC0", 0),
      });
      s.put("arms", "outer", 0, 4, sh, { top: true });
      s.put("arms", "base", 0, 3, sh, { top: true });
      trousers(s, cloth("#5F7FA8", { tex: "denim" }), { len: 6, cuff: "#9DB8D8" });
      socks(s, WHITE, { top: 8, cuff: tile("w", { w: cloth(c) }) });
      shoes(s, cloth("#D9704E"), { h: 2, sole: WHITE, toe: WHITE });
      s.stamp("arms", "base", "right", 0, 9, ["brbr"], {
        b: at("#E6B34A", 1),
        r: at("#4C8C8C", 1),
      });
      hair(s, "#2D211F", {
        style: "locs",
        b: { f: "33333333", r: "55566777", l: "55566777", k: "88888888" },
        o: { f: "40000004", r: "55566677", l: "55566677", k: "87878787", top: false },
      });
      s.put("head", "outer", 0, 1, cloth(c, { soft: 0.7 }), { top: true });
      s.put(
        "head",
        "outer",
        2,
        3,
        tile("abab baba", { a: cloth(c, { lift: 0.8 }), b: cloth(c, { lift: 1.3 }) }),
        {},
      );
      s.stamp("head", "outer", "front", 2, 3, ["----"], {});
      s.stamp("head", "outer", "front", 1, 1, ["yy"], { y: at("#E6B34A", 1) });
      face(s, ["........", ".BB..BB.", ".WD..DW.", "...nn...", "..mWWm.."], {
        eye: "#4F3120",
        brow: "#211616",
      });
    },
  },
  {
    id: "cargo-khaki",
    name: "Cargo Khaki",
    model: "classic",
    tags: ["streetwear", "y2k", "girl"],
    draw(s) {
      person(s, TONE.bronze);
      const kh = ramp("#8B8A5C");
      const cr = ramp("#D94F5C");
      shirt(s, cloth(cr, { tex: "rib" }), { sleeve: 4, neck: "square", trim: WHITE });
      s.put("arms", "base", 3, 3, WHITE);
      trousers(s, cloth(kh, { soft: 0.9 }), { len: 10, waist: 8, cuff: cloth(kh, { lift: 1.2 }) });
      belt(s, "#D8D2C2", { y: 8, buckle: "#9AA0AE" });
      s.stamp("legs", "outer", "right", 0, 3, ["hhhh", "kbbk", "aaab", "aaab", "cccc"], {
        h: at(kh, 0),
        a: at(kh, 2),
        b: at(kh, 3),
        c: at(kh, 5),
        k: at(kh, 1),
      });
      s.stamp("legs", "outer", "front", 0, 7, ["d..d", ".dd."], { d: at(kh, 4) });
      s.stamp("body", "outer", "right", 1, 9, ["g.", ".g", "g."], { g: pin("#C9CCD8", 1) });
      s.stamp("legR", "outer", "front", 0, 0, [".g", "g."], { g: pin("#C9CCD8", 1) });
      shoes(s, WHITE, { h: 2, sole: cr, chunky: true, toe: "#DDD6CC" });
      const hc = ramp("#3E2A28");
      hair(s, hc, {
        part: 3,
        b: { f: "44322344", r: "66666777", l: "66666777" },
        o: { f: "53000035", r: "43333344", l: "43333344", k: "66666666" },
      });
      bun(s, "#543A34", 0, 2, { size: 3 });
      bun(s, "#543A34", 5, 2, { size: 3 });
      s.stamp("head", "outer", "right", 3, 0, ["bab", "cbc"], {
        a: at(hc, 0),
        b: at(hc, 1),
        c: at(hc, 4),
      });
      s.stamp("head", "outer", "left", 2, 0, ["bab", "cbc"], {
        a: at(hc, 0),
        b: at(hc, 1),
        c: at(hc, 4),
      });
      s.stamp("head", "outer", "front", 2, 1, ["pg"], {
        p: pin("#F2A7C0", 1),
        g: pin("#F2D35A", 1),
      });
      glasses(s, "#D9A6C8", { rows: ["GgF.FGgF"], y: 2, lens: "#F2A06A" });
      face(s, [".bb..bb.", "LwD..DwL", ".WI..IW.", ".c.nn.c.", "...oO..."], {
        eye: "#5E3B22",
        brow: "#231618",
        lash: "#1C1216",
        lip: "#B8434C",
      });
    },
  },
  {
    id: "retro-windbreaker",
    name: "Retro Windbreaker",
    model: "classic",
    tags: ["retro", "sporty", "boy"],
    draw(s) {
      person(s, TONE.peach);
      const teal = ramp("#22A39B");
      const mag = ramp("#D9468C");
      const nav = ramp("#34346E");
      const yel = ramp("#F7CE46");
      const zig = (c) => {
        const z = [0, 1, 2, 1][((c.x % 4) + 4) % 4];
        const y = c.y - z;
        return (
          y < 2
            ? cloth(teal, { tex: "satin", soft: 0.3 })
            : y < 3
              ? cloth(yel)
              : y < 6
                ? cloth(mag, { tex: "satin", soft: 0.3 })
                : y < 7
                  ? cloth(WHITE)
                  : cloth(nav, { tex: "satin", soft: 0.3 })
        )(c);
      };
      shirt(s, zig, { neck: "high", cuff: nav });
      s.put("body", "outer", 0, 0, cloth(teal), { top: true });
      s.stamp(
        "body",
        "base",
        "front",
        3,
        0,
        ["ss", "zs", "z.", "z.", "z.", "z.", "z.", "z.", "z.", "z.", "z."],
        { s: at(WHITE, 2), z: at(nav, 4) },
      );
      s.stamp("body", "outer", "front", 3, 0, ["--"], {});
      s.put("body", "outer", 11, 11, cloth(nav, { tex: "rib" }));
      trousers(s, cloth(nav, { tex: "satin", soft: 0.4 }), {
        len: 10,
        waist: 12,
        stripe: { c: mag, w: 2 },
      });
      s.put("legs", "outer", 9, 9, cloth(teal));
      shoes(s, WHITE, { h: 2, sole: "#E3DED6", toe: yel });
      hair(s, "#7A4A2C", {
        style: "curly",
        part: 4,
        b: { f: "33334444", r: "44455678", l: "44455678" },
        o: { f: "44333532", r: "33345678", l: "33345678", k: "88888888" },
        body: { k: "01333310" },
      });
      s.put(
        "head",
        "outer",
        2,
        2,
        stripes(
          [
            [mag, 1],
            [WHITE, 1],
          ],
          { vertical: true },
        ),
      );
      s.put("head", "outer", 2, 2, cloth(mag));
      s.stamp(
        "head",
        "outer",
        "front",
        1,
        3,
        [".hh.hhh."].map((r) => r.slice(0, 6)),
        { h: at("#7A4A2C", 3) },
      );
      face(s, ["........", ".WD..DW.", ".WI..IW.", "...nn...", "..mmm..."], {
        eye: "#4B82B4",
        brow: "#5A3420",
        lash: "#4A2A20",
      });
    },
  },
  {
    id: "patchwork-denim",
    name: "Patchwork Denim",
    model: "classic",
    tags: ["denim", "casual", "girl"],
    draw(s) {
      person(s, TONE.sand);
      const d = ramp("#5B7DB0");
      const dl = ramp("#9BB6D8");
      const dd = ramp("#364E7E");
      const patch = (c) => {
        const q = (Math.floor((c.x + 40) / 3) * 2 + Math.floor((c.y + 1) / 3)) % 4;
        const m = cloth([d, dl, dd, d][q], { tex: "denim" });
        const p = m(c);
        return (c.x + 40) % 3 === 0 && c.y % 2 === 0 ? { r: ramp("#E9C98A"), i: 1.5 } : p;
      };
      shirt(
        s,
        stripes([
          [WHITE, 1],
          ["#D8555A", 1],
        ]),
        { neck: "wide" },
      );
      trousers(s, patch, { len: 10, waist: 9, cuff: dl });
      belt(s, "#7A4A32", { y: 8 });
      jacket(s, cloth(d, { tex: "denim" }), {
        gap: "..XXXX..",
        to: 7,
        sleeve: 10,
        cuff: dl,
        hem: dd,
        edge: dl,
      });
      s.stamp("body", "outer", "front", 0, 3, ["h......h", "f......."], {
        h: at(dd, 2),
        f: pin("#F0A03C", 1),
      });
      s.stamp("body", "outer", "back", 2, 2, [".rr.", "ryyr", "ryyr", ".rr."], {
        r: at("#D8555A", 1),
        y: at("#F6D05E", 1),
      });
      s.stamp("arms", "outer", "right", 1, 3, ["gg", "gG"], {
        g: at("#7DB46A", 1),
        G: at("#7DB46A", 3),
      });
      shoes(s, cloth("#D8555A"), { h: 2, sole: WHITE, toe: WHITE });
      hair(s, "#C98E4C", {
        style: "straight",
        part: 6,
        tips: "#E9C88A",
        dip: 10,
        b: { f: "55433333", r: "88888888", l: "88888888" },
        o: { f: "76421001", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "50000005", r: "3333", l: "3333", k: "44444444" },
      });
      s.stamp("head", "outer", "front", 5, 1, ["rwr"], { r: pin("#D8555A", 1), w: pin(WHITE, 0) });
      face(s, ["....bb..", ".wD..DwL", ".WI..IWL", "fc.nn.cf", "...oo..."], {
        eye: "#5C9068",
        brow: "#94602E",
        lash: "#5A3524",
      });
    },
  },
  {
    id: "puddle-jumper",
    name: "Puddle Jumper",
    model: "classic",
    tags: ["rain", "cozy", "kid"],
    draw(s) {
      person(s, TONE.honey);
      const y = ramp("#F6C433");
      const m = cloth(y, { tex: "satin", soft: 0.5 });
      shirt(
        s,
        stripes([
          [WHITE, 1],
          ["#3C5C8C", 1],
        ]),
        {},
      );
      trousers(s, cloth("#3C5C8C", { tex: "denim" }), { len: 12 });
      jacket(s, m, { gap: "........", tails: 3, sleeve: 11, cuff: cloth(y, { lift: 1.4 }) });
      s.stamp(
        "body",
        "outer",
        "front",
        3,
        1,
        ["bz", ".z", "bz", ".z", "bz", ".z", "bz", ".z", "bz", ".z"],
        { b: pin("#8C5A34", 1), z: at(y, 4) },
      );
      s.stamp("body", "outer", "front", 0, 8, ["ppp..ppp", "........"], { p: at(y, 4) });
      shoes(s, cloth("#E2553F", { tex: "leather" }), {
        h: 5,
        cuff: cloth("#E2553F", { lift: -1 }),
        sole: "#7C2A2C",
      });
      hair(s, "#4B2E24", {
        b: { f: "44333344", r: "88888888", l: "88888888" },
        o: null,
        body: { f: "00000000" },
      });
      hood(s, m, { lining: "#C48A28", back: 0 });
      s.stamp("head", "outer", "front", 0, 1, ["yyyyyyyy", "Y......Y", "Y......Y"], {
        y: at(y, 1),
        Y: at(y, 3),
      });
      s.stamp("head", "outer", "front", 1, 2, ["hhh..h"], { h: at("#4B2E24", 2) });
      s.stamp("body", "outer", "front", 1, 0, ["h....h", "h....h", "a....a"], {
        h: at("#4B2E24", 2),
        a: at("#4B2E24", 4),
      });
      for (const [f, x, yy] of [
        ["back", 2, 2],
        ["back", 5, 5],
        ["right", 2, 3],
        ["left", 4, 5],
      ])
        s.stamp("head", "outer", f, x, yy, ["w"], { w: pin("#FFF3C0", 0) });
      s.stamp(
        "body",
        "outer",
        "back",
        1,
        3,
        [".dd...", "dd....", "....d.", "...dd.", "......", ".d...."],
        { d: at(y, 3) },
      );
      face(s, ["........", "LwD..DwL", ".WI..IW.", ".C....C.", "..mOOm.."], {
        eye: "#5A3A24",
        lash: "#33201E",
      });
    },
  },
  {
    id: "lumber-flannel",
    name: "Lumber Flannel",
    model: "classic",
    tags: ["flannel", "outdoors", "beard"],
    draw(s) {
      person(s, TONE.rose);
      const fl = plaid("#B53A34", "#4A2230", "#EFD0A0");
      shirt(s, cloth("#D9D3C8", { soft: 0.6 }), { sleeve: 0, neck: "crew" });
      s.put("arms", "base", 0, 6, fl, { top: true });
      s.put("arms", "outer", 5, 6, plaid("#D06A58", "#8A4A4C", "#F6E6C6"));
      s.put("body", "outer", 0, 11, fl, { top: true });
      s.stamp(
        "body",
        "outer",
        "front",
        3,
        0,
        ["--", "--", "--", "--", "--", "bk", ".k", "bk", ".k", "bk", ".k", "bk"],
        { b: pin("#F4E8D0", 1), k: at("#4A2230", 3) },
      );
      s.stamp("body", "outer", "front", 1, 0, ["C.--.C", "c....c"], {
        C: at("#D06A58", 1),
        c: at("#8A4A4C", 2),
      });
      trousers(s, cloth("#4D5566", { tex: "denim" }), { len: 9 });
      shoes(s, cloth("#A9703C", { tex: "leather" }), {
        h: 4,
        sole: "#3A2723",
        lace: "#E9CC94",
        cuff: "#C99258",
      });
      s.stamp("arms", "base", "right", 1, 8, ["tt.", "t.t"], { t: at(s.tone, 3) });
      const h = ramp("#9A5630");
      hair(s, h, {
        part: 2,
        b: { f: "22222233", r: "44444566", l: "44444566", k: "77777777" },
        o: { f: "33211122", r: "22222333", l: "22222333", k: "44444444" },
      });
      s.stamp("head", "outer", "front", 0, 5, ["b......b", "bBhhhhBb", "bBhMMhBb"], {
        b: at(h, 2),
        B: at(h, 3),
        h: at(h, 1),
        M: at("#C7746A", 3),
      });
      s.stamp("head", "outer", "right", 6, 5, ["Bb", "Bb", ".B"], { b: at(h, 2), B: at(h, 3) });
      s.stamp("head", "outer", "left", 0, 5, ["bB", "bB", "B."], { b: at(h, 2), B: at(h, 3) });
      face(s, ["BBB..BBB", ".WD..DW.", ".xI..Ix.", "...nn...", "........"], {
        eye: "#5B88A0",
        brow: "#7A3E22",
      });
    },
  },
  {
    id: "sunday-cardigan",
    name: "Sunday Cardigan",
    model: "classic",
    tags: ["cozy", "knitwear", "everyday"],
    draw(s) {
      person(s, TONE.cocoa);
      const lil = ramp("#B79AD6");
      shirt(s, cloth("#F6E9D4", { tex: "fold" }), { neck: "scoop" });
      s.stamp("body", "base", "front", 3, 3, ["ff", "gf"], {
        f: at("#E88A9C", 1),
        g: at("#8DB46C", 2),
      });
      skirt(s, sprinkle(cloth("#6A4E94", { tex: "fold" }), ["#F2CFE0", "#F4D77A"], { every: 4 }), {
        waist: 8,
        len: 9,
        hem: cloth("#6A4E94", { lift: 1.3 }),
      });
      jacket(s, cloth(lil, { tex: "cable" }), {
        gap: "..XXXX..",
        to: 9,
        sleeve: 11,
        edge: cloth(lil, { lift: -1 }),
        hem: cloth(lil, { tex: "rib", lift: 0.6 }),
        cuff: cloth(lil, { tex: "rib", lift: 0.6 }),
      });
      s.stamp("body", "outer", "front", 1, 4, ["b", ".", "b", ".", "b"], { b: pin("#F8E7B4", 1) });
      shoes(s, cloth("#6B3F33", { tex: "leather" }), { h: 2 });
      const h = ramp("#6B4632");
      hair(s, h, {
        style: "coily",
        b: { f: "33222233" },
        o: { f: "44322344", r: "88888888", l: "88888888", k: "88888888" },
        body: { f: "31000013", r: "3333", l: "3333", k: "33333333" },
      });
      glasses(s, "#F0D9A0");
      face(s, [".bb..bb.", ".wD..Dw.", ".WI..IW.", ".c.nn.c.", "...oO..."], {
        eye: "#5A3018",
        brow: "#3A241E",
        lip: "#B84A56",
      });
    },
  },
  {
    id: "night-market",
    name: "Night Market",
    model: "classic",
    tags: ["techwear", "streetwear", "masked"],
    draw(s) {
      person(s, TONE.sand);
      const b = ramp("#3A3F4B");
      const o = ramp("#F2763A");
      shirt(s, cloth("#23262F"), { neck: "high" });
      jacket(s, cloth(b, { tex: "satin", soft: 0.4 }), {
        gap: "........",
        sleeve: 11,
        cuff: "#23262F",
        tails: 0,
      });
      s.stamp(
        "body",
        "outer",
        "front",
        0,
        0,
        [
          "....zz..",
          "...Zz...",
          "o..z..oo",
          "o..z....",
          "...z.aaa",
          "ooozoabb",
          "...z.abb",
          "...z....",
          "pp.z.pp.",
          "qq.z.qq.",
          "qq.z.qq.",
          "rrrzrrrr",
        ].map((r) => r.slice(0, 8)),
        {
          z: at(o, 1),
          Z: at(o, 3),
          o: at(o, 2),
          a: at(b, 0),
          b: at(b, 3),
          p: at(b, 0),
          q: at(b, 3),
          r: at(b, 5),
        },
      );
      s.stamp("arms", "outer", "right", 0, 2, ["oooo", "....", ".ww.", ".ww."], {
        o: at(o, 1),
        w: at("#D9DEE6", 1),
      });
      s.stamp("body", "outer", "back", 1, 2, ["wwwwww", "w.ww.w", "wwwwww", "......", "oooooo"], {
        w: at("#D9DEE6", 1),
        o: at(o, 2),
      });
      trousers(s, cloth("#2C2F39", { soft: 0.8 }), { len: 9 });
      s.stamp("legs", "outer", "right", 0, 2, ["ssss", "aaab", "aaab", "cccc", ".s..", "s..."], {
        s: at(o, 2),
        a: at(b, 1),
        b: at(b, 3),
        c: at(b, 5),
      });
      s.put("legs", "outer", 1, 1, tile("s...", { s: at("#D9DEE6", 2) }));
      shoes(s, cloth("#E6E4E0"), { h: 3, sole: o, chunky: true, toe: b });
      gloves(s, "#23262F");
      hair(s, "#E9E3DA", {
        part: 5,
        b: { f: "44433334", r: "33336777", l: "33336777" },
        o: { f: "54443214", r: "22223556", l: "22223556", k: "77777777" },
      });
      face(s, ["........", ".WD..DW.", "........", "........", "........"], {
        eye: "#8A5A30",
        lash: "#2A2024",
      });
      s.put("head", "base", 5, 7, cloth("#23262F", { lift: -0.4 }), { faces: ["front"] });
      s.stamp("head", "outer", "front", 0, 5, ["bbbbbbbb", "bowbbwob", ".bboobb."], {
        b: cloth(b),
        o: at(o, 1),
        w: at("#D9DEE6", 1),
      });
      s.stamp("head", "outer", "right", 4, 5, ["bbbb"], { b: at(b, 3) });
      s.stamp("head", "outer", "left", 0, 5, ["bbbb"], { b: at(b, 3) });
    },
  },
];
