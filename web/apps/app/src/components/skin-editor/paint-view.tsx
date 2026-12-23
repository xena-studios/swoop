// The 3D model you can paint on. In Paint mode a drag paints the pixel under the pointer; in
// Rotate mode (or while Space is held) a drag turns the model. Scroll zooms in both.
import { useEffect, useRef, useState } from "react";
import { SkinViewer, type SkinViewerHandle } from "@/components/skin-viewer";
import { cn } from "@/lib/cn";
import { pick } from "@/lib/skin-editor/raycast";
import type { EditorSession, StrokeOptions } from "@/lib/skin-editor/session";
import type { Layer } from "@/lib/skin-editor/uv";

export interface PaintViewProps {
  session: EditorSession;
  variant: "classic" | "slim";
  painting: boolean;
  /** Space held: turn instead of paint. */
  rotateHeld: boolean;
  paintLayer: Layer;
  hidden: Record<Layer, boolean>;
  stroke: () => StrokeOptions;
  onPick: (color: [number, number, number, number]) => void;
  onStrokeEnd: () => void;
  onReady?: (handle: SkinViewerHandle) => void;
  className?: string;
}

/** The 3D texture re-reads the canvas at most this often while painting. */
const REFRESH_MS = 50;

export function PaintView({
  session,
  variant,
  painting,
  rotateHeld,
  paintLayer,
  hidden,
  stroke,
  onPick,
  onStrokeEnd,
  onReady,
  className,
}: PaintViewProps) {
  const viewer = useRef<SkinViewerHandle>(null);
  const drawing = useRef(false);
  const lastFace = useRef<string | null>(null);
  // The viewer is loaded lazily: settings are applied once it exists.
  const [ready, setReady] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  useEffect(() => {
    let raf = 0;
    const poll = () => {
      const h = viewer.current;
      if (h?.viewer) {
        setReady(true);
        onReadyRef.current?.(h);
        return;
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Keep the texture in step with the canvas, throttled.
  useEffect(() => {
    let last = 0;
    let timer = 0;
    const refresh = () => {
      timer = 0;
      last = performance.now();
      viewer.current?.refresh();
    };
    const off = session.subscribe(() => {
      const wait = REFRESH_MS - (performance.now() - last);
      if (wait <= 0) refresh();
      else if (!timer) timer = window.setTimeout(refresh, wait);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [session]);

  const rotating = !painting || rotateHeld;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` re-applies once the viewer exists
  useEffect(() => {
    const v = viewer.current?.viewer;
    if (!v) return;
    v.controls.enableRotate = rotating;
    v.controls.enableZoom = true;
    v.playerObject.skin.setInnerLayerVisible(!hidden.base);
    v.playerObject.skin.setOuterLayerVisible(!hidden.outer);
  }, [rotating, hidden.base, hidden.outer, ready]);

  const hit = (e: React.PointerEvent) => {
    const v = viewer.current?.viewer;
    return v ? pick(v, e.clientX, e.clientY, paintLayer, session.variant) : null;
  };

  return (
    <div
      className={cn("relative", className)}
      onPointerDown={(e) => {
        if (rotating || e.button !== 0) return;
        const h = hit(e);
        if (!h) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const o = stroke();
        const picked = session.begin(h.x, h.y, o);
        if (picked) {
          onPick(picked);
          return;
        }
        drawing.current = true;
        lastFace.current = `${h.part}`;
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const h = hit(e);
        if (!h) return;
        const face = `${h.part}`;
        // Joining points only makes sense on the same part; a jump starts fresh.
        session.move(h.x, h.y, stroke(), face === lastFace.current);
        lastFace.current = face;
      }}
      onPointerUp={(e) => {
        if (!drawing.current) return;
        drawing.current = false;
        const h = hit(e);
        session.end(h?.x ?? null, h?.y ?? null, stroke());
        onStrokeEnd();
      }}
      onPointerCancel={() => {
        if (drawing.current) session.end(null, null, stroke());
        drawing.current = false;
      }}
      style={{ cursor: rotating ? "grab" : "crosshair" }}
    >
      <SkinViewer
        ref={viewer}
        skin={session.texture}
        variant={variant}
        animation="none"
        interactive
        zoom={0.85}
        label="Your skin in 3D. Paint on it, or switch to Rotate to turn it."
        className="h-full w-full"
      />
    </div>
  );
}
