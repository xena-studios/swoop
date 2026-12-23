import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The chunky card: 24px corners standing on its dark edge, with an optional header over a
 *  hairline. */
export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("chunky flex flex-col", className)}>
      {title && (
        <header className="chunky-head flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("p-6", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A screen's heading in the display face, with a line under it. */
export function ScreenTitle({
  title,
  children,
  actions,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header
      data-tauri-drag-region="deep"
      className="flex flex-wrap items-end justify-between gap-4 px-8 pt-12 pb-6"
    >
      <div className="min-w-0">
        <h1 className="display text-4xl leading-none">{title}</h1>
        {children && <p className="mt-2 text-base text-muted-foreground">{children}</p>}
      </div>
      {actions && (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
