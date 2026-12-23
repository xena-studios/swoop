// Right-click menus for Play (routes/home.tsx): a news post and a recent server. They're here,
// ready to wrap around Play's rows; the chosen-instance chip uses InstanceContextMenu
// (components/instance-actions.tsx).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Play, X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { copyText, openPage } from "@/lib/help";
import type { NewsItem } from "@/lib/news";
import { queries } from "@/lib/queries";
import { call } from "@/lib/swoop";

/** A news post: open it in the browser, or copy its link. */
export function newsMenu(item: Pick<NewsItem, "url">): MenuList {
  return [
    {
      label: "Open in browser",
      icon: <ExternalLink />,
      shortcut: "open",
      onSelect: () => openPage(item.url),
    },
    { label: "Copy link", icon: <Copy />, onSelect: () => copyText(item.url, "Link") },
  ];
}

/** Right-click on a news post (wrap the post's button). */
export function NewsContextMenu({
  item,
  children,
  render,
}: {
  item: NewsItem;
  children?: ReactNode;
  render?: ReactElement;
}) {
  return (
    <ContextMenu entries={newsMenu(item)} label={item.title} render={render}>
      {children}
    </ContextMenu>
  );
}

/** Take a server off Play's recent list (the menu's Forget, and the row's ×). */
export function useForgetServer(address: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call("forget_server", { address }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queries.recentServers().queryKey }),
    onError: (e) => toast.error("Couldn't forget it", e.message),
  });
}

/** A recent server on Play: join it, copy its address, or forget it. */
export function useRecentServerMenu(address: string, onJoin: () => void, busy = false): MenuList {
  const forget = useForgetServer(address);
  return [
    { label: "Join", icon: <Play />, shortcut: "open", disabled: busy, onSelect: onJoin },
    { label: "Copy address", icon: <Copy />, onSelect: () => copyText(address, "Address") },
    "separator",
    {
      label: "Forget",
      icon: <X />,
      shortcut: "delete",
      destructive: true,
      onSelect: () => forget.mutate(),
    },
  ];
}

/** Right-click on a recent server (wrap the row in home.tsx's RecentServer). */
export function RecentServerContextMenu({
  address,
  onJoin,
  busy,
  children,
  render,
}: {
  address: string;
  onJoin: () => void;
  busy?: boolean;
  children?: ReactNode;
  render?: ReactElement;
}) {
  const entries = useRecentServerMenu(address, onJoin, busy);
  return (
    <ContextMenu entries={entries} label={address} render={render}>
      {children}
    </ContextMenu>
  );
}
