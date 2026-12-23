// A project's gallery picture at full size, over everything: previous and next (buttons and
// the arrow keys), a caption and a counter, a strip of thumbnails to jump with, and a zoom
// that shows the picture at its own size to pan around. Escape closes it and only it (a
// nested Base UI dialog), and focus goes back to the thumbnail that opened it.
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Picture } from "@/lib/discover";

export function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  title,
}: {
  images: Picture[];
  /** The picture shown; null when closed. */
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  /** The project's name, for the dialog's label. */
  title: string;
}) {
  const open = index !== null;
  const i = index ?? 0;
  const pic = images[i];
  const count = images.length;
  const [zoom, setZoom] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const go = (step: number) => {
    if (count < 2) return;
    setZoom(false);
    onIndex((i + step + count) % count);
  };
  // The arrow keys work as soon as it's open, wherever focus has got to.
  // (Listening all along, not from when it opens, so a key pressed the moment it shows counts.)
  const step = useRef<((n: number) => void) | null>(null);
  useLayoutEffect(() => {
    step.current = open ? go : null;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!step.current || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      e.preventDefault();
      step.current?.(e.key === "ArrowRight" ? 1 : -1);
    };
    // In the capture phase: the dialogs underneath stop arrow keys on their way up.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  // Keep the current thumbnail in view in the strip.
  useEffect(() => {
    if (!open) return;
    const el = strip.current?.querySelector<HTMLElement>(`[data-thumb="${i}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open, i]);

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setZoom(false);
          onClose();
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          forceRender
          className="fixed inset-0 z-[60] bg-black/90 transition-opacity duration-200 ease-[var(--ease-out)] data-ending-style:opacity-0 data-starting-style:opacity-0"
        />
        <DialogPrimitive.Popup
          aria-label={`${title}: picture ${i + 1} of ${count}`}
          className="fixed inset-0 z-[60] flex flex-col text-white outline-none transition-opacity duration-200 ease-[var(--ease-out)] data-ending-style:opacity-0 data-starting-style:opacity-0"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
            <p className="font-[family-name:var(--swoop-font-pixel)] text-xs tracking-[0.06em] text-white/75 tabular-nums">
              {i + 1} / {count}
            </p>
            <div className="flex items-center gap-1">
              <LightButton
                label={zoom ? "Fit to the window" : "Show at full size"}
                onClick={() => setZoom((z) => !z)}
              >
                {zoom ? <ZoomOut /> : <ZoomIn />}
              </LightButton>
              <DialogPrimitive.Close render={<LightButton label="Close the picture" />}>
                <X />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-16 max-sm:px-2">
            {count > 1 && (
              <LightButton
                label="Previous picture"
                onClick={() => go(-1)}
                className="absolute top-1/2 left-3 z-10 -translate-y-1/2 max-sm:hidden"
              >
                <ChevronLeft />
              </LightButton>
            )}
            {pic && (
              <div className={cn("relative size-full", zoom ? "overflow-auto" : "overflow-hidden")}>
                <button
                  type="button"
                  aria-label={zoom ? "Fit to the window" : "Show at full size"}
                  onClick={() => setZoom((z) => !z)}
                  className={cn(
                    "block outline-none focus-visible:ring-3 focus-visible:ring-white/60",
                    zoom ? "m-auto cursor-zoom-out" : "absolute inset-0 cursor-zoom-in",
                  )}
                >
                  <img
                    key={pic.url}
                    src={pic.url}
                    alt={pic.title ?? pic.description ?? `Picture ${i + 1}`}
                    decoding="async"
                    className={cn("rounded-lg", zoom ? "max-w-none" : "size-full object-contain")}
                  />
                </button>
              </div>
            )}
            {count > 1 && (
              <LightButton
                label="Next picture"
                onClick={() => go(1)}
                className="absolute top-1/2 right-3 z-10 -translate-y-1/2 max-sm:hidden"
              >
                <ChevronRight />
              </LightButton>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-center gap-3 px-4 pt-3 pb-4">
            <div className="min-h-10 max-w-2xl text-center" aria-live="polite">
              {pic?.title && <p className="text-sm font-bold">{pic.title}</p>}
              {pic?.description && <p className="text-sm text-white/70">{pic.description}</p>}
            </div>
            {count > 1 && (
              <ul
                ref={strip}
                className="flex max-w-full gap-2 overflow-x-auto px-1 pt-1 pb-2"
                aria-label="Pictures"
              >
                {images.map((g, n) => (
                  <li key={g.url} className="shrink-0">
                    <button
                      type="button"
                      data-thumb={n}
                      aria-label={`Picture ${n + 1}${g.title ? `: ${g.title}` : ""}`}
                      aria-current={n === i || undefined}
                      onClick={() => {
                        setZoom(false);
                        onIndex(n);
                      }}
                      className={cn(
                        "h-12 w-20 shrink-0 overflow-hidden rounded-md outline-none transition-[opacity,box-shadow] duration-150 focus-visible:ring-3 focus-visible:ring-white/60",
                        n === i ? "opacity-100 ring-2 ring-white" : "opacity-55 hover:opacity-90",
                      )}
                    >
                      <img
                        src={g.thumb ?? g.url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function LightButton({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid size-10 place-items-center rounded-md bg-white/10 text-white outline-none transition-colors duration-150 hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60 [&_svg]:size-5",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
