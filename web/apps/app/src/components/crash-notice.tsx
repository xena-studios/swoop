// The crash safety net's report: when a game crashes and Swoop can tell which of its own
// modules did it, it turns that one off and says so here, with a way to turn it back on.
// The window may have been closed when the game crashed (it closes while you play), so on
// load it also asks for crashes it missed. "Read the report" opens the report in the dialog.
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, FileText, FolderOpen, RotateCcw } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CrashReportView } from "@/components/crash-report";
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
import { reportFile } from "@/lib/crash";
import { listNames } from "@/lib/modules";
import { type CrashNotice, call, on } from "@/lib/swoop";

// The notices waiting to be shown. One path fills it: take_crash_notices, asked on load and
// again on each game-crash event (the desktop app queues a notice before announcing it), so
// a notice is never both taken and dropped. Notices already seen are skipped, should the
// load-time ask and an event both hand one over. Kept outside React, so mounting twice
// changes nothing.
let queue: CrashNotice[] = [];
const seen = new Set<string>();
const listeners = new Set<() => void>();
const noticeKey = (n: CrashNotice) => `${n.instance}\u0000${n.summary}\u0000${n.report ?? ""}`;

/** Queues notices not seen before. Exported for tests. */
export function queueCrashNotices(notices: CrashNotice[]) {
  const fresh = notices.filter((n) => !seen.has(noticeKey(n)));
  if (!fresh.length) return;
  for (const n of fresh) seen.add(noticeKey(n));
  queue = [...queue, ...fresh];
  for (const l of listeners) l();
}

/** The notice on screen is done with. Exported for tests. */
export function nextCrashNotice() {
  queue = queue.slice(1);
  for (const l of listeners) l();
}

export const crashQueue = () => queue;

let started = false;
function startCrashNotices() {
  if (started) return;
  started = true;
  const drain = (fallback: CrashNotice[]) =>
    void call("take_crash_notices")
      .then(queueCrashNotices)
      .catch(() => queueCrashNotices(fallback));
  drain([]);
  void on("game-crash", (n) => drain([n]));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function CrashNotices() {
  useEffect(startCrashNotices, []);
  const notice = useSyncExternalStore(subscribe, crashQueue)[0];
  const close = nextCrashNotice;
  return (
    <Dialog open={Boolean(notice)} onOpenChange={(open) => !open && close()}>
      {notice && (
        <CrashDialog key={`${notice.instance}:${notice.summary}`} notice={notice} onDone={close} />
      )}
    </Dialog>
  );
}

function CrashDialog({ notice, onDone }: { notice: CrashNotice; onDone: () => void }) {
  const turnedOff = notice.disabled.length > 0;
  const file = reportFile(notice.report);
  const [reading, setReading] = useState(false);
  const reenable = useMutation({
    mutationFn: async () => {
      for (const module of notice.disabled)
        await call("reenable_module", { name: notice.instance, module });
    },
    onSuccess: () => {
      toast.success(
        `${listNames(notice.disabled)} ${notice.disabled.length > 1 ? "are" : "is"} back on`,
        "From the next launch.",
      );
      onDone();
    },
    onError: (e) => toast.error("Couldn't turn it back on", e.message),
  });
  const showLog = () => {
    if (!notice.report) return;
    call("reveal_crash_report", { path: notice.report }).catch((e: Error) =>
      toast.error("Couldn't show the log", e.message),
    );
  };

  if (reading && file)
    return (
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-8">What happened to {notice.instance}</DialogTitle>
          <DialogDescription className="font-mono text-xs">{file}</DialogDescription>
        </DialogHeader>
        <CrashReportView instance={notice.instance} file={file} className="min-h-0 flex-1" />
        <DialogFooter>
          <Button variant="secondary" onClick={() => setReading(false)}>
            <ArrowLeft /> Back
          </Button>
          <Button onClick={onDone}>Done</Button>
        </DialogFooter>
      </DialogContent>
    );

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="pr-8">
          {turnedOff
            ? `Swoop turned off ${listNames(notice.disabled)} after a crash`
            : `${notice.instance} crashed`}
        </DialogTitle>
        <DialogDescription>
          {turnedOff
            ? `${notice.instance} crashed in ${notice.disabled.length > 1 ? "these Swoop features" : "this Swoop feature"}, so it's off for now. Turn it back on if you'd like to try again.`
            : "Swoop didn't change anything. The log says what happened."}
        </DialogDescription>
      </DialogHeader>
      {notice.summary && (
        <p className="max-h-28 overflow-y-auto rounded-md bg-sunken p-3 font-mono text-xs break-words text-muted-foreground selectable">
          {notice.summary}
        </p>
      )}
      <DialogFooter>
        {file ? (
          <Button variant="secondary" onClick={() => setReading(true)}>
            <FileText /> Read the report
          </Button>
        ) : (
          notice.report && (
            <Button variant="secondary" onClick={showLog}>
              <FolderOpen /> Show in folder
            </Button>
          )
        )}
        {turnedOff ? (
          <Button onClick={() => reenable.mutate()} disabled={reenable.isPending}>
            <RotateCcw /> Turn back on
          </Button>
        ) : (
          <Button onClick={onDone}>OK</Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}
