// Pixel drawings for the feature pictures: rows of characters, a colour for each character.
export type Pixel = [x: number, y: number, fill: string];
export const paint = (rows: string[], colours: Record<string, string>): Pixel[] =>
  rows.flatMap((row, y) => [...row].flatMap((c, x) => (colours[c] ? [[x, y, colours[c]] as Pixel] : [])));
