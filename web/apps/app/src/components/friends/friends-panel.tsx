// The Friends panel: a sheet from the right, over any screen, opened from the rail. Who's in
// game, online and offline, requests both ways, party invites, adding by name, and a chat
// per friend in the same sheet. Offline accounts and accounts not signed in to Swoop get a
// short note instead.

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Ban,
  Check,
  LogIn,
  MessageSquare,
  Send,
  UserMinus,
  UserPlus,
  WifiOff,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FriendChat } from "@/components/friends/chat";
import { FriendHead } from "@/components/friends/head";
import { InputAction } from "@/components/input-action";
import { useJoin } from "@/components/join";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ActionMenu, ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cloud, isCloudError, refreshSwoop, signInToSwoop } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import {
  ago,
  type Friend,
  type FriendList,
  type FriendsEvent,
  type FriendsMe,
  friends,
  friendsPanel,
  friendsQueries,
  getLive,
  groupFriends,
  inviteTarget,
  type PartyInvite,
  type Person,
  type PresenceState,
  type SelfStatus,
  selfLine,
  startChat,
  statusLine,
  useFriendsConnection,
  useFriendsLive,
} from "@/lib/friends";
import { settingsLink } from "@/lib/settings-link";

const message = (e: unknown) =>
  isCloudError(e) ? e.message : e instanceof Error ? e.message : String(e);

const GROUPS: { state: PresenceState; label: string }[] = [
  { state: "in_game", label: "In game" },
  { state: "online", label: "Online" },
  { state: "offline", label: "Offline" },
];

/** Mounted once in the app shell: keeps the presence connection, and draws the sheet. */
export function FriendsPanel() {
  // Before a session with Swoop runs out, a new one takes its place.
  const client = useQueryClient();
  useEffect(() => {
    cloud
      .renew()
      .then((renewed) => renewed && refreshSwoop(client))
      .catch(() => {});
  }, [client]);
  const me = useFriendsConnection(toastFor);
  const live = useFriendsLive();
  const join = useJoin();
  const invited = useJoin({ alwaysConfirm: true });

  const startJoin = (address: string, pack: string | null, fromInvite: boolean) => {
    friendsPanel.close();
    (fromInvite ? invited : join).start(address, pack);
  };

  return (
    <>
      <Dialog
        open={live.open}
        onOpenChange={(o) => (o ? friendsPanel.open() : friendsPanel.close())}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-200 ease-[var(--ease-out)] data-starting-style:opacity-0 data-ending-style:opacity-0 dark:bg-black/40" />
          <DialogPrimitive.Popup
            aria-label="Friends"
            className={cn(
              "chunky fixed top-3 right-3 bottom-4 z-50 flex w-[min(25rem,calc(100vw-1.5rem))] flex-col overflow-hidden text-sm outline-none",
              "shadow-[0_6px_0_var(--color-edge),0_24px_60px_rgb(0_0_0/0.35)]",
              "transition-[translate,opacity] duration-[280ms] ease-[var(--ease-out)] data-starting-style:translate-x-[calc(100%+1rem)] data-ending-style:translate-x-[calc(100%+1rem)] data-ending-style:duration-200 motion-reduce:data-starting-style:translate-x-0 motion-reduce:data-starting-style:opacity-0 motion-reduce:data-ending-style:translate-x-0 motion-reduce:data-ending-style:opacity-0",
            )}
          >
            <Sheet me={me} onJoin={startJoin} />
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </Dialog>
      {join.confirm}
      {invited.confirm}
    </>
  );
}

/** Live news worth a toast while the sheet isn't showing it. */
function toastFor(e: FriendsEvent, names: (uuid: string) => string | undefined) {
  const live = getLive();
  if (e.kind === "invite") {
    const where = e.invite.server ?? inviteTarget(e.invite)?.address ?? "their game";
    toast.success(`${e.invite.fromName} invited you`, `Join them on ${where} from Friends.`);
  } else if (e.kind === "message" && !(live.open && live.chat === e.message.from)) {
    const name = names(e.message.from);
    if (name) toast.success(name, e.message.text);
  }
}

function Sheet({
  me,
  onJoin,
}: {
  me: FriendsMe | undefined;
  onJoin: (address: string, pack: string | null, fromInvite: boolean) => void;
}) {
  const live = useFriendsLive();
  const signedIn = me?.state === "signed_in" ? me : null;
  const list = useQuery({ ...friendsQueries.list(signedIn?.uuid ?? ""), enabled: !!signedIn });
  const settings = useQuery({
    ...friendsQueries.settings(signedIn?.uuid ?? ""),
    enabled: !!signedIn,
  });
  const chatWith = list.data?.friends.find((f) => f.uuid === live.chat) ?? null;

  // ?friends=<name>: straight into that chat once the list is in.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !startChat || !list.data) return;
    started.current = true;
    const f = list.data.friends.find((x) => x.name.toLowerCase() === startChat?.toLowerCase());
    if (f) friendsPanel.chat(f.uuid);
  }, [list.data]);

  if (signedIn && chatWith) {
    return <FriendChat me={signedIn.uuid} friend={chatWith} onJoin={onJoin} />;
  }

  return (
    <>
      <header className="chunky-head flex items-start justify-between gap-3 pr-4">
        <div className="min-w-0">
          <DialogPrimitive.Title className="display text-3xl leading-none">
            Friends
          </DialogPrimitive.Title>
          {signedIn && (
            <p className="mt-2 flex items-center gap-2 text-muted-foreground">
              <SelfDot status={live.self} appearOffline={settings.data?.appearOffline} />
              <span className="truncate">{selfLine(live.self, settings.data)}</span>
              {live.connection === "offline" && (
                <span className="pixel-label shrink-0 text-warn-text">Reconnecting</span>
              )}
            </p>
          )}
        </div>
        <DialogPrimitive.Close
          render={<Button variant="ghost" size="icon-sm" aria-label="Close friends" />}
        >
          <X />
        </DialogPrimitive.Close>
      </header>
      {!me ? (
        <div className="flex-1" />
      ) : me.state === "offline" ? (
        <OfflineNote />
      ) : me.state === "signed_out" ? (
        <SignInNote uuid={me.uuid} />
      ) : (
        <FriendsBody
          me={me.uuid}
          list={list.data}
          loading={list.isPending}
          error={list.error ? message(list.error) : null}
          self={live.self}
          invites={live.invites}
          unread={live.unread}
          onJoin={onJoin}
        />
      )}
    </>
  );
}

function SelfDot({ status, appearOffline }: { status: SelfStatus; appearOffline?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2.5 shrink-0 rounded-[2px]",
        appearOffline
          ? "bg-muted-foreground/45"
          : status.state === "in_game"
            ? "bg-primary"
            : "bg-ok",
      )}
    />
  );
}

function Note({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-start gap-3 p-6">
      <span className="grid size-11 place-items-center rounded-md bg-sunken text-muted-foreground [&_svg]:size-5">
        {icon}
      </span>
      <h3 className="display text-xl leading-tight">{title}</h3>
      {children}
    </div>
  );
}

function OfflineNote() {
  const navigate = useNavigate();
  return (
    <Note icon={<WifiOff />} title="Friends need a Microsoft account">
      <p className="text-muted-foreground">
        Add yours in Settings to see friends, chat and join each other's games.
      </p>
      <Button
        variant="secondary"
        onClick={() => {
          friendsPanel.close();
          void navigate(settingsLink("account"));
        }}
      >
        Open Settings
      </Button>
    </Note>
  );
}

function SignInNote({ uuid }: { uuid: string }) {
  const client = useQueryClient();
  const signIn = useMutation({
    mutationFn: () => signInToSwoop(client, uuid),
    onError: (e) => toast.error("Couldn't sign in", message(e)),
  });
  return (
    <Note icon={<LogIn />} title="Sign in to Swoop">
      <p className="text-muted-foreground">
        Friends use your Microsoft account. Mojang confirms it's you; your password and login never
        reach Swoop.
      </p>
      <Button onClick={() => signIn.mutate()} disabled={signIn.isPending}>
        <LogIn /> {signIn.isPending ? "Signing in…" : "Sign in"}
      </Button>
    </Note>
  );
}

function FriendsBody({
  me,
  list,
  loading,
  error,
  self,
  invites,
  unread,
  onJoin,
}: {
  me: string;
  list: FriendList | undefined;
  loading: boolean;
  error: string | null;
  self: SelfStatus;
  invites: PartyInvite[];
  unread: Record<string, number>;
  onJoin: (address: string, pack: string | null, fromInvite: boolean) => void;
}) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState<{ friend: Friend; action: "remove" | "block" } | null>(
    null,
  );
  const refresh = () => client.invalidateQueries({ queryKey: friendsQueries.list(me).queryKey });

  const add = useMutation({
    mutationFn: (n: string) => friends.add(me, n),
    onSuccess: (r) => {
      setName("");
      toast.success(
        r.state === "accepted" ? `You and ${r.name} are friends` : `Request sent to ${r.name}`,
      );
      void refresh();
    },
    onError: (e) => toast.error("Couldn't add them", message(e)),
  });
  const act = useMutation({
    mutationFn: ({ uuid, action }: { uuid: string; action: Parameters<typeof friends.act>[2] }) =>
      friends.act(me, uuid, action),
    onSuccess: () => {
      setConfirm(null);
      void refresh();
    },
    onError: (e) => toast.error("Couldn't do that", message(e)),
  });
  const invite = useMutation({
    mutationFn: (f: Friend) => friends.invite(me, f.uuid),
    onSuccess: (_, f) => toast.success(`Invited ${f.name}`, "They'll see it in Swoop."),
    onError: (e) => toast.error("Couldn't send the invite", message(e)),
  });

  const myServer = self.state === "in_game" ? (self.server ?? null) : null;
  const groups = groupFriends(list?.friends ?? []);
  const requests = (list?.incoming.length ?? 0) + (list?.outgoing.length ?? 0);

  return (
    <>
      <div className="border-b border-rule px-5 py-4">
        <InputAction
          label="Add a friend by Minecraft name"
          placeholder="Add by Minecraft name"
          value={name}
          onChange={setName}
          onSubmit={() => add.mutate(name.trim())}
          busy={add.isPending}
          icon={<UserPlus />}
          action="Add"
          className="h-11"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-5">
        {invites.length > 0 && (
          <Section label="Invites" count={invites.length}>
            {invites.map((i) => (
              <InviteCard key={i.id} invite={i} onJoin={onJoin} />
            ))}
          </Section>
        )}
        {requests > 0 && list && (
          <Section label="Requests" count={requests}>
            {list.incoming.map((p) => (
              <PersonRow key={p.uuid} person={p} detail="Wants to be friends">
                <Button
                  size="sm"
                  onClick={() => act.mutate({ uuid: p.uuid, action: "accept" })}
                  disabled={act.isPending}
                >
                  <Check /> Accept
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Decline ${p.name}`}
                  onClick={() => act.mutate({ uuid: p.uuid, action: "decline" })}
                  disabled={act.isPending}
                >
                  <X />
                </Button>
              </PersonRow>
            ))}
            {list.outgoing.map((p) => (
              <PersonRow key={p.uuid} person={p} detail={`Request sent · ${ago(p.since)}`}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => act.mutate({ uuid: p.uuid, action: "cancel" })}
                  disabled={act.isPending}
                >
                  Cancel
                </Button>
              </PersonRow>
            ))}
          </Section>
        )}
        {loading ? (
          <div className="flex flex-col gap-2 px-2 pt-2" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-14 rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <p className="px-3 py-6 text-muted-foreground">{error}</p>
        ) : list && list.friends.length === 0 ? (
          <div className="px-3 py-8">
            <p className="font-bold">No friends yet</p>
            <p className="mt-1 text-muted-foreground">
              Add someone by their Minecraft name. They need Swoop with a Microsoft account too.
            </p>
          </div>
        ) : (
          GROUPS.map(({ state, label }) =>
            groups[state].length === 0 ? null : (
              <Section key={state} label={label} count={groups[state].length}>
                {groups[state].map((f) => (
                  <FriendRow
                    key={f.uuid}
                    friend={f}
                    unread={unread[f.uuid] ?? 0}
                    myServer={myServer}
                    onJoin={(server) => onJoin(server, null, false)}
                    onInvite={() => invite.mutate(f)}
                    onRemove={() => setConfirm({ friend: f, action: "remove" })}
                    onBlock={() => setConfirm({ friend: f, action: "block" })}
                  />
                ))}
              </Section>
            ),
          )
        )}
        {list && list.blocked.length > 0 && (
          <details className="group/blocked mt-4 px-2">
            <summary className="pixel-label cursor-pointer rounded-sm px-1 py-1 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45">
              Blocked · {list.blocked.length}
            </summary>
            <div className="mt-1 flex flex-col">
              {list.blocked.map((p) => (
                <PersonRow key={p.uuid} person={p} detail={`Blocked ${ago(p.since)} ago`}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => act.mutate({ uuid: p.uuid, action: "unblock" })}
                  >
                    Unblock
                  </Button>
                </PersonRow>
              ))}
            </div>
          </details>
        )}
      </div>
      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent>
          {confirm && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {confirm.action === "remove"
                    ? `Remove ${confirm.friend.name}?`
                    : `Block ${confirm.friend.name}?`}
                </DialogTitle>
                <DialogDescription>
                  {confirm.action === "remove"
                    ? "You stop seeing each other's status and can't message. You can add them again later."
                    : "They're removed from your friends, can't message you or send requests, and stop seeing your status. Your messages with them are deleted. They aren't told."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ uuid: confirm.friend.uuid, action: confirm.action })}
                >
                  {confirm.action === "remove" ? "Remove" : "Block"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Section({
  label,
  count,
  children,
}: {
  label: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className="mb-3">
      <h3 className="pixel-label px-3 pt-2 pb-1.5">
        {label} · {count}
      </h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

function PersonRow({
  person,
  detail,
  children,
}: {
  person: Person;
  detail: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 rounded-lg px-2 py-2">
      <FriendHead uuid={person.uuid} skin={person.skin} size={36} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-extrabold">{person.name}</p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </li>
  );
}

function InviteCard({
  invite,
  onJoin,
}: {
  invite: PartyInvite;
  onJoin: (address: string, pack: string | null, fromInvite: boolean) => void;
}) {
  const target = inviteTarget(invite);
  return (
    <li className="mx-1 mb-1 flex items-center gap-3 rounded-lg bg-brand-wash px-3 py-2.5">
      <FriendHead uuid={invite.from} size={36} ringClass="ring-brand-wash" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-extrabold">{invite.fromName} invited you</p>
        <p className="truncate text-xs text-muted-foreground">
          {target?.address ?? "Their game"} · {ago(invite.at)}
        </p>
      </div>
      {target && (
        <Button
          size="sm"
          onClick={() => {
            friendsPanel.dismissInvite(invite.id);
            onJoin(target.address, target.pack, true);
          }}
        >
          Join
        </Button>
      )}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Dismiss ${invite.fromName}'s invite`}
        onClick={() => friendsPanel.dismissInvite(invite.id)}
      >
        <X />
      </Button>
    </li>
  );
}

function FriendRow({
  friend,
  unread,
  myServer,
  onJoin,
  onInvite,
  onRemove,
  onBlock,
}: {
  friend: Friend;
  unread: number;
  myServer: string | null;
  onJoin: (server: string) => void;
  onInvite: () => void;
  onRemove: () => void;
  onBlock: () => void;
}) {
  const p = friend.presence;
  const canInvite = myServer !== null && p.state !== "offline" && p.server !== myServer;
  const server = p.state === "in_game" ? p.server : null;
  // One list for the right-click menu and the "…" button; Join has its own button on the row.
  const entries: MenuList = [
    server && {
      label: "Join",
      icon: <LogIn />,
      primary: true,
      onSelect: () => onJoin(server),
    },
    myServer && {
      label: "Invite to my server",
      icon: <Send />,
      disabled: p.state === "offline",
      onSelect: onInvite,
    },
    {
      label: "Message",
      icon: <MessageSquare />,
      onSelect: () => friendsPanel.chat(friend.uuid),
    },
    "separator",
    { label: "Remove friend…", icon: <UserMinus />, onSelect: onRemove },
    { label: "Block…", icon: <Ban />, destructive: true, onSelect: onBlock },
  ];
  return (
    <ContextMenu
      entries={entries}
      label={friend.name}
      render={
        <li className="group/friend flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-sunken focus-within:bg-sunken data-popup-open:bg-sunken" />
      }
    >
      <FriendHead
        uuid={friend.uuid}
        skin={friend.skin}
        state={p.state}
        ringClass="ring-raised group-hover/friend:ring-sunken group-focus-within/friend:ring-sunken"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate font-extrabold",
            p.state === "offline" && "text-muted-foreground",
          )}
        >
          {friend.name}
        </p>
        <p
          className={cn(
            "truncate text-xs",
            p.state === "in_game" ? "text-foreground/80" : "text-muted-foreground",
          )}
        >
          {statusLine(p)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {p.state === "in_game" && p.server ? (
          <Button size="sm" onClick={() => onJoin(p.server as string)}>
            Join
          </Button>
        ) : canInvite ? (
          <Button size="sm" variant="secondary" onClick={onInvite}>
            Invite
          </Button>
        ) : null}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={
            unread ? `Message ${friend.name}, ${unread} unread` : `Message ${friend.name}`
          }
          className="relative"
          onClick={() => friendsPanel.chat(friend.uuid)}
        >
          <MessageSquare />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-[4px] bg-primary px-1 font-pixel text-[0.6875rem] leading-none text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
        <ActionMenu
          entries={entries}
          label={`More for ${friend.name}`}
          sideOffset={6}
          render={<Button size="icon-sm" variant="ghost" tip={false} />}
        />
      </div>
    </ContextMenu>
  );
}
