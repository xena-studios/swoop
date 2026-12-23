// A skin's pixels and the edits the tools make. Plain RGBA in a Uint8ClampedArray (64×64),
// so it can go straight into ImageData and be tested without a canvas.
import { faceAt, inRect, type Layer, mirrorPixel, SKIN_SIZE, type Variant } from "./uv";

export type Rgba = [number, number, number, number];

export class Pixels {
  readonly data: Uint8ClampedArray;
  constructor(data?: Uint8ClampedArray) {
    this.data = data ?? new Uint8ClampedArray(SKIN_SIZE * SKIN_SIZE * 4);
  }
  static index(x: number, y: number) {
    return (y * SKIN_SIZE + x) * 4;
  }
  get(x: number, y: number): Rgba {
    const i = Pixels.index(x, y);
    const d = this.data;
    return [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0, d[i + 3] ?? 0];
  }
  clone() {
    return new Pixels(new Uint8ClampedArray(this.data));
  }
}

/** One changed pixel: its index and the colour before and after. */
export interface Change {
  i: number;
  before: Rgba;
  after: Rgba;
}

export const sameColor = (a: Rgba, b: Rgba) =>
  // Fully transparent pixels are equal whatever their RGB.
  (a[3] === 0 && b[3] === 0) || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]);

export function hexToRgba(hex: string, alpha = 255): Rgba {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, Math.round(alpha)];
}

export function rgbaToHex([r, g, b]: Rgba): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The colour a tool actually writes at (x, y): paint on the base layer is always opaque (like
 * vanilla, which draws it without transparency), paint on the outer layer takes the chosen
 * opacity, the eraser clears to transparent, and pixels outside the skin's used area are never
 * written.
 */
export function effectiveColor(
  variant: Variant,
  x: number,
  y: number,
  color: Rgba,
  erase: boolean,
): Rgba | null {
  const f = faceAt(variant, x, y);
  if (!f) return null;
  if (erase) return [0, 0, 0, 0];
  return f.layer === "base" ? [color[0], color[1], color[2], 255] : color;
}

export interface PaintOptions {
  variant: Variant;
  color: Rgba;
  erase?: boolean;
  mirror?: boolean;
  /** Only pixels on this layer are written (null: whichever layer the pixel is on). */
  layer?: Layer | null;
}

/** Sets pixels, returning what changed (mirrored pixels included). */
export function paint(px: Pixels, points: { x: number; y: number }[], o: PaintOptions): Change[] {
  const changes: Change[] = [];
  const seen = new Set<number>();
  const put = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= SKIN_SIZE || y >= SKIN_SIZE) return;
    const f = faceAt(o.variant, x, y);
    if (!f || (o.layer && f.layer !== o.layer)) return;
    const i = Pixels.index(x, y);
    if (seen.has(i)) return;
    seen.add(i);
    const after = effectiveColor(o.variant, x, y, o.color, Boolean(o.erase));
    if (!after) return;
    const before = px.get(x, y);
    if (sameColor(before, after) && before[3] === after[3]) return;
    px.data.set(after, i);
    changes.push({ i, before, after });
  };
  for (const p of points) {
    put(p.x, p.y);
    if (o.mirror) {
      const m = mirrorPixel(o.variant, p.x, p.y);
      if (m) put(m.x, m.y);
    }
  }
  return changes;
}

/** The pixels on a straight line (Bresenham), both ends included. */
export function linePoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    out.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

/**
 * The pixels a fill at (x, y) covers: the connected run of the same colour, kept on the one
 * face that was clicked (so filling a sleeve's front never spills onto its side).
 */
export function fillPoints(
  px: Pixels,
  variant: Variant,
  x: number,
  y: number,
): { x: number; y: number }[] {
  const face = faceAt(variant, x, y);
  if (!face) return [];
  const target = px.get(x, y);
  const out: { x: number; y: number }[] = [];
  const seen = new Uint8Array(SKIN_SIZE * SKIN_SIZE);
  const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop() as [number, number];
    if (!inRect(face, cx, cy)) continue;
    const k = cy * SKIN_SIZE + cx;
    if (seen[k]) continue;
    seen[k] = 1;
    if (!sameColor(px.get(cx, cy), target)) continue;
    out.push({ x: cx, y: cy });
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return out;
}

/**
 * An old-style 64×32 skin as a 64×64 one, the way Minecraft converts it: the right arm and
 * leg are copied, mirrored, to the left arm and leg, and the new outer areas start empty.
 */
export function fromLegacy(legacy: Uint8ClampedArray): Pixels {
  const px = new Pixels();
  px.data.set(legacy.subarray(0, SKIN_SIZE * 32 * 4));
  const variant: Variant = "classic";
  for (let y = 16; y < 32; y++) {
    for (let x = 0; x < 56; x++) {
      const f = faceAt(variant, x, y);
      if (!f || (f.part !== "rightArm" && f.part !== "rightLeg") || f.layer !== "base") continue;
      const m = mirrorPixel(variant, x, y);
      if (m) px.data.set(px.get(x, y), Pixels.index(m.x, m.y));
    }
  }
  return px;
}

/** A blank skin to start from: a plain light base and an empty outer layer. */
export function blankSkin(variant: Variant, color: Rgba = [214, 196, 170, 255]): Pixels {
  const px = new Pixels();
  for (let y = 0; y < SKIN_SIZE; y++) {
    for (let x = 0; x < SKIN_SIZE; x++) {
      const f = faceAt(variant, x, y);
      if (f?.layer === "base") px.data.set(color, Pixels.index(x, y));
    }
  }
  return px;
}
