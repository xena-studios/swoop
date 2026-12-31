import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, KeyRound, LogOut, UserRound, WifiOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { refreshSwoop } from "@/lib/cloud";
import { cn } from "@/lib/cn";
import { powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call } from "@/lib/swoop";

/** A saved Microsoft account's menu: play as it, or remove it (with a check first). Settings'
 *  account list can use the same: `const menu = useAccountMenu(...)`, then
 *  `<ContextMenu entries={menu.entries}>` around each row and `{menu.dialogs}` once. */
export function useAccountMenu({
  name,
  active,
  onPlayAs,
}: {
  name: string;
  /** Playing as it now. */
  active: boolean;
  onPlayAs: () => void;
}): { entries: MenuList; dialogs: ReactNode } {
  const [confirm, setConfirm] = useState(false);
  const entries: MenuList = [
    { label: `Play as ${name}`, icon: <UserRound />, disabled: active, onSelect: onPlayAs },
    "separator",
    {
      label: "Remove account…",
      icon: <LogOut />,
      shortcut: "delete",
      destructive: true,
      onSelect: () => setConfirm(true),
    },
  ];
  const dialogs = (
    <RemoveAccountDialog name={name} open={confirm} onClose={() => setConfirm(false)} />
  );
  return { entries, dialogs };
}

/** "Remove {name}?": the check before Swoop forgets a Microsoft account. */
export function RemoveAccountDialog({
  name,
  open,
  onClose,
}: {
  name: string;
  open: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => call("remove_account", { name }),
    onSuccess: () => {
      onClose();
      void qc.invalidateQueries({ queryKey: queries.accounts().queryKey });
      refreshSwoop(qc);
      toast.success(`Removed ${name}`);
    },
    onError: (e) => toast.error("Couldn't remove the account", e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove {name}?</DialogTitle>
          <DialogDescription>
            It's signed out of Swoop on this computer. Your Minecraft account, friends and cosmetics
            aren't changed; sign in again to play as it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            Remove account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface Row {
  key: string;
  label: string;
  icon: ReactNode;
  on: boolean;
  pick: () => void;
  /** Microsoft accounts have a menu. */
  account?: string;
}

/** Switch who you play as: saved Microsoft accounts and offline names, one click each. */
export function AccountSwitch({ onSwitched }: { onSwitched?: () => void }) {
  const qc = useQueryClient();
  const accounts = useQuery(queries.accounts());
  const offline = useQuery(powerQueries.offline());
  const a = accounts.data;
  const choose = useMutation({
    mutationFn: (who: { msa: string } | { offline: string }) =>
      call("set_player", {
        offlineName: "offline" in who ? who.offline : (a?.offline_name ?? "Player"),
        activeAccount: "msa" in who ? who.msa : null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queries.accounts().queryKey });
      void qc.invalidateQueries({ queryKey: ["skins"] });
      onSwitched?.();
    },
    onError: (e) => toast.error("Couldn't switch", e.message),
  });
  if (!a) return null;
  const rows: Row[] = [
    ...a.accounts.map((x) => ({
      key: `msa:${x.uuid}`,
      label: x.name,
      icon: <KeyRound />,
      on: a.active_account === x.name,
      pick: () => choose.mutate({ msa: x.name }),
      account: x.name,
    })),
    ...(a.can_play_offline ? (offline.data ?? [a.offline_name]) : []).map((n) => ({
      key: `off:${n}`,
      label: n,
      icon: <WifiOff />,
      on: !a.active_account && a.offline_name === n,
      pick: () => choose.mutate({ offline: n }),
    })),
  ];
  if (rows.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Play as" className="flex flex-col gap-0.5">
      <p className="pixel-label mb-1">Play as</p>
      {rows.map((r) =>
        r.account ? (
          <AccountRow key={r.key} row={r} busy={choose.isPending} />
        ) : (
          <RowButton key={r.key} row={r} busy={choose.isPending} />
        ),
      )}
    </div>
  );
}

function AccountRow({ row, busy }: { row: Row; busy: boolean }) {
  const menu = useAccountMenu({
    name: row.account ?? row.label,
    active: row.on,
    onPlayAs: row.pick,
  });
  return (
    <>
      <ContextMenu entries={menu.entries} label={row.label}>
        <RowButton row={row} busy={busy} />
      </ContextMenu>
      {menu.dialogs}
    </>
  );
}

function RowButton({ row, busy }: { row: Row; busy: boolean }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: compact account choice
    <button
      type="button"
      role="radio"
      aria-checked={row.on}
      disabled={busy}
      onClick={row.pick}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-semibold transition-colors [&_svg]:size-3.5",
        row.on
          ? "bg-brand-wash [&_svg]:text-brand"
          : "hover:bg-muted [&_svg]:text-muted-foreground",
      )}
    >
      {row.icon}
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
      {row.on && <Check className="text-brand" />}
    </button>
  );
}
