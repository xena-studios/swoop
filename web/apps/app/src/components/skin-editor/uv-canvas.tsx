// The flat skin layout: every face of every part on the 64×64 sheet, zoomed and pixel-sharp,
// with part outlines, an optional grid, and the face under the pointer named. Painted with
// the same tools as the 3D view; redraws once per frame at most.
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { linePoints } from "@/lib/skin-editor/pixels";
import type { EditorSession, StrokeOptions } from "@/lib/skin-editor/session";
import {
  FACE_LABELS,
  type Face,
  faceAt,
  faces,
  type Layer,
  PART_LABELS,
  type Variant,
} from "@/lib/skin-editor/uv";

/** A 64×64 mask darkening unused pixels and hidden layers, made once per setting. */
const veils = new Map<string, HTMLCanvasElement>();
function veil(variant: Variant, hidden: Record<Layer, boolean>): HTMLCanvasElement {
  const key = `${variant}:${hidden.base}:${hidden.outer}`;
  const hit = veils.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "rgba(12,12,12,0.78)";
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const f = faceAt(variant, x, y);
        if (!f || hidden[f.layer]) g.fillRect(x, y, 1, 1);
      }
  }
  veils.set(key, c);
  return c;
}

export interface UvCanvasProps {
  session: EditorSession;
  zoom: number;
  stroke: () => StrokeOptions;
  hidden: Record<Layer, boolean>;
  onPick: (color: [number, number, number, number]) => void;
  onStrokeEnd: () => void;
  className?: string;
}

export function UvCanvas({
  session,
  zoom,
  stroke,
  hidden,
  onPick,
  onStrokeEnd,
  className,
}: UvCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hover = useRef<{ x: number; y: number } | null>(null);
  const linePreview = useRef<{ x: number; y: number } | null>(null);
  const drawing = useRef(false);
  const [label, setLabel] = useState<string | null>(null);
  const frame = useRef(0);

  const draw = () => {
    frame.current = 0;
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const s = zoom;
    const variant = session.variant;
    g.imageSmoothingEnabled = false;
    // Transparent pixels over a checkerboard (one check per skin pixel at small zooms).
    const check = s >= 8 ? s / 2 : s;
    for (let y = 0; y < 64 * s; y += check)
      for (let x = 0; x < 64 * s; x += check) {
        g.fillStyle = ((x + y) / check) % 2 ? "#2a2a2a" : "#222222";
        g.fillRect(x, y, check, check);
      }
    g.drawImage(session.texture, 0, 0, 64 * s, 64 * s);
    // Unused pixels and hidden layers sit under a dim veil.
    const all = faces(variant);
    g.drawImage(veil(variant, hidden), 0, 0, 64 * s, 64 * s);
    if (s >= 8) {
      g.strokeStyle = "rgba(255,255,255,0.06)";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 1; i < 64; i++) {
        g.moveTo(i * s + 0.5, 0);
        g.lineTo(i * s + 0.5, 64 * s);
        g.moveTo(0, i * s + 0.5);
        g.lineTo(64 * s, i * s + 0.5);
      }
      g.stroke();
    }
    g.lineWidth = 1;
    for (const f of all) {
      g.strokeStyle = f.layer === "base" ? "rgba(255,255,255,0.22)" : "rgba(245,165,36,0.32)";
      g.strokeRect(f.x * s + 0.5, f.y * s + 0.5, f.w * s - 1, f.h * s - 1);
    }
    const h = hover.current;
    if (h) {
      const f = faceAt(variant, h.x, h.y);
      if (f) {
        g.strokeStyle = "rgba(245,165,36,0.9)";
        g.lineWidth = 2;
        g.strokeRect(f.x * s + 1, f.y * s + 1, f.w * s - 2, f.h * s - 2);
      }
      const from = linePreview.current;
      const pts = from ? linePoints(from.x, from.y, h.x, h.y) : [h];
      g.fillStyle = "rgba(255,255,255,0.35)";
      for (const p of pts) g.fillRect(p.x * s, p.y * s, s, s);
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1;
      g.strokeRect(h.x * s + 0.5, h.y * s + 0.5, s - 1, s - 1);
    }
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const schedule = () => {
    if (!frame.current) frame.current = requestAnimationFrame(() => drawRef.current());
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: redraw when the view settings change
  useEffect(() => {
    schedule();
  }, [zoom, hidden.base, hidden.outer]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: subscribe once per session
  useEffect(() => {
    const off = session.subscribe(schedule);
    schedule();
    return () => {
      off();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [session]);

  const pixelAt = (e: React.PointerEvent) => {
    const c = ref.current;
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 64);
    const y = Math.floor(((e.clientY - r.top) / r.height) * 64);
    return x >= 0 && y >= 0 && x < 64 && y < 64 ? { x, y } : null;
  };

  const describe = (f: Face | null) =>
    f
      ? `${PART_LABELS[f.part]} ${FACE_LABELS[f.face]} · ${f.layer === "base" ? "base" : "outer layer"}`
      : null;

  return (
    <div className={cn("relative", className)}>
      <canvas
        ref={ref}
        width={64 * zoom}
        height={64 * zoom}
        aria-label="Skin layout. Paint with the pointer."
        className="block touch-none rounded-md [image-rendering:pixelated]"
        style={{ width: 64 * zoom, height: 64 * zoom, cursor: "crosshair" }}
        onPointerDown={(e) => {
          const p = pixelAt(e);
          if (!p || e.button !== 0) return;
          const f = faceAt(session.variant, p.x, p.y);
          if (!f || hidden[f.layer]) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const o = stroke();
          const picked = session.begin(p.x, p.y, o);
          if (picked) {
            onPick(picked);
            return;
          }
          drawing.current = true;
          if (o.tool === "line") linePreview.current = p;
          schedule();
        }}
        onPointerMove={(e) => {
          const p = pixelAt(e);
          hover.current = p;
          setLabel(p ? describe(faceAt(session.variant, p.x, p.y)) : null);
          if (drawing.current && p) session.move(p.x, p.y, stroke());
          schedule();
        }}
        onPointerUp={(e) => {
          if (!drawing.current) return;
          drawing.current = false;
          const p = pixelAt(e);
          session.end(p?.x ?? null, p?.y ?? null, stroke());
          linePreview.current = null;
          onStrokeEnd();
          schedule();
        }}
        onPointerCancel={() => {
          if (drawing.current) session.end(null, null, stroke());
          drawing.current = false;
          linePreview.current = null;
        }}
        onPointerLeave={() => {
          hover.current = null;
          setLabel(null);
          schedule();
        }}
      />
      <p aria-live="polite" className="pixel-label mt-2 h-4 text-[0.6875rem] text-muted-foreground">
        {label ?? "Point at the layout to see which part is which"}
      </p>
    </div>
  );
}
