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

export default function SkinViewerCore({
  skin,
  variant = "classic",
  cape = null,
  wings = null,
  animation = "idle",
  background = null,
  interactive = true,
  autoRotate = false,
  zoom = 0.9,
  className,
  label = "Your player in 3D",
  ref,
}: SkinViewerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const viewer = useRef<SkinViewer | null>(null);
  const calm = prefersCalm();

  // One WebGL viewer for the component's life; props below update it in place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: created once; zoom has its own effect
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
    v.zoom = zoom;
    v.fov = 45;
    viewer.current = v;
    const resize = new ResizeObserver(() => {
      if (host.clientWidth && host.clientHeight) v.setSize(host.clientWidth, host.clientHeight);
      coverBackground(v);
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

  useEffect(() => {
    const v = viewer.current;
    if (v) v.zoom = zoom;
  }, [zoom]);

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
        v.zoom = zoom;
      },
    }),
    [skin, variant, zoom],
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
