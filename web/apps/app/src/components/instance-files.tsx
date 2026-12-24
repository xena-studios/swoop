import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyCheck,
  ExternalLink,
  FileDown,
  FileUp,
  FolderOpen,
  Globe,
  Maximize2,
  Pencil,
  Puzzle,
  ScrollText,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  type CSSProperties,
  type DragEvent,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Card } from "@/components/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LogLines } from "@/components/console";
import { CrashReportView, ShareLogDialog } from "@/components/crash-report";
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
import { cn } from "@/lib/cn";
import { claimDrops } from "@/lib/drop-target";
import { copyText } from "@/lib/help";
import { trashName } from "@/lib/platform";
import {
  ago,
  bytes,
  importWorldFile,
  type LogFile,
  openGameFolder,
  power,
  powerQueries,
  type World,
} from "@/lib/power";
import { queries } from "@/lib/queries";
import { type Instance, inDesktop } from "@/lib/swoop";

// ---------- worlds ----------

const MODE_LABEL: Record<NonNullable<World["game_mode"]>, string> = {
  survival: "Survival",
  creative: "Creative",
  adventure: "Adventure",
  spectator: "Spectator",
  hardcore: "Hardcore",
};

export function WorldsTab({ inst, running }: { inst: Instance; running: boolean }) {
  const qc = useQueryClient();
  const worlds = useQuery(powerQueries.worlds(inst.name));
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<World | null>(null);
  const [copying, setCopying] = useState<World | null>(null);
  const [renaming, setRenaming] = useState<World | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: powerQueries.worlds(inst.name).queryKey });
  const backup = useMutation({
    mutationFn: (w: World) => power("world_backup", { name: inst.name, world: w.folder }),
    onSuccess: (path) => toast.success("Backed up", path),
    onError: (e) => toast.error("Couldn't back it up", e.message),
  });
  const del = useMutation({
    mutationFn: (w: World) => power("world_delete", { name: inst.name, world: w.folder }),
    onSuccess: (_, w) => {
      setConfirm(null);
      toast.success(`Moved ${w.name} to the ${trashName}`);
      void refresh();
    },
    onError: (e) => toast.error("Couldn't delete it", e.message),
  });
  const exportZip = useMutation({
    mutationFn: (w: World) => power("world_export", { name: inst.name, world: w.folder }),
    onSuccess: (path) => toast.success("Exported", path),
    onError: (e) => toast.error("Couldn't export it", e.message),
  });
  const savesFolder = () =>
    void power("open_game_subfolder", { name: inst.name, folder: "saves" }).catch((e: Error) =>
      toast.error("Couldn't open the folder", e.message),
    );
  /** A world's right-click menu: the row's buttons, plus export and its folder. */
  const worldMenu = (w: World): MenuList => [
    {
      label: "Back up",
      icon: <Archive />,
      disabled: backup.isPending,
      onSelect: () => backup.mutate(w),
    },
    { label: "Rename…", icon: <Pencil />, disabled: running, onSelect: () => setRenaming(w) },
    { label: "Copy to another instance…", icon: <Copy />, onSelect: () => setCopying(w) },
    {
      label: "Export as .zip",
      icon: <FileDown />,
      disabled: exportZip.isPending,
      onSelect: () => exportZip.mutate(w),
    },
    { label: "Open saves folder", icon: <FolderOpen />, onSelect: savesFolder },
    "separator",
    {
      label: "Delete…",
      icon: <Trash2 />,
      shortcut: "delete",
      destructive: true,
      disabled: running,
      onSelect: () => setConfirm(w),
    },
  ];
  const imported = (folder: string) => {
    toast.success("World added", `As ${folder}`);
    setOpen(folder);
    void refresh();
  };
  const importPath = useMutation({
    mutationFn: (path: string) => power("world_import", { name: inst.name, path }),
    onSuccess: imported,
    onError: (e) => toast.error("Couldn't add that world", e.message),
  });
  const importFile = useMutation({
    mutationFn: (file: File) => importWorldFile(inst.name, file),
    onSuccess: imported,
    onError: (e) => toast.error("Couldn't add that world", e.message),
  });
  const importing = importPath.isPending || importFile.isPending;

  // In the desktop app the OS hands dropped files to the window: take .zip files here.
  useEffect(() => {
    if (!inDesktop) return;
    return claimDrops({
      label: `Drop a world .zip to add it to ${inst.name}`,
      accepts: (paths) => paths.some((p) => /\.zip$/i.test(p)),
      drop: (paths) => {
        for (const p of paths.filter((p) => /\.zip$/i.test(p))) importPath.mutate(p);
      },
    });
  }, [inst.name, importPath.mutate]);
  // In a plain browser, drops arrive as HTML drag events instead.
  const browserDrop = inDesktop
    ? {}
    : {
        onDragOver: (e: DragEvent) => e.preventDefault(),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          for (const f of e.dataTransfer.files) if (/\.zip$/i.test(f.name)) importFile.mutate(f);
        },
      };

  const list = worlds.data ?? [];
  return (
    <div {...browserDrop}>
      <Card
        title="Worlds"
        subtitle="Your singleplayer worlds. Back one up before trying something risky."
        actions={
          <>
            <input
              ref={picker}
              type="file"
              accept=".zip,application/zip"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importFile.mutate(f);
                e.target.value = "";
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={importing}
              onClick={() => picker.current?.click()}
            >
              <FileUp /> {importing ? "Adding…" : "Add from .zip"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openGameFolder(inst.name, "saves")}
            >
              <FolderOpen /> Folder
            </Button>
          </>
        }
        bodyClassName="p-3"
      >
        {worlds.isPending && <Rows />}
        {!worlds.isPending && list.length === 0 && (
          <Empty
            icon={<Globe />}
            text="No worlds yet. Make one in game, or add one from a .zip, and it shows up here."
          />
        )}
        <ul className="flex flex-col gap-1">
          {list.map((w, i) => (
            <ContextMenu
              key={w.folder}
              entries={worldMenu(w)}
              label={w.name}
              render={
                <li style={{ "--i": i } as CSSProperties} className="group/world rounded-lg" />
              }
            >
              <div className="flex items-center gap-3 rounded-lg px-2.5 py-2 group-data-popup-open/world:bg-muted/60 hover:bg-muted/60">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-sunken">
                  {w.icon ? (
                    <img src={w.icon} alt="" className="size-full [image-rendering:pixelated]" />
                  ) : (
                    <Globe className="size-5 text-muted-foreground" />
                  )}
                </span>
                <button
                  type="button"
                  className="min-w-0 flex-1 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
                  aria-expanded={open === w.folder}
                  onClick={() => setOpen(open === w.folder ? null : w.folder)}
                >
                  <span className="block truncate font-bold">{w.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {w.last_played ? ago(Math.floor(w.last_played / 1000)) : "Never played"}
                    {w.game_mode ? ` · ${MODE_LABEL[w.game_mode]}` : ""}
                    {w.version ? ` · ${w.version}` : ""} · {bytes(w.size_bytes)}
                    {w.datapacks ? ` · ${w.datapacks} datapack${w.datapacks === 1 ? "" : "s"}` : ""}
                  </span>
                </button>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={backup.isPending}
                    onClick={() => backup.mutate(w)}
                  >
                    <Archive /> Back up
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Rename ${w.name}`}
                    disabled={running}
                    onClick={() => setRenaming(w)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Copy ${w.name} to another instance`}
                    onClick={() => setCopying(w)}
                  >
                    <Copy />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${w.name}`}
                    disabled={running}
                    onClick={() => setConfirm(w)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              {open === w.folder && <WorldDetails inst={inst} world={w} />}
            </ContextMenu>
          ))}
        </ul>
        <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete {confirm?.name}?</DialogTitle>
              <DialogDescription>
                The world's folder goes to the {trashName}, with everything built in it. You can put
                it back from there until the {trashName} is emptied.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                onClick={() => confirm && del.mutate(confirm)}
                disabled={del.isPending}
              >
                Move to {trashName}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <CopyWorldDialog inst={inst} world={copying} onClose={() => setCopying(null)} />
        <RenameWorldDialog
          inst={inst}
          world={renaming}
          onClose={() => setRenaming(null)}
          onDone={() => void refresh()}
        />
      </Card>
    </div>
  );
}

function RenameWorldDialog({
  inst,
  world,
  onClose,
  onDone,
}: {
  inst: Instance;
  world: World | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  useEffect(() => setName(world?.name ?? ""), [world]);
  const run = useMutation({
    mutationFn: () =>
      power("world_rename", { name: inst.name, world: world?.folder ?? "", newName: name }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  const valid = name.trim().length > 0 && name.trim() !== world?.name;
  return (
    <Dialog open={world !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename {world?.name}</DialogTitle>
          <DialogDescription>
            The name the game shows in its world list. The folder (
            <span className="font-mono">{world?.folder}</span>) and everything in the world stay as
            they are.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) run.mutate();
          }}
          className="flex flex-col gap-3"
        >
          <Input
            aria-label="World name"
            value={name}
            maxLength={128}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
          {run.error && (
            <p role="alert" className="text-sm text-danger-text">
              {run.error.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || run.isPending}>
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CopyWorldDialog({
  inst,
  world,
  onClose,
}: {
  inst: Instance;
  world: World | null;
  onClose: () => void;
}) {
  const instances = useQuery(queries.instances());
  const others = (instances.data ?? []).filter((i) => i.name !== inst.name);
  const [to, setTo] = useState("");
  const run = useMutation({
    mutationFn: () => power("world_copy", { name: inst.name, world: world?.folder ?? "", to }),
    onSuccess: (folder) => {
      toast.success(`Copied to ${to}`, `As ${folder}`);
      onClose();
    },
  });
  return (
    <Dialog open={world !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Copy {world?.name}</DialogTitle>
          <DialogDescription>
            To another instance. It gets its own copy; this one isn't changed. Opening a world in a
            much newer version upgrades it there.
          </DialogDescription>
        </DialogHeader>
        <select
          aria-label="Copy to"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="h-10 rounded-md bg-sunken px-3 text-sm font-semibold outline-none"
        >
          <option value="">Choose an instance</option>
          {others.map((i) => (
            <option key={i.name} value={i.name}>
              {i.name} ({i.game_version})
            </option>
          ))}
        </select>
        {run.error && <p className="text-sm text-danger-text">{run.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => run.mutate()} disabled={!to || run.isPending}>
            Copy world
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The world opened up: its facts (seed to copy), export, then its datapacks. */
function WorldDetails({ inst, world }: { inst: Instance; world: World }) {
  const [copied, setCopied] = useState(false);
  const exportZip = useMutation({
    mutationFn: () => power("world_export", { name: inst.name, world: world.folder }),
    onSuccess: (path) => toast.success("Exported", path),
    onError: (e) => toast.error("Couldn't export it", e.message),
  });
  const copySeed = async () => {
    if (!world.seed) return;
    try {
      await navigator.clipboard.writeText(world.seed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy the seed");
    }
  };
  const facts: [string, React.ReactNode][] = [
    ["Game mode", world.game_mode ? MODE_LABEL[world.game_mode] : "Unknown"],
    ["Last played in", world.version ?? "An older version (before 1.9)"],
    ["Size", bytes(world.size_bytes)],
    [
      "Folder",
      <span key="folder" className="font-mono">
        {world.folder}
      </span>,
    ],
  ];
  return (
    <div className="mx-2.5 mb-2 ml-16 flex animate-[popover-in_160ms_var(--ease-out)_both] flex-col gap-2 rounded-md bg-sunken p-3 motion-reduce:animate-none">
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-xs">
        <dt className="text-muted-foreground">Seed</dt>
        <dd className="flex min-w-0 items-center gap-1.5">
          <span className="selectable truncate font-mono">{world.seed ?? "Not recorded"}</span>
          {world.seed && (
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6"
              aria-label={copied ? "Seed copied" : "Copy seed"}
              onClick={copySeed}
            >
              {copied ? <CopyCheck /> : <Copy />}
            </Button>
          )}
        </dd>
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 truncate">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={exportZip.isPending}
          onClick={() => exportZip.mutate()}
        >
          <FileDown /> {exportZip.isPending ? "Exporting…" : "Export as .zip"}
        </Button>
      </div>
      <Datapacks inst={inst} world={world} />
    </div>
  );
}

const zips = (paths: string[]) => paths.filter((p) => /\.zip$/i.test(p));

function Datapacks({ inst, world }: { inst: Instance; world: World }) {
  const qc = useQueryClient();
  const packs = useQuery(powerQueries.datapacks(inst.name, world.folder));
  const refresh = () => {
    void qc.invalidateQueries({
      queryKey: powerQueries.datapacks(inst.name, world.folder).queryKey,
    });
    void qc.invalidateQueries({ queryKey: powerQueries.worlds(inst.name).queryKey });
  };
  const [removing, setRemoving] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (file: string) =>
      power("datapack_remove", { name: inst.name, world: world.folder, file }),
    onSuccess: () => {
      setRemoving(null);
      refresh();
    },
    onError: (e) => toast.error("Couldn't remove it", e.message),
  });
  // Dropped .zip files go into this world's datapacks folder (over the Worlds tab's own
  // drop, which adds worlds, while this world is open).
  const add = useMutation({
    mutationFn: async (paths: string[]) => {
      for (const path of paths)
        await power("datapack_add", { name: inst.name, world: world.folder, path });
      return paths.length;
    },
    onSuccess: (n) => {
      toast.success(
        n === 1 ? "Data pack added" : `${n} data packs added`,
        "From the world's next load.",
      );
      refresh();
    },
    onError: (e) => {
      toast.error("Couldn't add that data pack", e.message);
      refresh();
    },
  });
  useEffect(() => {
    if (!inDesktop) return;
    return claimDrops({
      label: `Drop a data pack .zip to add it to ${world.name}`,
      accepts: (paths) => zips(paths).length > 0,
      drop: (paths) => add.mutate(zips(paths)),
    });
  }, [world.name, add.mutate]);
  // In a plain browser (the fake backend), drops are HTML drag events; the name stands in
  // for the path.
  const browserDrop = inDesktop
    ? {}
    : {
        onDragOver: (e: DragEvent) => e.preventDefault(),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          const names = zips([...e.dataTransfer.files].map((f) => f.name));
          if (names.length) add.mutate(names);
        },
      };
  return (
    <div {...browserDrop}>
      <p className="pixel-label mb-1 px-1">Datapacks</p>
      {packs.data?.length === 0 && (
        <p className="px-1 py-1 text-xs text-muted-foreground">
          None yet. Drop a data pack .zip on this window to add it.
        </p>
      )}
      {(packs.data?.length ?? 0) > 0 && (
        <p className="px-1 pb-1 text-xs text-muted-foreground">
          {add.isPending ? "Adding…" : "Drop a data pack .zip on this window to add it."}
        </p>
      )}
      <ul>
        {packs.data?.map((p) => (
          <li
            key={p.file}
            className="flex items-center gap-2 rounded-sm px-1 py-1 text-xs hover:bg-muted"
          >
            <Puzzle className="size-3.5 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate font-mono">{p.file}</span>
            <span className="text-muted-foreground">{bytes(p.size_bytes)}</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${p.file}`}
              onClick={() => setRemoving(p.file)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant="ghost"
        className="mt-1"
        onClick={() => openGameFolder(inst.name, "saves")}
      >
        <FolderOpen /> Open saves folder
      </Button>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing ?? "this data pack"}?`}
        body={`It's deleted from ${world.name}. Anything it added to the world may stop working.`}
        action="Remove data pack"
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

// ---------- screenshots ----------

export function ScreenshotsTab({ inst }: { inst: Instance }) {
  const qc = useQueryClient();
  const shots = useQuery(powerQueries.screenshots(inst.name));
  const [viewing, setViewing] = useState<string | null>(null);
  const list = shots.data ?? [];
  const at = viewing ? list.findIndex((s) => s.file === viewing) : -1;
  const del = useMutation({
    mutationFn: (file: string) => power("screenshot_delete", { name: inst.name, file }),
    onSuccess: (_, file) => {
      setConfirm(null);
      toast.success(`Moved to the ${trashName}`);
      // In the viewer, show the next one (or the one before, at the end), as a photo viewer
      // does.
      if (viewing === file) {
        const next = list[at + 1] ?? list[at - 1];
        setViewing(next && next.file !== viewing ? next.file : null);
      }
      void qc.invalidateQueries({ queryKey: powerQueries.screenshots(inst.name).queryKey });
    },
    onError: (e) => toast.error("Couldn't delete it", e.message),
  });
  const go = (by: number) => {
    if (at < 0 || !list.length) return;
    const next = list[(at + by + list.length) % list.length];
    if (next) setViewing(next.file);
  };
  const [confirm, setConfirm] = useState<string | null>(null);
  const reveal = (file: string) =>
    void power("screenshot_reveal", { name: inst.name, file }).catch((e: Error) =>
      toast.error("Couldn't show it", e.message),
    );
  const shotMenu = (file: string): MenuList => [
    { label: "Open", icon: <Maximize2 />, shortcut: "open", onSelect: () => setViewing(file) },
    {
      label: "Copy image",
      icon: <Copy />,
      onSelect: () =>
        void copyScreenshot(qc, inst.name, file)
          .then(() => toast.success("Image copied"))
          .catch(() => toast.error("Couldn't copy the picture")),
    },
    { label: "Show in folder", icon: <FolderOpen />, onSelect: () => reveal(file) },
    "separator",
    {
      label: "Delete…",
      icon: <Trash2 />,
      shortcut: "delete",
      destructive: true,
      onSelect: () => setConfirm(file),
    },
  ];
  return (
    <Card
      title="Screenshots"
      subtitle="Press F2 in game to take one."
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => openGameFolder(inst.name, "screenshots")}
        >
          <FolderOpen /> Folder
        </Button>
      }
      bodyClassName="p-4"
    >
      {!shots.isPending && list.length === 0 && (
        <Empty icon={<FolderOpen />} text="No screenshots yet." />
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
        {list.map((s, i) => (
          <ContextMenu key={s.file} entries={shotMenu(s.file)} label={taken(s.taken)}>
            <button
              type="button"
              style={{ "--i": i } as CSSProperties}
              onClick={() => setViewing(s.file)}
              aria-label={`Screenshot from ${taken(s.taken)}`}
              className="group/shot overflow-hidden rounded-lg bg-sunken text-left outline-none ring-brand transition-[transform,box-shadow] duration-150 ease-[var(--ease-out)] hover:-translate-y-0.5 focus-visible:ring-3 active:translate-y-0"
            >
              <Thumb inst={inst} file={s.file} className="aspect-video w-full" />
              <span className="block truncate px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
                {taken(s.taken)}
              </span>
            </button>
          </ContextMenu>
        ))}
      </div>
      <Dialog open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent
          className="sm:max-w-4xl"
          onKeyDown={(e) => {
            if (e.target instanceof HTMLInputElement) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              go(1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              go(-1);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="truncate pr-8 font-mono text-sm">{viewing}</DialogTitle>
            <DialogDescription>
              {at >= 0 ? `${at + 1} of ${list.length}` : ""}
              {list[at] ? ` · ${taken(list[at].taken)} · ${bytes(list[at].size_bytes)}` : ""}
              <span className="sr-only">. Left and right arrow keys move between screenshots.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            {viewing && (
              <Thumb
                inst={inst}
                file={viewing}
                className="max-h-[65vh] w-full rounded-md object-contain"
              />
            )}
            {list.length > 1 && (
              <>
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label="Previous screenshot"
                  className="absolute top-1/2 left-2 -translate-y-1/2 opacity-90"
                  onClick={() => go(-1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label="Next screenshot"
                  className="absolute top-1/2 right-2 -translate-y-1/2 opacity-90"
                  onClick={() => go(1)}
                >
                  <ChevronRight />
                </Button>
              </>
            )}
          </div>
          <DialogFooter>
            {viewing && <CopyImage inst={inst} file={viewing} />}
            <Button variant="secondary" onClick={() => viewing && reveal(viewing)}>
              <ExternalLink /> Show in folder
            </Button>
            <Button
              variant="destructive"
              onClick={() => viewing && del.mutate(viewing)}
              disabled={del.isPending}
            >
              <Trash2 /> Move to {trashName}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this screenshot?</DialogTitle>
            <DialogDescription>
              It goes to the {trashName}. You can put it back from there until the {trashName} is
              emptied.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={del.isPending}
              onClick={() => confirm && del.mutate(confirm)}
            >
              Move to {trashName}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** A screenshot on the clipboard, as PNG. */
async function copyScreenshot(qc: QueryClient, name: string, file: string) {
  const url = await qc.fetchQuery(powerQueries.screenshot(name, file));
  const blob = await asPng(await (await fetch(url)).blob());
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

function taken(secs: number): string {
  return new Date(secs * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function Thumb({ inst, file, className }: { inst: Instance; file: string; className?: string }) {
  const img = useQuery(powerQueries.screenshot(inst.name, file));
  return img.data ? (
    <img src={img.data} alt="" className={cn("object-cover", className)} />
  ) : (
    <div className={cn("skeleton", className)} />
  );
}

/** The clipboard takes PNG everywhere; other images are redrawn as PNG first. */
async function asPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"),
  );
}

function CopyImage({ inst, file }: { inst: Instance; file: string }) {
  const img = useQuery(powerQueries.screenshot(inst.name, file));
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      const blob = await asPng(await (await fetch(img.data ?? "")).blob());
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      toast.error("Couldn't copy the picture");
    }
  };
  return (
    <Button variant="secondary" onClick={copy} disabled={!img.data}>
      {done ? <CopyCheck /> : <Copy />} {done ? "Copied" : "Copy image"}
    </Button>
  );
}

// ---------- logs ----------

type Level = "all" | "warn" | "error";

export function LogsTab({ inst }: { inst: Instance }) {
  const logs = useQuery(powerQueries.logs(inst.name));
  const [file, setFile] = useState<string | null>(null);
  const current = file ?? logs.data?.[0]?.file ?? null;
  const isCrash = logs.data?.find((l) => l.file === current)?.crash ?? false;
  const text = useQuery({
    ...powerQueries.log(inst.name, current ?? ""),
    enabled: Boolean(current) && !isCrash,
  });
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<Level>("all");
  const [uploading, setUploading] = useState(false);
  const copyLines = () => copyText(lines.join("\n"), "Log");
  const revealLog = () =>
    current &&
    void power("log_reveal", { name: inst.name, file: current }).catch((e: Error) =>
      toast.error("Couldn't show it", e.message),
    );
  /** Right-click on the log (away from selected text, which gets Copy). A crash report has its
   *  own Copy, so it gets Share and its folder. */
  const logMenu: MenuList = [
    !isCrash && { label: "Copy log", icon: <Copy />, onSelect: copyLines },
    { label: "Share…", icon: <Upload />, onSelect: () => setUploading(true) },
    { label: "Show in folder", icon: <FolderOpen />, onSelect: revealLog },
  ];
  // Split once per file; filter on the deferred search, so typing stays quick on a big log.
  const all = useMemo(() => (text.data ?? "").split("\n"), [text.data]);
  const q = useDeferredValue(query.trim().toLowerCase());
  const stale = q !== query.trim().toLowerCase();
  const lines = useMemo(
    () =>
      all.filter((l) => {
        if (level === "error" && !/ERROR|FATAL|Exception|\tat /.test(l)) return false;
        if (level === "warn" && !/WARN|ERROR|FATAL|Exception|\tat /.test(l)) return false;
        return !q || l.toLowerCase().includes(q);
      }),
    [all, q, level],
  );
  return (
    <Card
      title="Logs"
      subtitle="What the game wrote, and any crash reports."
      bodyClassName="flex flex-col gap-3 p-4"
    >
      {!logs.isPending && (logs.data?.length ?? 0) === 0 && (
        <Empty icon={<ScrollText />} text="No logs yet. They appear after the game runs." />
      )}
      {(logs.data?.length ?? 0) > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Log file"
              value={current ?? ""}
              onChange={(e) => setFile(e.target.value)}
              className="h-9 min-w-0 max-w-72 rounded-md bg-sunken px-2.5 font-mono text-xs outline-none"
            >
              {logs.data?.map((l: LogFile) => (
                <option key={l.file} value={l.file}>
                  {l.crash ? "Crash · " : ""}
                  {l.file.split("/").pop()} ({bytes(l.size_bytes)})
                </option>
              ))}
            </select>
            {!isCrash && (
              <>
                <div className="relative min-w-40 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search the log"
                    placeholder="Search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-9 pl-9"
                  />
                </div>
                <div
                  role="radiogroup"
                  aria-label="Show"
                  className="flex gap-1 rounded-md bg-sunken p-1"
                >
                  {(["all", "warn", "error"] as const).map((l) => (
                    // biome-ignore lint/a11y/useSemanticElements: compact level filter
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={level === l}
                      onClick={() => setLevel(l)}
                      className={cn(
                        "rounded-sm px-2.5 py-1 text-xs font-bold transition-colors",
                        level === l
                          ? "bg-brand text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {l === "all" ? "All" : l === "warn" ? "Warnings" : "Errors"}
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="secondary" onClick={copyLines}>
                  <Copy /> Copy
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setUploading(true)}
                  disabled={!current}
                >
                  <Upload /> Share
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Show in folder"
                  disabled={!current}
                  onClick={revealLog}
                >
                  <FolderOpen />
                </Button>
              </>
            )}
          </div>
          {isCrash && current ? (
            <ContextMenu entries={logMenu} label={current}>
              <CrashReportView
                key={current}
                instance={inst.name}
                file={current}
                className="h-[32rem]"
              />
            </ContextMenu>
          ) : (
            <ContextMenu
              entries={logMenu}
              label={current ?? "Log"}
              render={<div className={cn("rounded-lg", stale && "opacity-70")} />}
            >
              <LogLines
                key={current ?? ""}
                label={current ? `Log: ${current}` : "Log"}
                lines={lines}
                empty={text.isPending ? "Loading…" : "Nothing matches."}
              />
            </ContextMenu>
          )}
        </>
      )}
      {current && (
        <ShareLogDialog
          open={uploading}
          onOpenChange={setUploading}
          instance={inst.name}
          file={current}
        />
      )}
    </Card>
  );
}

export function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground [&_svg]:size-8">
      {icon}
      <p className="max-w-xs text-sm">{text}</p>
    </div>
  );
}

export function Rows() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 p-1">
      {[0, 1, 2].map((n) => (
        <div key={n} className="flex items-center gap-3">
          <div className="skeleton size-11 rounded-md" />
          <div className="flex-1">
            <div className="skeleton h-4 w-1/3 rounded-sm" />
            <div className="skeleton mt-1.5 h-3 w-1/2 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}
