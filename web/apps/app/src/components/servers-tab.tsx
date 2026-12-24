// An instance's multiplayer server list: the list the game's Multiplayer screen shows
// (servers.dat). Add, edit, remove and reorder; Play joins one straight away. The game
// writes this file while it runs, so changes wait until it's closed.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Pencil,
  Play,
  Plus,
  Server as ServerIcon,
  Trash2,
} from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { Card } from "@/components/card";
import { Empty, Rows } from "@/components/instance-files";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { playFailed, power, powerQueries, type Server } from "@/lib/power";
import { call, type Instance } from "@/lib/swoop";

const PACKS: { value: "ask" | "yes" | "no"; label: string }[] = [
  { value: "ask", label: "Ask each time" },
  { value: "yes", label: "Use them" },
  { value: "no", label: "Don't use them" },
];
const toPack = (a: boolean | null) => (a === null ? "ask" : a ? "yes" : "no");
const fromPack = (v: string) => (v === "yes" ? true : v === "no" ? false : null);
const PACK_SHORT: Record<string, string> = {
  ask: "Resource packs: ask",
  yes: "Resource packs: on",
  no: "Resource packs: off",
};

/** A row being edited: its place and address when it was shown, or null for a new one. */
type Editing = { index: number; server: Server } | { index: null; server: null };

export function ServersTab({ inst, running }: { inst: Instance; running: boolean }) {
  const qc = useQueryClient();
  const servers = useQuery(powerQueries.servers(inst.name));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<{ index: number; server: Server } | null>(null);
  const refresh = () =>
    qc.invalidateQueries({ queryKey: powerQueries.servers(inst.name).queryKey });
  const failed = (what: string) => (e: Error) => {
    toast.error(what, e.message);
    void refresh();
  };
  const move = useMutation({
    mutationFn: ({ index, server, to }: { index: number; server: Server; to: number }) =>
      power("server_move", { name: inst.name, index, address: server.address, to }),
    onSuccess: () => void refresh(),
    onError: failed("Couldn't move it"),
  });
  const remove = useMutation({
    mutationFn: ({ index, server }: { index: number; server: Server }) =>
      power("server_remove", { name: inst.name, index, address: server.address }),
    onSuccess: () => {
      setRemoving(null);
      void refresh();
    },
    onError: failed("Couldn't remove it"),
  });
  const play = useMutation({
    mutationFn: (address: string) => call("play", { name: inst.name, server: address }),
    onError: (e) => playFailed(e, inst.name),
  });

  const list = servers.data ?? [];
  /** A server's right-click menu: the row's buttons, plus copying its address. */
  const serverMenu = (s: Server, i: number): MenuList => [
    {
      label: "Play",
      icon: <Play />,
      disabled: running || play.isPending,
      onSelect: () => play.mutate(s.address),
    },
    {
      label: "Copy address",
      icon: <Copy />,
      onSelect: () =>
        void navigator.clipboard
          .writeText(s.address)
          .then(() => toast.success("Address copied", s.address))
          .catch(() => toast.error("Couldn't copy the address")),
    },
    "separator",
    {
      label: "Edit…",
      icon: <Pencil />,
      disabled: running,
      onSelect: () => setEditing({ index: i, server: s }),
    },
    {
      label: "Move up",
      icon: <ArrowUp />,
      disabled: running || i === 0 || move.isPending,
      onSelect: () => move.mutate({ index: i, server: s, to: i - 1 }),
    },
    {
      label: "Move down",
      icon: <ArrowDown />,
      disabled: running || i === list.length - 1 || move.isPending,
      onSelect: () => move.mutate({ index: i, server: s, to: i + 1 }),
    },
    "separator",
    {
      label: "Remove…",
      icon: <Trash2 />,
      shortcut: "delete",
      destructive: true,
      disabled: running,
      onSelect: () => setRemoving({ index: i, server: s }),
    },
  ];
  return (
    <Card
      title="Servers"
      subtitle={
        running
          ? "Close the game to change this list; the game saves its own copy while it runs."
          : "The game's Multiplayer list for this instance."
      }
      actions={
        <Button
          variant="secondary"
          size="sm"
          disabled={running}
          onClick={() => setEditing({ index: null, server: null })}
        >
          <Plus /> Add server
        </Button>
      }
      bodyClassName="p-3"
    >
      {servers.isPending && <Rows />}
      {servers.isError && (
        <p role="alert" className="p-2 text-sm text-danger-text">
          Couldn't read the server list: {servers.error.message}
        </p>
      )}
      {!servers.isPending && !servers.isError && list.length === 0 && (
        <Empty
          icon={<ServerIcon />}
          text="No servers yet. Add one here, or in game from Multiplayer."
        />
      )}
      <ol className="flex flex-col gap-1" aria-label="Servers">
        {list.map((s, i) => (
          <ContextMenu
            // biome-ignore lint/suspicious/noArrayIndexKey: the list may hold the same server twice; its place is what the commands use
            key={`${i}:${s.address}`}
            entries={serverMenu(s, i)}
            label={s.name || s.address}
            render={
              <li
                style={{ "--i": i } as CSSProperties}
                className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-muted/60 data-popup-open:bg-muted/60"
              />
            }
          >
            <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-sunken">
              {s.icon ? (
                <img src={s.icon} alt="" className="size-full [image-rendering:pixelated]" />
              ) : (
                <ServerIcon className="size-5 text-muted-foreground" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{s.name || s.address}</p>
              <p className="truncate text-xs text-muted-foreground">
                <span className="selectable font-mono">{s.address}</span> ·{" "}
                {PACK_SHORT[toPack(s.accept_textures)]}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Move ${s.name} up`}
                disabled={running || i === 0 || move.isPending}
                onClick={() => move.mutate({ index: i, server: s, to: i - 1 })}
              >
                <ArrowUp />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Move ${s.name} down`}
                disabled={running || i === list.length - 1 || move.isPending}
                onClick={() => move.mutate({ index: i, server: s, to: i + 1 })}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Edit ${s.name}`}
                disabled={running}
                onClick={() => setEditing({ index: i, server: s })}
              >
                <Pencil />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${s.name}`}
                disabled={running}
                onClick={() => setRemoving({ index: i, server: s })}
              >
                <Trash2 />
              </Button>
              <Button
                size="sm"
                className="ml-1"
                aria-label={`Play on ${s.name}`}
                disabled={running || play.isPending}
                onClick={() => play.mutate(s.address)}
              >
                <Play /> Play
              </Button>
            </div>
          </ContextMenu>
        ))}
      </ol>
      <ServerDialog
        inst={inst}
        editing={editing}
        onClose={() => setEditing(null)}
        onDone={() => void refresh()}
      />
      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removing?.server.name}?</DialogTitle>
            <DialogDescription>
              It's taken off this instance's server list. Nothing on the server changes; you can add
              it again any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing)}
            >
              Remove server
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function ServerDialog({
  inst,
  editing,
  onClose,
  onDone,
}: {
  inst: Instance;
  editing: Editing | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [pack, setPack] = useState("ask");
  useEffect(() => {
    setName(editing?.server?.name ?? "");
    setAddress(editing?.server?.address ?? "");
    setPack(toPack(editing?.server?.accept_textures ?? null));
  }, [editing]);
  const save = useMutation({
    mutationFn: () => {
      const acceptTextures = fromPack(pack);
      if (!editing || editing.index === null)
        return power("server_add", { name: inst.name, serverName: name, address, acceptTextures });
      return power("server_edit", {
        name: inst.name,
        index: editing.index,
        address: editing.server.address,
        newName: name,
        newAddress: address,
        acceptTextures,
      });
    },
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  const isNew = !editing || editing.index === null;
  const valid = address.trim().length > 0 && !/\s/.test(address.trim());
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(o) => {
        if (!o) {
          save.reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? "Add a server" : `Edit ${editing?.server?.name}`}</DialogTitle>
          <DialogDescription>As it appears in the game's Multiplayer list.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save.mutate();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="server-name">Name</Label>
            <Input
              id="server-name"
              value={name}
              placeholder="Minecraft Server"
              maxLength={128}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="server-address">Address</Label>
            <Input
              id="server-address"
              value={address}
              placeholder="play.example.net"
              autoFocus={isNew}
              spellCheck={false}
              autoCapitalize="off"
              maxLength={255}
              onChange={(e) => setAddress(e.target.value)}
              className="font-mono"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="server-packs">Server resource packs</Label>
            <select
              id="server-packs"
              value={pack}
              onChange={(e) => setPack(e.target.value)}
              className="h-10 rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
            >
              {PACKS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {save.error && (
            <p role="alert" className="text-sm text-danger-text">
              {save.error.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || save.isPending}>
              {isNew ? "Add server" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
