// Flat front views of skins and capes for cards: cheap 2D canvases (no WebGL per card).
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Variant } from "@/lib/skins";

type Blit = [sx: number, sy: number, w: number, h: number, dx: number, dy: number];

/** Front faces, inner layer then outer layer, laid out on a 16×32 figure. */
function frontBlits(variant: Variant): Blit[] {
  const arm = variant === "slim" ? 3 : 4;
  const rx = 4 - arm; // right arm sits left of the body
  return [
    [8, 8, 8, 8, 4, 0], // head
    [20, 20, 8, 12, 4, 8], // body
    [44, 20, arm, 12, rx, 8], // right arm
    [36, 52, arm, 12, 12, 8], // left arm
    [4, 20, 4, 12, 4, 20], // right leg
    [20, 52, 4, 12, 8, 20], // left leg
    [40, 8, 8, 8, 4, 0], // hat
    [20, 36, 8, 12, 4, 8], // jacket
    [44, 36, arm, 12, rx, 8], // right sleeve
    [52, 52, arm, 12, 12, 8], // left sleeve
    [4, 36, 4, 12, 4, 20], // right trouser
    [4, 52, 4, 12, 8, 20], // left trouser
  ];
}

function useImage(
  src: string | null | undefined,
  draw: (g: CanvasRenderingContext2D, img: HTMLImageElement) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!src) return;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      g.imageSmoothingEnabled = false;
      draw(g, img);
    };
    img.src = src;
    return () => {
      live = false;
    };
  }, [src, draw]);
  return ref;
}

function drawFigure(variant: Variant) {
  return (g: CanvasRenderingContext2D, img: HTMLImageElement) => {
    const tall = img.naturalHeight >= 64;
    for (const [sx, sy, w, h, dx, dy] of frontBlits(variant)) {
      if (!tall && sy >= 32) continue;
      g.drawImage(img, sx, sy, w, h, dx, dy, w, h);
    }
  };
}

const figureDrawers = { classic: drawFigure("classic"), slim: drawFigure("slim") };

/** A skin seen from the front, pixel-sharp at any size. */
export function SkinThumb({
  src,
  variant,
  className,
}: {
  src: string | null | undefined;
  variant: Variant;
  className?: string;
}) {
  const ref = useImage(src, figureDrawers[variant]);
  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a decorative picture; the card around it carries the name
    <canvas
      ref={ref}
      width={16}
      height={32}
      role="presentation"
      style={{ imageRendering: "pixelated" }}
      className={cn("h-full w-auto", className)}
    />
  );
}

const drawCape = (g: CanvasRenderingContext2D, img: HTMLImageElement) => {
  // The cape's outside face sits at (1, 1), 10×16, on a 64×32 sheet (or a multiple).
  const k = img.naturalWidth / 64;
  g.drawImage(img, 1 * k, 1 * k, 10 * k, 16 * k, 0, 0, 10, 16);
};

/** A cape's outside face. */
export function CapeThumb({
  src,
  className,
}: {
  src: string | null | undefined;
  className?: string;
}) {
  const ref = useImage(src, drawCape);
  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a decorative picture; the card around it carries the name
    <canvas
      ref={ref}
      width={10}
      height={16}
      role="presentation"
      style={{ imageRendering: "pixelated" }}
      className={cn("h-full w-auto", className)}
    />
  );
}
