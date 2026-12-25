// Swoop's wings on a skinview3d player, for the store and the launcher's previews. The shape and
// the pose are the game's: WingMesh.java and WingFlap.java in mods/swoop-common. Change them there
// first, then here.
import type { SkinViewer } from "skinview3d";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  SRGBColorSpace,
  Texture,
} from "three";

/** The wing's span and height, its thickness and its hinge, in model pixels (y down). */
const SIZE = 16;
const THICKNESS = 0.75;
const HINGE = { x: 0.5, y: 3, z: 2.2, down: 5 };
/** The idle beat: radians a tick, and degrees. */
const BEAT = { speed: 0.11, size: 9, sweep: 30, lift: 8 };
const SOLID = 26;

export interface Wings {
  dispose(): void;
}

/** Puts wings on the viewer's player. `texture` is 2:1: the left wing's outside, then its inside.
 *  They beat slowly unless `still`. */
export async function addWings(viewer: SkinViewer, texture: string, { still = false } = {}): Promise<Wings> {
  const image = new Image();
  image.src = texture;
  await image.decode();
  const h = image.naturalHeight;
  if (image.naturalWidth !== h * 2) throw new Error("A wing texture is twice as wide as it's high.");
  const canvas = document.createElement("canvas");
  canvas.width = h * 2;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2D canvas.");
  ctx.drawImage(image, 0, 0);

  const map = new Texture(canvas);
  map.flipY = false;
  map.magFilter = NearestFilter;
  map.minFilter = NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  const material = new MeshStandardMaterial({ map, alphaTest: 0.1 });
  const geometry = shape(h, ctx.getImageData(0, 0, h * 2, h).data);

  // Inside this group y is down and z is back, from the top of the body, as in the game.
  const pair = new Group();
  pair.position.y = 6;
  pair.rotation.x = Math.PI;
  const hinges = [1, -1].map((side) => {
    const hinge = new Group();
    hinge.position.set(side * HINGE.x, HINGE.y, HINGE.z);
    hinge.rotation.order = "YZX";
    const wing = new Mesh(geometry, material);
    wing.position.y = -HINGE.down;
    // The right wing is the left one mirrored.
    wing.scale.x = side;
    // Each frame sets the pose for the next one.
    if (side === 1) wing.onBeforeRender = () => pose(performance.now() / 50);
    hinge.add(wing);
    pair.add(hinge);
    return { side, hinge };
  });
  const pose = (ticks: number) => {
    const s = still ? 0 : Math.sin(ticks * BEAT.speed);
    const sweep = ((BEAT.sweep - BEAT.size * 0.3 * s) * Math.PI) / 180;
    const lift = ((BEAT.lift + BEAT.size * s) * Math.PI) / 180;
    for (const { side, hinge } of hinges) hinge.rotation.set(0, -side * sweep, -side * lift);
  };
  pose(0);
  viewer.playerObject.skin.body.add(pair);

  return {
    dispose() {
      pair.removeFromParent();
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}

type Vec = readonly [number, number, number];
type Corner = [x: number, y: number, z: number, u: number, v: number];
/** The left wing: both faces, and an edge wherever a drawn texel meets a gap. */
function shape(h: number, rgba: Uint8ClampedArray): BufferGeometry {
  const at: number[] = [];
  const uv: number[] = [];
  const normal: number[] = [];
  const k = SIZE / h;
  const zo = THICKNESS / 2;
  /** Four corners as two triangles, counter-clockwise seen from where the normal points. */
  const quad = ([a, b, c, d]: [Corner, Corner, Corner, Corner], n: [number, number, number]) => {
    const [p, q] = [b, c].map((o) => [o[0] - a[0], o[1] - a[1], o[2] - a[2]] as const) as [Vec, Vec];
    const facing =
      (p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2];
    for (const [x, y, z, u, v] of facing < 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) {
      at.push(x, y, z);
      uv.push(u, v);
      normal.push(...n);
    }
  };
  quad([[0, 0, zo, 0.5, 0], [0, SIZE, zo, 0.5, 1], [SIZE, SIZE, zo, 0, 1], [SIZE, 0, zo, 0, 0]], [0, 0, 1]);
  quad([[SIZE, 0, -zo, 1, 0], [SIZE, SIZE, -zo, 1, 1], [0, SIZE, -zo, 0.5, 1], [0, 0, -zo, 0.5, 0]], [0, 0, -1]);

  // `s` counts texels out from the root, which is the outside face's right-hand column.
  const solid = (s: number, y: number) =>
    s >= 0 && y >= 0 && s < h && y < h && (rgba[(y * h * 2 + (h - 1 - s)) * 4 + 3] ?? 0) >= SOLID;
  for (let y = 0; y < h; y++)
    for (let s = 0; s < h; s++) {
      if (!solid(s, y)) continue;
      const u = (h - 0.5 - s) / (h * 2);
      const v = (y + 0.5) / h;
      const x0 = s * k;
      const x1 = x0 + k;
      const y0 = y * k;
      const y1 = y0 + k;
      for (const d of [-1, 1]) {
        const x = d < 0 ? x0 : x1;
        const yy = d < 0 ? y0 : y1;
        if (!solid(s + d, y)) quad([[x, y0, -zo, u, v], [x, y1, -zo, u, v], [x, y1, zo, u, v], [x, y0, zo, u, v]], [d, 0, 0]);
        if (!solid(s, y + d)) quad([[x0, yy, zo, u, v], [x1, yy, zo, u, v], [x1, yy, -zo, u, v], [x0, yy, -zo, u, v]], [0, d, 0]);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  return g;
}
