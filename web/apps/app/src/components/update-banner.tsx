// "Swoop 0.2.0 is ready": a small chunky card at the bottom of the screen once an update has
// downloaded. Restart now installs it, or (while a game runs) once the game closes; it also
// installs on its own next time Swoop quits, so dismissing it is fine.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { call } from "@/lib/swoop";
import { bannerFor, updateKey, useUpdateStatus } from "@/lib/updates";

export function UpdateBanner() {
  const status = useUpdateStatus();
  const client = useQueryClient();
  // Dismissed for this version only: a newer one shows again.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const restart = useMutation({
    mutationFn: () => call("app_update_restart"),
    onSuccess: (s) => client.setQueryData(updateKey, s),
    onError: (e) => toast.error("Couldn't install the update", e.message),
  });

  const banner = bannerFor(status.data);
  const version = status.data?.available?.version ?? null;
  if (!banner || !version || dismissed === version) return null;
  const pending = status.data?.restartPending ?? false;

  const dismiss = () => {
    setLeaving(true);
    // Matches the exit transition below; then it's gone until the next version.
    setTimeout(() => {
      setDismissed(version);
      setLeaving(false);
    }, 160);
  };

  return (
    <aside
      aria-live="polite"
      className={cn(
        "absolute bottom-5 left-1/2 z-40 flex w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-lg bg-raised p-3.5 pl-4 shadow-[0_5px_0_var(--color-edge),0_18px_40px_rgb(0_0_0/0.45)]",
        "animate-[rise_420ms_var(--ease-out)_both] transition-[opacity,translate] duration-150 ease-out",
        leaving && "translate-y-2 opacity-0",
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand-wash text-brand">
        <RefreshCw className="size-4" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-extrabold">{banner.title}</p>
        <p className="text-muted-foreground">{banner.detail}</p>
      </div>
      {!pending && (
        <Button size="sm" disabled={restart.isPending} onClick={() => restart.mutate()}>
          Restart now
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={dismiss}>
        <X />
      </Button>
    </aside>
  );
}
