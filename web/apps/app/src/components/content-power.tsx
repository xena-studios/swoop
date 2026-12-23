import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, FolderOpen, History, Pin, PinOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { content, contentQueries, type Item, pageLabel } from "@/lib/content";
import { queries } from "@/lib/queries";
import { call, type Instance } from "@/lib/swoop";

/** Pinned content is left alone by "Update all". */
export function isPinned(inst: Instance, projectId: string | null): boolean {
  return Boolean(projectId && inst.pinned?.includes(projectId));
}

/** The middle of a content row's menu: its page on Modrinth or CurseForge, its file, and
 *  for Modrinth content, pin it or install a specific version. The row adds its switch,
 *  update and remove around these (content-tab.tsx). */
export function useContentRowMenu({
  inst,
  item,
  running,
  refresh,
}: {
  inst: Instance;
  item: Item;
  running: boolean;
  refresh: () => Promise<unknown>;
}): { entries: MenuList; dialogs: ReactNode } {
  const qc = useQueryClient();
  const [versions, setVersions] = useState(false);
  const pinned = isPinned(inst, item.project_id);
  const pin = useMutation({
    mutationFn: () => {
      const id = item.project_id as string;
      const list = inst.pinned ?? [];
      return call("update_instance", {
        instance: { ...inst, pinned: pinned ? list.filter((p) => p !== id) : [...list, id] },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queries.instances().queryKey }),
    onError: (e) => toast.error("Couldn't change that", e.message),
  });
  if (item.builtin) return { entries: [], dialogs: null };
  const page = pageLabel(item);
  const url = item.page_url;
  const entries: MenuList = [
    page &&
      url && {
        label: page,
        icon: <ExternalLink />,
        onSelect: () =>
          void call("open_url", { url }).catch((e: Error) =>
            toast.error("Couldn't open that page", e.message),
          ),
      },
    {
      label: "Show in folder",
      icon: <FolderOpen />,
      onSelect: () =>
        void content("content_reveal", {
          instance: inst.name,
          kind: item.kind,
          file: item.file,
        }).catch((e: Error) => toast.error("Couldn't show the file", e.message)),
    },
    url && {
      label: "Copy link",
      icon: <Copy />,
      onSelect: () =>
        void navigator.clipboard
          .writeText(url)
          .then(() => toast.success("Link copied"))
          .catch(() => toast.error("Couldn't copy the link")),
    },
    item.project_id && "separator",
    item.project_id && {
      label: pinned ? "Unpin" : "Pin this version",
      icon: pinned ? <PinOff /> : <Pin />,
      onSelect: () => pin.mutate(),
    },
    item.project_id && {
      label: "Choose a version…",
      icon: <History />,
      disabled: running,
      onSelect: () => setVersions(true),
    },
  ];
  const dialogs = (
    <VersionDialog
      open={versions}
      onClose={() => setVersions(false)}
      inst={inst}
      item={item}
      refresh={refresh}
    />
  );
  return { entries, dialogs };
}

function VersionDialog({
  open,
  onClose,
  inst,
  item,
  refresh,
}: {
  open: boolean;
  onClose: () => void;
  inst: Instance;
  item: Item;
  refresh: () => Promise<unknown>;
}) {
  const versions = useQuery({ ...contentQueries.versions(item.project_id ?? ""), enabled: open });
  const [all, setAll] = useState(false);
  const loader = inst.loader === "legacy-fabric" ? "legacy-fabric" : inst.loader;
  const fits = (v: { game_versions: string[]; loaders: string[] }) =>
    v.game_versions.includes(inst.game_version) &&
    (item.kind !== "mod" ||
      v.loaders.includes(loader) ||
      (loader === "quilt" && v.loaders.includes("fabric")));
  const list = (versions.data ?? []).filter((v) => all || fits(v));
  const install = useMutation({
    mutationFn: (version: string) =>
      content("content_install", {
        instance: inst.name,
        project: item.project_id as string,
        version,
      }),
    onSuccess: () => {
      void refresh();
      toast.success(`${item.title} changed`);
      onClose();
    },
    onError: (e) => toast.error("Couldn't install that version", e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item.title}: versions</DialogTitle>
          <DialogDescription>
            Pick the one to use. Pin it afterwards so "Update all" leaves it alone.
          </DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-[var(--color-brand)]"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />
          Show versions for other Minecraft versions and loaders
        </label>
        <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {versions.isPending && <li className="p-2 text-muted-foreground">Loading…</li>}
          {!versions.isPending && list.length === 0 && (
            <li className="p-2 text-muted-foreground">No versions for {inst.game_version} here.</li>
          )}
          {list.map((v) => {
            const current = v.version_number === item.version_number;
            return (
              <li key={v.id} className="flex items-center gap-3 rounded-md bg-sunken px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{v.version_number}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {new Date(v.date_published).toLocaleDateString(undefined, {
                      dateStyle: "medium",
                    })}{" "}
                    · {v.game_versions.slice(-3).join(", ")} · {v.loaders.join(", ")}
                  </p>
                </div>
                {v.version_type !== "release" && (
                  <span
                    className={cn(
                      "chip shrink-0",
                      v.version_type === "alpha" ? "text-danger-text" : "text-warn-text",
                    )}
                  >
                    {v.version_type}
                  </span>
                )}
                <Button
                  size="sm"
                  variant={current ? "ghost" : "secondary"}
                  disabled={current || install.isPending}
                  onClick={() => install.mutate(v.id)}
                >
                  {current ? "In use" : "Use"}
                </Button>
              </li>
            );
          })}
        </ul>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
