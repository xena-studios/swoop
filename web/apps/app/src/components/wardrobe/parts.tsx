// What the Wardrobe's tabs share: the cards you pick from, the bar for what you're trying on,
// and the note an empty tab shows.
import { Check, X } from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { SkinThumb } from "@/components/skin-thumb";
import { Button } from "@/components/ui/button";
import type { GallerySkin } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import type { Variant } from "@/lib/skins";

/** A skin shown on the player without wearing it yet: one of yours, another player's (looked
 *  up by name), or one from the community. */
export type TryOn =
  | { from: "library"; id: string }
  | { from: "player"; name: string; skin: string; variant: Variant }
  | { from: "gallery"; skin: GallerySkin };

/** The grid the cards sit in. `enter`: they rise in one after another. */
export function PickGrid({
  enter,
  className,
  ...props
}: ComponentProps<"div"> & { enter?: boolean }) {
  return (
    <div
      data-enter={enter ? "" : undefined}
      className={cn("grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-4", className)}
      {...props}
    />
  );
}

export function PickSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
    <div key={i} className="skeleton aspect-[4/5] rounded-xl" />
  ));
}

/** A thing to wear: its picture, its name, and a word about it. */
export function PickCard({
  art,
  name,
  note,
  worn,
  picked,
  index = 0,
  className,
  ...props
}: Omit<ComponentProps<"button">, "name"> & {
  art: ReactNode;
  name: string;
  note?: ReactNode;
  worn?: boolean;
  /** Shown on the player now. */
  picked?: boolean;
  index?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      style={{ "--i": index } as CSSProperties}
      className={cn(
        "press group flex min-w-0 flex-col rounded-xl bg-raised text-left shadow-[0_6px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none disabled:cursor-progress",
        picked && "ring-2 ring-primary",
        className,
      )}
      {...props}
    >
      <span className="relative grid aspect-square place-items-center overflow-hidden rounded-t-xl bg-sunken bg-[radial-gradient(70%_60%_at_50%_45%,color-mix(in_oklab,var(--color-foreground)_9%,transparent),transparent)]">
        <span className="relative grid size-full place-items-center transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-[1.04]">
          {art}
        </span>
        {worn && (
          <span className="pixel-label absolute top-2.5 right-2.5 flex items-center gap-1 rounded-sm bg-primary px-2 py-1 text-[0.6875rem] whitespace-nowrap text-primary-foreground">
            <Check className="size-3" /> Worn
          </span>
        )}
      </span>
      <span className="flex w-full flex-col gap-0.5 px-3.5 py-3">
        <span className="truncate text-sm font-extrabold">{name}</span>
        {note && (
          <span className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
            {note}
          </span>
        )}
      </span>
    </button>
  );
}

/** A skin in 3D, standing still. Flat from the front until that's drawn, or without WebGL. */
export function SkinPicture({ src, variant }: { src: string | undefined; variant: Variant }) {
  const [picture, setPicture] = useState<{ of: string; url: string } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    import("@/lib/skin-render")
      .then((m) => m.renderSkin(src, variant))
      .then(
        (url) => live && setPicture({ of: src + variant, url }),
        () => {},
      );
    return () => {
      live = false;
    };
  }, [src, variant]);
  if (!src) return <span className="skeleton h-3/4 w-2/5 rounded-md" />;
  if (picture?.of === src + variant)
    return (
      <img
        src={picture.url}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-contain p-2"
      />
    );
  return <SkinThumb src={src} variant={variant} className="h-4/5 opacity-60" />;
}

/** Under the list while you're trying a skin on: which one, and what you can do with it. */
export function TryBar({
  label,
  title,
  actions,
  children,
  onClose,
}: {
  label: string;
  title: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
  onClose: () => void;
}) {
  return (
    <section
      aria-label={label}
      className="chunky sticky bottom-4 z-10 mx-6 mb-5 flex shrink-0 animate-[rise_260ms_var(--ease-out)_both] flex-col gap-3 p-4 shadow-[0_6px_0_var(--color-edge),0_16px_40px_rgb(0_0_0/0.28)]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">{title}</div>
        <Button variant="ghost" size="icon-sm" aria-label="Stop trying it on" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
      {children}
    </section>
  );
}

export function Empty({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="grid place-items-center gap-2 rounded-xl bg-sunken px-8 py-12 text-center">
      <p className="display text-xl leading-tight">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
      {actions && <div className="mt-3 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}
