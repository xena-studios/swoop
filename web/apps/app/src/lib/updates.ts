// Swoop updating itself (crates/swoop-desktop/src/updater.rs). Rust checks in the background
// and downloads a newer version; the window shows where things stand (Settings → Updates and a
// small banner) and asks it to restart. It never restarts while a game runs.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { call, on } from "@/lib/swoop";

export type UpdateChannel = "stable" | "beta";

export interface AvailableUpdate {
  version: string;
  current: string;
  /** The release page. */
  notes: string | null;
  date: string | null;
}

export interface UpdateStatus {
  /** False for builds that can't update themselves (not built by the release workflow). */
  supported: boolean;
  channel: UpdateChannel;
  currentVersion: string;
  /** Unix seconds. */
  lastChecked: number | null;
  checking: boolean;
  available: AvailableUpdate | null;
  /** Downloaded and checked: Restart now installs it. */
  ready: boolean;
  /** Restart now was pressed while playing: Swoop restarts when the game closes. */
  restartPending: boolean;
  /** Found while playing: it downloads when the game closes. */
  waitingForGame: boolean;
  error: string | null;
  releases: string;
}

export const updateKey = ["app-update"] as const;

/** Where updates stand, kept current by Rust's `app-update` event. */
export function useUpdateStatus() {
  const client = useQueryClient();
  useEffect(() => {
    const off = on("app-update", (s) => client.setQueryData(updateKey, s));
    return () => {
      void off.then((stop) => stop());
    };
  }, [client]);
  return useQuery({ queryKey: updateKey, queryFn: () => call("app_update_status") });
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function checkedAgo(lastChecked: number | null, now = Date.now() / 1000): string {
  if (lastChecked === null) return "Not checked yet";
  const s = Math.max(0, Math.round(now - lastChecked));
  const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (s < 60) return "Checked just now";
  if (s < 3600) return `Checked ${ago(Math.floor(s / 60), "minute")}`;
  if (s < 86400) return `Checked ${ago(Math.floor(s / 3600), "hour")}`;
  return `Checked ${ago(Math.floor(s / 86400), "day")}`;
}

/** One line for Settings: what's going on with updates right now. */
export function statusLine(s: UpdateStatus): string {
  if (!s.supported) return "This build of Swoop can't update itself.";
  if (s.restartPending && s.available)
    return `Swoop ${s.available.version} installs when you close the game.`;
  if (s.ready && s.available) return `Swoop ${s.available.version} is ready to install.`;
  if (s.available && s.waitingForGame)
    return `Swoop ${s.available.version} downloads when you close the game.`;
  if (s.available) return `Downloading Swoop ${s.available.version}…`;
  if (s.checking) return "Checking for updates…";
  if (s.error) return s.error;
  return `Swoop ${s.currentVersion} is the newest version.`;
}

/** What the banner says, or null when there's nothing worth interrupting for. */
export function bannerFor(s: UpdateStatus | undefined): { title: string; detail: string } | null {
  if (!s?.supported || !s.available || !s.ready) return null;
  if (s.restartPending)
    return {
      title: `Swoop ${s.available.version} is ready`,
      detail: "Installs when you close the game.",
    };
  return {
    title: `Swoop ${s.available.version} is ready`,
    detail: "Installs when you quit.",
  };
}
