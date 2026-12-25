// The Store: Swoop's cosmetics (docs/cosmetics.md). What you own is worn from the Wardrobe's
// Cosmetics tab (the launcher writes what's worn into each game it starts). Buying is in lib/buy.ts.
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Heart, Users } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";
import { ScreenTitle } from "@/components/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Badge,
  CoinGlyph,
  CoinsBalance,
  CosmeticIcon,
  IconWell,
  ItemCard,
  Price,
} from "@/components/cosmetic-card";
import { useCosmeticMenu, useEquip } from "@/components/cosmetic-menu";
import { Segmented } from "@/components/segmented";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContextMenu } from "@/components/ui/menu";
import { useCheckout, useCoins } from "@/lib/buy";
import { cn } from "@/lib/cn";
import {
  bundleWorth,
  type Catalog,
  type CoinPack,
  type CosmeticItem,
  cosmeticQueries,
  featured,
  formatCoins,
  formatUsd,
  type LockerView,
  packTotal,
} from "@/lib/cosmetics";
import { useEntrance } from "@/lib/motion";
import { signInLink } from "@/lib/player";
import { PlayerPreview } from "@/routes/wardrobe-cosmetics";

export function StoreScreen() {
  const search = useSearch({ from: "/store" });
  const catalog = useQuery(cosmeticQueries.catalog());
  const locker = useQuery(cosmeticQueries.locker());

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ScreenTitle title="Store" actions={<CoinsBalance coins={locker.data?.coins} />}>
        Capes, wings and more. They change how you look, never how the game plays.
      </ScreenTitle>
      <div className="flex flex-col gap-8 px-8 pb-12">
        {catalog.isError ? (
          <Problem message={catalog.error.message} />
        ) : !catalog.data ? (
          <Loading />
        ) : (
          <ShopTab
            catalog={catalog.data}
            owned={locker.data?.owned ?? []}
            microsoft={locker.data?.microsoft ?? false}
            category={search.category}
            partner={search.partner}
          />
        )}
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-5">
      {Array.from({ length: 8 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <div key={i} className="skeleton aspect-[4/5] rounded-xl" />
      ))}
    </div>
  );
}

function Problem({ message }: { message: string }) {
  return (
    <div className="chunky max-w-xl p-6">
      <p className="font-extrabold">Couldn't open the Store</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function SectionHead({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h2 id={id} className="display text-2xl leading-none">
        {title}
      </h2>
      {children}
    </div>
  );
}

// ---------- Shop ----------

function ShopTab({
  catalog,
  owned,
  microsoft,
  category,
  partner,
}: {
  catalog: Catalog;
  owned: string[];
  /** The player can buy: they use a Microsoft account. */
  microsoft: boolean;
  category?: string;
  partner?: string;
}) {
  const navigate = useNavigate();
  const entering = useEntrance();
  const partnerName = (id: string | null) =>
    catalog.partners.find((x) => x.id === id)?.name ?? null;

  if (catalog.items.length === 0)
    return (
      <div className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-rule p-12 text-center">
        <p className="font-extrabold">The Store is empty</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          This build has no catalog yet. Items show up here once there are some.
        </p>
      </div>
    );

  const cat = catalog.categories.find((c) => c.id === category) ? category : undefined;
  const byPartner = catalog.partners.find((p) => p.id === partner);
  const shown = catalog.items.filter(
    (i) => (!cat || i.category === cat) && (!byPartner || i.partner === byPartner.id),
  );
  const lead = featured(catalog);

  return (
    <>
      {lead.length > 0 && !cat && !byPartner && (
        <section aria-labelledby="store-featured" className="flex flex-col gap-4">
          <SectionHead title="Featured" id="store-featured" />
          <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            {lead[0] && (
              <FeatureCard
                item={lead[0]}
                catalog={catalog}
                owned={owned.includes(lead[0].id)}
                big
              />
            )}
            <div className="grid gap-5">
              {lead.slice(1).map((i) => (
                <FeatureCard key={i.id} item={i} catalog={catalog} owned={owned.includes(i.id)} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="store-browse" className="flex flex-col gap-5">
        <div className="flex flex-col gap-4">
          <h2 id="store-browse" className="display text-2xl leading-none">
            {byPartner ? byPartner.name : "Browse"}
          </h2>
          {byPartner ? (
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>{byPartner.bio}</span>
              <Link
                to="/store"
                search={{}}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                Show everything
              </Link>
            </div>
          ) : (
            <Segmented<string>
              label="Category"
              value={cat ?? "all"}
              onChange={(v) =>
                void navigate({ to: "/store", search: v === "all" ? {} : { category: v } })
              }
              options={[
                { value: "all", label: "All" },
                ...catalog.categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          )}
          {cat && (
            <p className="text-sm text-muted-foreground">
              {catalog.categories.find((c) => c.id === cat)?.blurb}
            </p>
          )}
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing here yet.</p>
        ) : (
          <div
            data-enter={entering ? "" : undefined}
            className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-5"
          >
            {shown.map((i, n) => (
              <ItemCard
                key={i.id}
                item={i}
                index={n}
                owned={owned.includes(i.id)}
                partner={byPartner ? null : partnerName(i.partner)}
              />
            ))}
          </div>
        )}
      </section>

      {catalog.partners.length > 0 && !byPartner && (
        <section aria-labelledby="store-partners" className="flex flex-col gap-4">
          <h2 id="store-partners" className="display text-2xl leading-none">
            Partners
          </h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-5">
            {catalog.partners.map((p) => {
              const count = catalog.items.filter((i) => i.partner === p.id).length;
              return (
                <Link
                  key={p.id}
                  to="/store"
                  search={{ partner: p.id }}
                  className="chunky press group flex items-start gap-4 p-5 outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-sunken text-muted-foreground">
                    <Users className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-extrabold">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{p.bio}</span>
                    <span className="pixel-label mt-1 text-[0.6875rem]">
                      {count === 1 ? "1 item" : `${count} items`}
                    </span>
                  </span>
                  <ChevronRight className="mt-3 size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {catalog.coinPacks.length > 0 && !byPartner && !cat && (
        <section aria-labelledby="store-coins" className="flex flex-col gap-4">
          <SectionHead title="Coins" id="store-coins">
            <p className="text-sm text-muted-foreground">
              Anything in the Store can be bought with Coins. Bigger packs come with more.
            </p>
          </SectionHead>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-5">
            {catalog.coinPacks.map((p, n) => (
              <CoinPackCard key={p.id} pack={p} index={n} microsoft={microsoft} />
            ))}
          </div>
          {!microsoft && (
            <p className="text-sm text-muted-foreground">
              Buying needs a Microsoft account: that's where your Coins are kept.
            </p>
          )}
        </section>
      )}

      <SupportNote />
    </>
  );
}

function FeatureCard({
  item,
  catalog,
  owned,
  big,
}: {
  item: CosmeticItem;
  catalog: Catalog;
  owned: boolean;
  big?: boolean;
}) {
  const category = catalog.categories.find((c) => c.id === item.category);
  const menu = useCosmeticMenu(item, owned);
  return (
    <ContextMenu entries={menu} label={item.name}>
      <Link
        to="/store/item/$id"
        params={{ id: item.id }}
        className={cn(
          "chunky press group flex outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none",
          big ? "min-h-[22rem] flex-col" : "min-h-[10.5rem] flex-row",
        )}
      >
        <IconWell
          className={cn(
            "overflow-hidden",
            big ? "min-h-52 flex-1 rounded-t-xl" : "w-[42%] shrink-0 rounded-l-xl",
          )}
        >
          <CosmeticIcon
            item={item}
            className={cn(
              "transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-105",
              big ? "w-36" : "w-1/2",
            )}
          />
          {owned && (
            <div className="absolute top-3 right-3">
              <Badge on>Owned</Badge>
            </div>
          )}
        </IconWell>
        <div
          className={cn("flex flex-col justify-center gap-2", big ? "px-6 py-5" : "min-w-0 p-5")}
        >
          <span className="pixel-label">{category?.name ?? item.category}</span>
          <span className={cn("display leading-none", big ? "text-4xl" : "text-2xl")}>
            {item.name}
          </span>
          {big && (item.description || category?.blurb) && (
            <span className="text-sm text-muted-foreground">
              {item.description ?? category?.blurb}
            </span>
          )}
          {item.category === "bundles" && (
            <span className="text-sm text-muted-foreground">
              {item.items.length} pieces, {formatUsd(bundleWorth(catalog, item))} separately
            </span>
          )}
          <Price item={item} className="mt-1" />
        </div>
      </Link>
    </ContextMenu>
  );
}

function CoinPackCard({
  pack,
  index,
  microsoft,
}: {
  pack: CoinPack;
  index: number;
  microsoft: boolean;
}) {
  const { start, waiting } = useCheckout({ pack });
  const total = formatCoins(packTotal(pack));
  return (
    <div className="chunky flex flex-col gap-4 p-5" style={{ "--i": index } as CSSProperties}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-md bg-sunken text-muted-foreground">
          <CoinGlyph className="size-[1.125rem]" />
        </span>
        <div className="flex flex-col">
          <span className="display text-3xl leading-none tabular-nums">{total}</span>
          <span className="pixel-label mt-1 text-[0.6875rem]">
            {pack.bonus > 0 ? `${formatCoins(pack.bonus)} bonus` : "Coins"}
          </span>
        </div>
      </div>
      <Button
        variant="secondary"
        disabled={!microsoft || start.isPending}
        aria-label={`Buy ${total} Coins for ${formatUsd(pack.priceUsd)}`}
        onClick={() => start.mutate()}
      >
        {start.isPending ? "Opening…" : formatUsd(pack.priceUsd)}
      </Button>
      {waiting && (
        <p role="status" className="text-xs text-muted-foreground">
          Finish paying in your browser.
        </p>
      )}
    </div>
  );
}

/** Buy in the browser, or with Coins. */
function BuyButtons({ item, locker }: { item: CosmeticItem; locker: LockerView }) {
  const { start, waiting } = useCheckout({ item });
  const [asking, setAsking] = useState(false);
  const coins = useCoins(item, () => setAsking(false));
  const short = item.coins - locker.coins;

  if (!locker.microsoft)
    return (
      <div className="flex flex-col items-start gap-3">
        <Link {...signInLink} className={buttonVariants({ size: "lg" })}>
          Sign in with Microsoft to buy
        </Link>
        <p className="text-sm text-muted-foreground">
          What you buy is kept with your Microsoft account, so it's there on any computer.
        </p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={start.isPending} onClick={() => start.mutate()}>
          {start.isPending ? "Opening your browser…" : `Buy for ${formatUsd(item.priceUsd)}`}
        </Button>
        {locker.signed_in && (
          <Button
            size="lg"
            variant="secondary"
            disabled={short > 0 || coins.isPending}
            onClick={() => setAsking(true)}
          >
            <CoinGlyph /> Use {formatCoins(item.coins)} Coins
          </Button>
        )}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {waiting
          ? `Finish paying in your browser. ${item.name} shows up here once it's paid for.`
          : "You pay in your browser, through PayNow. Tax is added there."}
      </p>
      {locker.signed_in && short > 0 && (
        <p className="text-sm text-muted-foreground">
          You need {formatCoins(short)} more Coins to buy it that way.
        </p>
      )}
      <ConfirmDialog
        open={asking}
        title={`Buy ${item.name}?`}
        body={`It costs ${formatCoins(item.coins)} Coins. You'll have ${formatCoins(Math.max(0, -short))} left.`}
        action={`Use ${formatCoins(item.coins)} Coins`}
        cancel="Not now"
        tone="default"
        busy={coins.isPending}
        onConfirm={() => coins.mutate()}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

/** Where the money goes. */
function SupportNote() {
  return (
    <p className="flex items-start gap-3 rounded-xl bg-sunken px-5 py-3.5 text-sm text-muted-foreground">
      <Heart aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      Swoop is free and open source, with no ads. Selling cosmetics is the only way it makes money,
      so buying something here helps keep it going.
    </p>
  );
}

// ---------- One item ----------

export function ItemScreen() {
  const { id } = useParams({ from: "/store/item/$id" });
  return <Item key={id} id={id} />;
}

function Item({ id }: { id: string }) {
  const catalog = useQuery(cosmeticQueries.catalog());
  const locker = useQuery(cosmeticQueries.locker());
  const item = catalog.data?.items.find((i) => i.id === id);

  if (catalog.data && !item)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ScreenTitle title="Not in the Store">That item isn't in this build's catalog.</ScreenTitle>
        <div className="px-8">
          <BackToStore />
        </div>
      </div>
    );
  if (!catalog.data || !item)
    return (
      <div className="flex-1 px-8 pt-12">
        <div className="skeleton h-96 max-w-4xl rounded-xl" />
      </div>
    );
  return <ItemDetail catalog={catalog.data} item={item} locker={locker.data} />;
}

function BackToStore() {
  return (
    <Link to="/store" search={{}} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      <ArrowLeft /> Store
    </Link>
  );
}

function ItemDetail({
  catalog,
  item,
  locker,
}: {
  catalog: Catalog;
  item: CosmeticItem;
  locker: LockerView | undefined;
}) {
  const ownedIds = locker?.owned ?? [];
  const worn = Object.values(locker?.equipped ?? {}).includes(item.id);
  const owned = ownedIds.includes(item.id);
  const more = catalog.items
    .filter((i) => i.category === item.category && i.id !== item.id)
    .slice(0, 6);
  const category = catalog.categories.find((c) => c.id === item.category);
  const partner = catalog.partners.find((p) => p.id === item.partner);
  const inside = item.items
    .map((i) => catalog.items.find((x) => x.id === i))
    .filter((i): i is CosmeticItem => Boolean(i));
  const equip = useEquip();
  const wearable = item.category !== "bundles";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div data-tauri-drag-region="deep" className="px-6 pt-8">
        <BackToStore />
      </div>
      <div className="grid gap-10 px-8 pt-4 pb-12 lg:grid-cols-[minmax(18rem,26rem)_1fr]">
        <section aria-label="Preview" className="chunky self-start overflow-hidden">
          <ItemPreview item={item} />
        </section>

        <div className="flex max-w-xl min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="pixel-label">{category?.name ?? item.category}</span>
            <h1 className="display text-5xl leading-none">{item.name}</h1>
            {partner && (
              <p className="text-sm text-muted-foreground">
                From{" "}
                <Link
                  to="/store"
                  search={{ partner: partner.id }}
                  className="font-extrabold text-foreground underline-offset-4 hover:underline"
                >
                  {partner.name}
                </Link>
              </p>
            )}
            <p className="text-base text-muted-foreground">{item.description ?? category?.blurb}</p>
            {item.tags.filter((t) => t !== "featured").length > 0 && (
              <div className="flex flex-wrap gap-2">
                {item.tags
                  .filter((t) => t !== "featured")
                  .map((t) => (
                    <span key={t} className="chip text-muted-foreground">
                      {t}
                    </span>
                  ))}
              </div>
            )}
          </div>

          <div className="chunky flex flex-col gap-5 p-6">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="pixel-label">Price</span>
                <span className="display text-4xl leading-none">{formatUsd(item.priceUsd)}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="pixel-label">Or in Coins</span>
                <span className="display text-4xl leading-none tabular-nums">
                  {formatCoins(item.coins)}
                </span>
              </div>
            </div>
            {owned ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="chip">Owned</span>
                {wearable && (
                  <Button
                    variant={worn ? "secondary" : "default"}
                    disabled={equip.isPending}
                    onClick={() => equip.mutate({ item, wear: !worn })}
                  >
                    {worn ? "Take off" : "Wear it"}
                  </Button>
                )}
                <Link
                  to="/wardrobe"
                  search={{ tab: "cosmetics", item: item.id }}
                  className={buttonVariants({ variant: "ghost" })}
                >
                  Show in Wardrobe
                </Link>
              </div>
            ) : (
              locker && <BuyButtons item={item} locker={locker} />
            )}
          </div>

          {inside.length > 0 && (
            <section aria-labelledby="bundle-inside" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="bundle-inside" className="display text-2xl leading-none">
                  Inside
                </h2>
                <span className="text-sm text-muted-foreground">
                  {formatUsd(bundleWorth(catalog, item))} bought separately
                </span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
                {inside.map((i) => (
                  <ItemCard key={i.id} item={i} owned={ownedIds.includes(i.id)} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      {more.length > 0 && (
        <section aria-labelledby="item-more" className="flex flex-col gap-4 px-8 pb-12">
          <h2 id="item-more" className="display text-2xl leading-none">
            More {category?.name.toLowerCase() ?? "like this"}
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-5">
            {more.map((i) => (
              <ItemCard key={i.id} item={i} owned={ownedIds.includes(i.id)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Capes and wings on the player in 3D; everything else as its icon, large. */
function ItemPreview({ item }: { item: CosmeticItem }) {
  if (item.category === "capes" || item.category === "wings") return <OnPlayer item={item} />;
  return (
    <IconWell className="aspect-[4/5] w-full">
      <CosmeticIcon item={item} className="w-1/2" />
    </IconWell>
  );
}

function OnPlayer({ item }: { item: CosmeticItem }) {
  const texture = useQuery(cosmeticQueries.texture(item.id));
  if (texture.isSuccess && !texture.data)
    return (
      <IconWell className="aspect-[4/5] w-full">
        <CosmeticIcon item={item} className="w-1/2" />
      </IconWell>
    );
  const worn = { [item.category === "wings" ? "wings" : "cape"]: texture.data ?? null };
  return <PlayerPreview {...worn} label={`${item.name} on your player`} />;
}
