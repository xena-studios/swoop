// The Wardrobe's Cosmetics tab: Swoop cosmetics you own, by slot, and what you wear.
// Equipping saves for the current player; the launcher writes it into the game at every launch
// (<game dir>/swoop/cosmetics.json, docs/cosmetics.md).
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { type CSSProperties, useEffect, useRef } from "react";
import { Badge, CosmeticIcon, IconWell } from "@/components/cosmetic-card";
import { useCosmeticMenu, useEquip } from "@/components/cosmetic-menu";
import { SkinViewer, type SkinViewerHandle } from "@/components/skin-viewer";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContextMenu } from "@/components/ui/menu";
import { useStoreSignIn } from "@/lib/buy";
import { cn } from "@/lib/cn";
import {
  type Catalog,
  type CosmeticItem,
  cosmeticQueries,
  type LockerView,
  SLOTS,
  type Slot,
  slotOf,
} from "@/lib/cosmetics";
import { prefersCalm, useEntrance } from "@/lib/motion";
import { signInLink } from "@/lib/player";
import { skinQueries } from "@/lib/skins";

/** The player in 3D, in their own skin, with a cape and wings (data: URLs) or none. Turned to show
 *  their back, where capes and wings go; drag to turn them around. */
export function PlayerPreview({
  cape = null,
  wings = null,
  label,
  className,
}: {
  cape?: string | null;
  wings?: string | null;
  label: string;
  className?: string;
}) {
  const account = useQuery(skinQueries.account());
  const viewer = useRef<SkinViewerHandle>(null);
  // The 3D view loads lazily; turn the player once it's there.
  useEffect(() => {
    let frame = 0;
    let tries = 0;
    const turn = () => {
      const player = viewer.current?.viewer?.playerObject;
      if (player) player.rotation.y = Math.PI * 0.8;
      else if (tries++ < 600) frame = requestAnimationFrame(turn);
    };
    turn();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className={cn("relative aspect-[4/5] w-full", className)}>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-sunken bg-[radial-gradient(60%_50%_at_50%_45%,color-mix(in_oklab,var(--color-primary)_14%,transparent),transparent)]"
      />
      <SkinViewer
        ref={viewer}
        skin={account.data?.skin ?? null}
        variant={account.data?.variant ?? "classic"}
        cape={cape}
        wings={wings}
        animation="idle"
        zoom={0.72}
        label={label}
        className="relative h-full w-full"
      />
    </div>
  );
}

/** The Wardrobe's Cosmetics tab: what's on, and what you own by slot. The Wardrobe's own
 *  player shows what's worn. `focus` (from the Store's "Show in Wardrobe") scrolls to that
 *  item and gives it focus. */
export function CosmeticsTab({ focus }: { focus?: string }) {
  const catalog = useQuery(cosmeticQueries.catalog());
  const locker = useQuery(cosmeticQueries.locker());
  const equip = useEquip();
  const signIn = useStoreSignIn();
  const entering = useEntrance();
  const data = locker.data;
  const ready = Boolean(data && catalog.data);
  useEffect(() => {
    if (!focus || !ready) return;
    const el = document.querySelector<HTMLElement>(`[data-cosmetic="${CSS.escape(focus)}"]`);
    el?.scrollIntoView({ block: "center", behavior: prefersCalm() ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  }, [focus, ready]);

  const problem = locker.error ?? catalog.error;
  if (problem) return <p className="text-sm text-muted-foreground">{problem.message}</p>;
  if (!data || !catalog.data)
    return (
      <div aria-hidden="true" className="flex flex-col gap-5">
        <div className="skeleton h-48 rounded-xl" />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-5">
          {[0, 1, 2].map((n) => (
            <div key={n} className="skeleton aspect-[3/4] rounded-xl" />
          ))}
        </div>
      </div>
    );
  const items = catalog.data.items;

  const owned = data.owned
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is CosmeticItem => Boolean(i) && slotOf(i as CosmeticItem) !== null);
  const bySlot = SLOTS.map((s) => ({
    ...s,
    items: owned.filter((i) => slotOf(i) === s.slot),
  })).filter((s) => s.items.length > 0);

  return (
    <section aria-label="Cosmetics" className="flex flex-col gap-8">
      <Wearing
        catalog={catalog.data}
        locker={data}
        onTakeOff={(item) => equip.mutate({ item, wear: false })}
      />
      {bySlot.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-xl border-2 border-dashed border-rule p-12 text-center">
          <p className="font-extrabold">
            {data.signed_in ? "No cosmetics yet" : "Sign in to see your cosmetics"}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {data.signed_in
              ? "Things you get from the Store are kept here, ready to wear."
              : "What you own is kept with your Microsoft account, so it's there on any computer."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {!data.signed_in &&
              (data.microsoft ? (
                <Button disabled={signIn.isPending} onClick={() => signIn.mutate()}>
                  {signIn.isPending ? "Signing in…" : "Sign in to Swoop"}
                </Button>
              ) : (
                <Link {...signInLink} className={buttonVariants()}>
                  Sign in with Microsoft
                </Link>
              ))}
            <Link to="/store" search={{}} className={buttonVariants({ variant: "secondary" })}>
              Go to the Store
            </Link>
          </div>
        </div>
      ) : (
        bySlot.map((s) => (
          <section
            key={s.slot}
            aria-labelledby={`cosmetics-${s.slot}`}
            className="flex flex-col gap-4"
          >
            <h2 id={`cosmetics-${s.slot}`} className="display text-2xl leading-none">
              {s.plural}
            </h2>
            <div
              data-enter={entering ? "" : undefined}
              className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-5"
            >
              {s.items.map((i, n) => (
                <CosmeticCard
                  key={i.id}
                  item={i}
                  index={n}
                  worn={data.equipped[s.slot] === i.id}
                  busy={equip.isPending}
                  focused={focus === i.id}
                  onToggle={(wear) => equip.mutate({ item: i, wear })}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </section>
  );
}

/** What's on, slot by slot, each with a way to take it off. */
function Wearing({
  catalog,
  locker,
  onTakeOff,
}: {
  catalog: Catalog;
  locker: LockerView;
  onTakeOff: (item: CosmeticItem) => void;
}) {
  return (
    <section aria-labelledby="cosmetics-wearing" className="chunky flex flex-col">
      <h2 id="cosmetics-wearing" className="chunky-head text-lg font-extrabold tracking-tight">
        Wearing
      </h2>
      <ul className="flex flex-col py-2">
        {SLOTS.map(({ slot, name }) => {
          const id = locker.equipped[slot as Slot];
          const item = id ? catalog.items.find((i) => i.id === id) : undefined;
          return (
            <li key={slot} className="flex min-h-11 items-center gap-3 px-6 py-1">
              <span className="pixel-label w-20 shrink-0">{name}</span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-sm",
                  item ? "font-extrabold" : "text-muted-foreground",
                )}
              >
                {item?.name ?? "Nothing"}
              </span>
              {item && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Take off ${item.name}`}
                  onClick={() => onTakeOff(item)}
                >
                  <X />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CosmeticCard({
  item,
  index,
  worn,
  busy,
  focused,
  onToggle,
}: {
  item: CosmeticItem;
  index: number;
  worn: boolean;
  busy: boolean;
  /** Opened on from the Store: outlined until something else is picked. */
  focused: boolean;
  onToggle: (wear: boolean) => void;
}) {
  const menu = useCosmeticMenu(item, true, true);
  return (
    <ContextMenu entries={menu} label={item.name}>
      <button
        type="button"
        data-cosmetic={item.id}
        aria-pressed={worn}
        disabled={busy}
        onClick={() => onToggle(!worn)}
        style={{ "--i": index } as CSSProperties}
        className={cn(
          "press group flex flex-col rounded-xl bg-raised text-left shadow-[0_6px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none disabled:cursor-progress",
          worn && "ring-2 ring-primary",
          focused && !worn && "ring-2 ring-ring/60",
        )}
      >
        <IconWell className="aspect-square overflow-hidden rounded-t-xl">
          <CosmeticIcon
            item={item}
            className="transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-105"
          />
          {worn && (
            <div className="absolute top-2.5 right-2.5">
              <Badge on>
                <Check className="size-3" /> Worn
              </Badge>
            </div>
          )}
        </IconWell>
        <div className="flex items-center justify-between gap-2 px-3.5 py-3">
          <span className="truncate text-sm font-extrabold">{item.name}</span>
          <span className="pixel-label shrink-0 text-[0.6875rem]">
            {worn ? "Take off" : "Wear"}
          </span>
        </div>
      </button>
    </ContextMenu>
  );
}
