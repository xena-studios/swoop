// Where each body part's faces live on a 64×64 skin. One table for the 2D canvas, the 3D
// raycast and the tools (fill stays on a face, mirror maps right limbs to left ones). The
// layout matches Minecraft's and skinview3d's (`setSkinUVs` in its model.js).

export type Variant = "classic" | "slim";
export type Layer = "base" | "outer";
export type PartId = "head" | "body" | "rightArm" | "leftArm" | "rightLeg" | "leftLeg";
export type FaceId = "top" | "bottom" | "right" | "front" | "left" | "back";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Face extends Rect {
  part: PartId;
  layer: Layer;
  face: FaceId;
}

export const SKIN_SIZE = 64;

export const PART_LABELS: Record<PartId, string> = {
  head: "Head",
  body: "Body",
  rightArm: "Right arm",
  leftArm: "Left arm",
  rightLeg: "Right leg",
  leftLeg: "Left leg",
};

export const FACE_LABELS: Record<FaceId, string> = {
  top: "top",
  bottom: "bottom",
  right: "right side",
  front: "front",
  left: "left side",
  back: "back",
};

/** Texture origin (u, v) and box size (w, h, d) of each part on each layer. */
function boxes(variant: Variant) {
  const arm = variant === "slim" ? 3 : 4;
  return [
    { part: "head", base: [0, 0], outer: [32, 0], size: [8, 8, 8] },
    { part: "body", base: [16, 16], outer: [16, 32], size: [8, 12, 4] },
    { part: "rightArm", base: [40, 16], outer: [40, 32], size: [arm, 12, 4] },
    { part: "leftArm", base: [32, 48], outer: [48, 48], size: [arm, 12, 4] },
    { part: "rightLeg", base: [0, 16], outer: [0, 32], size: [4, 12, 4] },
    { part: "leftLeg", base: [16, 48], outer: [0, 48], size: [4, 12, 4] },
  ] as const;
}

/** The six faces of a box unwrapped at (u, v): the standard Minecraft cross layout. */
function unwrap(u: number, v: number, w: number, h: number, d: number): Record<FaceId, Rect> {
  return {
    top: { x: u + d, y: v, w, h: d },
    bottom: { x: u + d + w, y: v, w, h: d },
    right: { x: u, y: v + d, w: d, h },
    front: { x: u + d, y: v + d, w, h },
    left: { x: u + d + w, y: v + d, w: d, h },
    back: { x: u + d + w + d, y: v + d, w, h },
  };
}

const cache = new Map<Variant, Face[]>();

/** Every face of every part on both layers. */
export function faces(variant: Variant): Face[] {
  const hit = cache.get(variant);
  if (hit) return hit;
  const out: Face[] = [];
  for (const b of boxes(variant)) {
    const [w, h, d] = b.size;
    for (const layer of ["base", "outer"] as const) {
      const [u, v] = b[layer];
      const rects = unwrap(u, v, w, h, d);
      for (const face of Object.keys(rects) as FaceId[]) {
        out.push({ part: b.part, layer, face, ...rects[face] });
      }
    }
  }
  cache.set(variant, out);
  return out;
}

export function faceOf(variant: Variant, part: PartId, layer: Layer, face: FaceId): Face {
  const f = faces(variant).find((x) => x.part === part && x.layer === layer && x.face === face);
  if (!f) throw new Error(`No ${face} face on ${part}`);
  return f;
}

export const inRect = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** The face a texture pixel belongs to, or null for unused pixels. */
export function faceAt(variant: Variant, x: number, y: number): Face | null {
  for (const f of faces(variant)) if (inRect(f, x, y)) return f;
  return null;
}

/** Which layer a texture pixel is on (null for unused pixels). */
export const layerAt = (variant: Variant, x: number, y: number): Layer | null =>
  faceAt(variant, x, y)?.layer ?? null;

/**
 * A raycast hit's texture coordinate (three.js: 0–1, origin bottom-left) to a pixel. The
 * point is kept inside `face` when one is given, so hits exactly on an edge land on the face
 * that was hit rather than its neighbour.
 */
export function uvToPixel(
  uv: { x: number; y: number },
  face?: Rect | null,
): { x: number; y: number } {
  let x = Math.floor(uv.x * SKIN_SIZE);
  let y = Math.floor((1 - uv.y) * SKIN_SIZE);
  if (face) {
    x = Math.min(face.x + face.w - 1, Math.max(face.x, x));
    y = Math.min(face.y + face.h - 1, Math.max(face.y, y));
  } else {
    x = Math.min(SKIN_SIZE - 1, Math.max(0, x));
    y = Math.min(SKIN_SIZE - 1, Math.max(0, y));
  }
  return { x, y };
}

/**
 * three.js BoxGeometry face groups, in order (+x, −x, +y, −y, +z, −z), and the face each one
 * shows in skinview3d's mapping (`[right, left, top, bottom, front, back]` in its model.js,
 * where its "right" is the column after the front: our `left`).
 */
const BOX_GROUPS: FaceId[] = ["left", "right", "top", "bottom", "front", "back"];

/** The face a BoxGeometry triangle (raycast `faceIndex`) belongs to. */
export const boxFace = (faceIndex: number): FaceId =>
  BOX_GROUPS[Math.floor(faceIndex / 2)] ?? "front";

const MIRROR: Partial<Record<PartId, PartId>> = {
  rightArm: "leftArm",
  leftArm: "rightArm",
  rightLeg: "leftLeg",
  leftLeg: "rightLeg",
};
const SWAP: Record<FaceId, FaceId> = {
  top: "top",
  bottom: "bottom",
  front: "front",
  back: "back",
  right: "left",
  left: "right",
};

/**
 * The pixel on the opposite limb that mirrors (x, y): right arm ↔ left arm, right leg ↔ left
 * leg, flipped side to side, as Minecraft does when it turns an old 64×32 skin into a 64×64
 * one. Null for the head, the body and unused pixels.
 */
export function mirrorPixel(
  variant: Variant,
  x: number,
  y: number,
): { x: number; y: number } | null {
  const f = faceAt(variant, x, y);
  if (!f) return null;
  const other = MIRROR[f.part];
  if (!other) return null;
  const g = faceOf(variant, other, f.layer, SWAP[f.face]);
  return { x: g.x + (f.w - 1 - (x - f.x)), y: g.y + (y - f.y) };
}
