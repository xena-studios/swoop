// Cover pictures and the poster cards built on them (library, version picker).
import { Play, X } from "lucide-react";
import type { ReactNode } from "react";
import { InstanceIcon } from "@/components/pixel";
import { cn } from "@/lib/cn";
import { type Cover, coverFor, NOTES_CREDIT, useUpdateNotes } from "@/lib/covers";
import type { Instance } from "@/lib/swoop";

/** A cover filling its box: one of our own captures, square-cropped from the centre, with one
 *  grade and one version label, so every version reads as part of one set. The tiny
 *  placeholder and the picture's average colour fill the box until the picture loads. */
export function CoverArt({
  cover,
  className,
  bare,
}: {
  cover: Cover;
  className?: string;
  /** Just the picture, no label (thumbnails too small to read it). */
  bare?: boolean;
}) {
  const art = cover.art;
  return (
    <div
      className={cn("@container relative overflow-hidden bg-[#1c1a17]", className)}
      style={art ? { backgroundColor: art.colour } : undefined}
    >
      {art && (
        <img
          key={art.src}
          src={art.src}
          alt=""
          width={1024}
          height={1024}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="cover-img absolute inset-0 size-full object-cover object-center"
          style={{ backgroundImage: `url(${art.placeholder})`, backgroundSize: "cover" }}
        />
      )}
      {/* The grade: a soft warm-white wash that pulls daylight, dusk and cave captures toward one
          palette, then a scrim under the label. Fixed colours: the art looks the same in
          either theme. */}
      <div className="pointer-events-none absolute inset-0 bg-[#EDE3D1] opacity-[0.12] mix-blend-soft-light" />
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(20_18_15/0.35)_70%,rgb(20_18_15/0.8))] transition-opacity duration-200",
          bare && "opacity-0",
        )}
      />
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]" />
      <span
        className={cn(
          "display pointer-events-none absolute bottom-[6.5cqi] left-[6.5cqi] max-w-[87cqi] truncate leading-none text-white drop-shadow-[0_0.12em_0_rgb(0_0_0/0.6)] transition-opacity duration-200",
          bare && "opacity-0",
        )}
        // Proportional to the cover, so a poster and the big detail cover match; long titles
        // ("Snapshots", "1.21.11") step down to fit.
        style={{ fontSize: `min(15cqi, ${Math.floor(110 / cover.title.length)}cqi)` }}
      >
        {cover.title}
      </span>
    </div>
  );
}

/** The first paragraph of a release's patch notes, as text, with Mojang's credit under it.
 *  Nothing while the feed loads, for snapshots, or if the feed is off or unreachable. */
export function UpdateNotes({ version }: { version: string | null }) {
  const summary = useUpdateNotes(version);
  if (!summary) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="line-clamp-4 text-sm text-muted-foreground">{summary}</p>
      <p className="text-[0.6875rem] leading-4 text-muted-foreground">{NOTES_CREDIT}</p>
    </div>
  );
}

/** An instance's cover: its version's, unless it has its own picture (an uploaded icon or
 *  a modpack), which sits on a backdrop tinted from it. */
export function InstanceCover({
  inst,
  className,
  bare,
}: {
  inst: Instance;
  className?: string;
  bare?: boolean;
}) {
  const cover = coverFor(inst.game_version);
  const custom = /^(?:data:image|https:)/.test(inst.icon ?? "") || Boolean(inst.pack);
  if (!custom) return <CoverArt cover={cover} className={className} bare={bare} />;
  return (
    <div
      className={cn(
        "relative grid place-items-center overflow-hidden bg-[radial-gradient(90%_90%_at_50%_35%,color-mix(in_oklab,var(--swoop-accent)_30%,transparent),transparent_70%),linear-gradient(180deg,#222,#151515)]",
        className,
      )}
    >
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:16px_16px]" />
      <div className="cover-img relative grid size-[46%] place-items-center rounded-xl bg-sunken shadow-[0_6px_0_var(--color-edge)]">
        <InstanceIcon inst={inst} className="size-[70%]" />
      </div>
    </div>
  );
}

/** The poster card: a square cover over a label row with a play button. */
export function PosterCard({
  cover,
  label,
  meta,
  selected,
  onSelect,
  onPlay,
  onCancel,
  playLabel = "Play",
  badge,
  transitionName,
}: {
  cover: ReactNode;
  label: string;
  meta?: ReactNode;
  selected?: boolean;
  onSelect: () => void;
  onPlay?: () => void;
  /** While it installs: takes Play's place. */
  onCancel?: () => void;
  playLabel?: string;
  badge?: ReactNode;
  /** A view-transition name, so the cover can morph into the page it opens. */
  transitionName?: string;
}) {
  return (
    <div className="group/poster flex min-w-0 flex-col gap-2.5">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        onDoubleClick={onPlay}
        // Return does what a double-click does (Play, Choose); Space selects.
        onKeyDown={(e) => {
          if (!onPlay || e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
            return;
          e.preventDefault();
          onSelect();
          onPlay();
        }}
        style={transitionName ? { viewTransitionName: transitionName } : undefined}
        className={cn(
          "aspect-square rounded-xl outline-none transition-[translate,box-shadow] duration-200 ease-[var(--ease-out)] focus-visible:ring-3 focus-visible:ring-ring/45",
          "press shadow-[0_6px_0_var(--color-edge)] hover:-translate-y-1 hover:shadow-[0_10px_0_var(--color-edge)] active:translate-y-[6px] active:shadow-none active:duration-100",
          selected &&
            "shadow-[0_0_0_4px_var(--color-brand),0_6px_0_var(--color-edge)] hover:shadow-[0_0_0_4px_var(--color-brand),0_10px_0_var(--color-edge)] active:shadow-[0_0_0_4px_var(--color-brand)]",
        )}
      >
        {/* Named by `label` first, then what the cover shows (badge, version), so the spoken name
            contains every word on the card. */}
        <span className="sr-only">{label}</span>
        <span className="absolute inset-0 overflow-hidden rounded-xl">{cover}</span>
        {badge && <span className="absolute top-2.5 left-2.5">{badge}</span>}
      </button>
      <div className="flex items-center gap-2 px-0.5">
        <div className="min-w-0 flex-1">
          <p className="truncate font-extrabold">{label}</p>
          {meta && <p className="pixel-label truncate">{meta}</p>}
        </div>
        {(onPlay ?? onCancel) && (
          <button
            type="button"
            aria-label={`${onPlay ? playLabel : "Cancel"} ${label}`}
            title={onPlay ? undefined : "Cancel"}
            // A double-click is one press: its second click would land on Cancel.
            onClick={(e) => e.detail < 2 && (onPlay ?? onCancel)?.()}
            className="grid size-8 shrink-0 place-items-center rounded-md text-brand outline-none transition-[background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-brand-wash focus-visible:ring-3 focus-visible:ring-ring/45 active:scale-90 active:duration-100"
          >
            {onPlay ? <Play className="size-4 fill-current" /> : <X className="size-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
