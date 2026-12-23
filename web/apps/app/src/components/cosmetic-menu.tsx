// Store items and the cosmetics in the Wardrobe: wearing one, and the right-click menu their
// cards share.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, LayoutList, Shirt, X } from "lucide-react";
import type { MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { type CosmeticItem, cosmeticQueries, slotOf } from "@/lib/cosmetics";
import { call } from "@/lib/swoop";

/** Wear or take off an owned item; what you own comes back updated. */
export function useEquip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ item, wear }: { item: CosmeticItem; wear: boolean }) => {
      const slot = slotOf(item);
      if (!slot) throw new Error(`${item.name} isn't something you wear`);
      return wear
        ? call("cosmetics_equip", { item: item.id })
        : call("cosmetics_unequip", { slot });
    },
    onSuccess: (locker) => qc.setQueryData(cosmeticQueries.locker().queryKey, locker),
    onError: (e) => toast.error("Couldn't change that", e.message),
  });
}

/** An item's menu: open its page, wear or take it off when it's yours, and the Wardrobe.
 *  `inWardrobe`: on a card in the Wardrobe, where wearing is the card's click and the Store page is the
 *  way out. */
export function useCosmeticMenu(item: CosmeticItem, owned: boolean, inWardrobe = false): MenuList {
  const navigate = useNavigate();
  const locker = useQuery({ ...cosmeticQueries.locker(), enabled: owned });
  const equip = useEquip();
  const slot = slotOf(item);
  const worn = Boolean(slot && locker.data?.equipped[slot] === item.id);
  const open = () => void navigate({ to: "/store/item/$id", params: { id: item.id } });
  const wear = owned &&
    slot && {
      label: worn ? "Take off" : "Wear",
      icon: worn ? <X /> : <Check />,
      disabled: equip.isPending || !locker.data,
      onSelect: () => equip.mutate({ item, wear: !worn }),
    };
  if (inWardrobe) return [wear, { label: "View in Store", icon: <LayoutList />, onSelect: open }];
  return [
    { label: "Open", icon: <LayoutList />, onSelect: open },
    wear,
    owned && {
      label: "Show in Wardrobe",
      icon: <Shirt />,
      onSelect: () =>
        void navigate({ to: "/wardrobe", search: { tab: "cosmetics", item: item.id } }),
    },
  ];
}
