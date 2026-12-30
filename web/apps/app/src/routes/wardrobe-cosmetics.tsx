// The Wardrobe's Cosmetics tab: the Swoop cosmetics you own, by slot, and the capes that come
// with your Minecraft account. A click wears one; another takes it off.
// Equipping saves for the current player; the launcher writes it into the game at every launch
// (<game dir>/swoop/cosmetics.json, docs/cosmetics.md).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { CosmeticIcon } from "@/components/cosmetic-card";
import { useCosmeticMenu, useEquip } from "@/components/cosmetic-menu";
import { CapeThumb } from "@/components/skin-thumb";
import { SkinViewer } from "@/components/skin-viewer";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContextMenu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { Empty, PickCard, PickGrid, PickSkeletons } from "@/components/wardrobe/parts";
import { useStoreSignIn } from "@/lib/buy";
import { cn } from "@/lib/cn";
import { type CosmeticItem, cosmeticQueries, SLOTS, slotOf } from "@/lib/cosmetics";
import { prefersCalm, useEntrance } from "@/lib/motion";
import { signInLink } from "@/lib/player";
import { type AccountSkin, type CapeView, skinCall, skinQueries } from "@/lib/skins";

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
  return (
    <div className={cn("relative aspect-[4/5] w-full", className)}>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-sunken bg-[radial-gradient(60%_50%_at_50%_45%,color-mix(in_oklab,var(--color-primary)_14%,transparent),transparent)]"
      />
      <SkinViewer
        skin={account.data?.skin ?? null}
        variant={account.data?.variant ?? "classic"}
        cape={cape}
        wings={wings}
        animation="idle"
        facing="back"
        zoom={0.72}
        label={label}
        className="relative h-full w-full"
      />
    </div>
  );
}

/** `focus` (from the Store's "Show in Wardrobe") scrolls to that item and gives it focus. */
export function CosmeticsTab({
  account,
  focus,
}: {
  account: AccountSkin | undefined;
  focus?: string;
}) {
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
  const items = catalog.data?.items ?? [];
  const bySlot = SLOTS.map((s) => ({
    ...s,
    items: items.filter((i) => data?.owned.includes(i.id) && slotOf(i) === s.slot),
  })).filter((s) => s.items.length > 0);
  const capes = account?.capes ?? [];

  return (
    <section
      aria-label="Cosmetics"
      className="flex min-h-0 flex-1 flex-col gap-8 px-6 pt-1 pb-8 split:overflow-y-auto"
    >
      {problem ? (
        <Empty title="Couldn't load your cosmetics">{problem.message}</Empty>
      ) : !ready ? (
        <PickGrid aria-hidden="true">
          <PickSkeletons count={3} />
        </PickGrid>
      ) : bySlot.length === 0 ? (
        <Empty
          title={data?.signed_in ? "No cosmetics yet" : "Sign in to see your cosmetics"}
          actions={
            <>
              {!data?.signed_in &&
                (data?.microsoft ? (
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
            </>
          }
        >
          {data?.signed_in
            ? "Things you get from the Store are kept here, ready to wear."
            : "What you own is kept with your Microsoft account, so it's there on any computer."}
        </Empty>
      ) : (
        bySlot.map((s) => (
          <Group key={s.slot} id={s.slot} title={s.plural}>
            <PickGrid enter={entering}>
              {s.items.map((i, n) => (
                <CosmeticCard
                  key={i.id}
                  item={i}
                  index={n}
                  worn={data?.equipped[s.slot] === i.id}
                  busy={equip.isPending}
                  onToggle={(wear) => equip.mutate({ item: i, wear })}
                />
              ))}
            </PickGrid>
          </Group>
        ))
      )}
      {capes.length > 0 && (
        <MinecraftCapes capes={capes} covered={Boolean(data?.equipped.cape)} entering={entering} />
      )}
      {bySlot.length > 0 && (
        <Link
          to="/store"
          search={{}}
          className={cn(buttonVariants({ variant: "secondary" }), "self-start")}
        >
          <ShoppingBag /> More in the Store
        </Link>
      )}
    </section>
  );
}

function Group({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`cosmetics-${id}`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 id={`cosmetics-${id}`} className="display text-xl leading-none">
          {title}
        </h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const wearNote = (worn: boolean) => (worn ? "Take off" : "Wear");

/** The capes Minecraft gave the account; changing one changes it for everyone. */
function MinecraftCapes({
  capes,
  covered,
  entering,
}: {
  capes: CapeView[];
  /** A Swoop cape is on, which Swoop draws instead. */
  covered: boolean;
  entering: boolean;
}) {
  const qc = useQueryClient();
  const wear = useMutation({
    mutationFn: (cape: string | null) => skinCall("skins_set_cape", { cape }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["skins"] }),
    onError: (e) => toast.error("Couldn't change your cape", e.message),
  });
  return (
    <Group
      id="minecraft"
      title="Minecraft capes"
      note={
        covered
          ? "Everyone can see these. Players with Swoop see your Swoop cape instead."
          : "Everyone can see these, with or without Swoop."
      }
    >
      <PickGrid enter={entering}>
        {capes.map((c, i) => {
          const changing = wear.isPending && wear.variables === c.id;
          return (
            <PickCard
              key={c.id}
              art={
                c.image ? (
                  <CapeThumb src={c.image} className="h-3/5" />
                ) : (
                  <span className="pixel-label text-xs">No picture</span>
                )
              }
              name={c.name}
              note={changing ? "Changing…" : wearNote(c.active)}
              worn={c.active}
              picked={c.active}
              index={i}
              disabled={wear.isPending}
              onClick={() => wear.mutate(c.active ? null : c.id)}
            />
          );
        })}
      </PickGrid>
    </Group>
  );
}

function CosmeticCard({
  item,
  index,
  worn,
  busy,
  onToggle,
}: {
  item: CosmeticItem;
  index: number;
  worn: boolean;
  busy: boolean;
  onToggle: (wear: boolean) => void;
}) {
  const menu = useCosmeticMenu(item, true, true);
  return (
    <ContextMenu entries={menu} label={item.name}>
      <PickCard
        data-cosmetic={item.id}
        art={<CosmeticIcon item={item} className="w-3/5" />}
        name={item.name}
        note={wearNote(worn)}
        worn={worn}
        picked={worn}
        index={index}
        disabled={busy}
        onClick={() => onToggle(!worn)}
      />
    </ContextMenu>
  );
}
