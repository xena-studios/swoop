// Painting on the 3D model: which skin pixel is under the pointer. Uses the skinview3d
// viewer's own camera and meshes, so it matches what's drawn.

import type { SkinViewer } from "skinview3d";
import { type Intersection, type Object3D, Raycaster, Vector2 } from "three";
import { boxFace, faceOf, type Layer, type PartId, uvToPixel, type Variant } from "./uv";

const PARTS = new Set<string>(["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"]);

function describe(obj: Object3D): { part: PartId; layer: Layer } | null {
  let layer: Layer | null = null;
  for (let o: Object3D | null = obj; o; o = o.parent) {
    if (o.name === "inner") layer = "base";
    else if (o.name === "outer") layer = "outer";
    if (PARTS.has(o.name) && layer) return { part: o.name as PartId, layer };
    if (o.name === "cape" || o.name === "elytra" || o.name === "ears") return null;
  }
  return null;
}

/** Whether a mesh is part of the model actually shown (slim and classic arms both exist). */
function shown(obj: Object3D, root: Object3D, ignoreLayerHidden: boolean): boolean {
  for (let o: Object3D | null = obj; o && o !== root; o = o.parent) {
    if (!o.visible) {
      // A hidden layer can still be painted on when it's the one picked.
      if (ignoreLayerHidden && (o.name === "inner" || o.name === "outer")) continue;
      return false;
    }
  }
  return true;
}

export interface Hit {
  x: number;
  y: number;
  part: PartId;
  layer: Layer;
}

const raycaster = new Raycaster();
const ndc = new Vector2();

/** The pixel on `layer` under the client point, or null. */
export function pick(
  viewer: SkinViewer,
  clientX: number,
  clientY: number,
  layer: Layer,
  variant: Variant,
): Hit | null {
  const rect = viewer.canvas.getBoundingClientRect();
  ndc.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  viewer.camera.updateMatrixWorld();
  raycaster.setFromCamera(ndc, viewer.camera);
  const root = viewer.playerObject.skin;
  const hits: Intersection[] = raycaster.intersectObject(root, true);
  for (const h of hits) {
    if (!h.uv || h.faceIndex === undefined || h.faceIndex === null) continue;
    const d = describe(h.object);
    if (!d || d.layer !== layer || !shown(h.object, root, true)) continue;
    const face = faceOf(variant, d.part, d.layer, boxFace(h.faceIndex));
    const p = uvToPixel(h.uv, face);
    return { ...p, ...d };
  }
  return null;
}
