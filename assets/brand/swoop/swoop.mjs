// Swoop's mark from one source: a bird in the shape of an S, flying to the right, with a
// wing at the top right and an eye cut out of its curve.
//
//   node assets/brand/swoop/swoop.mjs
//
// Writes, next to this file:
//   swoop.svg         the mark, one colour (currentColor), the eye see-through
//   swoop-tile.svg    the app icon: the mark in warm white on an ink tile
//   swoop-pixel.svg   16x16 pixel version for in-game, drawn by hand (PIXELS below)
// and the copies other places keep: the site's src/assets/brand/ and public/favicon.svg, the
// launcher's splash (web/apps/app/index.html) and `logo` in assets/brand/pixel-icons.json.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const INK = "#14120F";
const WHITE = "#F3EFE7";

// The mark sits in a SIZE x SIZE box. Absolute M, L, H, C, Q and Z only: brand_textures.py
// reads this path too.
const SIZE = 160;
const PATH =
  "M154 5C148 36 129 53.5 94 58.5C68.1 62.2 55 70 47 87C65 76.5 84 82.5 104 70C120 60 137 64 145 77L157 82.5L142 89C127 128 93 152 51 147C31 144.6 19 145 4 153C11 132 28 119.1 54 117C78 115.1 93 107 101 93C56 117 8.7 104 16 65C21.3 36.8 45 19 88 21C120.2 22.5 139 18 154 5ZM33.5 59C35.3 46 45 37 58.5 37Q62.2 37 60.8 40.8L54.2 59Q53.1 62 50 62H36.5Q33.1 62 33.5 59Z";

const PIXELS = [
  "...............#",
  ".............###",
  ".....##########.",
  "...###########..",
  "..##..#######...",
  ".##...####......",
  ".######....##...",
  ".####....#####..",
  "..##############",
  "...######.####..",
  "....###..####...",
  ".......######...",
  "...#########....",
  "..#########.....",
  ".###.####.......",
  "##..............",
];

const shape = `<path fill-rule="evenodd" d="${PATH}"/>`;
const mark = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" fill="${fill}">
  <title>Swoop</title>
  ${shape}
</svg>
`;

// App icon: an ink tile (rounded square), the mark at 80% of it.
const T = 200;
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T} ${T}">
  <title>Swoop</title>
  <rect width="${T}" height="${T}" rx="44" fill="${INK}"/>
  <path fill="${WHITE}" fill-rule="evenodd" transform="translate(${(T - SIZE) / 2} ${(T - SIZE) / 2})" d="${PATH}"/>
</svg>
`;

let rects = "";
PIXELS.forEach((row, y) => {
  [...row].forEach((c, x) => {
    if (c === "#") rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  });
});
const pixel = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges">
  <title>Swoop</title>
  ${rects}
</svg>
`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" fill="${INK}">
  <style>@media (prefers-color-scheme: dark){path{fill:${WHITE}}}</style>
  ${shape}
</svg>
`;

const write = (path, text) => writeFileSync(join(root, path), text);
write("assets/brand/swoop/swoop.svg", mark("currentColor"));
write("assets/brand/swoop/swoop-tile.svg", tile);
write("assets/brand/swoop/swoop-pixel.svg", pixel);
write("web/apps/site/src/assets/brand/swoop.svg", mark("currentColor"));
write("web/apps/site/src/assets/brand/swoop-ink.svg", mark(INK));
write("web/apps/site/src/assets/brand/swoop-white.svg", mark(WHITE));
write("web/apps/site/public/favicon.svg", favicon);

/** Replace the one match of `re` in a file. */
function patch(path, re, text) {
  const old = readFileSync(join(root, path), "utf8");
  if (!re.test(old)) throw new Error(`${path}: nothing matches ${re}`);
  write(path, old.replace(re, text));
}
patch(
  "web/apps/app/index.html",
  /<svg viewBox="[^"]*" fill="currentColor" aria-hidden="true">\s*<path[^>]*\/>/,
  `<svg viewBox="0 0 ${SIZE} ${SIZE}" fill="currentColor" aria-hidden="true">\n        ${shape}`,
);
const rows = PIXELS.map((r) => `      "${r.replaceAll("#", "m")}"`).join(",\n");
patch("assets/brand/pixel-icons.json", /("logo": \{\s*"rows": \[\n)[^\]]*(\n\s*\])/, `$1${rows}$2`);
console.log("wrote the mark and its copies");
