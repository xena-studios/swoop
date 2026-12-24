// Settings → Modpacks: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { type ControlProps, Switch } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { modpackQueries } from "@/lib/modpacks";
import { packQueries, setCoreDefault } from "@/lib/pack";
import { powerQueries } from "@/lib/power";
import { call } from "@/lib/swoop";

/** "Add Swoop Core to new modpacks". */
export function CoreDefaultControl(props: ControlProps) {
  const client = useQueryClient();
  const value = useQuery(packQueries.coreDefault());
  const save = useMutation({
    mutationFn: (on: boolean) => setCoreDefault(on),
    onSuccess: () => client.invalidateQueries({ queryKey: packQueries.coreDefault().queryKey }),
    onError: (e) => toast.error("Couldn't change that", e.message),
  });
  return (
    <Switch
      {...props}
      on={value.data ?? false}
      disabled={save.isPending || !value.isSuccess}
      onChange={(on) => save.mutate(on)}
    />
  );
}

/** Bring instances in from Prism, MultiMC, CurseForge, ATLauncher or the official launcher. */
export function ImportControl() {
  const [open, setOpen] = useState(false);
  const sources = useQuery(powerQueries.sources());
  const found = sources.data ?? [];
  return (
    <>
      {found.length > 0 && (
        <span className="text-xs text-muted-foreground">
          Found {found.map((s) => `${s.label} (${s.instances.length})`).join(", ")}
        </span>
      )}
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Download /> Import…
      </Button>
      <ImportDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

/** The player's own CurseForge API key, used instead of Swoop's proxy (swoop-core
 *  modpacks/curseforge.rs). An advanced option; removing it is in the danger area. */
function useCurseforgeKey() {
  const qc = useQueryClient();
  const status = useQuery(modpackQueries.curseforgeKey());
  const save = useMutation({
    mutationFn: (k: string) => call("set_curseforge_key", { key: k }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: modpackQueries.curseforgeKey().queryKey });
      await qc.invalidateQueries({ queryKey: ["modpack-search", "curseforge"] });
    },
    onError: (e) => toast.error("Couldn't save the key", e.message),
  });
  return { s: status.data, save };
}

export function CurseforgeKeyControl() {
  const { s, save } = useCurseforgeKey();
  const [key, setKey] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim()) save.mutate(key.trim(), { onSuccess: () => setKey("") });
        }}
      >
        <Input
          aria-label="CurseForge API key"
          type="password"
          autoComplete="off"
          placeholder={s?.own ? "Your key is saved" : "From console.curseforge.com"}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="max-w-md font-mono text-xs"
        />
        <Button type="submit" variant="secondary" disabled={!key.trim() || save.isPending}>
          Save
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {s?.own
          ? "Swoop calls CurseForge with your key. Remove it to go back to Swoop's own access."
          : "Only needed if CurseForge can't be reached through Swoop. Keys come from console.curseforge.com."}
      </p>
    </div>
  );
}

export const useHasOwnCurseforgeKey = () =>
  useQuery(modpackQueries.curseforgeKey()).data?.own ?? false;

export function RemoveCurseforgeKeyControl() {
  const { save } = useCurseforgeKey();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="destructive" disabled={save.isPending} onClick={() => setAsking(true)}>
        <Trash2 /> Remove key
      </Button>
      <ConfirmDialog
        open={asking}
        title="Remove your CurseForge key?"
        body="Swoop forgets it. You can paste it again later."
        action="Remove key"
        busy={save.isPending}
        onConfirm={() => save.mutate("", { onSuccess: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
