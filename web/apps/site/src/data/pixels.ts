// Pixel drawings for the feature pictures: rows of characters, a colour for each character.
export type Pixel = [x: number, y: number, fill: string];
export const paint = (rows: string[], colours: Record<string, string>): Pixel[] =>
  rows.flatMap((row, y) => [...row].flatMap((c, x) => (colours[c] ? [[x, y, colours[c]] as Pixel] : [])));

const PLAYER = [
  "..hhhhhhhh..",
  "..hhhhhhhh..",
  "..hssssssh..",
  "..swessews..",
  "..ssssssss..",
  "..ssddddss..",
  "aabbbbbbbbaa",
  "aabbbbbbbbaa",
  "aabbbbbbbbaa",
  "aabbbbbbbbaa",
  "ssbbbbbbbbss",
  "ssbbbbbbbbss",
  "..llllllll..",
  "..lllkklll..",
  "..lllkklll..",
  "..lllkklll..",
  "..lllkklll..",
  "..oookkooo..",
];
const base = { h: "#3b2a1c", s: "#d9a57a", w: "#fff", e: "#2b4a6a", d: "#a8744f", a: "#6d7f8c", b: "#8296a3", l: "#3c4654", k: "#303846", o: "#1f242c" };

/** Made-up players, seen from the front (12 × 18; the face is 8 × 6 from x 2). */
export const players = [
  paint(PLAYER, base),
  paint(PLAYER, { ...base, h: "#b4562c", s: "#efc3a0", d: "#cf8d6d", e: "#3c7a4a", a: "#33543f", b: "#40694f", l: "#5a4634", k: "#493829" }),
  paint(PLAYER, { ...base, h: "#17151a", s: "#8a5a3c", d: "#6a412a", e: "#5a3a22", a: "#6b2f3f", b: "#8a3d51", l: "#26262e", k: "#1c1c23" }),
];
