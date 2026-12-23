import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Download, FolderSearch, X } from "lucide-react";
import { useEffect, useState } from "react";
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
import { loaderLabel } from "@/lib/format";
import {
  type Found,
  type Imported,
  type Install,
  onPowerProgress,
  power,
  powerQueries,
} from "@/lib/power";
import { queries } from "@/lib/queries";

const DISMISSED = "swoop.importOffer.dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

/** Shown in the library when another launcher's instances are on this computer, until the
 *  player imports or says no. Nothing is imported without the player choosing it. */
export function ImportOffer() {
  const sources = useQuery(powerQueries.sources());
  const [dismissed, setDismissed] = useState(readDismissed);
  const [open, setOpen] = useState(false);
  // Hide the offer once something was imported, but only after the dialog closes, so the
  // player still sees what came over.
  const [imported, setImported] = useState(false);
  const found = sources.data ?? [];
  const count = found.reduce((n, s) => n + s.instances.length, 0);
  if (dismissed || count === 0) return null;
  const names = found.map((s) => s.label).join(" and ");
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {}
  };
  return (
    <>
      <div className="mx-8 mb-6 flex animate-[popover-in_220ms_var(--ease-out)_both] flex-wrap items-center gap-4 rounded-xl bg-brand-wash p-4 pl-5 ring-1 ring-brand/30 motion-reduce:animate-none">
        <FolderSearch className="size-6 shrink-0 text-brand" />
        <div className="min-w-[min(100%,14rem)] flex-1">
          <p className="font-bold">
            Found {count} {count === 1 ? "instance" : "instances"} in {names}
          </p>
          <p className="text-sm text-muted-foreground">
            Bring them into Swoop with their worlds, mods and settings. Your other launcher keeps
            its copy.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          Choose what to import <ArrowRight />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Not now" onClick={dismiss}>
          <X />
        </Button>
      </div>
      <ImportDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o && imported) dismiss();
        }}
        onImported={() => setImported(true)}
      />
    </>
  );
}

/** Pick instances from other launchers on this computer, or point at an export / folder. */
export function ImportDialog({
  open,
  onOpenChange,
  onImported,
  initialPath,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
  /** Fills "From a file or folder": a zip dropped on the window. */
  initialPath?: string;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const sources = useQuery({ ...powerQueries.sources(), enabled: open });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [path, setPath] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  const [results, setResults] = useState<Imported[]>([]);

  useEffect(() => {
    if (!open) return;
    setResults([]);
    setStage(null);
    if (initialPath) setPath(initialPath);
    let stop: (() => void) | undefined;
    void onPowerProgress((p) => p.stage && setStage(p.stage)).then((u) => {
      stop = u;
    });
    return () => stop?.();
  }, [open, initialPath]);

  const all = (sources.data ?? []).flatMap((s) => s.instances);
  const key = (f: Found) => `${f.source}:${f.path}`;
  const run = useMutation({
    mutationFn: async () => {
      const done: Imported[] = [];
      for (const f of all.filter((f) => picked.has(key(f)))) {
        done.push(await power("import_found", { found: f }));
        setResults([...done]);
      }
      if (path.trim()) {
        done.push(await power("import_path", { path: path.trim() }));
        setResults([...done]);
      }
      return done;
    },
    onSuccess: (done) => {
      void qc.invalidateQueries({ queryKey: queries.instances().queryKey });
      setStage(null);
      setPicked(new Set());
      setPath("");
      if (done.length) onImported?.();
    },
    onError: (e) => {
      setStage(null);
      toast.error("Import stopped", e.message);
      void qc.invalidateQueries({ queryKey: queries.instances().queryKey });
    },
  });

  const chosen = picked.size + (path.trim() ? 1 : 0);
  const toggle = (f: Found) => {
    const next = new Set(picked);
    if (next.has(key(f))) next.delete(key(f));
    else next.add(key(f));
    setPicked(next);
  };
  const toggleAll = (s: Install) => {
    const keys = s.instances.map(key);
    const every = keys.every((k) => picked.has(k));
    const next = new Set(picked);
    for (const k of keys) {
      if (every) next.delete(k);
      else next.add(k);
    }
    setPicked(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import instances</DialogTitle>
          <DialogDescription>
            Swoop copies each one: worlds, mods, resource packs, settings, and for Prism its group,
            Java and play time. The other launcher isn't changed.
          </DialogDescription>
        </DialogHeader>

        {results.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {results.map((r) => (
              <li key={r.instance.name} className="rounded-md bg-sunken p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold">{r.instance.name}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onOpenChange(false);
                      void navigate({ to: "/instances/$name", params: { name: r.instance.name } });
                    }}
                  >
                    Open
                  </Button>
                </div>
                {r.notes.map((n) => (
                  <p key={n} className="mt-1 text-xs text-muted-foreground">
                    {n}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex max-h-[22rem] flex-col gap-4 overflow-y-auto">
            {sources.isPending && (
              <p className="text-muted-foreground">Looking for other launchers…</p>
            )}
            {sources.data?.length === 0 && (
              <p className="text-muted-foreground">
                No other launchers found on this computer. You can still import an export or an
                instance folder below.
              </p>
            )}
            {sources.data?.map((s) => (
              <section key={s.source + s.root}>
                <header className="mb-1.5 flex items-center justify-between gap-3">
                  <h3 className="pixel-label">{s.label}</h3>
                  <button
                    type="button"
                    className="text-xs font-bold text-brand hover:underline"
                    onClick={() => toggleAll(s)}
                  >
                    {s.instances.every((f) => picked.has(key(f))) ? "None" : "All"}
                  </button>
                </header>
                <ul className="flex flex-col gap-1">
                  {s.instances.map((f) => (
                    <li key={key(f)}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 transition-colors",
                          picked.has(key(f)) ? "bg-brand-wash" : "bg-sunken hover:bg-muted",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--color-brand)]"
                          checked={picked.has(key(f))}
                          onChange={() => toggle(f)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{f.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {f.game_version} ·{" "}
                            {loaderLabel[f.loader as keyof typeof loaderLabel] ?? f.loader}
                            {f.pack ? ` · ${f.pack}` : ""}
                            {f.group ? ` · ${f.group}` : ""}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <section>
              <h3 className="pixel-label mb-1.5">From a file or folder</h3>
              <Input
                aria-label="Path to an export or instance folder"
                placeholder="A Prism, MultiMC or CurseForge .zip, or an instance folder"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                className="font-mono text-xs"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                .mrpack files open in the creator instead: drop one anywhere on the window.
              </p>
            </section>
          </div>
        )}

        <DialogFooter>
          {stage && (
            <p
              aria-live="polite"
              className="mr-auto self-center truncate text-xs text-muted-foreground"
            >
              {stage}
            </p>
          )}
          {results.length > 0 ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => run.mutate()} disabled={chosen === 0 || run.isPending}>
                <Download />
                {run.isPending ? "Importing…" : chosen > 1 ? `Import ${chosen}` : "Import"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
