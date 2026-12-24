// Settings → Friends and privacy: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Segmented } from "@/components/segmented";
import { type ControlProps, Switch } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cloud, isCloudError } from "@/lib/cloud";
import {
  type AllowRequests,
  type FriendSettings,
  friends,
  friendsPanel,
  friendsQueries,
} from "@/lib/friends";
import { queries } from "@/lib/queries";
import { settingsLink } from "@/lib/settings-link";
import { call } from "@/lib/swoop";

/** Friend settings live on Swoop's servers, so they follow the account. */
function useFriendSettings() {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : "";
  const settings = useQuery({ ...friendsQueries.settings(uuid), enabled: !!uuid });
  const key = friendsQueries.settings(uuid).queryKey;
  const save = useMutation({
    mutationFn: (next: FriendSettings) => friends.setSettings(uuid, next),
    onMutate: (next) => {
      const before = client.getQueryData<FriendSettings>(key);
      client.setQueryData(key, next);
      return { before };
    },
    onError: (e, _next, ctx) => {
      client.setQueryData(key, ctx?.before);
      toast.error("Couldn't change friend settings", isCloudError(e) ? e.message : String(e));
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
  const s = settings.data;
  return {
    state: me.data?.state,
    s,
    set: (patch: Partial<FriendSettings>) => s && save.mutate({ ...s, ...patch }),
  };
}

export const useFriendsSignedIn = () => useQuery(friendsQueries.me()).data?.state === "signed_in";
export const useFriendsSignedOut = () => {
  const state = useQuery(friendsQueries.me()).data?.state;
  return state !== undefined && state !== "signed_in";
};

/** Not signed in to Swoop's friends: what to do about it. */
export function FriendsAccountControl() {
  const navigate = useNavigate();
  const { state } = useFriendSettings();
  if (state === "offline")
    return (
      <Button variant="secondary" onClick={() => void navigate(settingsLink("account"))}>
        Add a Microsoft account
      </Button>
    );
  return (
    <Button variant="secondary" onClick={() => friendsPanel.open()}>
      Open Friends
    </Button>
  );
}

export function FriendRequestsControl({ labelId }: ControlProps) {
  const { s, set } = useFriendSettings();
  if (!s) return null;
  return (
    <Segmented<AllowRequests>
      label="Who can send you friend requests"
      labelledBy={labelId}
      value={s.allowRequests}
      onChange={(allowRequests) => set({ allowRequests })}
      options={[
        { value: "everyone", label: "Everyone" },
        { value: "friends_of_friends", label: "Friends of friends" },
        { value: "none", label: "No one" },
      ]}
    />
  );
}

export function FriendsShowServerControl(props: ControlProps) {
  const { s, set } = useFriendSettings();
  return (
    <Switch
      {...props}
      on={s?.showServer ?? false}
      disabled={!s}
      onChange={(showServer) => set({ showServer })}
    />
  );
}

export function AppearOfflineControl(props: ControlProps) {
  const { s, set } = useFriendSettings();
  return (
    <Switch
      {...props}
      on={s?.appearOffline ?? false}
      disabled={!s}
      onChange={(appearOffline) => set({ appearOffline })}
    />
  );
}

/** The Swoop badge other players' games show by your name; kept on Swoop's servers. */
export function SwoopBadgeControl(props: ControlProps) {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : "";
  const badge = useQuery({ ...friendsQueries.badge(uuid), enabled: !!uuid });
  const key = friendsQueries.badge(uuid).queryKey;
  const save = useMutation({
    mutationFn: (show: boolean) => friends.setBadge(uuid, show),
    onMutate: (show) => {
      const before = client.getQueryData<boolean>(key);
      client.setQueryData(key, show);
      return { before };
    },
    onError: (e, _show, ctx) => {
      client.setQueryData(key, ctx?.before);
      toast.error("Couldn't change the badge setting", isCloudError(e) ? e.message : String(e));
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
  return (
    <Switch
      {...props}
      on={badge.data ?? false}
      disabled={badge.data === undefined}
      onChange={(show) => save.mutate(show)}
    />
  );
}

export function DeleteAccountControl() {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: (uuid: string) => cloud.deleteAccount(uuid),
    onSuccess: () => {
      toast.success("Your Swoop account is deleted");
      // Friends, skins and cosmetics all came with it.
      void client.invalidateQueries();
    },
    onError: (e) => {
      setAsking(false);
      toast.error("Couldn't delete your account", isCloudError(e) ? e.message : String(e));
    },
  });
  if (me.data?.state !== "signed_in") return null;
  const { uuid, name } = me.data;
  return (
    <>
      <Button variant="destructive" onClick={() => setAsking(true)}>
        Delete…
      </Button>
      <ConfirmDialog
        open={asking}
        title={`Delete ${name}'s Swoop account?`}
        body="This removes your friends, messages, shared skins and cosmetics, including any you bought. It can't be undone. Your Minecraft account and your instances stay as they are."
        action="Delete account"
        busy={remove.isPending}
        onConfirm={() => remove.mutate(uuid)}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

function useDiscord() {
  const client = useQueryClient();
  const discord = useQuery(queries.discord());
  const save = useMutation({
    mutationFn: (next: { presence: boolean; showServer: boolean }) =>
      call("set_discord_settings", next),
    onSuccess: () => client.invalidateQueries({ queryKey: queries.discord().queryKey }),
    onError: (e) => toast.error("Couldn't change Discord settings", e.message),
  });
  const view = discord.data;
  return {
    view,
    set: (patch: Partial<{ presence: boolean; showServer: boolean }>) =>
      view && save.mutate({ presence: view.presence, showServer: view.show_server, ...patch }),
  };
}

/** Said beside a Discord switch when this build has no Discord application. */
function NoDiscord() {
  return <span className="text-xs text-muted-foreground">Not in this build</span>;
}

export function DiscordPresenceControl(props: ControlProps) {
  const { view, set } = useDiscord();
  if (!view) return null;
  return (
    <>
      {!view.available && <NoDiscord />}
      <Switch
        {...props}
        on={view.presence}
        disabled={!view.available}
        onChange={(presence) => set({ presence })}
      />
    </>
  );
}

export function DiscordServerControl(props: ControlProps) {
  const { view, set } = useDiscord();
  if (!view) return null;
  return (
    <>
      {!view.available && <NoDiscord />}
      <Switch
        {...props}
        on={view.show_server}
        disabled={!view.available || !view.presence}
        onChange={(showServer) => set({ showServer })}
      />
    </>
  );
}
