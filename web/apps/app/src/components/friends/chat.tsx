// A chat with one friend, inside the Friends sheet: the last 50 messages (a week at most),
// new ones as they arrive, and a field to write. Join or invite from the header.

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, SendHorizontal, X } from "lucide-react";
import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FriendHead } from "@/components/friends/head";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { isCloudError } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import {
  type ChatMessage,
  type Friend,
  friends,
  friendsPanel,
  friendsQueries,
  statusLine,
  useFriendsLive,
} from "@/lib/friends";

const MAX = 500;

const time = (at: number) =>
  new Date(at * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const day = (at: number) => {
  const d = new Date(at * 1000);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};

/** Runs of messages from one side, minutes apart at most, under a day heading when the day
 *  changes. Exported for tests. */
export function groupMessages(
  list: ChatMessage[],
): { day: string | null; from: string; at: number; messages: ChatMessage[] }[] {
  const out: ReturnType<typeof groupMessages> = [];
  let lastDay = "";
  for (const m of list) {
    const d = day(m.at);
    const prev = out.at(-1);
    const sameDay = d === lastDay;
    if (prev && sameDay && prev.from === m.from && m.at - (prev.messages.at(-1)?.at ?? 0) < 300) {
      prev.messages.push(m);
      continue;
    }
    out.push({ day: sameDay ? null : d, from: m.from, at: m.at, messages: [m] });
    lastDay = d;
  }
  return out;
}

export function FriendChat({
  me,
  friend,
  onJoin,
}: {
  me: string;
  friend: Friend;
  onJoin: (address: string, pack: string | null, fromInvite: boolean) => void;
}) {
  const client = useQueryClient();
  const live = useFriendsLive();
  const history = useQuery(friendsQueries.messages(me, friend.uuid));
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const key = friendsQueries.messages(me, friend.uuid).queryKey;

  const send = useMutation({
    mutationFn: (t: string) => friends.send(me, friend.uuid, t),
    onMutate: (t) => {
      setText("");
      const pending: ChatMessage = {
        id: `pending_${Date.now()}`,
        from: me,
        to: friend.uuid,
        text: t,
        at: Math.floor(Date.now() / 1000),
        delivered: false,
      };
      client.setQueryData<ChatMessage[]>(key, (prev) => [...(prev ?? []), pending]);
      return { pending };
    },
    onSuccess: (m, _t, ctx) =>
      client.setQueryData<ChatMessage[]>(key, (prev) =>
        (prev ?? []).filter((x) => x.id !== m.id).map((x) => (x.id === ctx?.pending.id ? m : x)),
      ),
    onError: (e, t, ctx) => {
      client.setQueryData<ChatMessage[]>(key, (prev) =>
        (prev ?? []).filter((x) => x.id !== ctx?.pending.id),
      );
      setText(t);
      toast.error("Couldn't send", isCloudError(e) ? e.message : String(e));
    },
  });

  const messages = history.data ?? [];
  // Keep to the newest message as they come in.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && messages.length > 0) el.scrollTop = el.scrollHeight;
  }, [messages.length]);
  useEffect(() => {
    field.current?.focus();
  }, []);
  // Reading the chat clears its unread count.
  useEffect(() => {
    if (live.unread[friend.uuid]) friendsPanel.chat(friend.uuid);
  }, [live.unread, friend.uuid]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (t && [...t].length <= MAX && !send.isPending) send.mutate(t);
  };
  const p = friend.presence;
  const over = [...text].length > MAX;

  return (
    <>
      <header className="chunky-head flex items-center gap-3 py-3.5 pr-4 pl-3">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Back to friends"
          onClick={() => friendsPanel.chat(null)}
        >
          <ArrowLeft />
        </Button>
        <FriendHead uuid={friend.uuid} skin={friend.skin} state={p.state} size={36} />
        <div className="min-w-0 flex-1">
          <DialogPrimitive.Title className="truncate text-base font-extrabold">
            {friend.name}
          </DialogPrimitive.Title>
          <p className="truncate text-xs text-muted-foreground">{statusLine(p)}</p>
        </div>
        {p.state === "in_game" && p.server && (
          <Button size="sm" onClick={() => onJoin(p.server as string, null, false)}>
            Join
          </Button>
        )}
        <DialogPrimitive.Close
          render={<Button variant="ghost" size="icon-sm" aria-label="Close friends" />}
        >
          <X />
        </DialogPrimitive.Close>
      </header>
      <div
        ref={scroller}
        role="log"
        aria-label={`Messages with ${friend.name}`}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
      >
        {history.isPending ? null : messages.length === 0 ? (
          <p className="mx-auto mt-10 max-w-60 text-center text-muted-foreground">
            No messages yet. Messages stay for a week.
          </p>
        ) : (
          groupMessages(messages).map((g) => {
            const mine = g.from === me;
            return (
              <div key={g.messages[0]?.id} className="flex flex-col">
                {g.day && <p className="pixel-label my-3 text-center">{g.day}</p>}
                <div
                  className={cn("mb-2.5 flex flex-col gap-1", mine ? "items-end" : "items-start")}
                >
                  {g.messages.map((m, i) => (
                    <p
                      key={m.id}
                      className={cn(
                        "max-w-[85%] rounded-lg px-3 py-2 break-words whitespace-pre-wrap",
                        mine ? "bg-primary text-primary-foreground" : "bg-sunken text-foreground",
                        i === g.messages.length - 1 && (mine ? "rounded-br-sm" : "rounded-bl-sm"),
                        m.id.startsWith("pending_") && "opacity-60",
                      )}
                    >
                      {m.text}
                    </p>
                  ))}
                  <span className="px-1 text-[0.6875rem] text-muted-foreground">
                    {time(g.messages.at(-1)?.at ?? g.at)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
      <form onSubmit={submit} className="border-t border-rule p-3">
        {p.state === "offline" && (
          <p className="mb-2 px-1 text-xs text-muted-foreground">
            {friend.name} is offline. They'll get it when they're back.
          </p>
        )}
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Message {friend.name}</span>
            <textarea
              ref={field}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={`Message ${friend.name}`}
              aria-invalid={over || undefined}
              className="field-sizing-content block max-h-32 min-h-10 w-full resize-none rounded-md bg-sunken px-3.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/35 aria-invalid:ring-3 aria-invalid:ring-destructive/40"
            />
          </label>
          <Button
            type="submit"
            size="icon"
            aria-label="Send"
            disabled={!text.trim() || over || send.isPending}
          >
            <SendHorizontal />
          </Button>
        </div>
        {over && (
          <p className="mt-1.5 px-1 text-xs text-danger-text">
            {[...text].length - MAX} characters too long.
          </p>
        )}
      </form>
    </>
  );
}
