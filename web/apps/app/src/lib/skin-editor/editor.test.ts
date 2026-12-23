import { SkinObject } from "skinview3d";
import { BoxGeometry, type BufferAttribute, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { History } from "./history";
import {
  blankSkin,
  fillPoints,
  fromLegacy,
  hexToRgba,
  linePoints,
  Pixels,
  paint,
  rgbaToHex,
} from "./pixels";
import {
  boxFace,
  type FaceId,
  faceAt,
  faceOf,
  faces,
  mirrorPixel,
  type PartId,
  SKIN_SIZE,
  uvToPixel,
} from "./uv";

const RED = hexToRgba("#ff0000");
const BLUE = hexToRgba("#0000ff");

describe("UV map", () => {
  it("covers the standard layout without overlaps", () => {
    for (const variant of ["classic", "slim"] as const) {
      const owner = new Map<number, string>();
      for (const f of faces(variant)) {
        for (let y = f.y; y < f.y + f.h; y++)
          for (let x = f.x; x < f.x + f.w; x++) {
            const k = y * SKIN_SIZE + x;
            expect(owner.has(k), `${variant} ${f.part} ${f.face} overlaps ${owner.get(k)}`).toBe(
              false,
            );
            owner.set(k, `${f.part} ${f.layer} ${f.face}`);
          }
      }
      // 6 parts × 2 layers × 6 faces.
      expect(faces(variant)).toHaveLength(72);
    }
  });

  it("knows familiar spots", () => {
    expect(faceAt("classic", 8, 8)).toMatchObject({ part: "head", layer: "base", face: "front" });
    expect(faceAt("classic", 40, 8)).toMatchObject({ part: "head", layer: "outer", face: "front" });
    expect(faceAt("classic", 20, 20)).toMatchObject({ part: "body", layer: "base", face: "front" });
    expect(faceAt("classic", 0, 0)).toBeNull();
    // A classic arm's 4th front column is unused on a slim model.
    expect(faceAt("classic", 47, 20)).toMatchObject({ part: "rightArm" });
    expect(faceAt("slim", 47, 20)?.face).not.toBe("front");
  });

  it("matches skinview3d's geometry, face by face", () => {
    for (const variant of ["classic", "slim"] as const) {
      const skin = new SkinObject();
      skin.modelType = variant === "slim" ? "slim" : "default";
      for (const part of [
        "head",
        "body",
        "rightArm",
        "leftArm",
        "rightLeg",
        "leftLeg",
      ] as PartId[]) {
        const bp = skin[part];
        for (const layer of ["base", "outer"] as const) {
          const holder = layer === "base" ? bp.innerLayer : bp.outerLayer;
          const meshes: Mesh[] = [];
          holder.traverse((o) => {
            if ((o as Mesh).isMesh && (o as Mesh).visible !== false) meshes.push(o as Mesh);
          });
          // Slim and classic arms are separate meshes; the shown one is visible.
          const mesh = meshes.find((m) => m.geometry instanceof BoxGeometry) as Mesh;
          const uv = mesh.geometry.attributes.uv as BufferAttribute;
          for (let g = 0; g < 6; g++) {
            let minX = 1;
            let minY = 1;
            let maxX = 0;
            let maxY = 0;
            for (let v = g * 4; v < g * 4 + 4; v++) {
              minX = Math.min(minX, uv.getX(v));
              maxX = Math.max(maxX, uv.getX(v));
              minY = Math.min(minY, uv.getY(v));
              maxY = Math.max(maxY, uv.getY(v));
            }
            const face = faceOf(variant, part, layer, boxFace(g * 2));
            expect(
              {
                x: Math.round(minX * 64),
                y: Math.round((1 - maxY) * 64),
                w: Math.round((maxX - minX) * 64),
                h: Math.round((maxY - minY) * 64),
              },
              `${variant} ${part} ${layer} group ${g}`,
            ).toEqual({ x: face.x, y: face.y, w: face.w, h: face.h });
          }
        }
      }
    }
  });

  it("turns raycast UVs into pixels, kept on the hit face", () => {
    // Centre of the head's front face (8..16, 8..16).
    expect(uvToPixel({ x: 12.5 / 64, y: 1 - 12.5 / 64 })).toEqual({ x: 12, y: 12 });
    // Exactly on the front face's right edge: stays on the front.
    const front = faceOf("classic", "head", "base", "front");
    expect(uvToPixel({ x: 16 / 64, y: 1 - 12 / 64 }, front)).toEqual({ x: 15, y: 12 });
    expect(uvToPixel({ x: 2, y: -1 })).toEqual({ x: 63, y: 63 });
  });

  it("mirrors limbs side to side", () => {
    for (const variant of ["classic", "slim"] as const) {
      for (const f of faces(variant)) {
        if (f.part === "head" || f.part === "body") continue;
        for (let y = f.y; y < f.y + f.h; y++)
          for (let x = f.x; x < f.x + f.w; x++) {
            const m = mirrorPixel(variant, x, y);
            expect(m, `${variant} ${x},${y}`).not.toBeNull();
            if (!m) continue;
            // Mirroring twice comes back; the mirror is on the other limb, same layer.
            expect(mirrorPixel(variant, m.x, m.y)).toEqual({ x, y });
            const g = faceAt(variant, m.x, m.y);
            expect(g?.layer).toBe(f.layer);
            expect(g?.part).not.toBe(f.part);
          }
      }
    }
    expect(mirrorPixel("classic", 12, 12)).toBeNull();
    // Right arm's front-left column ↔ left arm's front-right column.
    const ra = faceOf("classic", "rightArm", "base", "front");
    const la = faceOf("classic", "leftArm", "base", "front");
    expect(mirrorPixel("classic", ra.x, ra.y + 3)).toEqual({ x: la.x + la.w - 1, y: la.y + 3 });
    const side: FaceId = "right";
    const rs = faceOf("classic", "rightLeg", "outer", side);
    const ls = faceOf("classic", "leftLeg", "outer", "left");
    expect(mirrorPixel("classic", rs.x, rs.y)).toEqual({ x: ls.x + ls.w - 1, y: ls.y });
  });
});

describe("tools", () => {
  it("keeps the base layer opaque and the outer layer translucent", () => {
    const px = new Pixels();
    paint(px, [{ x: 8, y: 8 }], { variant: "classic", color: [255, 0, 0, 100] });
    expect(px.get(8, 8)).toEqual([255, 0, 0, 255]);
    paint(px, [{ x: 40, y: 8 }], { variant: "classic", color: [255, 0, 0, 100] });
    expect(px.get(40, 8)).toEqual([255, 0, 0, 100]);
    paint(px, [{ x: 0, y: 0 }], { variant: "classic", color: RED });
    expect(px.get(0, 0)[3]).toBe(0);
    paint(px, [{ x: 8, y: 8 }], { variant: "classic", color: RED, erase: true });
    expect(px.get(8, 8)[3]).toBe(0);
  });

  it("paints the mirror too, and only on the chosen layer", () => {
    const px = new Pixels();
    const ra = faceOf("classic", "rightArm", "base", "front");
    const changes = paint(px, [{ x: ra.x, y: ra.y }], {
      variant: "classic",
      color: RED,
      mirror: true,
    });
    expect(changes).toHaveLength(2);
    const m = mirrorPixel("classic", ra.x, ra.y);
    expect(m && px.get(m.x, m.y)).toEqual(RED);
    const none = paint(px, [{ x: 8, y: 8 }], { variant: "classic", color: RED, layer: "outer" });
    expect(none).toHaveLength(0);
  });

  it("draws lines end to end", () => {
    expect(linePoints(0, 0, 3, 0)).toHaveLength(4);
    expect(linePoints(0, 0, 3, 3)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);
    expect(linePoints(5, 5, 5, 5)).toEqual([{ x: 5, y: 5 }]);
  });

  it("fills one face and stops at its edge", () => {
    const px = blankSkin("classic");
    const front = faceOf("classic", "head", "base", "front");
    const pts = fillPoints(px, "classic", front.x + 1, front.y + 1);
    expect(pts).toHaveLength(front.w * front.h);
    expect(pts.every((p) => faceAt("classic", p.x, p.y)?.face === "front")).toBe(true);
    // A line splits the face; the fill stays on its side.
    paint(px, linePoints(front.x, front.y + 4, front.x + 7, front.y + 4), {
      variant: "classic",
      color: BLUE,
    });
    expect(fillPoints(px, "classic", front.x, front.y)).toHaveLength(8 * 4);
    expect(fillPoints(px, "classic", 0, 0)).toEqual([]);
  });

  it("groups a stroke into one undo step", () => {
    const px = blankSkin("classic");
    const before = px.clone();
    const h = new History();
    h.begin();
    for (const x of [8, 9, 10, 9])
      h.record(paint(px, [{ x, y: 8 }], { variant: "classic", color: RED }));
    h.end();
    h.record(paint(px, [{ x: 12, y: 12 }], { variant: "classic", color: BLUE }));
    expect(h.canUndo).toBe(true);
    h.undo(px);
    expect(px.get(12, 12)).toEqual(before.get(12, 12));
    expect(px.get(9, 8)).toEqual(RED);
    h.undo(px);
    expect(px.data).toEqual(before.data);
    expect(h.canUndo).toBe(false);
    h.redo(px);
    expect(px.get(10, 8)).toEqual(RED);
    // A new edit clears redo.
    h.record(paint(px, [{ x: 20, y: 20 }], { variant: "classic", color: BLUE }));
    expect(h.canRedo).toBe(false);
  });

  it("converts old 64×32 skins like Minecraft does", () => {
    const legacy = new Uint8ClampedArray(64 * 32 * 4);
    const ra = faceOf("classic", "rightArm", "base", "front");
    legacy.set(RED, (ra.y * 64 + ra.x) * 4);
    const rl = faceOf("classic", "rightLeg", "base", "back");
    legacy.set(BLUE, ((rl.y + 2) * 64 + rl.x + 1) * 4);
    const px = fromLegacy(legacy);
    const la = faceOf("classic", "leftArm", "base", "front");
    expect(px.get(la.x + la.w - 1, la.y)).toEqual(RED);
    const ll = faceOf("classic", "leftLeg", "base", "back");
    expect(px.get(ll.x + ll.w - 2, ll.y + 2)).toEqual(BLUE);
    // The new outer areas start empty, and the editor can mirror the result back.
    const lo = faceOf("classic", "leftArm", "outer", "front");
    expect(px.get(lo.x, lo.y)[3]).toBe(0);
    expect(mirrorPixel("classic", la.x + la.w - 1, la.y)).toEqual({ x: ra.x, y: ra.y });
  });

  it("converts colours", () => {
    expect(hexToRgba("#f5a524")).toEqual([245, 165, 36, 255]);
    expect(hexToRgba("abc", 10)).toEqual([170, 187, 204, 10]);
    expect(rgbaToHex([245, 165, 36, 255])).toBe("#f5a524");
  });
});
