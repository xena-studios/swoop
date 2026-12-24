import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Copy,
  CopyPlus,
  FolderOpen,
  LayoutList,
  Link2,
  PackageOpen,
  PenLine,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { EditInstanceDialog } from "@/components/instance-advanced";
import { Segmented } from "@/components/segmented";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ActionMenu, ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { components } from "@/lib/components";
import { useLive } from "@/lib/live";
import { trashName } from "@/lib/platform";
import { playFailed, power, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type Instance } from "@/lib/swoop";

type Open = null | "edit" | "duplicate" | "export" | "delete";

export interface InstanceMenu {
  /** The menu, for the right-click menu and the "…" button alike. */
  entries: MenuList;
  /** The dialogs its items open; render them once beside whichever menus use `entries`. */
  dialogs: ReactNode;
}

/** An instance's menu, most used first: Play (or Stop), Open, Open folder; then Edit, copies,
 *  Export, a desktop shortcut; then Delete, to the Trash. The library's cards and rows, the
 *  instance page and its "…" button all use this one list. */
export function useInstanceMenu(
  inst: Instance,
  opts: {
    /** On the instance's own page: no "Open". */
    onPage?: boolean;
    /** Called with the new name after a rename (screens that show one instance follow it). */
    onRenamed?: (name: string) => void;
  } = {},
): InstanceMenu {
  const [open, setOpen] = useState<Open>(null);
  const navigate = useNavigate();
  const live = useLive(inst.name);
  const busy = live.state !== "stopped";
  const play = useMutation({
    mutationFn: () => call("play", { name: inst.name, server: null }),
    onError: (e) => playFailed(e, inst.name),
  });
  const stop = useMutation({
    mutationFn: () => call("stop", { name: inst.name }),
    onError: (e) => toast.error("Couldn't stop the game", e.message),
  });
  const shortcut = useMutation({
    mutationFn: () => power("instance_shortcut", { name: inst.name }),
    onSuccess: (path) => toast.success("Shortcut on your desktop", path),
    onError: (e) => toast.error("Couldn't make a shortcut", e.message),
  });
  const folder = useMutation({
    mutationFn: () => call("open_instance_folder", { name: inst.name }),
    onError: (e) => toast.error("Couldn't open the folder", e.message),
  });

  const entries: MenuList = [
    busy
      ? {
          label: live.state === "installing" ? "Cancel" : "Stop",
          icon: <Square />,
          shortcut: "stop",
          primary: true,
          onSelect: () => stop.mutate(),
        }
      : {
          label: "Play",
          icon: <Play />,
          shortcut: "play",
          primary: true,
          disabled: play.isPending,
          onSelect: () => play.mutate(),
        },
    !opts.onPage && {
      label: "Open",
      icon: <LayoutList />,
      primary: true,
      onSelect: () => void navigate({ to: "/instances/$name", params: { name: inst.name } }),
    },
    { label: "Open folder", icon: <FolderOpen />, onSelect: () => folder.mutate() },
    "separator",
    { label: "Edit…", icon: <PenLine />, onSelect: () => setOpen("edit") },
    {
      label: "Make a copy",
      icon: <Copy />,
      submenu: [
        { label: "Same version…", icon: <Copy />, onSelect: () => setOpen("duplicate") },
        {
          label: "Another version…",
          icon: <CopyPlus />,
          onSelect: () => void navigate({ to: "/instances/copy", search: { from: inst.name } }),
        },
      ],
    },
    { label: "Export…", icon: <PackageOpen />, onSelect: () => setOpen("export") },
    { label: "Desktop shortcut", icon: <Link2 />, onSelect: () => shortcut.mutate() },
    "separator",
    {
      label: "Delete…",
      icon: <Trash2 />,
      shortcut: "delete",
      destructive: true,
      disabled: busy,
      onSelect: () => setOpen("delete"),
    },
  ];

  const close = () => setOpen(null);
  const dialogs = (
    <>
      <EditInstanceDialog
        open={open === "edit"}
        inst={inst}
        onClose={close}
        onRenamed={opts.onRenamed}
      />
      <CopyDialog open={open === "duplicate"} inst={inst} onClose={close} />
      <ExportDialog open={open === "export"} inst={inst} onClose={close} />
      <DeleteDialog open={open === "delete"} inst={inst} onClose={close} />
    </>
  );
  return { entries, dialogs };
}

/** The "…" button for an instance's menu. */
export function InstanceMoreButton({
  inst,
  entries,
  className,
}: {
  inst: Instance;
  entries: MenuList;
  className?: string;
}) {
  return (
    <ActionMenu
      entries={entries}
      label={`More for ${inst.name}`}
      render={
        <button
          type="button"
          className={cn(
            buttonVariants({ variant: "secondary", size: "icon", className: "size-12" }),
            "data-popup-open:translate-y-[4px] data-popup-open:shadow-none",
            className,
          )}
        />
      }
    />
  );
}

/** The "…" button with its own copy of the menu and dialogs. */
export function InstanceActions({
  inst,
  className,
  onRenamed,
}: {
  inst: Instance;
  className?: string;
  onRenamed?: (name: string) => void;
}) {
  const menu = useInstanceMenu(inst, { onRenamed });
  return (
    <>
      <InstanceMoreButton inst={inst} entries={menu.entries} className={className} />
      {menu.dialogs}
    </>
  );
}

/** Right-click on `children` for the instance's menu. */
export function InstanceContextMenu({
  inst,
  children,
  render,
  onOpen,
}: {
  inst: Instance;
  children?: ReactNode;
  render?: ReactElement;
  onOpen?: () => void;
}) {
  const menu = useInstanceMenu(inst);
  return (
    <>
      <ContextMenu entries={menu.entries} render={render} onOpen={onOpen} label={inst.name}>
        {children}
      </ContextMenu>
      {menu.dialogs}
    </>
  );
}

function CopyDialog({
  open,
  inst,
  onClose,
}: {
  open: boolean;
  inst: Instance;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [value, setValue] = useState("");
  useEffect(() => {
    if (open) setValue(`${inst.name} copy`);
  }, [open, inst.name]);
  const run = useMutation({
    mutationFn: () => power("instance_duplicate", { name: inst.name, newName: value.trim() }),
    onSuccess: (next) => {
      void qc.invalidateQueries({ queryKey: queries.instances().queryKey });
      toast.success(`Made ${next.name}`);
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            run.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Make a copy</DialogTitle>
            <DialogDescription>
              Copies its worlds, mods and settings. Play time starts at zero.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Name"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={64}
            autoFocus
          />
          {run.error && <p className="text-sm text-danger-text">{run.error.message}</p>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!value.trim() || run.isPending}>
              Make copy
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExportDialog({
  open,
  inst,
  onClose,
}: {
  open: boolean;
  inst: Instance;
  onClose: () => void;
}) {
  const items = useQuery({ ...powerQueries.exportItems(inst.name), enabled: open });
  const [format, setFormat] = useState<"mrpack" | "curseforge" | "prism">("mrpack");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [version, setVersion] = useState("1.0.0");
  const chosen = picked ?? new Set((items.data ?? []).filter((i) => i.default).map((i) => i.path));
  useEffect(() => {
    if (open) setPicked(null);
  }, [open]);
  const run = useMutation({
    mutationFn: () =>
      format === "curseforge"
        ? components("export_curseforge", { name: inst.name, include: [...chosen], version })
        : power("export_instance", {
            name: inst.name,
            format,
            include: [...chosen],
            version: format === "mrpack" ? version : null,
          }),
    onSuccess: (r) => {
      toast.success("Exported", r.notes[0] ?? r.path);
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export {inst.name}</DialogTitle>
          <DialogDescription>
            {format === "mrpack"
              ? "A Modrinth pack: mods from Modrinth are linked, the rest goes inside. Opens in Swoop, Prism and the Modrinth app."
              : format === "curseforge"
                ? "A CurseForge modpack zip: mods CurseForge has are linked by their project, the rest goes inside. Opens in the CurseForge app, Prism and Swoop."
                : "A Prism Launcher or MultiMC instance, with everything you pick inside."}
          </DialogDescription>
        </DialogHeader>
        <Segmented
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "mrpack", label: "Modrinth pack" },
            { value: "curseforge", label: "CurseForge" },
            { value: "prism", label: "Prism / MultiMC" },
          ]}
        />
        <fieldset className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md bg-sunken p-2">
          <legend className="sr-only">What to include</legend>
          {items.isPending && <p className="p-2 text-muted-foreground">Looking at its files…</p>}
          {items.data?.map((i) => (
            <label
              key={i.path}
              className="flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 font-mono text-xs hover:bg-muted"
            >
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-brand)]"
                checked={chosen.has(i.path)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(i.path);
                  else next.delete(i.path);
                  setPicked(next);
                }}
              />
              {i.path}
            </label>
          ))}
        </fieldset>
        {format !== "prism" && (
          <div className="flex items-center gap-3 text-sm">
            <label htmlFor="export-version" className="pixel-label shrink-0">
              Version
            </label>
            <Input
              id="export-version"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="h-9"
            />
          </div>
        )}
        {run.error && <p className="text-sm text-danger-text">{run.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => run.mutate()} disabled={run.isPending || chosen.size === 0}>
            {run.isPending ? "Exporting…" : "Export to Downloads"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteDialog({
  open,
  inst,
  onClose,
}: {
  open: boolean;
  inst: Instance;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const run = useMutation({
    mutationFn: () => call("delete_instance", { name: inst.name }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queries.instances().queryKey });
      toast.success(`Moved ${inst.name} to the ${trashName}`);
      onClose();
      void navigate({ to: "/instances" });
    },
    onError: (e) => toast.error("Couldn't delete it", e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {inst.name}?</DialogTitle>
          <DialogDescription>
            Its folder goes to the {trashName}: worlds, mods, screenshots and settings. You can put
            it back from there until the {trashName} is emptied.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={() => run.mutate()} disabled={run.isPending}>
            Move to {trashName}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
