// The 3D player model (skinview3d, MIT). Loaded lazily through components/skin-viewer.tsx so
// three.js never weighs on startup. Built to be reused: the skin can be a URL or a live
// <canvas> (call `refresh()` after painting on it), and the handle exposes the skinview3d
// viewer itself (scene, camera, player model) for raycasting.
import { addWings, type Wings } from "@swoop/wings3d";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import {
  IdleAnimation,
  type PlayerAnimation,
  RunningAnimation,
  SkinViewer,
  WalkingAnimation,
  WaveAnimation,
} from "skinview3d";
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { prefersCalm } from "@/lib/motion";
import type { Variant } from "@/lib/skins";

export type ViewerAnimation = "idle" | "walk" | "run" | "wave" | "none";

export interface SkinViewerHandle {
  /** The underlying skinview3d viewer (scene, camera, renderer, playerObject). */
  readonly viewer: SkinViewer | null;
  /** Re-reads a canvas skin source after it was painted on. */
  refresh(): void;
  /** The current frame as a PNG. */
  screenshot(): Promise<Blob | null>;
  /** Back to the starting angle and zoom. */
  resetPose(): void;
}

export interface SkinViewerProps {
  skin: string | HTMLCanvasElement | null;
  variant?: Variant;
  cape?: string | null;
  /** A Swoop wings texture (a URL). */
  wings?: string | null;
  animation?: ViewerAnimation;
  /** An image URL drawn behind the model; transparent when absent. */
  background?: string | null;
  /** Drag to rotate, scroll to zoom. */
  interactive?: boolean;
  autoRotate?: boolean;
  /** Which side of the player faces you; they turn around when it changes. Straight on without. */
  facing?: "front" | "back";
  /** Pixels at the top and bottom covered by something else: the player is sized and centred
   *  in what's left, and `zoom` is how much of that they fill. */
  inset?: { top: number; bottom: number };
  /** A soft shadow on the ground, for a player standing in a scene. */
  grounded?: boolean;
  zoom?: number;
  className?: string;
  label?: string;
  ref?: Ref<SkinViewerHandle>;
}

function makeAnimation(kind: ViewerAnimation): PlayerAnimation | null {
  switch (kind) {
    case "walk":
      return new WalkingAnimation();
    case "run":
      return new RunningAnimation();
    case "wave":
      return new WaveAnimation();
    case "idle":
      return new IdleAnimation();
    default:
      return null;
  }
}

/** How far round the player stands: a little to the side, so there's depth to see. */
const TURN = { front: -0.35, back: Math.PI * 0.85 };
const turnOf = (facing?: keyof typeof TURN) => (facing ? TURN[facing] : 0);
const TURN_MS = 520;

/** The player's shadow: a soft dark patch under the feet. */
function groundShadow() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    fade.addColorStop(0, "rgb(0 0 0 / 0.6)");
    fade.addColorStop(1, "rgb(0 0 0 / 0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  const map = new CanvasTexture(c);
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const geometry = new PlaneGeometry(26, 20);
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -16.1;
  return {
    mesh,
    dispose() {
      map.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}

export default function SkinViewerCore({
  skin,
  variant = "classic",
  cape = null,
  wings = null,
  animation = "idle",
  background = null,
  interactive = true,
  autoRotate = false,
  facing,
  inset,
  grounded = false,
  zoom = 0.9,
  className,
  label = "Your player in 3D",
  ref,
}: SkinViewerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const viewer = useRef<SkinViewer | null>(null);
  const calm = prefersCalm();
  const top = inset?.top ?? 0;
  const bottom = inset?.bottom ?? 0;
  const framing = useRef({ zoom, top, bottom });
  framing.current = { zoom, top, bottom };

  // One WebGL viewer for the component's life; props below update it in place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: created once; zoom and facing have their own
  useEffect(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const v = new SkinViewer({
      canvas: el,
      width: host.clientWidth || 300,
      height: host.clientHeight || 400,
      preserveDrawingBuffer: true, // so screenshots read the last frame
    });
    v.fov = 45;
    v.playerObject.rotation.y = turnOf(facing);
    frame(v, framing.current);
    viewer.current = v;
    const resize = new ResizeObserver(() => {
      if (host.clientWidth && host.clientHeight) v.setSize(host.clientWidth, host.clientHeight);
      coverBackground(v);
      frame(v, framing.current);
    });
    resize.observe(host);
    // Don't render frames nobody can see.
    const visible = new IntersectionObserver(([e]) => {
      v.renderPaused = !e?.isIntersecting;
    });
    visible.observe(host);
    const onVisibility = () => {
      v.renderPaused = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      resize.disconnect();
      visible.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      v.dispose();
      viewer.current = null;
    };
  }, []);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (!skin) {
      v.loadSkin(null);
      return;
    }
    const model = variant === "slim" ? "slim" : "default";
    if (typeof skin === "string") void v.loadSkin(skin, { model }).catch(() => v.loadSkin(null));
    else v.loadSkin(skin, { model });
  }, [skin, variant]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (cape) void v.loadCape(cape).catch(() => v.loadCape(null));
    else v.loadCape(null);
  }, [cape]);

  useEffect(() => {
    const v = viewer.current;
    if (!v || !wings) return;
    let gone = false;
    let worn: Wings | null = null;
    // A texture that won't load leaves the player without wings.
    addWings(v, wings, { still: calm }).then(
      (w) => {
        if (gone) w.dispose();
        else worn = w;
      },
      () => {},
    );
    return () => {
      gone = true;
      worn?.dispose();
    };
  }, [wings, calm]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.animation = calm ? null : makeAnimation(animation);
  }, [animation, calm]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.autoRotate = autoRotate && !calm;
    v.autoRotateSpeed = 0.6;
    v.controls.enableRotate = interactive;
    v.controls.enableZoom = interactive;
    v.controls.enablePan = false;
  }, [autoRotate, interactive, calm]);

  // Turns the player round, from wherever they are.
  useEffect(() => {
    const player = viewer.current?.playerObject;
    if (!player) return;
    const from = player.rotation.y;
    const by = turnOf(facing) - from;
    if (calm || Math.abs(by) < 0.01) {
      player.rotation.y = turnOf(facing);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function turn(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / TURN_MS));
      player.rotation.y = from + by * (1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(turn);
    });
    return () => cancelAnimationFrame(frame);
  }, [facing, calm]);

  useEffect(() => {
    const v = viewer.current;
    if (!v || !grounded) return;
    const shadow = groundShadow();
    v.scene.add(shadow.mesh);
    return () => {
      v.scene.remove(shadow.mesh);
      shadow.dispose();
    };
  }, [grounded]);

  useEffect(() => {
    if (viewer.current) frame(viewer.current, { zoom, top, bottom });
  }, [zoom, top, bottom]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (background)
      void v
        .loadBackground(background)
        .then(() => coverBackground(v))
        .catch(() => (v.background = null));
    else v.background = null;
  }, [background]);

  useImperativeHandle(
    ref,
    () => ({
      get viewer() {
        return viewer.current;
      },
      refresh() {
        const v = viewer.current;
        if (v && skin && typeof skin !== "string")
          v.loadSkin(skin, { model: variant === "slim" ? "slim" : "default" });
      },
      screenshot() {
        const v = viewer.current;
        if (!v) return Promise.resolve(null);
        v.render();
        return new Promise((resolve) => v.canvas.toBlob(resolve, "image/png"));
      },
      resetPose() {
        const v = viewer.current;
        if (!v) return;
        v.resetCameraPose();
        frame(v, framing.current);
      },
    }),
    [skin, variant],
  );

  return (
    <div ref={box} className={className}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={interactive ? "cursor-grab active:cursor-grabbing" : undefined}
      />
    </div>
  );
}

/** Fits the player between what's covered at the top and the bottom. The background stays. */
function frame(
  v: SkinViewer,
  { zoom, top, bottom }: { zoom: number; top: number; bottom: number },
) {
  const free = Math.max(0.2, 1 - (top + bottom) / Math.max(1, v.height));
  if (v.zoom !== zoom * free) v.zoom = zoom * free;
  if (top || bottom)
    v.camera.setViewOffset(v.width, v.height, 0, (bottom - top) / 2, v.width, v.height);
}

/** Crop the background picture to fill the viewer like CSS `background-size: cover`;
 * three.js otherwise stretches it to the canvas's shape. */
function coverBackground(v: SkinViewer) {
  const tex = v.background;
  if (!tex || !("image" in tex) || !("repeat" in tex)) return;
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (!img?.width || !img.height || !v.width || !v.height) return;
  const view = v.width / v.height;
  const pic = img.width / img.height;
  if (pic > view) {
    tex.repeat.set(view / pic, 1);
    tex.offset.set((1 - view / pic) / 2, 0);
  } else {
    tex.repeat.set(1, pic / view);
    tex.offset.set(0, (1 - pic / view) / 2);
  }
}
