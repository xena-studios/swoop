// Small pieces Discover's results and project dialog share.
import { type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";
import { loaderName, type Source, sourceInfo } from "@/lib/discover";

/** A project's icon, or its first letter when it has none (or it won't load). */
export function ProjectIcon({
  src,
  title,
  className,
}: {
  src: string | null;
  title: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <div
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-lg bg-sunken display text-xl text-brand shadow-[0_3px_0_var(--color-edge)]",
        className,
      )}
    >
      {src && !broken ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{title.trim().charAt(0).toUpperCase() || "?"}</span>
      )}
    </div>
  );
}

/** The site a project is from: its mark and name. */
export function SourceBadge({ source, className }: { source: Source; className?: string }) {
  const info = sourceInfo(source);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 pixel-label", className)}>
      <img src={info.mark} alt="" className="size-3.5 rounded-[3px] object-contain" />
      {info.badge}
    </span>
  );
}

export function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums [&_svg]:size-3.5 [&_svg]:text-muted-foreground">
      {icon}
      {value}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Loaders as small chips ("Fabric", "NeoForge"). */
export function LoaderChips({ loaders, max = 3 }: { loaders: string[]; max?: number }) {
  if (loaders.length === 0) return null;
  const shown = loaders.slice(0, max);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {shown.map((l) => (
        <span
          key={l}
          className="rounded-[5px] bg-sunken px-1.5 py-0.5 text-[0.6875rem] leading-4 font-bold text-muted-foreground"
        >
          {loaderName[l] ?? l}
        </span>
      ))}
      {loaders.length > max && (
        <span className="text-[0.6875rem] font-bold text-muted-foreground">
          +{loaders.length - max}
        </span>
      )}
    </span>
  );
}

/** An empty, error or explanation state in a chunky card. */
export function Empty({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="chunky flex flex-col items-center gap-3 px-6 py-12 text-center">
      {icon && <div className="text-muted-foreground [&_svg]:size-7">{icon}</div>}
      <h2 className="display text-2xl">{title}</h2>
      <div className="max-w-md text-sm text-muted-foreground">{body}</div>
      {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Styling for the screen's native selects (filters, the instance picker). */
export const selectClass =
  "h-10 min-w-0 truncate rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35 disabled:opacity-50";
