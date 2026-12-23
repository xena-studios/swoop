// The Store's and the Wardrobe cosmetics' pieces: an item's icon (or a plain tile until the art lands), its
// card, and the Coins balance.
import { Link } from "@tanstack/react-router";
import {
  Check,
  Feather,
  Flag,
  GraduationCap,
  type LucideIcon,
  Package,
  PawPrint,
  Shirt,
  Smile,
  Sparkles,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useCosmeticMenu } from "@/components/cosmetic-menu";
import { ContextMenu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { artUrl, type CosmeticItem, formatCoins, formatUsd } from "@/lib/cosmetics";

const GLYPHS: Record<string, LucideIcon> = {
  capes: Flag,
  wings: Feather,
  pets: PawPrint,
  bodywear: Shirt,
  hats: GraduationCap,
  emotes: Smile,
  bundles: Package,
};

/** The 32×32 pixel icon, scaled up sharp; a neutral glyph for the kind until there's art. */
export function CosmeticIcon({ item, className }: { item: CosmeticItem; className?: string }) {
  const src = artUrl(item.icon);
  if (src)
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        className={cn("pixelated aspect-square w-1/2 object-contain", className)}
      />
    );
  const Glyph = GLYPHS[item.category] ?? Sparkles;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid aspect-square w-2/5 place-items-center rounded-lg bg-[color-mix(in_oklab,var(--color-foreground)_7%,transparent)] text-muted-foreground",
        className,
      )}
    >
      <Glyph className="size-1/2" strokeWidth={1.75} />
    </span>
  );
}

/** The art area behind an icon: a sunken well with a faint accent glow. */
export function IconWell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative grid place-items-center bg-sunken bg-[radial-gradient(65%_55%_at_50%_45%,color-mix(in_oklab,var(--color-primary)_12%,transparent),transparent)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A small pixel badge on a card's art. */
export function Badge({ children, on }: { children: ReactNode; on?: boolean }) {
  return (
    <span
      className={cn(
        "pixel-label flex items-center gap-1 rounded-sm px-2 py-1 text-[0.6875rem] whitespace-nowrap",
        on ? "bg-primary text-primary-foreground" : "bg-raised text-foreground",
      )}
    >
      {children}
    </span>
  );
}

const TAG_NAMES: Record<string, string> = { animated: "Animated", chroma: "Chroma" };

/** Price in dollars and Coins, on one line. */
export function Price({ item, className }: { item: CosmeticItem; className?: string }) {
  return (
    <span className={cn("flex items-baseline gap-2", className)}>
      <span className="text-sm font-extrabold">{formatUsd(item.priceUsd)}</span>
      <span className="pixel-label text-[0.6875rem]">{formatCoins(item.coins)} Coins</span>
    </span>
  );
}

/** An item in a grid; opens its page. */
export function ItemCard({
  item,
  owned,
  index = 0,
  partner,
}: {
  item: CosmeticItem;
  owned: boolean;
  index?: number;
  partner?: string | null;
}) {
  const tag = item.tags.map((t) => TAG_NAMES[t]).find(Boolean);
  const menu = useCosmeticMenu(item, owned);
  return (
    <ContextMenu entries={menu} label={item.name}>
      <Link
        to="/store/item/$id"
        params={{ id: item.id }}
        style={{ "--i": index } as CSSProperties}
        className="group flex flex-col overflow-hidden rounded-xl bg-raised shadow-[0_6px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none"
      >
        <IconWell className="aspect-square">
          <CosmeticIcon
            item={item}
            className="transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-105"
          />
          <div className="absolute top-2.5 right-2.5 flex gap-1.5">
            {owned && (
              <Badge on>
                <Check className="size-3" /> Owned
              </Badge>
            )}
            {!owned && tag && <Badge>{tag}</Badge>}
          </div>
        </IconWell>
        <div className="flex flex-col gap-1 px-3.5 py-3">
          <span className="truncate text-sm font-extrabold">{item.name}</span>
          {partner && <span className="truncate text-xs text-muted-foreground">{partner}</span>}
          <Price item={item} />
        </div>
      </Link>
    </ContextMenu>
  );
}

const COIN = [
  "..#####..",
  ".#.....#.",
  "#...#...#",
  "#..###..#",
  "#.#####.#",
  "#..###..#",
  "#...#...#",
  ".#.....#.",
  "..#####..",
];
const COIN_PATH = COIN.flatMap((row, y) =>
  [...row].flatMap((c, x) => (c === "#" ? [`M${x} ${y}h1v1h-1z`] : [])),
).join("");

/** A Swoop Coin, in pixels. */
export function CoinGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 9 9"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn("size-4 shrink-0", className)}
    >
      <path d={COIN_PATH} fill="currentColor" />
    </svg>
  );
}

/** The Coins balance, as a chip. */
export function CoinsBalance({ coins, sample }: { coins: number | undefined; sample?: boolean }) {
  return (
    <div className="flex h-12 items-center gap-3 rounded-md bg-sunken px-4 shadow-[0_4px_0_var(--color-edge)]">
      <CoinGlyph className="size-[1.125rem] text-muted-foreground" />
      <span className="display text-xl tabular-nums">
        {coins === undefined ? "–" : formatCoins(coins)}
      </span>
      <span className="pixel-label">{sample ? "Sample Coins" : "Coins"}</span>
    </div>
  );
}
