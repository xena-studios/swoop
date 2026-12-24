// Settings → Downloads and storage: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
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
import { onPowerProgress, power, powerQueries } from "@/lib/power";

import { usePrefs } from "./shared";

export function ParallelDownloadsControl() {
  const { prefs, save } = usePrefs();
  const saved = prefs?.parallel_downloads ? String(prefs.parallel_downloads) : "";
  const [value, setValue] = useState("");
  useEffect(() => setValue(saved), [saved]);
  const n = Number.parseInt(value, 10);
  const ok = !value || (n >= 1 && n <= 128);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) save.mutate({ parallel_downloads: value ? n : null });
      }}
    >
      <Input
        aria-label="Downloads at once"
        inputMode="numeric"
        placeholder="32"
        value={value}
        aria-invalid={!ok}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        className="w-20 text-center tabular-nums"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!prefs || value === saved || !ok || save.isPending}
      >
        {value === saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

export function ProxyControl() {
  const { prefs, save } = usePrefs();
  const saved = prefs?.proxy ?? "";
  const [value, setValue] = useState("");
  useEffect(() => setValue(saved), [saved]);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ proxy: value.trim() || null });
      }}
    >
      <Input
        aria-label="Proxy"
        placeholder="http://host:port or socks5://host:port"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="max-w-md font-mono text-xs"
        spellCheck={false}
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!prefs || value.trim() === saved || save.isPending}
      >
        {value.trim() === saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

export function DataFolderControl() {
  const folder = useQuery(powerQueries.dataFolder());
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let stop: (() => void) | undefined;
    void onPowerProgress((p) => {
      if (p.instance !== "data-folder") return;
      if (p.stage) setStage(p.stage);
      if (p.done !== null && p.total) setStage(`Moving files ${p.done} of ${p.total}`);
    }).then((u) => {
      stop = u;
    });
    return () => stop?.();
  }, [open]);
  const move = useMutation({
    mutationFn: () => power("data_folder_move", { to: to.trim() }),
    onError: (e) => {
      setStage(null);
      toast.error("Couldn't move Swoop's data", e.message);
    },
  });
  const f = folder.data;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <code className="selectable min-w-0 flex-1 truncate rounded-md bg-sunken px-3 py-2.5 text-xs">
          {f?.current ?? "…"}
        </code>
        <Button variant="secondary" onClick={() => setOpen(true)} disabled={!f || f.fixed}>
          <FolderOpen /> Move…
        </Button>
      </div>
      {f?.fixed && (
        <p className="text-xs text-muted-foreground">
          Set by SWOOP_HOME, so it can't be moved from here.
        </p>
      )}
      <Dialog open={open} onOpenChange={(o) => !move.isPending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move Swoop's data</DialogTitle>
            <DialogDescription>
              Everything is copied to the new folder first and removed from the old one only once
              it's all there. Swoop restarts when it's done. Stop any running games first.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="New folder"
            placeholder="/Volumes/Games/Swoop"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="font-mono text-xs"
          />
          {f && to.trim() !== f.default && (
            <button
              type="button"
              className="self-start text-xs font-bold text-brand hover:underline"
              onClick={() => setTo(f.default)}
            >
              Use the default folder
            </button>
          )}
          {stage && (
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {stage}
            </p>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={move.isPending}>
              Cancel
            </Button>
            <Button onClick={() => move.mutate()} disabled={!to.trim() || move.isPending}>
              {move.isPending ? "Moving…" : "Move and restart"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
