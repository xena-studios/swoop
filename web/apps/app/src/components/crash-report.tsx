// A crash report read in the app: what Swoop thinks caused it, then the report with the
// lines worth reading first marked. Copy, share to mclo.gs (after asking, as Logs does) and
// show the file. Opened from the crash notice and from an instance's Logs.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Copy, FileWarning, FolderOpen, Lightbulb, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { openPage } from "@/lib/help";
import { listNames } from "@/lib/modules";
import { power, powerQueries } from "@/lib/power";

export function CrashReportView({
  instance,
  file,
  className,
}: {
  instance: string;
  file: string;
  className?: string;
}) {
  const report = useQuery(powerQueries.crash(instance, file));
  const [sharing, setSharing] = useState(false);
  const textBox = useRef<HTMLDivElement>(null);
  const data = report.data;
  const marked = new Set(data?.highlight ?? []);

  // Open at the first marked line.
  useEffect(() => {
    const first = data?.highlight[0];
    const box = textBox.current;
    if (first === undefined || !box) return;
    const row = box.querySelector<HTMLElement>(`[data-line="${first}"]`);
    if (row) box.scrollTop = Math.max(0, row.offsetTop - box.offsetTop - 24);
  }, [data]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data?.text ?? "");
      toast.success("Copied the report");
    } catch {
      toast.error("Couldn't copy");
    }
  };
  const reveal = () =>
    power("log_reveal", { name: instance, file }).catch((e: Error) =>
      toast.error("Couldn't show it", e.message),
    );

  if (report.isError)
    return (
      <p role="alert" className="text-sm text-danger-text">
        Couldn't read the report: {report.error.message}
      </p>
    );

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      <section
        aria-label="Likely cause"
        className="rounded-lg bg-sunken p-4 text-sm shadow-[inset_3px_0_0_var(--color-brand)]"
      >
        <p className="pixel-label flex items-center gap-1.5">
          <Lightbulb className="size-3.5" /> Likely cause
        </p>
        {report.isPending ? (
          <div className="mt-2 space-y-1.5" aria-hidden="true">
            <div className="skeleton h-4 w-3/4 rounded-sm" />
            <div className="skeleton h-3 w-1/2 rounded-sm" />
          </div>
        ) : (
          <>
            <p className="mt-1.5 font-semibold">
              {data?.hint ??
                (data?.swoop_involved && data.suspects.length
                  ? `Swoop's ${listNames(data.suspects)} ${data.suspects.length > 1 ? "are" : "is"} in the crash.`
                  : "Swoop doesn't recognise this one. The marked lines below are the place to start.")}
            </p>
            {data?.summary && (
              <p className="selectable mt-1 font-mono text-xs break-words text-muted-foreground">
                {data.summary}
              </p>
            )}
            {(data?.suspected_mods.length ?? 0) > 0 && (
              <p className="mt-2 text-xs">
                <span className="text-muted-foreground">The game suspects: </span>
                <span className="font-semibold">{data?.suspected_mods.join(", ")}</span>
              </p>
            )}
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={copy} disabled={!data}>
          <Copy /> Copy
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setSharing(true)} disabled={!data}>
          <Upload /> Share
        </Button>
        <Button size="sm" variant="secondary" onClick={reveal}>
          <FolderOpen /> Show in folder
        </Button>
        {marked.size > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-xs bg-warn" />
            Marked: the lines to read first
          </span>
        )}
      </div>
      <div
        ref={textBox}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the keyboard can scroll it
        tabIndex={0}
        role="document"
        aria-label={`Crash report ${file.split("/").pop()}`}
        className="selectable min-h-48 flex-1 overflow-auto rounded-lg bg-terminal p-3 font-mono text-[0.6875rem] leading-relaxed text-terminal-text outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        {report.isPending
          ? "Loading…"
          : data?.text.split("\n").map((l, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: report lines repeat; position is the identity
                key={i}
                data-line={i}
                className={cn(
                  "break-all whitespace-pre-wrap",
                  marked.has(i) &&
                    "-mx-3 bg-warn/15 px-3 font-bold text-warn-text shadow-[inset_3px_0_0_var(--color-warn)]",
                )}
              >
                {marked.has(i) && <span className="sr-only">Marked: </span>}
                {l || " "}
              </div>
            ))}
      </div>
      <ShareLogDialog
        open={sharing}
        onOpenChange={setSharing}
        instance={instance}
        file={file}
        what="report"
      />
    </div>
  );
}

/** Upload a log or report to mclo.gs, after saying who can read it. The link is copied and
 *  opened. Shared by Logs and the crash report. */
export function ShareLogDialog({
  open,
  onOpenChange,
  instance,
  file,
  what = "log",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instance: string;
  file: string;
  what?: "log" | "report";
}) {
  const upload = useMutation({
    mutationFn: () => power("log_upload", { name: instance, file }),
    onSuccess: (url) => {
      onOpenChange(false);
      void navigator.clipboard.writeText(url).catch(() => {});
      toast.success("Uploaded and link copied", url);
      openPage(url);
    },
    onError: (e) => toast.error("Couldn't upload it", e.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this {what}?</DialogTitle>
          <DialogDescription>
            It's uploaded to mclo.gs, where anyone with the link can read it. Logs can contain your
            username, server addresses and folder names.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => upload.mutate()} disabled={upload.isPending}>
            <FileWarning /> Upload and copy link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
