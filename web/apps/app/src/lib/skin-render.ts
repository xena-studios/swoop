// Small 3D pictures of skins for cards. One hidden viewer draws them all, one at a time, and
// each is kept until the app closes: a grid of skins needs no WebGL of its own.
import { SkinViewer } from "skinview3d";
import type { Variant } from "./skins";

const WIDTH = 240;
const HEIGHT = 320;

let studio: SkinViewer | null = null;
const done = new Map<string, Promise<string>>();
let last: Promise<unknown> = Promise.resolve();

function viewer(): SkinViewer {
  if (studio) return studio;
  const v = new SkinViewer({
    width: WIDTH,
    height: HEIGHT,
    pixelRatio: 1,
    renderPaused: true,
    preserveDrawingBuffer: true,
  });
  v.fov = 30;
  v.zoom = 0.96;
  v.playerObject.rotation.y = -0.5;
  v.playerObject.skin.leftArm.rotation.z = 0.08;
  v.playerObject.skin.rightArm.rotation.z = -0.08;
  v.playerObject.skin.leftArm.rotation.x = 0.25;
  v.playerObject.skin.rightArm.rotation.x = -0.25;
  v.playerObject.skin.leftLeg.rotation.x = -0.2;
  v.playerObject.skin.rightLeg.rotation.x = 0.2;
  studio = v;
  return v;
}

async function draw(src: string, variant: Variant): Promise<string> {
  // Between frames, so a page of skins doesn't hold up scrolling.
  await new Promise((r) => setTimeout(r));
  const v = viewer();
  await v.loadSkin(src, { model: variant === "slim" ? "slim" : "default" });
  v.render();
  const blob = await new Promise<Blob | null>((r) => v.canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("no picture");
  return URL.createObjectURL(blob);
}

/** A picture of the skin, as an object URL. Rejects without WebGL or when the skin won't load. */
export function renderSkin(src: string, variant: Variant): Promise<string> {
  const key = `${variant}:${src}`;
  const known = done.get(key);
  if (known) return known;
  const picture = last.then(() => draw(src, variant));
  last = picture.catch(() => {});
  done.set(key, picture);
  picture.catch(() => done.delete(key));
  return picture;
}
