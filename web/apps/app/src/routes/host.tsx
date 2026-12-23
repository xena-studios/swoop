// Host: servers for friends, powered by Raptr (the one place the app names it). Every call
// goes to Raptr's engine through lib/raptr.ts; servers made here are Raptr servers, so the
// Raptr app shows them too, with its backups, files and other machines.
import type { Event, Methods } from "@raptr/protocol";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Copy,
  Cpu,
  ExternalLink,
  Globe,
  House,
  LogIn,
  Play,
  Plus,
  Power,
  RefreshCw,
  Settings2,
  Share2,
  Square,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Card, ScreenTitle } from "@/components/card";
import { InputAction } from "@/components/input-action";
import { useJoin } from "@/components/join";
import { PixelArt } from "@/components/pixel";
import { ProgressBar } from "@/components/progress";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { ICONS } from "@/lib/icons";
import {
  type HostHello,
  host,
  inviteLink,
  raptr,
  stopHosting,
  useHost,
  useRaptrEvents,
} from "@/lib/raptr";
import { call } from "@/lib/swoop";
// Raptr's logo exactly as Raptr ships it (assets/brand/BRAND.md, "Powered by Raptr").
import raptrOnDark from "../../../../../assets/brand/third-party/raptr-logo-on-dark.svg";
import raptrOnLight from "../../../../../assets/brand/third-party/raptr-logo-on-light.svg";

export type Summary = Methods["list_servers"]["result"][number];
export type Status = Methods["server_status"]["result"];
type ServerState = Summary["state"];
type Stats = { cpu: number | null; memory: number | null };

/** Host lists Minecraft Java servers; Raptr's others stay in the Raptr app. */
const JAVA = "Minecraft: Java Edition";

const ready = async () => {
  await host.ensure();
  return raptr;
};

export const hostQueries = {
  servers: () =>
    queryOptions({
      queryKey: ["host", "servers"],
      queryFn: async () => (await ready()).call("list_servers"),
    }),
  status: (id: string) =>
    queryOptions({
      queryKey: ["host", "status", id],
      queryFn: async () => (await ready()).call("server_status", { id }),
    }),
  network: (id: string) =>
    queryOptions({
      queryKey: ["host", "network", id],
      queryFn: async () => (await ready()).call("network_info", { id }),
    }),
  playit: () =>
    queryOptions({
      queryKey: ["host", "playit"],
      queryFn: async () => (await ready()).call("playit_account"),
    }),
};

export function HostScreen() {
  const state = useHost();
  const client = useQueryClient();
  const isReady = state.kind === "ready";
  const servers = useQuery({ ...hostQueries.servers(), enabled: isReady });
  const [stats, setStats] = useState<Record<string, Stats>>({});

  // Keep the cards live from the engine's events, rather than polling.
  useRaptrEvents(
    (e: Event) => {
      switch (e.type) {
        case "servers_changed":
        case "server_deleted":
          void client.invalidateQueries({ queryKey: ["host", "servers"] });
          break;
        case "state":
          client.setQueryData(hostQueries.servers().queryKey, (list) =>
            list?.map((s) => (s.id === e.id ? { ...s, state: e.state } : s)),
          );
          void client.invalidateQueries({ queryKey: ["host", "status", e.id] });
          break;
        case "players":
          client.setQueryData(hostQueries.servers().queryKey, (list) =>
            list?.map((s) => (s.id === e.id ? { ...s, players: e.players } : s)),
          );
          break;
        case "stats":
          setStats((m) => ({ ...m, [e.id]: { cpu: e.cpu_percent, memory: e.memory_mb } }));
          break;
      }
    },
    { console: false },
    isReady,
  );

  const java = servers.data?.filter((s) => s.game === JAVA) ?? [];
  const running = servers.data?.filter((s) => !OFF.includes(s.state)).length ?? 0;
  const others = (servers.data?.length ?? 0) - java.length;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ScreenTitle
        title="Host a server"
        actions={
          isReady && (
            <div className="flex flex-wrap items-center gap-3">
              {state.hello.guest === "swoop" && <StopHosting running={running} />}
              {java.length > 0 && (
                <Link to="/host/new" className={buttonVariants({ size: "lg" })}>
                  <Plus /> New server
                </Link>
              )}
            </div>
          )
        }
      >
        Your own server for friends, one click from the game.
      </ScreenTitle>
      <div className="flex flex-col gap-6 px-8 pb-10">
        {state.kind === "stopped" ? (
          <Stopped />
        ) : state.kind === "error" ? (
          <Problem message={state.message} />
        ) : !isReady || servers.isPending ? (
          <Starting started={state.kind === "ready" && state.hello.started} />
        ) : servers.isError ? (
          <Problem message={servers.error.message} />
        ) : java.length === 0 ? (
          <Empty />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-6">
            {java.map((s) => (
              <ServerCard key={s.id} server={s} stats={stats[s.id]} />
            ))}
          </div>
        )}
        <RaptrFooter hello={isReady ? state.hello : null} others={others} />
      </div>
    </div>
  );
}

// ---------- states ----------

function Starting({ started }: { started: boolean }) {
  return (
    <Card bodyClassName="flex items-center gap-4 p-8" className="max-w-2xl">
      <RefreshCw className="size-6 animate-spin text-brand motion-reduce:animate-none" />
      <div>
        <p className="font-extrabold">{started ? "Starting Raptr…" : "Connecting to Raptr…"}</p>
        <p className="text-sm text-muted-foreground">
          Raptr runs your servers in the background, even with Swoop closed.
        </p>
      </div>
    </Card>
  );
}

/** Server states that use no resources. */
const OFF: ServerState[] = ["stopped", "crashed", "install_failed"];

/** Stop every server and Swoop's copy of Raptr. Only shown when Swoop started Raptr: the
 *  Raptr app's engine, or someone's own `raptr serve`, is theirs to stop. */
function StopHosting({ running }: { running: number }) {
  const [confirm, setConfirm] = useState(false);
  const stop = useMutation({
    mutationFn: stopHosting,
    onSuccess: () => {
      setConfirm(false);
      toast.success("Hosting stopped", "Your servers and worlds are kept for next time.");
    },
    onError: (e) => toast.error("Couldn't stop hosting", e.message),
  });
  return (
    <>
      <Button variant="secondary" size="lg" onClick={() => setConfirm(true)}>
        <Power /> Stop hosting
      </Button>
      <Dialog open={confirm} onOpenChange={(o) => !stop.isPending && setConfirm(o)}>
        <DialogContent className="sm:max-w-md" showCloseButton={!stop.isPending}>
          <DialogHeader>
            <DialogTitle>Stop hosting?</DialogTitle>
            <DialogDescription>
              {running > 0
                ? `${running} server${running === 1 ? " stops" : "s stop"} (worlds are saved first), then Raptr closes. Friends playing get disconnected.`
                : "Raptr closes. Nothing is running right now."}{" "}
              Your servers stay here for next time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={stop.isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => stop.mutate()} disabled={stop.isPending}>
              <Power /> {stop.isPending ? "Stopping…" : "Stop hosting"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Stopped() {
  return (
    <Card bodyClassName="flex flex-col items-start gap-4 p-8" className="max-w-2xl">
      <p className="font-extrabold">Hosting is off</p>
      <p className="text-sm text-muted-foreground">
        Raptr isn't running, so your servers are off. They're kept for next time.
      </p>
      <Button onClick={() => void host.ensure().catch(() => {})}>
        <Play /> Host again
      </Button>
    </Card>
  );
}

function Problem({ message }: { message: string }) {
  return (
    <Card bodyClassName="flex flex-col items-start gap-4 p-8" className="max-w-2xl">
      <p className="font-extrabold">Couldn't reach Raptr</p>
      <p className="selectable text-sm text-muted-foreground">{message}</p>
      <Button variant="secondary" onClick={() => void host.ensure().catch(() => {})}>
        <RefreshCw /> Try again
      </Button>
    </Card>
  );
}

function Empty() {
  return (
    <section className="chunky relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-brand/15 blur-3xl" />
      <div className="relative flex flex-col items-start gap-6 p-10 md:flex-row md:items-center">
        <span className="grid size-28 shrink-0 place-items-center rounded-xl bg-sunken shadow-[0_6px_0_var(--color-edge)]">
          <PixelArt art={ICONS.server?.art ?? { rows: [], palette: {} }} className="size-20" />
        </span>
        <div className="flex flex-col gap-3">
          <h2 className="display text-4xl leading-none">
            Play with <span className="text-muted-foreground">friends</span>
          </h2>
          <p className="max-w-lg text-muted-foreground">
            Host a server in a click: a modpack, the version you play, or plain Paper. Share one
            link and Swoop sets up your friends' games to match.
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link to="/host/new" className={buttonVariants({ size: "lg" })}>
              <Plus /> Host a server
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function RaptrFooter({ hello, others }: { hello: HostHello | null; others: number }) {
  const open = useMutation({
    mutationFn: async () => {
      if (hello?.window) {
        await raptr.call("show_window");
        return "shown" as const;
      }
      const result = await call("open_raptr_app");
      if (result !== "launched") {
        await call("open_url", { url: "https://raptr.dev/download/" });
        return "download" as const;
      }
      return "launched" as const;
    },
    onSuccess: (r) => {
      if (r === "launched")
        toast.success("Opening Raptr", "It takes your servers over: they restart for a moment.");
    },
    onError: (e) => toast.error("Couldn't open Raptr", e.message),
  });
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sunken/70 p-5">
      <div className="flex items-center gap-4">
        <div role="img" aria-label="Powered by Raptr" className="flex shrink-0 flex-col gap-1.5">
          <span className="pixel-label">Powered by</span>
          <img
            src={raptrOnLight}
            alt=""
            width={134}
            height={24}
            className="h-6 w-auto dark:hidden"
          />
          <img
            src={raptrOnDark}
            alt=""
            width={134}
            height={24}
            className="hidden h-6 w-auto dark:block"
          />
        </div>
        <p className="max-w-md text-sm text-muted-foreground">
          Backups, files, schedules and running servers on another computer are in the Raptr app.
          {others > 0 && ` It also has ${others} other server${others === 1 ? "" : "s"}.`}
        </p>
      </div>
      <Button variant="secondary" onClick={() => open.mutate()} disabled={open.isPending}>
        <ExternalLink /> Open in Raptr
      </Button>
    </footer>
  );
}

// ---------- a server ----------

export const stateText: Record<ServerState, string> = {
  installing: "Installing",
  install_failed: "Install failed",
  starting: "Starting",
  running: "Online",
  stopping: "Stopping",
  crashed: "Crashed",
  stopped: "Offline",
};

export const stateTone: Record<ServerState, string> = {
  installing: "bg-warn animate-pulse",
  install_failed: "bg-danger",
  starting: "bg-warn animate-pulse",
  running: "bg-ok",
  stopping: "bg-warn animate-pulse",
  crashed: "bg-danger",
  stopped: "bg-muted-foreground/50",
};

function ServerCard({ server, stats }: { server: Summary; stats?: Stats }) {
  const client = useQueryClient();
  const status = useQuery(hostQueries.status(server.id));
  const [panel, setPanel] = useState<"share" | "delete" | null>(null);
  const join = useJoin();
  const modpack = status.data?.modpack ?? null;
  const on = server.state === "running";
  const idle = server.state === "stopped" || server.state === "crashed";

  const power = useMutation({
    mutationFn: () =>
      on || server.state === "starting"
        ? raptr.call("stop", { id: server.id })
        : raptr.call("start", { id: server.id }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["host", "servers"] }),
    onError: (e) => toast.error(`Couldn't ${on ? "stop" : "start"} ${server.name}`, e.message),
  });

  const memory = stats?.memory ?? status.data?.memory_mb ?? null;
  return (
    <section className="chunky flex flex-col">
      <header className="chunky-head flex flex-wrap items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)]">
          <PixelArt
            art={(modpack ? ICONS.potion : ICONS.server)?.art ?? { rows: [], palette: {} }}
            className="size-10"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-extrabold">{server.name}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {modpack
              ? `${modpack.title} ${modpack.version_number}`
              : `${status.data?.recipe_name ?? server.recipe} ${server.version}`}
          </p>
        </div>
        <span className="chip flex shrink-0 items-center gap-1.5">
          <span className={cn("size-2 rounded-full", stateTone[server.state])} />
          {stateText[server.state]}
        </span>
      </header>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-3">
          <Fact icon={<Users className="size-3.5" />} label="Players">
            {on && server.players ? `${server.players.online}/${server.players.max}` : "—"}
          </Fact>
          <Fact icon={<Cpu className="size-3.5" />} label="Memory">
            {on && memory != null ? `${(memory / 1024).toFixed(1)} GB` : "—"}
          </Fact>
          <Fact icon={<House className="size-3.5" />} label="Port">
            {server.port ?? "—"}
          </Fact>
        </dl>
        {server.state === "installing" && (
          <div className="flex flex-col gap-1.5">
            <ProgressBar value={null} />
            <p className="text-xs text-muted-foreground">Downloading the server…</p>
          </div>
        )}
        {(server.state === "crashed" || server.state === "install_failed") &&
          (status.data?.diagnosis || status.data?.last_error) && (
            <div className="rounded-md bg-danger-wash p-3 text-sm text-danger-text">
              <p className="font-bold">
                {status.data.diagnosis?.title ?? "It stopped with an error"}
              </p>
              <p className="selectable mt-1 line-clamp-3 break-words">
                {status.data.diagnosis?.explanation ?? status.data.last_error}
              </p>
            </div>
          )}
        <div className="mt-auto flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap gap-2">
            <Button
              onClick={() => power.mutate()}
              disabled={
                power.isPending || server.state === "installing" || server.state === "stopping"
              }
              variant={on || server.state === "starting" ? "secondary" : "default"}
            >
              {on || server.state === "starting" ? (
                <>
                  <Square /> Stop
                </>
              ) : (
                <>
                  <Play /> Start
                </>
              )}
            </Button>
            {on && server.port != null && (
              <Button
                variant="secondary"
                disabled={join.busy}
                onClick={() =>
                  join.start(
                    `localhost:${server.port}`,
                    modpack ? `modrinth:${modpack.version_id}` : null,
                  )
                }
              >
                <LogIn /> Join
              </Button>
            )}
            <Button variant="secondary" onClick={() => setPanel("share")}>
              <Share2 /> Share
            </Button>
            <Link
              to="/host/$id"
              params={{ id: server.id }}
              className={buttonVariants({ variant: "secondary" })}
            >
              <Settings2 /> Manage
            </Link>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete"
            className="shrink-0"
            disabled={!idle && server.state !== "install_failed"}
            onClick={() => setPanel("delete")}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      {join.confirm}
      {panel === "share" && (
        <SharePanel server={server} status={status.data} onClose={() => setPanel(null)} />
      )}
      {panel === "delete" && <DeleteServer server={server} onClose={() => setPanel(null)} />}
    </section>
  );
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-sunken p-3">
      <dt className="pixel-label flex items-center gap-1.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 truncate text-base font-extrabold tabular-nums">{children}</dd>
    </div>
  );
}

// ---------- sharing ----------

export function SharePanel({
  server,
  status,
  onClose,
}: {
  server: Summary;
  status?: Status;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const network = useQuery({
    ...hostQueries.network(server.id),
    // While playit.gg sets the address up, look again every couple of seconds; after a
    // problem, now and then, since it can clear up on its own.
    refetchInterval: (q) => {
      const phase = q.state.data?.playit.phase;
      if (phase === "waiting" || phase === "connecting") return 2000;
      return phase === "problem" ? 10_000 : false;
    },
  });
  const account = useQuery({
    ...hostQueries.playit(),
    refetchInterval: (q) => (q.state.data?.state === "linking" ? 2000 : false),
  });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: hostQueries.network(server.id).queryKey });
    void client.invalidateQueries({ queryKey: hostQueries.playit().queryKey });
  };
  const link = useMutation({
    mutationFn: () => raptr.call("playit_link"),
    onSuccess: async (a) => {
      if (a.url) await call("open_url", { url: a.url });
      refresh();
    },
    onError: (e) => toast.error("Couldn't start playit.gg", e.message),
  });
  const share = useMutation({
    mutationFn: (on: boolean) =>
      on
        ? raptr.call("playit_share", { id: server.id, confirm: true })
        : raptr.call("playit_unshare", { id: server.id }),
    onSuccess: refresh,
    onError: (e) => toast.error("Couldn't change sharing", e.message),
  });

  const playit = network.data?.playit;
  const publicAddress = playit?.phase === "online" ? (playit.address ?? null) : null;
  const lan = network.data?.lan_address ?? status?.address ?? null;
  const shared = playit != null && playit.phase !== "off";
  const pack = status?.modpack?.version_id ?? null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Share {server.name}</DialogTitle>
          <DialogDescription>
            Friends with Swoop open the invite link: it installs{" "}
            {pack ? "the same modpack" : "the right version"} and joins. Anyone else pastes the
            address into Minecraft.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <ShareRow
            icon={<Globe className="size-4" />}
            title="Online"
            sub={
              publicAddress
                ? "Anyone with the address can join, through playit.gg."
                : playit?.phase === "problem"
                  ? "Sharing online isn't working right now."
                  : shared
                    ? (playit?.message ?? "Setting up the address…")
                    : "A public address without touching your router, through playit.gg (free)."
            }
          >
            {publicAddress ? (
              <div className="flex flex-col gap-2">
                <CopyField label="Address" value={publicAddress} />
                <CopyField label="Invite link" value={inviteLink(publicAddress, pack)} />
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => share.mutate(false)}
                  disabled={share.isPending}
                >
                  Stop sharing online
                </Button>
              </div>
            ) : account.data?.state !== "linked" ? (
              <Button onClick={() => link.mutate()} disabled={link.isPending}>
                {account.data?.state === "linking"
                  ? "Waiting for playit.gg…"
                  : "Set up online sharing"}
              </Button>
            ) : shared ? (
              <div className="flex flex-col gap-2">
                {playit?.phase === "problem" ? (
                  <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    {playit.message ?? "playit.gg couldn't give it an address."}
                  </p>
                ) : playit?.phase === "connecting" ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <RefreshCw className="size-4 animate-spin motion-reduce:animate-none" /> Getting
                    an address…
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {playit?.phase === "problem" && (
                    <Button size="sm" onClick={() => share.mutate(true)} disabled={share.isPending}>
                      <RefreshCw /> Try again
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => share.mutate(false)}
                    disabled={share.isPending}
                  >
                    Stop sharing online
                  </Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => share.mutate(true)} disabled={share.isPending}>
                <Globe /> Share online
              </Button>
            )}
          </ShareRow>
          <ShareRow
            icon={<House className="size-4" />}
            title="Same network"
            sub="For friends on your Wi-Fi."
          >
            {lan ? (
              <div className="flex flex-col gap-2">
                <CopyField label="Address" value={lan} />
                <CopyField label="Invite link" value={inviteLink(lan, pack)} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {network.isPending ? "Looking…" : "No network address yet."}
              </p>
            )}
          </ShareRow>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShareRow({
  icon,
  title,
  sub,
  children,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg bg-sunken p-4">
      <p className="flex items-center gap-2 font-extrabold">
        <span className="text-brand">{icon}</span>
        {title}
      </p>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">{sub}</p>
      {children}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <InputAction
      label={label}
      value={value}
      onChange={() => {}}
      onSubmit={() =>
        void navigator.clipboard
          .writeText(value)
          .then(() => toast.success(`${label} copied`))
          .catch(() => toast.error("Couldn't copy"))
      }
      action={
        <>
          <Copy /> Copy
        </>
      }
      mono
    />
  );
}

// ---------- deleting ----------

export function DeleteServer({ server, onClose }: { server: Summary; onClose: () => void }) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => raptr.call("delete_server", { id: server.id, confirm: true }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["host", "servers"] });
      toast.success(`${server.name} deleted`);
      onClose();
    },
    onError: (e) => toast.error("Couldn't delete it", e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {server.name}?</DialogTitle>
          <DialogDescription>
            Its folder and worlds are deleted. Backups stay in Raptr.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={() => remove.mutate()} disabled={remove.isPending}>
            <Trash2 /> Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
