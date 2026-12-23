import { Mark } from "@/components/brand";
import { cn } from "@/lib/cn";
import { type PixelArt as Art, DEFAULT_HEAD, ICONS, LOGO, runs } from "@/lib/icons";

export function PixelArt({
  art,
  className,
  label,
}: {
  art: Art;
  className?: string;
  label?: string;
}) {
  const h = art.rows.length;
  const w = art.rows[0]?.length ?? h;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("size-6", className)}
    >
      {runs(art).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}

/** Swoop's mark (components/brand.tsx), in the text colour. */
export function Logo({ className }: { className?: string }) {
  return <Mark className={className} />;
}

/** An instance's icon: one of the pixel icons, an uploaded PNG, or the grass block. */
export function InstanceIcon({ icon, className }: { icon?: string | null; className?: string }) {
  if (icon?.startsWith("data:image/png"))
    return (
      <img
        src={icon}
        alt=""
        className={cn("pixelated size-6 rounded-sm object-cover", className)}
      />
    );
  const def = ICONS[icon ?? ""] ?? ICONS.grass;
  return <PixelArt art={def?.art ?? LOGO} className={className} />;
}

/** A player's face. Microsoft accounts use their real skin through Crafatar
 *  (crafatar.com, credited in Settings); offline players get Swoop's miner. */
export function PlayerHead({ uuid, className }: { uuid?: string | null; className?: string }) {
  if (uuid)
    return (
      <img
        src={`https://crafatar.com/avatars/${uuid}?size=64&overlay`}
        alt=""
        className={cn("pixelated size-8 rounded-sm", className)}
      />
    );
  return <PixelArt art={DEFAULT_HEAD} className={cn("size-8 rounded-sm", className)} />;
}
