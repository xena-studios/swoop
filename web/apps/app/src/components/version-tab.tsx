// An instance's Version tab (advanced): what it runs, like Prism's "Version" page. Minecraft,
// LWJGL and the loader, plus the instance's own extra libraries, jar mods and version JSON
// patches (crates/swoop-core components.rs). Changes apply the next time the game starts.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Blocks,
  Box,
  Braces,
  Cpu,
  FileArchive,
  Library,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Card } from "@/components/card";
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
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  checkCoords,
  components,
  componentsQueries,
  MAVEN_CENTRAL,
  movable,
  type Row,
  type RowKind,
} from "@/lib/components";
import { loaderLabel } from "@/lib/format";
import { queries } from "@/lib/queries";
import { call, type Instance, type LoaderId } from "@/lib/swoop";

const ICON: Record<RowKind, ReactNode> = {
  minecraft: <Box />,
  lwjgl: <Cpu />,
  loader: <Blocks />,
  library: <Library />,
  jarmod: <FileArchive />,
  patch: <Braces />,
};

type Open = null | "version" | "switch" | "library" | "jarmod" | { patch: string | null };

export function VersionTab({ inst, running }: { inst: Instance; running: boolean }) {
  const qc = useQueryClient();
  const view = useQuery(componentsQueries.view(inst.name));
  const [open, setOpen] = useState<Open>(null);
  const [confirmRevert, setConfirmRevert] = useState(false);
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["components", inst.name] }),
      qc.invalidateQueries({ queryKey: queries.instances().queryKey }),
    ]);
  const act = useMutation({
    mutationFn: (f: () => Promise<unknown>) => f(),
    onSuccess: () => refresh(),
    onError: (e) => toast.error("Couldn't change that", e.message),
  });
  const revert = useMutation({
    mutationFn: () => components("components_revert", { instance: inst.name }),
    onSuccess: () => {
      setConfirmRevert(false);
      void refresh();
      toast.success("Back to Swoop's defaults");
    },
    onError: (e) => toast.error("Couldn't revert", e.message),
  });
  const rows = view.data?.rows ?? [];
  const own = rows.filter((r) => r.id);

  return (
    <Card
      title="Version"
      subtitle={
        running
          ? "Changes apply the next time the game starts."
          : "What this instance runs. Most people never change this."
      }
      actions={
        <Button
          size="sm"
          variant={confirmRevert ? "destructive" : "ghost"}
          disabled={!view.data?.changed || revert.isPending}
          onClick={() => (confirmRevert ? revert.mutate() : setConfirmRevert(true))}
          onBlur={() => setConfirmRevert(false)}
        >
          <RotateCcw /> {confirmRevert ? "Remove all changes?" : "Revert to default"}
        </Button>
      }
      bodyClassName="flex flex-col gap-4 p-5"
    >
      {view.data?.update_note && (
        <p className="rounded-md bg-[color-mix(in_oklab,var(--color-warn),transparent_86%)] px-3 py-2 text-sm text-warn-text">
          {view.data.update_note}
        </p>
      )}
      {view.isPending ? (
        <div className="flex flex-col gap-2" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-12 rounded-lg" />
          ))}
        </div>
      ) : view.isError ? (
        <p className="text-sm text-muted-foreground">{view.error.message}</p>
      ) : (
        <ul className="flex flex-col gap-1" aria-label="Components">
          {rows.map((row) => (
            <ComponentRow
              key={row.id || row.kind}
              row={row}
              moves={movable(rows, row)}
              busy={act.isPending}
              onVersion={() => setOpen("version")}
              onSwitchLoader={() => setOpen("switch")}
              onToggle={(on) =>
                act.mutate(() =>
                  components("components_set_enabled", {
                    instance: inst.name,
                    id: row.id,
                    enabled: on,
                  }),
                )
              }
              onMove={(up) =>
                act.mutate(() =>
                  components("components_move", { instance: inst.name, id: row.id, up }),
                )
              }
              onRemove={() =>
                act.mutate(() =>
                  components("components_remove", { instance: inst.name, id: row.id }),
                )
              }
              onEdit={() => setOpen({ patch: row.name })}
            />
          ))}
          {inst.loader === "vanilla" && (
            <li className="flex justify-end">
              <Button size="sm" variant="ghost" onClick={() => setOpen("switch")}>
                <Blocks /> Add a mod loader
              </Button>
            </li>
          )}
        </ul>
      )}
      {own.length === 0 && !view.isPending && (
        <p className="text-xs text-muted-foreground">
          Libraries, jar mods and patches you add show here, in the order they apply.
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button size="sm" variant="secondary" onClick={() => setOpen("library")}>
          <Plus /> Add library
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen("jarmod")}>
          <Plus /> Add jar mod
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setOpen({ patch: null })}>
          <Plus /> Add patch
        </Button>
      </div>

      <LoaderDialog
        inst={inst}
        mode={open === "switch" ? "switch" : "version"}
        open={open === "version" || open === "switch"}
        managed={Boolean(view.data?.managed_by)}
        onClose={() => setOpen(null)}
        onDone={refresh}
      />
      <LibraryDialog
        inst={inst}
        open={open === "library"}
        onClose={() => setOpen(null)}
        onDone={refresh}
      />
      <JarModDialog
        inst={inst}
        open={open === "jarmod"}
        onClose={() => setOpen(null)}
        onDone={refresh}
      />
      <PatchDialog
        inst={inst}
        open={typeof open === "object" && open !== null}
        name={typeof open === "object" && open !== null ? open.patch : null}
        text={
          typeof open === "object" && open?.patch
            ? (view.data?.patches.find((p) => p.name === open.patch)?.json ?? "")
            : ""
        }
        onClose={() => setOpen(null)}
        onDone={refresh}
      />
    </Card>
  );
}

function ComponentRow({
  row,
  moves,
  busy,
  onVersion,
  onSwitchLoader,
  onToggle,
  onMove,
  onRemove,
  onEdit,
}: {
  row: Row;
  moves: { up: boolean; down: boolean };
  busy: boolean;
  onVersion: () => void;
  onSwitchLoader: () => void;
  onToggle: (on: boolean) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  onEdit: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const icon =
    "grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30 [&_svg]:size-4";
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-lg px-2 py-2",
        "hover:bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_3%)]",
        !row.enabled && "opacity-55",
      )}
    >
      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-sunken text-muted-foreground [&_svg]:size-4">
        {ICON[row.kind]}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-bold">{row.name}</span>
          {row.version && (
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{row.version}</span>
          )}
          {row.reset_by_update && (
            <span className="chip shrink-0 text-warn-text">Pack updates reset this</span>
          )}
        </p>
        {row.detail && <p className="truncate text-xs text-muted-foreground">{row.detail}</p>}
      </div>
      {row.kind === "loader" && (
        <>
          <Button size="sm" variant="ghost" onClick={onVersion}>
            Change version
          </Button>
          <Button size="sm" variant="ghost" onClick={onSwitchLoader}>
            Switch loader
          </Button>
        </>
      )}
      {row.id && (
        <>
          <button
            type="button"
            className={icon}
            disabled={!moves.up || busy}
            onClick={() => onMove(true)}
            aria-label={`Move ${row.name} up`}
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            className={icon}
            disabled={!moves.down || busy}
            onClick={() => onMove(false)}
            aria-label={`Move ${row.name} down`}
          >
            <ArrowDown />
          </button>
          {row.kind === "patch" && (
            <button type="button" className={icon} onClick={onEdit} aria-label={`Edit ${row.name}`}>
              <Pencil />
            </button>
          )}
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-brand)]"
              checked={row.enabled}
              disabled={busy}
              onChange={(e) => onToggle(e.target.checked)}
              aria-label={`${row.name} on`}
            />
            On
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => (confirm ? onRemove() : setConfirm(true))}
            onBlur={() => setConfirm(false)}
            aria-label={confirm ? `Confirm removing ${row.name}` : `Remove ${row.name}`}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-bold",
              confirm
                ? "bg-danger-wash text-danger-text"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Trash2 className="size-3.5" />
            {confirm && "Remove?"}
          </button>
        </>
      )}
    </li>
  );
}

function LoaderDialog({
  inst,
  mode,
  open,
  managed,
  onClose,
  onDone,
}: {
  inst: Instance;
  mode: "version" | "switch";
  open: boolean;
  managed: boolean;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const choices = useQuery({
    queryKey: ["loader-choices", inst.game_version],
    queryFn: () => call("loader_choices", { game: inst.game_version }),
    enabled: open,
    staleTime: 10 * 60_000,
  });
  const [loader, setLoader] = useState<LoaderId>(inst.loader);
  const [version, setVersion] = useState<string>("");
  useEffect(() => {
    if (open) {
      setLoader(inst.loader);
      setVersion(inst.loader_version ?? "");
    }
  }, [open, inst.loader, inst.loader_version]);
  const choice = choices.data?.find((c) => c.loader === loader);
  const switching = loader !== inst.loader;
  const save = useMutation({
    mutationFn: () =>
      components("components_set_loader", {
        instance: inst.name,
        loader,
        version: loader === "vanilla" || !version ? null : version,
      }),
    onSuccess: () => {
      void onDone();
      toast.success(
        loader === "vanilla"
          ? "No mod loader now"
          : `${loaderLabel[loader]} ${version || "(recommended build)"}`,
      );
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "switch" ? "Switch loader" : "Loader version"}</DialogTitle>
          <DialogDescription>
            {mode === "switch"
              ? `Pick the mod loader for Minecraft ${inst.game_version}.`
              : `Pick the ${loaderLabel[inst.loader]} build. The recommended one suits most mods.`}
          </DialogDescription>
        </DialogHeader>
        {mode === "switch" && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Loader
            <select
              value={loader}
              onChange={(e) => {
                setLoader(e.target.value as LoaderId);
                setVersion("");
              }}
              className="h-10 rounded-md bg-sunken px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              {(choices.data ?? []).map((c) => (
                <option key={c.loader} value={c.loader}>
                  {loaderLabel[c.loader]}
                </option>
              ))}
              <option value="vanilla">None (vanilla)</option>
            </select>
          </label>
        )}
        {loader !== "vanilla" && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Build
            <select
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              disabled={choices.isPending}
              className="h-10 rounded-md bg-sunken px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              <option value="">
                Recommended{choice?.default_version ? ` (${choice.default_version})` : ""}
              </option>
              {(choice?.builds ?? []).map((b) => (
                <option key={b.version} value={b.version}>
                  {b.label}
                  {b.recommended ? " (recommended)" : b.stable ? "" : " (beta)"}
                </option>
              ))}
            </select>
          </label>
        )}
        {choices.isPending && <p className="text-xs text-muted-foreground">Looking up builds…</p>}
        {switching && (
          <p
            role="alert"
            className="rounded-md bg-[color-mix(in_oklab,var(--color-warn),transparent_86%)] px-3 py-2 text-sm text-warn-text"
          >
            Mods made for {loaderLabel[inst.loader]} don't run on {loaderLabel[loader]}. Swoop
            leaves them in place: turn them off or replace them in Mods & packs.
          </p>
        )}
        {managed && (
          <p className="text-xs text-muted-foreground">
            This instance follows a modpack: its next update sets the loader back to the pack's.
          </p>
        )}
        {save.error && <p className="text-sm text-danger-text">{save.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || (!switching && version === (inst.loader_version ?? ""))}
          >
            {switching ? `Switch to ${loaderLabel[loader]}` : "Use this build"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

async function bytesOf(f: File): Promise<number[]> {
  return [...new Uint8Array(await f.arrayBuffer())];
}

function LibraryDialog({
  inst,
  open,
  onClose,
  onDone,
}: {
  inst: Instance;
  open: boolean;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const [from, setFrom] = useState<"maven" | "file">("maven");
  const [coords, setCoords] = useState("");
  const [repo, setRepo] = useState(MAVEN_CENTRAL);
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (open) {
      setCoords("");
      setRepo(MAVEN_CENTRAL);
      setFile(null);
    }
  }, [open]);
  const bad = from === "maven" && coords.trim() ? checkCoords(coords) : null;
  const add = useMutation({
    mutationFn: async () =>
      from === "maven"
        ? components("components_add_maven", { instance: inst.name, coords: coords.trim(), repo })
        : components("components_add_file", {
            instance: inst.name,
            part: "library",
            file: (file as File).name,
            bytes: await bytesOf(file as File),
          }),
    onSuccess: () => {
      void onDone();
      toast.success("Library added");
      onClose();
    },
  });
  const ready = from === "maven" ? coords.trim() !== "" && !bad : file !== null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a library</DialogTitle>
          <DialogDescription>
            Goes on the game's classpath before its own libraries, so it replaces a library with the
            same name.
          </DialogDescription>
        </DialogHeader>
        <Segmented
          label="Where it comes from"
          value={from}
          onChange={setFrom}
          options={[
            { value: "maven", label: "Maven" },
            { value: "file", label: "A jar file" },
          ]}
        />
        {from === "maven" ? (
          <div className="flex flex-col gap-3">
            <label htmlFor="lib-coords" className="flex flex-col gap-1.5 text-sm font-semibold">
              Coordinates
              <Input
                id="lib-coords"
                value={coords}
                onChange={(e) => setCoords(e.target.value)}
                placeholder="org.ow2.asm:asm:9.7"
                aria-invalid={Boolean(bad)}
                spellCheck={false}
                className="font-mono"
              />
            </label>
            {bad && <p className="text-xs text-danger-text">{bad}</p>}
            <label htmlFor="lib-repo" className="flex flex-col gap-1.5 text-sm font-semibold">
              Repository
              <Input
                id="lib-repo"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                spellCheck={false}
                className="font-mono"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Downloaded when the game starts. Maven Central unless you name another (https only).
            </p>
          </div>
        ) : (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Jar file
            <input
              type="file"
              accept=".jar,.zip"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
          </label>
        )}
        {add.error && <p className="text-sm text-danger-text">{add.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => add.mutate()} disabled={!ready || add.isPending}>
            Add library
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JarModDialog({
  inst,
  open,
  onClose,
  onDone,
}: {
  inst: Instance;
  open: boolean;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (open) setFile(null);
  }, [open]);
  const add = useMutation({
    mutationFn: async () =>
      components("components_add_file", {
        instance: inst.name,
        part: "jarmod",
        file: (file as File).name,
        bytes: await bytesOf(file as File),
      }),
    onSuccess: () => {
      void onDone();
      toast.success("Jar mod added");
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a jar mod</DialogTitle>
          <DialogDescription>
            For old versions (1.5 and earlier) and mods that say "put this in minecraft.jar". Its
            files are laid over the game's; later jar mods win over earlier ones. Your game files
            aren't changed.
          </DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Jar or zip
          <input
            type="file"
            accept=".jar,.zip"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm"
          />
        </label>
        {add.error && <p className="text-sm text-danger-text">{add.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => add.mutate()} disabled={!file || add.isPending}>
            Add jar mod
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PATCH_EXAMPLE = `{
  "+jvmArgs": ["-Dexample=true"]
}`;

function PatchDialog({
  inst,
  open,
  name,
  text,
  onClose,
  onDone,
}: {
  inst: Instance;
  open: boolean;
  /** The patch being edited; null for a new one. */
  name: string | null;
  text: string;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const [title, setTitle] = useState("");
  const [json, setJson] = useState("");
  useEffect(() => {
    if (open) {
      setTitle(name ?? "");
      setJson(text || PATCH_EXAMPLE);
    }
  }, [open, name, text]);
  let parseError: string | null = null;
  try {
    const v = JSON.parse(json);
    if (!v || typeof v !== "object" || Array.isArray(v)) parseError = "A patch is a JSON object.";
  } catch (e) {
    parseError = `Not valid JSON yet: ${(e as Error).message}`;
  }
  const save = useMutation({
    mutationFn: () =>
      components("components_put_patch", { instance: inst.name, name: title.trim(), json }),
    onSuccess: () => {
      void onDone();
      toast.success("Patch saved");
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{name ? `Edit ${name}` : "Add a patch"}</DialogTitle>
          <DialogDescription>
            Changes to the version JSON, applied on top of it in order. A patch can set mainClass,
            minecraftArguments, +tweakers, +jvmArgs, +gameArgs, +libraries, -libraries and
            javaVersion. It's data only: nothing in it is ever run.
          </DialogDescription>
        </DialogHeader>
        <label htmlFor="patch-name" className="flex flex-col gap-1.5 text-sm font-semibold">
          Name
          <Input
            id="patch-name"
            value={title}
            disabled={Boolean(name)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="My patch"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          JSON
          <textarea
            value={json}
            onChange={(e) => setJson(e.target.value)}
            rows={10}
            spellCheck={false}
            className="resize-y rounded-md bg-sunken px-3 py-2 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
          />
        </label>
        {parseError && <p className="text-xs text-warn-text">{parseError}</p>}
        {save.error && <p className="text-sm text-danger-text">{save.error.message}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={!title.trim() || Boolean(parseError) || save.isPending}
          >
            Save patch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
