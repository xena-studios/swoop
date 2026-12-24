// The Wardrobe: your player in 3D, a library of saved skins, capes you own, and Swoop
// cosmetics. Skins worn on a Microsoft account go to Minecraft Services;
// offline, the chosen skin is shown on your own player by the Swoop mod (only you see it).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  Check,
  ImagePlus,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Card, ScreenTitle } from "@/components/card";
import { Segmented } from "@/components/segmented";
import { CapeThumb, SkinThumb } from "@/components/skin-thumb";
import { SkinViewer, type SkinViewerHandle, type ViewerAnimation } from "@/components/skin-viewer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { backgrounds } from "@/lib/art";
import { cn } from "@/lib/cn";
import { cosmeticQueries } from "@/lib/cosmetics";
import { claimDrops } from "@/lib/drop-target";
import { useEntrance } from "@/lib/motion";
import { usePlayer } from "@/lib/player";
import { settingsLink } from "@/lib/settings-link";
import {
  type AccountSkin,
  checkSkinFile,
  fileBytes,
  isValidUsername,
  nameFromFile,
  type SkinEntry,
  skinCall,
  skinQueries,
  type Variant,
} from "@/lib/skins";
import { inDesktop } from "@/lib/swoop";
import { CommunityTab } from "@/routes/wardrobe-community";
import { CosmeticsTab } from "@/routes/wardrobe-cosmetics";

const TABS = ["skins", "community", "capes", "cosmetics"] as const;
type Tab = (typeof TABS)[number];
export interface WardrobeSearch {
  tab?: Tab;
  /** On the Cosmetics tab: the item to show (the Store's "Show in Wardrobe"). */
  item?: string;
}
export function validateWardrobeSearch(s: Record<string, unknown>): WardrobeSearch {
  const out: WardrobeSearch = {};
  if (typeof s.tab === "string" && (TABS as readonly string[]).includes(s.tab))
    out.tab = s.tab as Tab;
  if (typeof s.item === "string" && /^[a-z0-9-]{1,64}$/.test(s.item)) out.item = s.item;
  return out;
}

/** The tab used last, so the Wardrobe opens where you left it. */
const TAB_KEY = "swoop.wardrobe.tab";
function lastTab(): Tab {
  try {
    const t = localStorage.getItem(TAB_KEY);
    return t && (TABS as readonly string[]).includes(t) ? (t as Tab) : "skins";
  } catch {
    return "skins";
  }
}

export function WardrobeScreen({ search = {} }: { search?: WardrobeSearch }) {
  const account = useQuery(skinQueries.account());
  const library = useQuery(skinQueries.library());
  const [tab, pickTab] = useState<Tab>(() => search.tab ?? lastTab());
  const setTab = (t: Tab) => {
    pickTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {}
  };
  // Sent here for a tab (the Store's "Show in Wardrobe", the old Locker links): show it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the link, not the setter
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab, search.item]);
  // On Cosmetics, the player wears the Swoop cape that's equipped.
  const locker = useQuery({ ...cosmeticQueries.locker(), enabled: tab === "cosmetics" });
  const swoopCapeId = tab === "cosmetics" ? locker.data?.equipped.cape : undefined;
  const swoopCape = useQuery({
    ...cosmeticQueries.texture(swoopCapeId ?? ""),
    enabled: Boolean(swoopCapeId),
  });
  const [picked, setPicked] = useState<string | null>(null);
  /** undefined: the account's current cape; null: no cape; else a cape id. */
  const [capePreview, setCapePreview] = useState<string | null | undefined>(undefined);
  const [animation, setAnimation] = useState<ViewerAnimation>("idle");
  const [bg, setBg] = useState<string | null>(backgrounds[0]?.src ?? null);
  const viewer = useRef<SkinViewerHandle>(null);

  const pickedEntry = library.data?.skins.find((s) => s.id === picked) ?? null;
  const pickedImage = useQuery({ ...skinQueries.image(picked ?? ""), enabled: Boolean(picked) });
  const acc = account.data;
  const activeCape = acc?.capes.find((c) => c.active) ?? null;
  const shownCape =
    tab === "cosmetics"
      ? swoopCapeId
        ? (swoopCape.data ?? null)
        : (activeCape?.image ?? null)
      : capePreview === undefined
        ? (activeCape?.image ?? null)
        : (acc?.capes.find((c) => c.id === capePreview)?.image ?? null);
  const skin = picked ? (pickedImage.data ?? null) : (acc?.skin ?? null);
  const variant: Variant = pickedEntry?.variant ?? acc?.variant ?? "classic";

  async function savePicture() {
    const blob = await viewer.current?.screenshot();
    if (!blob) return;
    if (inDesktop) {
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      const path = await skinCall("skins_save_picture", { bytes }).catch((e: Error) => {
        toast.error("Couldn't save the picture", e.message);
        return null;
      });
      if (path) toast.success("Picture saved", path);
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "swoop-player.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ScreenTitle title="Wardrobe">Your skin, capes, and how you look in game.</ScreenTitle>
      <div className="grid gap-8 px-8 pb-10 xl:grid-cols-[minmax(320px,420px)_1fr]">
        <div className="mx-auto flex w-full max-w-[22rem] min-w-0 flex-col gap-4 xl:sticky xl:top-6 xl:max-w-none xl:self-start">
          <section className="chunky relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,color-mix(in_oklab,var(--color-primary)_14%,transparent),transparent)]"
            />
            <SkinViewer
              ref={viewer}
              skin={skin}
              variant={variant}
              cape={shownCape}
              animation={animation}
              background={bg}
              autoRotate={tab === "capes" || tab === "cosmetics"}
              zoom={0.72}
              className="relative aspect-[4/5] w-full"
            />
            <AccountBadge account={acc} />
          </section>
          <div className="flex flex-col gap-3">
            <Segmented<ViewerAnimation>
              label="Animation"
              value={animation}
              onChange={setAnimation}
              options={[
                { value: "idle", label: "Idle" },
                { value: "walk", label: "Walk" },
                { value: "run", label: "Run" },
                { value: "wave", label: "Wave" },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="pixel-label mr-1 text-xs">Background</span>
              <BgSwatch on={bg === null} onClick={() => setBg(null)} label="None" />
              {backgrounds.slice(0, 6).map((b) => (
                <BgSwatch
                  key={b.id}
                  on={bg === b.src}
                  onClick={() => setBg(b.src)}
                  label={b.id.replaceAll("-", " ")}
                  image={b.placeholder}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => viewer.current?.resetPose()}>
                <RotateCcw /> Reset view
              </Button>
              <Button variant="secondary" onClick={() => void savePicture()}>
                <Camera /> Save picture
              </Button>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Segmented<Tab>
            label="Wardrobe section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "skins", label: "Skins" },
              { value: "community", label: "Community" },
              { value: "capes", label: "Capes" },
              { value: "cosmetics", label: "Cosmetics" },
            ]}
          />
          {tab === "skins" && (
            <SkinsTab
              account={acc}
              skins={library.data?.skins}
              selected={library.data?.selected ?? null}
              picked={picked}
              onPick={setPicked}
            />
          )}
          {tab === "community" && <CommunityTab account={acc} />}
          {tab === "capes" && (
            <CapesTab
              account={acc}
              preview={capePreview}
              onPreview={setCapePreview}
              loading={account.isPending}
            />
          )}
          {tab === "cosmetics" && <CosmeticsTab focus={search.item} />}
        </div>
      </div>
    </div>
  );
}

function AccountBadge({ account }: { account: AccountSkin | undefined }) {
  const { player, needsSignIn } = usePlayer();
  if (!account) return null;
  return (
    <div className="absolute top-4 left-4 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-md bg-sunken/85 px-3 py-1.5 text-sm backdrop-blur">
      <UserRound className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate font-extrabold">{needsSignIn ? player?.name : account.name}</span>
      <span className="pixel-label shrink-0 text-[0.6875rem]">
        {needsSignIn ? player?.label : account.kind === "msa" ? "Microsoft" : "Offline"}
      </span>
    </div>
  );
}

function BgSwatch({
  on,
  onClick,
  label,
  image,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  image?: string;
}) {
  return (
    <button
      type="button"
      aria-label={`Background: ${label}`}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "size-9 overflow-hidden rounded-sm bg-sunken bg-cover bg-center outline-none ring-offset-2 ring-offset-background transition-[box-shadow,scale] duration-150 focus-visible:ring-3 focus-visible:ring-ring/45 active:scale-95",
        on ? "ring-2 ring-primary" : "ring-1 ring-rule",
      )}
      style={image ? { backgroundImage: `url(${image})` } : undefined}
    />
  );
}

// ---------- Skins ----------

function useSkinMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["skins"] });
  return { refresh, qc };
}

function SkinsTab({
  account,
  skins,
  selected,
  picked,
  onPick,
}: {
  account: AccountSkin | undefined;
  skins: SkinEntry[] | undefined;
  selected: string | null;
  picked: string | null;
  onPick: (id: string | null) => void;
}) {
  const { refresh } = useSkinMutations();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState("");
  const [dragging, setDragging] = useState(false);
  const entering = useEntrance();

  const addFiles = useMutation({
    mutationFn: async (files: File[]) => {
      const added: SkinEntry[] = [];
      for (const f of files) {
        const problem = await checkSkinFile(f);
        if (problem) throw new Error(problem);
        added.push(
          await skinCall("skins_add_bytes", {
            bytes: await fileBytes(f),
            name: nameFromFile(f.name),
            source: "file",
          }),
        );
      }
      return added;
    },
    onSuccess: (added) => {
      void refresh();
      if (added[0]) onPick(added[0].id);
      toast.success(added.length === 1 ? "Skin added" : `${added.length} skins added`);
    },
    onError: (e) => toast.error("Couldn't add that skin", e.message),
  });
  const addPaths = useMutation({
    mutationFn: async (paths: string[]) => {
      const added: SkinEntry[] = [];
      for (const path of paths) added.push(await skinCall("skins_add_path", { path }));
      return added;
    },
    onSuccess: (added) => {
      void refresh();
      if (added[0]) onPick(added[0].id);
      toast.success(added.length === 1 ? "Skin added" : `${added.length} skins added`);
    },
    onError: (e) => toast.error("Couldn't add that skin", e.message),
  });
  const addUser = useMutation({
    mutationFn: (name: string) => skinCall("skins_add_username", { username: name }),
    onSuccess: (entry) => {
      void refresh();
      onPick(entry.id);
      setUsername("");
      toast.success(`Added ${entry.name}'s skin`);
    },
    onError: (e) => toast.error("Couldn't find that skin", e.message),
  });

  // Files dropped on the window while the Skins tab is open become skins.
  const addPathsRef = useRef(addPaths.mutate);
  addPathsRef.current = addPaths.mutate;
  useEffect(
    () =>
      claimDrops({
        label: "Drop skin .png files to add them to your skins",
        accepts: (paths) => paths.some((p) => p.toLowerCase().endsWith(".png")),
        drop: (paths) => addPathsRef.current(paths.filter((p) => p.toLowerCase().endsWith(".png"))),
      }),
    [],
  );

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.name.toLowerCase().endsWith(".png"),
    );
    if (files.length) addFiles.mutate(files);
  };

  const entry = skins?.find((s) => s.id === picked) ?? null;

  // A skin card's right-click menu: what the picked skin's card offers, for any skin.
  const msa = account?.kind === "msa";
  const [deleting, setDeleting] = useState<SkinEntry | null>(null);
  const wear = useMutation({
    mutationFn: (s: SkinEntry) => skinCall("skins_apply", { id: s.id }),
    onSuccess: (where) => {
      void refresh();
      toast.success(
        where === "account" ? "Skin changed on your account" : "Wearing it offline",
        where === "account"
          ? "Other players see it the next time you join a server."
          : "Offline skins are only visible to you.",
      );
    },
    onError: (e) => toast.error("Couldn't change your skin", e.message),
  });
  const remove = useMutation({
    mutationFn: (s: SkinEntry) => skinCall("skins_delete", { id: s.id }),
    onSuccess: (_, s) => {
      void refresh();
      setDeleting(null);
      if (picked === s.id) onPick(null);
      toast.success(`Deleted ${s.name}`);
    },
    onError: (e) => toast.error("Couldn't delete that skin", e.message),
  });
  const skinMenu = (s: SkinEntry): MenuList => [
    {
      label: msa ? "Wear on my account" : "Wear offline",
      icon: <Check />,
      disabled: wear.isPending || (selected === s.id && !msa),
      onSelect: () => wear.mutate(s),
    },
    {
      label: "Edit",
      icon: <Pencil />,
      onSelect: () => void navigate({ to: "/wardrobe/edit/$id", params: { id: s.id } }),
    },
    "separator",
    {
      label: "Delete…",
      icon: <Trash2 />,
      shortcut: "delete",
      destructive: true,
      onSelect: () => setDeleting(s),
    },
  ];

  return (
    <section
      aria-label="Skins"
      className="flex flex-col gap-5"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => fileInput.current?.click()} disabled={addFiles.isPending}>
          <ImagePlus /> Add a skin file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/png"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) addFiles.mutate(files);
          }}
        />
        <form
          className="flex min-w-[16rem] flex-1 gap-0"
          onSubmit={(e) => {
            e.preventDefault();
            if (isValidUsername(username)) addUser.mutate(username.trim());
          }}
        >
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Copy a player's skin by name"
            aria-label="Minecraft username"
            maxLength={16}
            className="rounded-r-none"
          />
          <Button
            type="submit"
            variant="secondary"
            className="rounded-l-none"
            disabled={!isValidUsername(username) || addUser.isPending}
          >
            <Search /> {addUser.isPending ? "Looking…" : "Add"}
          </Button>
        </form>
        <Button variant="secondary" onClick={() => void navigate({ to: "/wardrobe/new" })}>
          <Sparkles /> Create skin
        </Button>
      </div>

      {entry && (
        <PickedSkin
          key={entry.id}
          entry={entry}
          account={account}
          worn={selected === entry.id}
          onClose={() => onPick(null)}
        />
      )}

      {skins === undefined ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-4">
          {Array.from({ length: 6 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <div key={i} className="skeleton aspect-[3/4] rounded-xl" />
          ))}
        </div>
      ) : skins.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-rule p-10 text-center">
          <p className="font-extrabold">No saved skins yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Add a PNG, drop one here, or copy a player's skin by their name.
          </p>
        </div>
      ) : (
        <div
          data-enter={entering ? "" : undefined}
          className={cn(
            "grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-4 rounded-xl transition-[outline-color] duration-150",
            dragging
              ? "outline-2 outline-dashed outline-primary outline-offset-4"
              : "outline-transparent",
          )}
        >
          {skins.map((s, i) => (
            <ContextMenu key={s.id} entries={skinMenu(s)} label={s.name}>
              <SkinCard
                entry={s}
                index={i}
                picked={picked === s.id}
                worn={selected === s.id}
                onClick={() => onPick(picked === s.id ? null : s.id)}
              />
            </ContextMenu>
          ))}
        </div>
      )}
      <Dialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              It's taken out of your saved skins. If you're wearing it, you keep wearing it until
              you pick another.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => deleting && remove.mutate(deleting)}
            >
              Delete skin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SkinCard({
  entry,
  index,
  picked,
  worn,
  onClick,
}: {
  entry: SkinEntry;
  index: number;
  picked: boolean;
  worn: boolean;
  onClick: () => void;
}) {
  const image = useQuery(skinQueries.image(entry.id));
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={picked}
      style={{ "--i": index } as React.CSSProperties}
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl bg-raised text-left shadow-[0_6px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none",
        picked && "ring-2 ring-primary",
      )}
    >
      <div className="relative grid aspect-[3/4] place-items-center bg-[radial-gradient(70%_60%_at_50%_40%,var(--color-muted),var(--color-sunken))] p-5">
        {image.data ? (
          <SkinThumb
            src={image.data}
            variant={entry.variant}
            className="transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-105"
          />
        ) : (
          <div className="skeleton h-full w-1/2 rounded-md" />
        )}
        {worn && (
          <span className="pixel-label absolute top-2.5 right-2.5 flex items-center gap-1 rounded-sm bg-primary px-2 py-1 text-[0.6875rem] whitespace-nowrap text-primary-foreground">
            <Check className="size-3" /> Worn
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-3.5 py-3">
        <span className="truncate text-sm font-extrabold">{entry.name}</span>
        <span className="pixel-label shrink-0 text-[0.6875rem]">
          {entry.variant === "slim" ? "Slim" : "Classic"}
        </span>
      </div>
    </button>
  );
}

function PickedSkin({
  entry,
  account,
  worn,
  onClose,
}: {
  entry: SkinEntry;
  account: AccountSkin | undefined;
  worn: boolean;
  onClose: () => void;
}) {
  const { refresh } = useSkinMutations();
  const navigate = useNavigate();
  const [name, setName] = useState(entry.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const msa = account?.kind === "msa";

  const update = useMutation({
    mutationFn: (args: { name?: string; variant?: Variant }) =>
      skinCall("skins_update", { id: entry.id, ...args }),
    onSuccess: () => void refresh(),
    onError: (e) => toast.error("Couldn't save that change", e.message),
  });
  const wear = useMutation({
    mutationFn: () => skinCall("skins_apply", { id: entry.id }),
    onSuccess: (where) => {
      void refresh();
      toast.success(
        where === "account" ? "Skin changed on your account" : "Wearing it offline",
        where === "account"
          ? "Other players see it the next time you join a server."
          : "Offline skins are only visible to you.",
      );
    },
    onError: (e) => toast.error("Couldn't change your skin", e.message),
  });
  const remove = useMutation({
    mutationFn: () => skinCall("skins_delete", { id: entry.id }),
    onSuccess: () => {
      void refresh();
      onClose();
    },
    onError: (e) => toast.error("Couldn't delete that skin", e.message),
  });

  const commitName = () => {
    const n = name.trim();
    if (n && n !== entry.name) update.mutate({ name: n });
    else setName(entry.name);
  };

  return (
    <Card
      bodyClassName="flex flex-col gap-4 p-5"
      className="animate-[rise_320ms_var(--ease-out)_both]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setName(entry.name);
          }}
          aria-label="Skin name"
          maxLength={48}
          className="max-w-xs font-extrabold"
        />
        <Segmented<Variant>
          label="Arm width"
          value={entry.variant}
          onChange={(v) => update.mutate({ variant: v })}
          options={[
            { value: "classic", label: "Classic" },
            { value: "slim", label: "Slim" },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => wear.mutate()} disabled={wear.isPending || (worn && !msa)}>
          <Check />{" "}
          {wear.isPending
            ? "Changing…"
            : msa
              ? "Wear on my account"
              : worn
                ? "Worn offline"
                : "Wear offline"}
        </Button>
        <Button
          variant="secondary"
          onClick={() => void navigate({ to: "/wardrobe/edit/$id", params: { id: entry.id } })}
        >
          <Pencil /> Edit
        </Button>
        {confirmDelete ? (
          <>
            <Button
              variant="destructive"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              Delete {entry.name}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete skin">
            <Trash2 />
          </Button>
        )}
      </div>
      {!msa && (
        <p className="text-sm text-muted-foreground">
          Offline skins are only visible to you.{" "}
          <Link
            {...settingsLink("account")}
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Sign in with Microsoft
          </Link>{" "}
          to change your skin for everyone.
        </p>
      )}
    </Card>
  );
}

// ---------- Capes ----------

function CapesTab({
  account,
  preview,
  onPreview,
  loading,
}: {
  account: AccountSkin | undefined;
  preview: string | null | undefined;
  onPreview: (id: string | null | undefined) => void;
  loading: boolean;
}) {
  const { refresh } = useSkinMutations();
  const entering = useEntrance();
  const wear = useMutation({
    mutationFn: (cape: string | null) => skinCall("skins_set_cape", { cape }),
    onSuccess: () => {
      void refresh();
      onPreview(undefined);
      toast.success("Cape changed");
    },
    onError: (e) => toast.error("Couldn't change your cape", e.message),
  });

  if (loading)
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <div key={i} className="skeleton aspect-[5/7] rounded-xl" />
        ))}
      </div>
    );
  if (account?.kind !== "msa")
    return (
      <Empty title="Capes come with your Microsoft account">
        Sign in with Microsoft to see the capes you own and pick one to wear.{" "}
        <Link
          {...settingsLink("account")}
          className="font-bold text-primary underline-offset-4 hover:underline"
        >
          Go to Settings
        </Link>
      </Empty>
    );
  if (account.capes.length === 0)
    return <Empty title="No capes on this account">Capes you own will show up here.</Empty>;

  const active = account.capes.find((c) => c.active)?.id ?? null;
  const shown = preview === undefined ? active : preview;
  const changed = preview !== undefined && preview !== active;

  return (
    <section aria-label="Capes" className="flex flex-col gap-5">
      <div
        data-enter={entering ? "" : undefined}
        className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4"
      >
        <CapeCard label="No cape" index={0} on={shown === null} onClick={() => onPreview(null)} />
        {account.capes.map((c, i) => (
          <CapeCard
            key={c.id}
            label={c.name}
            image={c.image}
            index={i + 1}
            on={shown === c.id}
            worn={c.active}
            onClick={() => onPreview(c.id)}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={() => wear.mutate(shown ?? null)} disabled={!changed || wear.isPending}>
          <Check /> {wear.isPending ? "Changing…" : "Wear this"}
        </Button>
        {changed && (
          <Button variant="ghost" onClick={() => onPreview(undefined)}>
            Back to current
          </Button>
        )}
      </div>
    </section>
  );
}

function CapeCard({
  label,
  image,
  index,
  on,
  worn,
  onClick,
}: {
  label: string;
  image?: string | null;
  index: number;
  on: boolean;
  worn?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      style={{ "--i": index } as React.CSSProperties}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl bg-raised text-left shadow-[0_6px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none",
        on && "ring-2 ring-primary",
      )}
    >
      <div className="relative grid aspect-[5/6] place-items-center bg-sunken p-5">
        {image ? (
          <CapeThumb src={image} />
        ) : (
          <span className="pixel-label text-xs">{image === null ? "Unavailable" : "None"}</span>
        )}
        {worn && (
          <span className="pixel-label absolute top-2.5 right-2.5 flex items-center gap-1 rounded-sm bg-primary px-2 py-1 text-[0.6875rem] whitespace-nowrap text-primary-foreground">
            <Check className="size-3" /> Worn
          </span>
        )}
      </div>
      <span className="truncate px-3.5 py-3 text-sm font-extrabold">{label}</span>
    </button>
  );
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-rule p-10 text-center">
      <p className="font-extrabold">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
