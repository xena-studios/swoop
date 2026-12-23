import data from "../../../../../assets/brand/pixel-icons.json";

// Swoop's own pixel art: instance icons, the default player head and the mark. Each is
// a grid of characters, one per pixel ('.' is clear), and a palette.

export interface PixelArt {
  rows: string[];
  palette: Record<string, string>;
}

// The art itself lives in assets/brand/pixel-icons.json, shared with swoop-core, which draws
// each instance's Dock icon from the same grids.
export const ICONS: Record<string, { label: string; art: PixelArt }> = Object.fromEntries(
  Object.entries(data.icons).map(([id, i]) => [
    id,
    { label: i.label, art: { rows: i.rows, palette: i.palette as Record<string, string> } },
  ]),
);

export const ICON_IDS = Object.keys(ICONS);

/** The head offline players get: a miner with a warm-white helmet stripe. */
export const DEFAULT_HEAD: PixelArt = data.head;

/** Swoop's mark at 16x16 (assets/brand/swoop/swoop-pixel.svg), in the text colour. */
export const LOGO: PixelArt = data.logo;

/** One <rect> per horizontal run of a colour: few elements, crisp at any size. */
export function runs(art: PixelArt): { x: number; y: number; w: number; fill: string }[] {
  const out: { x: number; y: number; w: number; fill: string }[] = [];
  art.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x] as string;
      let w = 1;
      while (row[x + w] === c) w++;
      const fill = art.palette[c];
      if (fill) out.push({ x, y, w, fill });
      x += w;
    }
  });
  return out;
}

/** The Wardrobe's rail icon: a pixel shirt in the rail's text colour. */
export const WARDROBE_ICON: PixelArt = {
  rows: [
    "...aa..aa...",
    ".aaaa..aaaa.",
    "aaaaaaaaaaaa",
    "aaaaaaaaaaaa",
    "aa.aaaaaa.aa",
    "...aaaaaa...",
    "...aaaaaa...",
    "...aaaaaa...",
    "...aaaaaa...",
    "...aaaaaa...",
    "...aaaaaa...",
    "...aaaaaa...",
  ],
  palette: { a: "currentColor" },
};
