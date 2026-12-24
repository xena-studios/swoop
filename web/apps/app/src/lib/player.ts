// Who the player is right now, in the same words on every screen: a Microsoft account, an
// offline name, or not signed in (offline play needs an account that owns Minecraft first).
import { useQuery } from "@tanstack/react-query";
import { queries } from "./queries";
import { settingsLink } from "./settings-link";
import type { AccountsView } from "./swoop";

export interface Player {
  /** The name to show: the account's, the offline one, or "Not signed in". */
  name: string;
  kind: "microsoft" | "offline" | "signed-out";
  /** What sits under the name. */
  label: string;
  uuid?: string;
}

/** Null until the accounts have loaded. */
export function playerOf(view: AccountsView | undefined): Player | null {
  if (!view) return null;
  const active = view.accounts.find(
    (a) => a.name.toLowerCase() === view.active_account?.toLowerCase(),
  );
  if (active)
    return { name: active.name, kind: "microsoft", label: "Microsoft", uuid: active.uuid };
  if (!view.can_play_offline)
    return { name: "Not signed in", kind: "signed-out", label: "Sign in to play" };
  return { name: view.offline_name, kind: "offline", label: "Offline" };
}

export function usePlayer() {
  const player = playerOf(useQuery(queries.accounts()).data);
  return {
    player,
    /** Nobody can play until someone signs in: Play and the quick picks lead there instead. */
    needsSignIn: player?.kind === "signed-out",
  };
}

/** Where signing in happens. */
export const signInLink = settingsLink("account");
