import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { friendsPanel, friendsQueries, useFriendsLive } from "@/lib/friends";

/** The rail's Friends button: opens the sheet; a count when something waits for you
 *  (requests, unread messages, invites). */
export function FriendsButton({
  className,
  children,
}: {
  className: string;
  children?: ReactNode;
}) {
  const live = useFriendsLive();
  const me = useQuery(friendsQueries.me());
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : "";
  const list = useQuery({ ...friendsQueries.list(uuid), enabled: !!uuid });
  const waiting =
    (list.data?.incoming.length ?? 0) +
    Object.values(live.unread).reduce((n, x) => n + x, 0) +
    live.invites.length;
  const playing = list.data?.friends.filter((f) => f.presence.state !== "offline").length ?? 0;
  return (
    <button
      type="button"
      aria-label={waiting ? `Friends, ${waiting} new` : "Friends"}
      aria-expanded={live.open}
      onClick={() => friendsPanel.toggle()}
      className={cn(className, live.open && "bg-raised text-foreground")}
    >
      <Users className="size-5" />
      {waiting > 0 ? (
        <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-[4px] bg-primary px-1 font-pixel text-[0.6875rem] leading-none text-primary-foreground shadow-[0_2px_0_var(--color-brand-edge)]">
          {waiting > 9 ? "9+" : waiting}
        </span>
      ) : playing > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 size-2 rounded-[2px] bg-ok ring-2 ring-sunken"
        />
      ) : null}
      {children}
    </button>
  );
}
