// An instance's Content tab: its mods, resource packs and shader packs, with switches,
// updates, removal, and adding files by dropping them on the window.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpCircle,
  CircleCheck,
  CircleOff,
  FileUp,
  FolderOpen,
  Lock,
  Package,
  Paintbrush,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { EssentialsGroup } from "@/components/carry-parts";
import { isPinned, useContentRowMenu } from "@/components/content-power";
import { Logo } from "@/components/pixel";
import { Button } from "@/components/ui/button";
import { ActionMenu, ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import {
  content,
  contentQueries,
  fileSize,
  filterItems,
  groupItems,
  type Item,
  type ItemSort,
  itemKey,
  itemSortLabel,
  type Kind,
  kindLabel,
  type Update,
} from "@/lib/content";
import { claimDrops } from "@/lib/drop-target";
import { openGameFolder, powerQueries } from "@/lib/power";
import { shortcutLabel } from "@/lib/shortcuts";
import { type Instance, inDesktop, invokeBytes } from "@/lib/swoop";

const KIND_ICON: Record<Kind, ReactNode> = {
  mod: <Package />,
  resourcepack: <Paintbrush />,
  shader: <Sparkles />,
  modpack: <Package />,
};

const ADDABLE = /\.(jar|litemod|zip)$/i;

const KIND_FOLDER: Record<Item["kind"], string> = {
  mod: "mods",
  resourcepack: "resourcepacks",
  shader: "shaderpacks",
} as Record<Item["kind"], string>;

export function ContentTab({ inst, running }: { inst: Instance; running: boolean }) {
  const client = useQueryClient();
  const list = useQuery(contentQueries.list(inst.name));
  const updates = useQuery(contentQueries.updates(inst.name));
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["content", inst.name] }),
      client.invalidateQueries({ queryKey: ["content-updates", inst.name] }),
    ]);

  // Files dropped in by hand: match them to Modrinth once, quietly, so they can update.
  const identified = useRef(false);
  useEffect(() => {
    if (identified.current) return;
    identified.current = true;
    void content("content_identify", { instance: inst.name })
      .then((n) => (n > 0 ? refresh() : undefined))
      .catch(() => {});
  });

  const add = useMutation({
    mutationFn: async (files: { name: string; bytes: Uint8Array }[]) => {
      for (const f of files) {
        const args = { instance: inst.name, file: f.name };
        // The bytes go as they are (a JSON array of a big pack's numbers freezes the window).
        if (inDesktop) await invokeBytes("content_add_file", f.bytes, args);
        else await content("content_add_file", { ...args, bytes: [...f.bytes] });
      }
      return files.length;
    },
    onSuccess: (n) => {
      void refresh();
      toast.success(n === 1 ? "Added 1 file" : `Added ${n} files`);
    },
    onError: (e) => toast.error("Couldn't add that", e.message),
  });
  const addPaths = useMutation({
    mutationFn: (paths: string[]) => content("content_add_paths", { instance: inst.name, paths }),
    onSuccess: (n) => {
      void refresh();
      toast.success(n === 1 ? "Added 1 file" : `Added ${n} files`);
    },
    onError: (e) => toast.error("Couldn't add that", e.message),
  });

  // In the desktop app, the OS hands dropped files to the window: claim mods and packs.
  useEffect(() => {
    if (!inDesktop || running) return;
    return claimDrops({
      label: `Drop .jar or .zip files to add them to ${inst.name}`,
      accepts: (paths) => paths.some((p) => ADDABLE.test(p)),
      drop: (paths) => addPaths.mutate(paths.filter((p) => ADDABLE.test(p))),
    });
  }, [inst.name, running, addPaths.mutate]);

  const updateAll = useMutation({
    mutationFn: (projects: string[] | null) =>
      content("content_update", { instance: inst.name, projects }),
    onSuccess: (_, projects) => {
      void refresh();
      toast.success(projects?.length === 1 ? "Updated" : "Everything is up to date");
    },
    onError: (e) => toast.error("Couldn't update", e.message),
  });

  const packFiles = useQuery({ ...powerQueries.packFiles(inst.name), enabled: Boolean(inst.pack) });
  const packName = inst.modpack?.title ?? inst.pack?.replace(/\s+\S+$/, "") ?? null;
  const fromPack = (item: Item) =>
    packFiles.data?.includes(`${KIND_FOLDER[item.kind]}/${item.file}`) ?? false;
  const ups = updates.data ?? [];
  // Pinned content keeps its version through "Update all".
  const unpinned = ups.filter((u) => !isPinned(inst, u.project_id));
  const byFile = new Map(ups.map((u) => [`${u.kind}:${u.file}`, u]));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ItemSort>("name");
  const all = list.data ?? [];
  // groupItems keeps the order it's given within each kind.
  const groups = groupItems(filterItems(all, query, sort), { keepOrder: true });

  const picker = useRef<HTMLInputElement>(null);
  const readFiles = async (files: FileList | File[]) => {
    const picked = [...files].filter((f) => ADDABLE.test(f.name));
    if (!picked.length)
      return toast.error("Only mods (.jar, .litemod) and packs (.zip) can be added");
    add.mutate(
      await Promise.all(
        picked.map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
        })),
      ),
    );
  };

  // In a plain browser, drops arrive as HTML drag events instead.
  const [over, setOver] = useState(false);
  const browserDrop = inDesktop
    ? {}
    : {
        onDragOver: (e: DragEvent) => {
          e.preventDefault();
          setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          if (!running) void readFiles(e.dataTransfer.files);
        },
      };

  return (
    <Card
      title="Content"
      subtitle={
        running
          ? "Stop the game to change its mods."
          : "Mods, resource packs and shaders in this instance."
      }
      actions={
        <>
          {unpinned.length > 0 && (
            <Button
              size="sm"
              disabled={running || updateAll.isPending}
              onClick={() => updateAll.mutate(unpinned.map((u) => u.project_id))}
            >
              <ArrowUpCircle />{" "}
              {updateAll.isPending ? "Updating" : `Update all (${unpinned.length})`}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => openGameFolder(inst.name, "config")}>
            <FolderOpen /> Config
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={running || add.isPending}
            onClick={() => picker.current?.click()}
          >
            <FileUp /> Add file
          </Button>
          <input
            ref={picker}
            type="file"
            accept=".jar,.litemod,.zip"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) void readFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </>
      }
      bodyClassName="p-0"
    >
      <div {...browserDrop} className={cn("relative", over && "ring-2 ring-brand ring-inset")}>
        <EssentialsGroup inst={inst} running={running} />
        {list.isPending ? (
          <div className="flex flex-col gap-2 p-5" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-14 rounded-lg" />
            ))}
          </div>
        ) : list.isError ? (
          <p className="p-6 text-sm text-muted-foreground">{list.error.message}</p>
        ) : all.length === 0 ? (
          <EmptyContent inst={inst} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
              <label className="relative min-w-48 flex-1">
                <span className="sr-only">Filter installed content</span>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by name or author"
                  className="h-9 w-full rounded-md bg-sunken pr-3 pl-8 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Sort
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as ItemSort)}
                  className="h-9 rounded-md bg-sunken px-2 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
                >
                  {(Object.keys(itemSortLabel) as ItemSort[]).map((s) => (
                    <option key={s} value={s}>
                      {itemSortLabel[s]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {groups.length === 0 && (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                Nothing here matches "{query.trim()}".
              </p>
            )}
            {groups.map((g) => (
              <section key={g.kind} aria-label={kindLabel[g.kind]}>
                <h3 className="pixel-label flex items-center gap-2 px-5 pt-5 pb-2 [&_svg]:size-3.5">
                  {KIND_ICON[g.kind]}
                  {kindLabel[g.kind]}
                  <span className="tabular-nums">{g.items.length}</span>
                </h3>
                <ul className="flex flex-col px-3 pb-2">
                  {g.items.map((item) => (
                    <ContentRow
                      key={itemKey(item)}
                      inst={inst}
                      item={item}
                      update={byFile.get(`${item.kind}:${item.file}`)}
                      running={running}
                      onUpdate={(p) => updateAll.mutate([p])}
                      origin={
                        inst.pack && packFiles.data && !item.builtin
                          ? fromPack(item)
                            ? `From ${packName}`
                            : "Added by you"
                          : null
                      }
                      updating={updateAll.isPending}
                      refresh={refresh}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-rule/60 px-5 py-4">
          <p className="text-xs text-muted-foreground">Drop .jar or .zip files here to add them.</p>
          <Link
            to="/mods"
            search={{ type: "mod", for: inst.name }}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"
          >
            <Plus className="size-4" /> Browse Modrinth
          </Link>
        </div>
      </div>
    </Card>
  );
}

function EmptyContent({ inst }: { inst: Instance }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <Package className="size-8 text-muted-foreground" />
      <p className="font-bold">Nothing added yet</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {inst.loader === "vanilla"
          ? "Vanilla instances can use resource packs. Mods need a Fabric instance."
          : "Find mods, resource packs and shaders on Modrinth, or drop files here."}
      </p>
    </div>
  );
}

function ContentRow({
  inst,
  item,
  update,
  running,
  onUpdate,
  updating,
  refresh,
  origin,
}: {
  origin?: string | null;
  inst: Instance;
  item: Item;
  update: Update | undefined;
  running: boolean;
  onUpdate: (project: string) => void;
  updating: boolean;
  refresh: () => Promise<unknown>;
}) {
  const client = useQueryClient();
  const key = ["content", inst.name];
  // Optimistic: the switch flips at once, and flips back if the rename fails.
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      content("content_set_enabled", {
        instance: inst.name,
        kind: item.kind,
        file: item.file,
        enabled,
      }),
    onMutate: async (enabled) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<Item[]>(key);
      client.setQueryData<Item[]>(key, (items) =>
        items?.map((i) => (itemKey(i) === itemKey(item) ? { ...i, enabled } : i)),
      );
      return { before };
    },
    onError: (e, _, ctx) => {
      if (ctx?.before) client.setQueryData(key, ctx.before);
      toast.error("Couldn't switch that", e.message);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: key }),
  });
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(t);
  }, [confirm]);
  const remove = useMutation({
    mutationFn: () =>
      content("content_remove", { instance: inst.name, kind: item.kind, file: item.file }),
    onSuccess: () => {
      void refresh();
      toast.success(`Removed ${item.title}`);
    },
    onError: (e) => toast.error("Couldn't remove that", e.message),
  });
  const locked = item.builtin || running;
  const removeButton = useRef<HTMLButtonElement>(null);
  const power = useContentRowMenu({ inst, item, running, refresh });
  // One list for the right-click menu and the "…" button. The switch, update and remove have
  // buttons on the row, so they're only in the right-click menu.
  const entries: MenuList = item.builtin
    ? []
    : [
        {
          label: item.enabled ? "Disable" : "Enable",
          icon: item.enabled ? <CircleOff /> : <CircleCheck />,
          primary: true,
          disabled: locked || toggle.isPending,
          onSelect: () => toggle.mutate(!item.enabled),
        },
        update &&
          !isPinned(inst, item.project_id) && {
            label: `Update to ${update.to}`,
            icon: <ArrowUpCircle />,
            primary: true,
            disabled: running || updating,
            onSelect: () => onUpdate(update.project_id),
          },
        "separator",
        ...power.entries,
        "separator",
        {
          label: "Remove",
          icon: <Trash2 />,
          shortcut: "delete",
          destructive: true,
          primary: true,
          disabled: locked || remove.isPending,
          // The row's own "Remove?" asks; Return or a click on it confirms.
          onSelect: () => {
            setConfirm(true);
            requestAnimationFrame(() => removeButton.current?.focus());
          },
        },
      ];

  return (
    <ContextMenu
      entries={entries}
      label={item.title}
      render={
        <li
          className={cn(
            "group/item flex items-center gap-3 rounded-lg px-2 py-2.5 transition-[opacity,background-color] duration-200",
            "hover:bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_3%)] data-popup-open:bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_3%)]",
            !item.enabled && "opacity-55",
            remove.isPending && "opacity-30",
          )}
        />
      }
    >
      <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-sunken text-muted-foreground [&_svg]:size-4.5">
        {item.icon_url ? (
          <img src={item.icon_url} alt="" loading="lazy" className="size-full object-cover" />
        ) : item.builtin ? (
          <Logo className="size-6" />
        ) : (
          KIND_ICON[item.kind]
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-bold">{item.title}</span>
          {item.builtin && (
            <span className="chip shrink-0 text-brand">
              <Lock className="mr-1 inline size-3 align-[-1px]" />
              Built in
            </span>
          )}
          {item.dependency && <span className="chip shrink-0 text-muted-foreground">Needed</span>}
          {origin && (
            <span
              className={cn(
                "chip shrink-0",
                origin === "Added by you" ? "text-ok-text" : "text-muted-foreground",
              )}
            >
              {origin}
            </span>
          )}
          {isPinned(inst, item.project_id) && (
            <span className="chip shrink-0 text-brand">
              <Pin className="mr-1 inline size-3 align-[-1px]" />
              Pinned
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {item.author && <span className="font-semibold">by {item.author} · </span>}
          <span className="font-mono">
            {[item.version_number, item.builtin ? "Part of Swoop" : item.file, fileSize(item.size)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
      </div>
      {update && !isPinned(inst, item.project_id) && (
        <button
          type="button"
          disabled={running || updating}
          onClick={() => onUpdate(update.project_id)}
          className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-brand-wash px-2.5 text-xs font-bold text-brand transition-[translate] duration-100 active:translate-y-[2px] disabled:opacity-50"
          title={`Update to ${update.to}`}
        >
          <ArrowUpCircle className="size-3.5" />
          <span className="max-w-28 truncate">{update.to}</span>
        </button>
      )}
      {!item.builtin && (
        <>
          <Switch
            on={item.enabled}
            disabled={locked}
            label={`${item.title} ${item.enabled ? "on" : "off"}`}
            onChange={(on) => toggle.mutate(on)}
          />
          <Tip label="Remove" shortcut={shortcutLabel("delete")}>
            <button
              ref={removeButton}
              type="button"
              disabled={locked || remove.isPending}
              onClick={() => (confirm ? remove.mutate() : setConfirm(true))}
              aria-label={confirm ? `Confirm removing ${item.title}` : `Remove ${item.title}`}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 overflow-hidden rounded-md px-2 text-xs font-bold transition-[background-color,color,width] duration-200 ease-[var(--ease-out)] disabled:opacity-40",
                confirm
                  ? "bg-danger-wash text-danger-text"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Trash2 className="size-3.5" />
              {confirm && "Remove?"}
            </button>
          </Tip>
          <ActionMenu entries={entries} label={`More for ${item.title}`} />
          {power.dialogs}
        </>
      )}
    </ContextMenu>
  );
}

/** The chunky on/off switch: the thumb slides, the track turns swoop. */
function Switch({
  on,
  disabled,
  label,
  onChange,
}: {
  on: boolean;
  disabled?: boolean;
  label: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-sm outline-none transition-colors duration-200 focus-visible:ring-3 focus-visible:ring-ring/45 disabled:opacity-40",
        on ? "bg-primary" : "bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1 left-1 size-4 rounded-[2px] transition-[translate,background-color] duration-200 ease-[var(--ease-out)]",
          on ? "translate-x-5 bg-primary-foreground" : "translate-x-0 bg-foreground",
        )}
      />
    </button>
  );
}
