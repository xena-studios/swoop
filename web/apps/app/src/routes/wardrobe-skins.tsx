// The Wardrobe's Skins tab: the skins you saved, adding more (a file, a player's by name, or a
// new one in the editor), and wearing them.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, ImagePlus, Paintbrush, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { type ComponentProps, type DragEvent, useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/segmented";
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
import {
  Empty,
  PickCard,
  PickGrid,
  PickSkeletons,
  SkinPicture,
  TryBar,
  type TryOn,
} from "@/components/wardrobe/parts";
import { cn } from "@/lib/cn";
import { claimDrops } from "@/lib/drop-target";
import { useEntrance } from "@/lib/motion";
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

export function SkinsTab({
  account,
  skins,
  selected,
  trying,
  onTry,
}: {
  account: AccountSkin | undefined;
  skins: SkinEntry[] | undefined;
  selected: string | null;
  trying: TryOn | null;
  onTry: (skin: TryOn | null) => void;
}) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["skins"] });
  const picked = trying?.from === "library" ? trying.id : null;
  const onPick = (id: string | null) => onTry(id ? { from: "library", id } : null);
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
  // Another player's skin by name goes on your player first; saving it comes after.
  const find = useMutation({
    mutationFn: (name: string) => skinCall("skins_lookup", { username: name }),
    onSuccess: (p) => {
      onTry({ from: "player", ...p });
      setUsername("");
    },
    onError: (e) => toast.error("Couldn't find that player", e.message),
  });
  const save = useMutation({
    mutationFn: (name: string) => skinCall("skins_add_username", { username: name }),
    onSuccess: (entry) => {
      void refresh();
      onPick(entry.id);
      toast.success(`Added ${entry.name}'s skin`);
    },
    onError: (e) => toast.error("Couldn't add that skin", e.message),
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
    <>
      <section
        aria-label="Skins"
        className="flex min-h-0 flex-1 flex-col gap-5 px-6 pt-1 pb-8 split:overflow-y-auto"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <div className="flex flex-wrap items-center gap-3">
          <form
            className="flex min-w-[15rem] flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (isValidUsername(username)) find.mutate(username.trim());
            }}
          >
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Try a player's skin by name"
              aria-label="Minecraft username"
              maxLength={16}
              className="rounded-r-none"
            />
            <Button
              type="submit"
              variant="secondary"
              className="rounded-l-none"
              disabled={!isValidUsername(username) || find.isPending}
            >
              <Search /> {find.isPending ? "Looking…" : "Find"}
            </Button>
          </form>
          <div className="flex gap-3">
            <Button
              variant="secondary"
              onClick={() => fileInput.current?.click()}
              disabled={addFiles.isPending}
            >
              <ImagePlus /> Add file
            </Button>
            <Button variant="secondary" onClick={() => void navigate({ to: "/wardrobe/new" })}>
              <Paintbrush /> Create
            </Button>
          </div>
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
        </div>

        {skins === undefined ? (
          <PickGrid>
            <PickSkeletons count={6} />
          </PickGrid>
        ) : skins.length === 0 ? (
          <Empty title="No saved skins yet">
            Add a PNG, drop one here, or find a player's skin by their name.
          </Empty>
        ) : (
          <PickGrid
            enter={entering}
            className={cn(
              "rounded-xl transition-[outline-color] duration-150",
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
          </PickGrid>
        )}
      </section>

      {entry && (
        <SkinBar
          key={entry.id}
          entry={entry}
          msa={msa}
          worn={selected === entry.id}
          wearing={wear.isPending}
          onWear={() => wear.mutate(entry)}
          onDelete={() => setDeleting(entry)}
          onClose={() => onPick(null)}
        />
      )}
      {trying?.from === "player" && (
        <TryBar
          label="The player you found"
          title={
            <p className="min-w-0 truncate font-extrabold">
              {trying.name}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                {trying.variant === "slim" ? "Slim arms" : "Classic arms"}
              </span>
            </p>
          }
          actions={
            <>
              <Button onClick={() => save.mutate(trying.name)} disabled={save.isPending}>
                <Plus /> {save.isPending ? "Adding…" : "Add to my skins"}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void navigate({ to: "/wardrobe/new", search: { player: trying.name } })
                }
              >
                <Pencil /> Edit a copy
              </Button>
            </>
          }
          onClose={() => onTry(null)}
        />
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
    </>
  );
}

function SkinCard({
  entry,
  ...props
}: { entry: SkinEntry } & Omit<ComponentProps<typeof PickCard>, "art" | "name">) {
  const image = useQuery(skinQueries.image(entry.id));
  return (
    <PickCard
      art={<SkinPicture src={image.data} variant={entry.variant} />}
      name={entry.name}
      note={entry.variant === "slim" ? "Slim arms" : "Classic arms"}
      {...props}
    />
  );
}

/** What you can do with the saved skin you're trying on. */
function SkinBar({
  entry,
  msa,
  worn,
  wearing,
  onWear,
  onDelete,
  onClose,
}: {
  entry: SkinEntry;
  /** Playing on a Microsoft account, where everyone sees the skin. */
  msa: boolean;
  worn: boolean;
  wearing: boolean;
  onWear: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(entry.name);
  const update = useMutation({
    mutationFn: (args: { name?: string; variant?: Variant }) =>
      skinCall("skins_update", { id: entry.id, ...args }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["skins"] }),
    onError: (e) => toast.error("Couldn't save that change", e.message),
  });
  const commitName = () => {
    const n = name.trim();
    if (n && n !== entry.name) update.mutate({ name: n });
    else setName(entry.name);
  };

  return (
    <TryBar
      label="The skin you picked"
      onClose={onClose}
      title={
        <>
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
            className="w-auto min-w-32 flex-1 font-extrabold"
          />
          <Segmented<Variant>
            label="Arm width"
            size="xs"
            value={entry.variant}
            onChange={(v) => update.mutate({ variant: v })}
            options={[
              { value: "classic", label: "Classic" },
              { value: "slim", label: "Slim" },
            ]}
          />
        </>
      }
      actions={
        <>
          <Button onClick={onWear} disabled={wearing || (worn && !msa)}>
            <Check />{" "}
            {wearing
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
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto"
            onClick={onDelete}
            aria-label="Delete skin"
          >
            <Trash2 />
          </Button>
        </>
      }
    >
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
    </TryBar>
  );
}
