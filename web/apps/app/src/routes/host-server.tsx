// One hosted server's basics: console, files, players, backups and which Swoop features
// its players get. Each is a thin view over Raptr's own protocol methods (nothing is
// reimplemented here); everything else is "Open in Raptr".
import type { Event, Methods } from "@raptr/protocol";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  CornerLeftUp,
  Crown,
  Download,
  File,
  FileText,
  Folder,
  History,
  LogIn,
  Play,
  Plus,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserMinus,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { InputAction } from "@/components/input-action";
import { useJoin } from "@/components/join";
import { PixelArt } from "@/components/pixel";
import { ProgressBar } from "@/components/progress";
import { Segmented } from "@/components/segmented";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  BEACON_CONFIG,
  BEACON_JAR,
  COMMONLY_DISABLED,
  FABRIC_BEACON_CONFIG,
  FABRIC_BEACON_JAR,
  MODULE_GROUPS,
  readDisabled,
  readDisabledJson,
  writeDisabled,
  writeDisabledJson,
} from "@/lib/beacon";
import { cn } from "@/lib/cn";
import { ICONS } from "@/lib/icons";
import { parseLine } from "@/lib/mc-format";
import { raptr, uploadFile, useHost, useRaptrEvents } from "@/lib/raptr";
import { call } from "@/lib/swoop";
import { hostQueries, SharePanel, type Status, stateText, stateTone } from "@/routes/host";

export type ServerTab = "console" | "files" | "players" | "backups" | "features";
export interface ServerSearch {
  tab?: ServerTab;
}

const TABS: { value: ServerTab; label: string }[] = [
  { value: "console", label: "Console" },
  { value: "files", label: "Files" },
  { value: "players", label: "Players" },
  { value: "backups", label: "Backups" },
  { value: "features", label: "Client features" },
];

export function HostServer() {
  const { id } = useParams({ from: "/host/$id" });
  const search = useSearch({ from: "/host/$id" });
  const navigate = useNavigate();
  const client = useQueryClient();
  const connection = useHost();
  const ready = connection.kind === "ready";
  const status = useQuery({ ...hostQueries.status(id), enabled: ready });
  const tab: ServerTab = search.tab ?? "console";
  const [sharing, setSharing] = useState(false);
  const join = useJoin();

  useRaptrEvents(
    (e: Event) => {
      if ((e.type === "state" || e.type === "players") && e.id === id)
        void client.invalidateQueries({ queryKey: hostQueries.status(id).queryKey });
      if (e.type === "server_deleted" && e.id === id) void navigate({ to: "/host" });
    },
    { servers: [id], console: false, stats: false },
    ready,
  );

  const s = status.data;
  const state = s?.state ?? "stopped";
  const on = state === "running" || state === "starting";
  const power = useMutation({
    mutationFn: (action: "start" | "stop" | "restart") => raptr.call(action, { id }),
    onSuccess: () => client.invalidateQueries({ queryKey: hostQueries.status(id).queryKey }),
    onError: (e) => toast.error("Couldn't do that", e.message),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header
        data-tauri-drag-region="deep"
        className="flex flex-wrap items-center gap-4 px-8 pt-12 pb-6"
      >
        <Link
          to="/host"
          aria-label="Back"
          className={buttonVariants({ variant: "secondary", size: "icon" })}
        >
          <ArrowLeft />
        </Link>
        <span className="grid size-14 place-items-center rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)]">
          <PixelArt
            art={(s?.modpack ? ICONS.potion : ICONS.server)?.art ?? { rows: [], palette: {} }}
            className="size-10"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="display truncate text-4xl leading-none">{s?.name ?? id}</h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="chip flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", stateTone[state])} />
              {stateText[state]}
            </span>
            {s?.modpack
              ? `${s.modpack.title} ${s.modpack.version_number}`
              : s && `${s.recipe_name} ${s.version}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={on ? "secondary" : "default"}
            disabled={!s || power.isPending || state === "installing" || state === "stopping"}
            onClick={() => power.mutate(on ? "stop" : "start")}
          >
            {on ? <Square /> : <Play />} {on ? "Stop" : "Start"}
          </Button>
          <Button
            variant="secondary"
            disabled={state !== "running" || power.isPending}
            onClick={() => power.mutate("restart")}
          >
            <RotateCcw /> Restart
          </Button>
          {state === "running" && s?.port != null && (
            <Button
              variant="secondary"
              disabled={join.busy}
              onClick={() =>
                join.start(
                  `localhost:${s.port}`,
                  s.modpack ? `modrinth:${s.modpack.version_id}` : null,
                )
              }
            >
              <LogIn /> Join
            </Button>
          )}
          <Button variant="secondary" onClick={() => setSharing(true)} disabled={!s}>
            <Share2 /> Share
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-6 px-8 pb-10">
        <Segmented
          label="Section"
          value={tab}
          onChange={(t) => void navigate({ to: "/host/$id", params: { id }, search: { tab: t } })}
          options={TABS}
        />
        {!s ? (
          <p className="text-muted-foreground">
            {status.isError ? status.error.message : "Loading…"}
          </p>
        ) : tab === "console" ? (
          <ConsoleTab status={s} />
        ) : tab === "files" ? (
          <FilesTab id={id} />
        ) : tab === "players" ? (
          <PlayersTab status={s} />
        ) : tab === "backups" ? (
          <BackupsTab status={s} />
        ) : (
          <FeaturesTab status={s} />
        )}
      </div>
      {join.confirm}
      {sharing && s && <SharePanel server={s} status={s} onClose={() => setSharing(false)} />}
    </div>
  );
}

// ---------- console ----------

function ConsoleTab({ status }: { status: Status }) {
  const id = status.id;
  const [live, setLive] = useState<{ seq: number; text: string }[]>([]);
  const [command, setCommand] = useState("");
  const tail = useQuery({
    queryKey: ["host", "console", id],
    queryFn: () => raptr.call("console_tail", { id, lines: 500 }),
    staleTime: 0,
  });
  useRaptrEvents(
    (e) => {
      if (e.type === "console" && e.id === id)
        setLive((l) => [...l, { seq: e.line.seq, text: e.line.text }].slice(-1500));
    },
    { servers: [id], console: true, stats: false },
  );
  const send = useMutation({
    mutationFn: (c: string) => raptr.call("send_command", { id, command: c }),
    onSuccess: () => setCommand(""),
    onError: (e) => toast.error("Couldn't send that", e.message),
  });
  // The tail, then live lines it doesn't already have.
  const last = tail.data?.lines.at(-1)?.seq ?? 0;
  const lines = [
    ...(tail.data?.lines ?? []),
    ...live.filter((l) => l.seq === 0 || l.seq > last),
  ].slice(-1500);

  return (
    <div className="flex min-h-[28rem] flex-1 flex-col gap-4">
      <ColorConsole lines={lines.map((l) => l.text)} />
      <InputAction
        label="Command"
        placeholder={
          status.takes_commands ? "say Hello from Swoop" : "This server doesn't take commands"
        }
        value={command}
        onChange={setCommand}
        onSubmit={() => command.trim() && send.mutate(command.trim().replace(/^\//, ""))}
        action="Send"
        disabled={status.state !== "running" || !status.takes_commands}
        busy={send.isPending}
        mono
      />
    </div>
  );
}

/** The console on the dark terminal surface, with Minecraft and ANSI colours. Follows new
 *  lines until scrolled up; then "Jump to latest" brings it back. */
function ColorConsole({ lines }: { lines: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever lines change
  useEffect(() => {
    const el = box.current;
    if (el && follow) el.scrollTop = el.scrollHeight;
  }, [lines, follow]);
  return (
    <div className="relative flex min-h-0 flex-1">
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
        }}
        className="selectable min-h-0 flex-1 overflow-auto rounded-lg bg-terminal p-4 font-mono text-xs leading-5 text-terminal-text"
      >
        {lines.length === 0 ? (
          <p className="text-terminal-dim">The server's console shows here once it starts.</p>
        ) : (
          lines.map((line, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: console lines are append-only
            <div key={i} className="break-all whitespace-pre-wrap">
              {parseLine(line).map((run, j) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: runs of one fixed line
                  key={j}
                  style={run.color ? { color: run.color } : undefined}
                  className={cn(
                    run.bold && "font-bold",
                    run.italic && "italic",
                    run.underline && "underline",
                    run.strike && "line-through",
                    !run.color && /\b(ERROR|FATAL)\b|Exception/.test(line) && "text-danger-text",
                    !run.color && /\bWARN\b/.test(line) && "text-warn-text",
                  )}
                >
                  {run.text}
                </span>
              ))}
            </div>
          ))
        )}
      </div>
      {!follow && (
        <Button
          size="sm"
          className="absolute right-4 bottom-4"
          onClick={() => {
            setFollow(true);
            const el = box.current;
            if (el) el.scrollTop = el.scrollHeight;
          }}
        >
          <ArrowDown /> Jump to latest
        </Button>
      )}
    </div>
  );
}

// ---------- files ----------

const sizeFormat = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 ** 2
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1024 ** 2).toFixed(1)} MB`;

function FilesTab({ id }: { id: string }) {
  const client = useQueryClient();
  const [path, setPath] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [trash, setTrash] = useState<string | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const listing = useQuery({
    queryKey: ["host", "files", id, path],
    queryFn: () => raptr.call("list_files", { id, path }),
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["host", "files", id] });
  const entries = [...(listing.data ?? [])].sort(
    (a, b) => Number(b.is_dir) - Number(a.is_dir) || a.name.localeCompare(b.name),
  );
  const crumbs = path ? path.split("/") : [];

  const upload = async (file: globalThis.File) => {
    const target = path ? `${path}/${file.name}` : file.name;
    const exists = entries.some((e) => e.name === file.name);
    if (exists && !window.confirm(`Replace ${file.name}?`)) return;
    setUploading(0);
    try {
      await uploadFile(id, target, new Uint8Array(await file.arrayBuffer()), {
        overwrite: exists,
        onProgress: setUploading,
      });
      toast.success(`Uploaded ${file.name}`);
      await refresh();
    } catch (e) {
      toast.error("Couldn't upload it", String(e));
    } finally {
      setUploading(null);
    }
  };

  if (open) return <FileEditor id={id} path={open} onClose={() => setOpen(null)} />;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-1 font-mono text-sm">
          <button type="button" className="hover:text-brand" onClick={() => setPath("")}>
            server
          </button>
          {crumbs.map((c, i) => (
            <span key={crumbs.slice(0, i + 1).join("/")} className="flex items-center gap-1">
              /
              <button
                type="button"
                className="hover:text-brand"
                onClick={() => setPath(crumbs.slice(0, i + 1).join("/"))}
              >
                {c}
              </button>
            </span>
          ))}
        </span>
      }
      actions={
        <>
          <input
            ref={picker}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => picker.current?.click()}
            disabled={uploading !== null}
          >
            <Upload /> Upload
          </Button>
        </>
      }
      bodyClassName="p-2"
    >
      {uploading !== null && <ProgressBar value={uploading} className="mx-2 mb-2" />}
      <div className="flex max-h-[28rem] flex-col overflow-y-auto">
        {path && (
          <Row
            icon={<CornerLeftUp className="size-4" />}
            name=".."
            onOpen={() => setPath(crumbs.slice(0, -1).join("/"))}
          />
        )}
        {listing.isPending && <p className="p-3 text-sm text-muted-foreground">Loading…</p>}
        {listing.isError && <p className="p-3 text-sm text-danger-text">{listing.error.message}</p>}
        {entries.map((e) => (
          <Row
            key={e.path}
            icon={
              e.is_dir ? (
                <Folder className="size-4 text-brand" />
              ) : /\.(txt|properties|ya?ml|json|toml|cfg|conf|log|md|ini|sh)$/i.test(e.name) ? (
                <FileText className="size-4" />
              ) : (
                <File className="size-4" />
              )
            }
            name={e.name}
            meta={e.is_dir ? "" : sizeFormat(e.size ?? 0)}
            onOpen={() => (e.is_dir ? setPath(e.path) : setOpen(e.path))}
            onDelete={() => setTrash(e.path)}
          />
        ))}
        {listing.data?.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">Empty folder.</p>
        )}
      </div>
      {trash && (
        <Confirm
          title={`Delete ${trash.split("/").at(-1)}?`}
          body="It goes to Raptr's trash for 7 days, so it can come back."
          action="Delete"
          onCancel={() => setTrash(null)}
          onConfirm={async () => {
            await raptr.call("delete_file", { id, path: trash, confirm: true });
            setTrash(null);
            await refresh();
          }}
        />
      )}
    </Card>
  );
}

function Row({
  icon,
  name,
  meta,
  onOpen,
  onDelete,
}: {
  icon: ReactNode;
  name: string;
  meta?: string;
  onOpen: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="group flex items-center gap-2 rounded-sm hover:bg-muted">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        {icon}
        <span className="truncate font-mono">{name}</span>
        {meta && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{meta}</span>}
      </button>
      {onDelete && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${name}`}
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}

function FileEditor({ id, path, onClose }: { id: string; path: string; onClose: () => void }) {
  const client = useQueryClient();
  const file = useQuery({
    queryKey: ["host", "file", id, path],
    queryFn: () => raptr.call("read_file", { id, path }),
    staleTime: 0,
  });
  const [text, setText] = useState<string | null>(null);
  const content = text ?? file.data?.content ?? "";
  const changed = text !== null && text !== file.data?.content;
  const save = useMutation({
    mutationFn: () =>
      raptr.call("write_file", {
        id,
        path,
        content,
        expected_modified: file.data?.modified ?? null,
      }),
    onSuccess: async () => {
      toast.success(`Saved ${path.split("/").at(-1)}`, "Restart the server for it to take effect.");
      setText(null);
      await client.invalidateQueries({ queryKey: ["host", "file", id, path] });
    },
    onError: (e) => toast.error("Couldn't save it", e.message),
  });
  return (
    <Card
      title={<span className="font-mono text-sm">{path}</span>}
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <ArrowLeft /> Files
          </Button>
          <Button size="sm" onClick={() => save.mutate()} disabled={!changed || save.isPending}>
            <Save /> Save
          </Button>
        </>
      }
      bodyClassName="p-0"
    >
      {file.isPending ? (
        <p className="p-6 text-sm text-muted-foreground">Opening…</p>
      ) : file.isError ? (
        <p className="p-6 text-sm text-danger-text">{file.error.message}</p>
      ) : file.data?.binary ? (
        <p className="p-6 text-sm text-muted-foreground">
          This isn't a text file. Upload a new one to replace it, or edit it in Raptr.
        </p>
      ) : (
        <textarea
          aria-label={path}
          value={content}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          className="selectable block h-[28rem] w-full resize-none rounded-b-xl bg-terminal p-4 font-mono text-xs leading-5 text-terminal-text outline-none"
        />
      )}
    </Card>
  );
}

// ---------- players ----------

type PlayerAction = Methods["player_action"]["params"]["action"];

function PlayersTab({ status }: { status: Status }) {
  const id = status.id;
  const client = useQueryClient();
  const players = useQuery({
    queryKey: ["host", "players", id],
    queryFn: () => raptr.call("players_list", { id }),
    refetchInterval: 10_000,
  });
  const [name, setName] = useState("");
  const act = useMutation({
    mutationFn: ({ action, player }: { action: PlayerAction; player?: string }) =>
      raptr.call("player_action", { id, action, player: player ?? null }),
    onSuccess: async (r) => {
      toast.success(r.message);
      await client.invalidateQueries({ queryKey: ["host", "players", id] });
    },
    onError: (e) => toast.error("Couldn't do that", e.message),
  });
  const p = players.data;
  const isOp = (n: string) => p?.ops.some((o) => o.name.toLowerCase() === n.toLowerCase());

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Online" subtitle={p ? `${p.online_count} of ${p.max}` : undefined}>
        {!p?.running ? (
          <p className="text-sm text-muted-foreground">Start the server to see who's on.</p>
        ) : p.online.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody's on right now.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {p.online.map((n) => (
              <li key={n} className="flex items-center gap-3 rounded-lg bg-sunken p-3">
                <span className="flex-1 truncate font-bold">{n}</span>
                {isOp(n) && <Crown className="size-4 text-brand" aria-label="Operator" />}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => act.mutate({ action: isOp(n) ? "deop" : "op", player: n })}
                >
                  <Crown /> {isOp(n) ? "Remove op" : "Make op"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => act.mutate({ action: "kick", player: n })}
                >
                  <UserMinus /> Kick
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card
        title="Whitelist"
        subtitle={p?.whitelist_on ? "Only these players can join." : "Off: anyone can join."}
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={!p}
            onClick={() =>
              act.mutate({ action: p?.whitelist_on ? "whitelist_off" : "whitelist_on" })
            }
          >
            <ShieldCheck /> {p?.whitelist_on ? "Turn off" : "Turn on"}
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <InputAction
            label="Player name"
            placeholder="Player name"
            value={name}
            onChange={setName}
            onSubmit={() => {
              act.mutate({ action: "whitelist_add", player: name.trim() });
              setName("");
            }}
            action={
              <>
                <Plus /> Add
              </>
            }
          />
          <ul className="flex flex-col gap-1">
            {p?.whitelist.map((w) => (
              <li
                key={w.name}
                className="flex items-center gap-2 rounded-sm px-2 py-1 hover:bg-muted"
              >
                <span className="flex-1 truncate font-mono text-sm">{w.name}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${w.name}`}
                  onClick={() => act.mutate({ action: "whitelist_remove", player: w.name })}
                >
                  <Ban />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}

// ---------- backups ----------

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function BackupsTab({ status }: { status: Status }) {
  const id = status.id;
  const client = useQueryClient();
  const backups = useQuery({
    queryKey: ["host", "backups", id],
    queryFn: () => raptr.call("backups_list", { id }),
  });
  const overview = useQuery({
    queryKey: ["host", "backups-overview", id],
    queryFn: () => raptr.call("backups_overview", { id }),
  });
  const [label, setLabel] = useState("");
  const [restoring, setRestoring] = useState<string | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["host", "backups", id] });
  const create = useMutation({
    mutationFn: () => raptr.call("backup_create", { id, label: label.trim() || null }),
    onSuccess: async () => {
      toast.success("Backed up");
      setLabel("");
      await refresh();
    },
    onError: (e) => toast.error("Couldn't back it up", e.message),
  });
  const o = overview.data;

  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Back up now"
        subtitle={
          o
            ? o.every_hours
              ? `Automatic every ${o.every_hours} h${o.next ? `, next ${when(o.next)}` : ""}. Keeps the last ${o.keep.last}.`
              : "Automatic backups are off. Turn them on in Raptr."
            : undefined
        }
      >
        <div className="flex flex-wrap gap-3">
          <Input
            aria-label="Note"
            placeholder="A note, if you like: before the end fight"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={80}
            className="min-w-60 flex-1"
          />
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            <History /> {create.isPending ? "Backing up…" : "Back up now"}
          </Button>
        </div>
      </Card>
      <Card title="Backups" bodyClassName="p-2">
        {backups.isPending && <p className="p-3 text-sm text-muted-foreground">Loading…</p>}
        {backups.data?.length === 0 && (
          <p className="p-3 text-sm text-muted-foreground">No backups yet.</p>
        )}
        <ul className="flex flex-col">
          {backups.data?.map((b) => (
            <li
              key={b.name}
              className="flex items-center gap-3 rounded-sm px-3 py-2 hover:bg-muted"
            >
              <History className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{b.label ?? when(b.created)}</span>
                <span className="text-xs text-muted-foreground">
                  {b.label ? `${when(b.created)} · ` : ""}
                  {sizeFormat(b.size)}
                  {b.automatic ? " · automatic" : ""}
                </span>
              </span>
              <Button variant="secondary" size="sm" onClick={() => setRestoring(b.name)}>
                <Download /> Restore
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      {restoring && (
        <Confirm
          title="Restore this backup?"
          body={`${status.name}'s files are replaced with the backup (the current ones are backed up first).${status.state === "running" ? " The server stops first." : ""}`}
          action="Restore"
          onCancel={() => setRestoring(null)}
          onConfirm={async () => {
            if (status.state !== "stopped" && status.state !== "crashed") {
              await raptr.call("stop", { id });
              for (let i = 0; i < 120; i++) {
                const s = await raptr.call("server_status", { id });
                if (s.state === "stopped" || s.state === "crashed") break;
                await new Promise((r) => setTimeout(r, 1000));
              }
            }
            await raptr.call("backup_restore", { id, name: restoring, confirm: true });
            toast.success("Restored", "Start the server when you're ready.");
            setRestoring(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

// ---------- client features ----------

const PLUGIN_SERVER = /paper|purpur|spigot|bukkit/i;
const FABRIC_SERVER = /fabric/i;

/** How the beacon goes onto a server: Paper's plugin, or the Fabric server mod. */
interface BeaconKind {
  /** Folder the jar goes in. */
  dir: string;
  jar: string;
  config: string;
  isBeacon: (file: string) => boolean;
  read: (text: string | null) => string[];
  write: (text: string | null, ids: string[]) => string;
  /** The jar's bytes (bundled in the desktop app). */
  bytes: () => Promise<Uint8Array>;
  /** What it needs alongside it on the server. */
  prepare?: (id: string, files: string[]) => Promise<void>;
  /** "plugin" or "mod", for the words on screen. */
  noun: string;
}

const PAPER_BEACON: BeaconKind = {
  dir: "plugins",
  jar: BEACON_JAR,
  config: BEACON_CONFIG,
  isBeacon: (f) => /^swoop-beacon.*\.jar$/i.test(f),
  read: readDisabled,
  write: writeDisabled,
  bytes: async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    return new Uint8Array(await invoke<ArrayBuffer>("beacon_plugin"));
  },
  noun: "plugin",
};

function fabricBeacon(version: string): BeaconKind {
  return {
    dir: "mods",
    jar: FABRIC_BEACON_JAR,
    config: FABRIC_BEACON_CONFIG,
    isBeacon: (f) => /^swoop-beacon-fabric.*\.jar$/i.test(f),
    read: readDisabledJson,
    write: writeDisabledJson,
    bytes: async () => {
      const { invoke } = await import("@tauri-apps/api/core");
      return new Uint8Array(await invoke<ArrayBuffer>("beacon_fabric_mod", { version }));
    },
    // The Fabric beacon needs Fabric API; most Fabric servers have it already.
    prepare: async (id, files) => {
      if (!files.some((f) => /^fabric-api.*\.jar$/i.test(f)))
        await raptr.call("addons_install", { id, kind: "mod", project: "fabric-api" });
    },
    noun: "mod",
  };
}

function FeaturesTab({ status }: { status: Status }) {
  const id = status.id;
  const client = useQueryClient();
  const serverType = `${status.recipe} ${status.recipe_name}`;
  const takesPlugins = status.addon_kinds.includes("plugin") && PLUGIN_SERVER.test(serverType);
  const isFabric = status.addon_kinds.includes("mod") && FABRIC_SERVER.test(serverType);
  const fabricSupported = useQuery({
    queryKey: ["beacon-fabric", status.version],
    queryFn: () => call("beacon_fabric_supported", { version: status.version }),
    enabled: isFabric && !takesPlugins,
  });
  const kind: BeaconKind | null = takesPlugins
    ? PAPER_BEACON
    : isFabric && fabricSupported.data
      ? fabricBeacon(status.version)
      : null;
  const files = useQuery({
    queryKey: ["host", "files", id, kind?.dir],
    queryFn: () => raptr.call("list_files", { id, path: kind?.dir ?? "" }).catch(() => []),
    enabled: kind !== null,
  });
  const fileNames = files.data?.map((f) => f.name) ?? [];
  const installed = kind !== null && fileNames.some(kind.isBeacon);
  const config = useQuery({
    queryKey: ["host", "file", id, kind?.config],
    queryFn: () => raptr.call("read_file", { id, path: kind?.config ?? "" }).catch(() => null),
    enabled: installed,
    staleTime: 0,
  });
  // The beacon writes its config when the server starts with it: look again then.
  const { refetch } = config;
  useEffect(() => {
    if (status.state === "running") void refetch();
  }, [status.state, refetch]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const saved = kind?.read(config.data?.content ?? null) ?? [];
  const disabled = picked ?? saved;
  const changed = picked !== null && picked.join() !== saved.join();

  const install = useMutation({
    mutationFn: async () => {
      if (!kind) return;
      await kind.prepare?.(id, fileNames);
      await uploadFile(id, kind.jar, await kind.bytes(), { overwrite: true });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["host", "files", id] });
      toast.success(
        `Swoop ${kind?.noun ?? "plugin"} added`,
        status.state === "running"
          ? "Restart the server to turn it on."
          : "It starts with the server.",
      );
    },
    onError: (e) => toast.error(`Couldn't add the ${kind?.noun ?? "plugin"}`, e.message),
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!kind) return;
      await raptr.call("write_file", {
        id,
        path: kind.config,
        content: kind.write(config.data?.content ?? null, disabled),
        expected_modified: config.data?.modified ?? null,
      });
      if (status.state === "running")
        await raptr.call("send_command", { id, command: "swoop reload" });
    },
    onSuccess: async () => {
      setPicked(null);
      await client.invalidateQueries({ queryKey: ["host", "file", id, kind?.config] });
      toast.success(
        "Saved",
        status.state === "running" ? "Players get the change straight away." : undefined,
      );
    },
    onError: (e) => toast.error("Couldn't save", e.message),
  });

  if (isFabric && !takesPlugins && fabricSupported.isPending)
    return <p className="text-muted-foreground">Checking…</p>;
  if (!kind)
    return (
      <Card
        title={isFabric ? "Not on this version yet" : "Needs a Paper or Fabric server"}
        className="max-w-2xl"
      >
        <p className="text-sm text-muted-foreground">
          {isFabric
            ? `Turning Swoop features off works through a small server mod, made so far for Fabric 26.4 and 1.20.1. This server runs Fabric ${status.version}.`
            : `Turning Swoop features off works through a small Paper plugin or Fabric mod. This server runs ${status.recipe_name ?? status.recipe}.`}
        </p>
      </Card>
    );
  if (files.isPending) return <p className="text-muted-foreground">Checking {kind.dir}…</p>;
  if (!installed)
    return (
      <Card title="Choose what Swoop players can use here" className="max-w-2xl">
        <div className="flex flex-col items-start gap-4">
          <p className="text-sm text-muted-foreground">
            Add the Swoop {kind.noun} to this server so it can turn features like zoom or fullbright
            off for Swoop players. Other players aren't affected.
            {kind.prepare && !fileNames.some((f) => /^fabric-api.*\.jar$/i.test(f))
              ? " Fabric API comes with it."
              : ""}
          </p>
          <Button onClick={() => install.mutate()} disabled={install.isPending}>
            <Plus /> {install.isPending ? "Adding…" : `Add the Swoop ${kind.noun}`}
          </Button>
        </div>
      </Card>
    );

  const toggle = (m: string) =>
    setPicked(disabled.includes(m) ? disabled.filter((d) => d !== m) : [...disabled, m]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted-foreground">
          Turned-off features show as "Disabled by server" in Swoop, for everyone on this server.
          {!config.data &&
            ` The ${kind.noun} writes its settings the first time the server starts.`}
        </p>
        <Button
          variant="secondary"
          onClick={() => setPicked([...new Set([...disabled, ...COMMONLY_DISABLED])])}
        >
          PvP preset
        </Button>
        <Button onClick={() => save.mutate()} disabled={!changed || save.isPending}>
          <Save /> Save
        </Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {MODULE_GROUPS.map((g) => (
          <Card key={g.title} title={g.title} bodyClassName="flex flex-col gap-1 p-3">
            {g.modules.map((m) => {
              const off = disabled.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  role="switch"
                  aria-checked={!off}
                  onClick={() => toggle(m.id)}
                  className="flex items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45"
                >
                  <span className={cn(off && "text-muted-foreground line-through")}>{m.name}</span>
                  <span
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-sm transition-colors duration-200",
                      off ? "bg-sunken" : "bg-primary",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-1 left-1 size-3 rounded-[2px] transition-[translate,background-color] duration-200",
                        off ? "translate-x-0 bg-foreground" : "translate-x-4 bg-primary-foreground",
                      )}
                    />
                  </span>
                </button>
              );
            })}
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---------- shared ----------

function Confirm({
  title,
  body,
  action,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  action: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const run = useMutation({
    mutationFn: onConfirm,
    onError: (e) => toast.error(`Couldn't ${action.toLowerCase()}`, e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending ? `${action}…` : action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
