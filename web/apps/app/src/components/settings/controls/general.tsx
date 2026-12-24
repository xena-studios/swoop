// Settings → General: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Segmented } from "@/components/segmented";
import { type ControlProps, Switch } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { openPage } from "@/lib/help";
import { call } from "@/lib/swoop";
import {
  checkedAgo,
  statusLine,
  type UpdateChannel,
  type UpdateStatus,
  updateKey,
  useUpdateStatus,
} from "@/lib/updates";

import { usePrefs } from "./shared";

/** Swoop updating itself: where it stands, when it last looked, and a way to look now. */
export function UpdatesControl() {
  const client = useQueryClient();
  const status = useUpdateStatus();
  const set = (s: UpdateStatus) => client.setQueryData(updateKey, s);
  const check = useMutation({
    mutationFn: () => call("app_update_check"),
    onSuccess: set,
    onError: (e) => toast.error("Couldn't check for updates", e.message),
  });
  const restart = useMutation({
    mutationFn: () => call("app_update_restart"),
    onSuccess: set,
    onError: (e) => toast.error("Couldn't install the update", e.message),
  });
  const s = status.data;
  if (!s) return null;
  const busy = s.checking || check.isPending;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm" aria-live="polite">
        {statusLine(s)}{" "}
        {s.supported ? (
          <span className="text-muted-foreground">{checkedAgo(s.lastChecked)}</span>
        ) : (
          <button
            type="button"
            className="rounded-sm font-bold text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
            onClick={() => openPage(s.releases)}
          >
            Get new versions on GitHub
          </button>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {s.supported && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => check.mutate()}>
            {busy ? "Checking…" : "Check now"}
          </Button>
        )}
        {s.ready && s.available && (
          <Button
            size="sm"
            disabled={s.restartPending || restart.isPending}
            onClick={() => restart.mutate()}
          >
            {s.restartPending ? "Restarts when you close the game" : "Restart now"}
          </Button>
        )}
        {s.ready && s.available?.notes && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openPage(s.available?.notes ?? s.releases)}
          >
            <ExternalLink />
            Release notes
          </Button>
        )}
      </div>
    </div>
  );
}

export function useUpdatesSupported() {
  return useUpdateStatus().data?.supported ?? false;
}

export function UpdateChannelControl({ labelId }: ControlProps) {
  const client = useQueryClient();
  const status = useUpdateStatus();
  const channel = useMutation({
    mutationFn: (c: UpdateChannel) => call("set_update_channel", { channel: c }),
    onSuccess: (s) => client.setQueryData(updateKey, s),
    onError: (e) => toast.error("Couldn't change the channel", e.message),
  });
  const s = status.data;
  if (!s) return null;
  return (
    <Segmented
      label="Update channel"
      labelledBy={labelId}
      value={s.channel}
      onChange={(c) => channel.mutate(c)}
      options={[
        { value: "stable", label: "Stable" },
        { value: "beta", label: "Beta" },
      ]}
    />
  );
}

export function ShowAdvancedControl(props: ControlProps) {
  const { prefs, save } = usePrefs();
  return (
    <Switch
      {...props}
      on={prefs?.show_advanced ?? false}
      disabled={!prefs}
      onChange={(on) => save.mutate({ show_advanced: on })}
    />
  );
}
