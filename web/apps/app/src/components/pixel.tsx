import { Mark } from "@/components/brand";
import { cn } from "@/lib/cn";
import { type PixelArt as Art, DEFAULT_HEAD, ICONS, LOGO, runs } from "@/lib/icons";
import { LOADER_MARKS } from "@/lib/marks";
import { sourceOf } from "@/lib/pack";
import type { Instance } from "@/lib/swoop";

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

/** An instance's icon: the one the player picked or its modpack's own, and without either, what
 *  it is: Swoop's bird, its mod loader's mark, or the grass block for plain Minecraft. */
export function InstanceIcon({
  inst,
  className,
}: {
  inst: Pick<Instance, "icon" | "source" | "loader" | "pack" | "modpack" | "features">;
  className?: string;
}) {
  const { icon } = inst;
  if (icon && /^(?:data:image\/|https:)/.test(icon))
    return (
      <img
        src={icon}
        alt=""
        draggable={false}
        className={cn("pixelated size-6 rounded-sm object-cover", className)}
      />
    );
  const picked = icon ? ICONS[icon] : undefined;
  if (picked) return <PixelArt art={picked.art} className={className} />;
  const source = sourceOf(inst);
  if (source === "swoop") return <Logo className={cn("size-6", className)} />;
  if (source === "modrinth")
    return <PixelArt art={ICONS.potion?.art ?? LOGO} className={className} />;
  if (inst.loader === "vanilla")
    return <PixelArt art={ICONS.grass?.art ?? LOGO} className={className} />;
  const mark = LOADER_MARKS[inst.loader];
  return (
    <img
      src={mark.src}
      alt=""
      draggable={false}
      className={cn("size-6 object-contain", mark.pixel && "pixelated", className)}
    />
  );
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
