import { useMutation } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { stopInstance, useLive } from "@/lib/live";

/** Stop an instance's game, or cancel its install or update. */
export function useStop(name: string) {
  return useMutation({
    mutationFn: () => stopInstance(name),
    onError: (e) => toast.error("Couldn't stop it", e.message),
  });
}

/** Cancel, beside an install's progress where there's no Play button to do it. There only while
 *  the instance is installing, updating or starting. */
export function CancelInstall({ name, className }: { name: string; className?: string }) {
  const live = useLive(name);
  const stop = useStop(name);
  if (live.state !== "installing") return null;
  return (
    <Button
      size="sm"
      variant="secondary"
      aria-label={`Cancel ${name}`}
      onClick={() => stop.mutate()}
      disabled={stop.isPending}
      className={className}
    >
      <X /> Cancel
    </Button>
  );
}
