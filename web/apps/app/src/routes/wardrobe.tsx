// The Wardrobe: your player on the left, wearing what you have on or are trying on, and on the
// right your saved skins, the community's, and your capes and other cosmetics. Skins worn on a
// Microsoft account go to Minecraft Services; offline, the chosen skin is shown on your own
// player by the Swoop mod (only you see it).
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Feather, Flag, Smile, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { CosmeticIcon } from "@/components/cosmetic-card";
import { Segmented } from "@/components/segmented";
import { CapeThumb, SkinThumb } from "@/components/skin-thumb";
import type { TryOn } from "@/components/wardrobe/parts";
import { type OutfitPart, WardrobeStage } from "@/components/wardrobe/stage";
import { cosmeticQueries, SLOTS, type Slot, slotOf } from "@/lib/cosmetics";
import { skinQueries } from "@/lib/skins";
import { WARDROBE_TABS, type WardrobeTab } from "@/routes/search";
import { CommunityTab } from "@/routes/wardrobe-community";
import { CosmeticsTab } from "@/routes/wardrobe-cosmetics";
import { SkinsTab } from "@/routes/wardrobe-skins";

/** The tab used last, so the Wardrobe opens where you left it. */
const TAB_KEY = "swoop.wardrobe.tab";
function lastTab(): WardrobeTab {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return t && (WARDROBE_TABS as readonly string[]).includes(t) ? (t as WardrobeTab) : "skins";
  } catch {
    return "skins";
  }
}

const GLYPHS: Partial<Record<Slot, typeof Flag>> = { cape: Flag, wings: Feather, emote: Smile };

export function WardrobeScreen() {
  const search = useSearch({ from: "/wardrobe" });
  const account = useQuery(skinQueries.account());
  const library = useQuery(skinQueries.library());
  const catalog = useQuery(cosmeticQueries.catalog());
  const locker = useQuery(cosmeticQueries.locker());
  const [tab, pickTab] = useState<WardrobeTab>(() => search.tab ?? lastTab());
  const [trying, setTrying] = useState<TryOn | null>(null);
  const setTab = (t: WardrobeTab) => {
    pickTab(t);
    setTrying(null);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {}
  };
  // Sent here for a tab (the Store's "Show in Wardrobe", the old Locker links): show it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the link, not the setter
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab, search.item]);

  const acc = account.data;
  const skins = library.data?.skins;
  const equipped = locker.data?.equipped;
  const triedId = trying?.from === "library" ? trying.id : null;
  const triedEntry = skins?.find((s) => s.id === triedId);
  const triedImage = useQuery({ ...skinQueries.image(triedId ?? ""), enabled: Boolean(triedId) });
  const capeTexture = useQuery({
    ...cosmeticQueries.texture(equipped?.cape ?? ""),
    enabled: Boolean(equipped?.cape),
  });
  const wingsTexture = useQuery({
    ...cosmeticQueries.texture(equipped?.wings ?? ""),
    enabled: Boolean(equipped?.wings),
  });
  const minecraftCape = acc?.capes.find((c) => c.active);
  // In game, a Swoop cape is drawn over the Minecraft one.
  const cape = equipped?.cape ? (capeTexture.data ?? null) : (minecraftCape?.image ?? null);

  const tried = !trying
    ? null
    : trying.from === "gallery"
      ? { name: trying.skin.name, skin: trying.skin.texture, variant: trying.skin.model }
      : trying.from === "player"
        ? trying
        : triedEntry && {
            name: triedEntry.name,
            skin: triedImage.data ?? null,
            variant: triedEntry.variant,
          };

  const items = catalog.data?.items ?? [];
  const worn = skins?.find((s) => s.id === library.data?.selected);
  const outfit: OutfitPart[] = [
    {
      key: "skin",
      label: "Skin",
      name: worn?.name ?? (acc?.skin ? "Your account's skin" : null),
      art: acc?.skin ? <SkinThumb src={acc.skin} variant={acc.variant} /> : <UserRound />,
      onClick: () => setTab("skins"),
    },
    // Capes and wings always; anything else once there's something of its kind to wear.
    ...SLOTS.filter(
      ({ slot }) =>
        slot === "cape" ||
        slot === "wings" ||
        items.some((i) => slotOf(i) === slot && locker.data?.owned.includes(i.id)),
    ).map(({ slot, name }) => {
      const item = items.find((i) => i.id === equipped?.[slot]);
      const Glyph = GLYPHS[slot] ?? Flag;
      const own = slot === "cape" && !item ? minecraftCape : undefined;
      return {
        key: slot,
        label: name,
        name: item?.name ?? own?.name ?? null,
        art: item ? (
          <CosmeticIcon item={item} className="size-11" />
        ) : own ? (
          <CapeThumb src={own.image} />
        ) : (
          <Glyph />
        ),
        onClick: () => setTab("cosmetics"),
      };
    }),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto split:flex-row split:overflow-hidden">
      <WardrobeStage
        account={acc}
        trying={tried?.name ?? null}
        skin={tried ? tried.skin : (acc?.skin ?? null)}
        variant={tried?.variant ?? acc?.variant ?? "classic"}
        cape={cape}
        wings={equipped?.wings ? (wingsTexture.data ?? null) : null}
        facing={tab === "cosmetics" ? "back" : "front"}
        outfit={outfit}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header data-tauri-drag-region="deep" className="flex flex-col gap-5 px-6 pt-10 pb-5">
          <h1 className="display text-4xl leading-none">Wardrobe</h1>
          <Segmented<WardrobeTab>
            label="Wardrobe section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "skins", label: "Skins" },
              { value: "community", label: "Community" },
              { value: "cosmetics", label: "Cosmetics" },
            ]}
          />
        </header>
        {tab === "skins" && (
          <SkinsTab
            account={acc}
            skins={skins}
            selected={library.data?.selected ?? null}
            trying={trying}
            onTry={setTrying}
          />
        )}
        {tab === "community" && <CommunityTab account={acc} trying={trying} onTry={setTrying} />}
        {tab === "cosmetics" && <CosmeticsTab account={acc} focus={search.item} />}
      </div>
    </div>
  );
}
