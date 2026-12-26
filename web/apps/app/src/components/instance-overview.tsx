// An instance's first tab (docs/ux-plan.md §2, docs/instances.md): when it was last played,
// where it came from and whether that has an update, which Swoop layer it runs, joining a
// server, and the two next steps people look for: copying the setup and hosting it.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CopyPlus,
  ExternalLink,
  FolderDown,
  Gauge,
  RefreshCw,
  Server,
  Upload,
  Users,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Card } from "@/components/card";
import { InputAction } from "@/components/input-action";
import { TuneCard } from "@/components/tune-card";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { openPage } from "@/lib/help";
import { modpackQueries, files as nFiles, providerInfo } from "@/lib/modpacks";
import {
  addPerformanceMods,
  coreSwitchable,
  packQueries,
  packUpdate,
  setSwoopCore,
  sourceOf,
  swoopLayerOf,
  swoopMissingNote,
} from "@/lib/pack";
import { ago, playTime } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type Instance, wasCancelled } from "@/lib/swoop";

const SOURCE_LABEL = {
  swoop: "Swoop modpack",
  modrinth: "Modrinth modpack",
  vanilla: "Vanilla",
  import: "Imported",
  custom: "Custom",
} as const;

export function InstanceOverview({
  inst,
  running,
  onJoin,
}: {
  inst: Instance;
  running: boolean;
  onJoin: (address: string) => void;
}) {
  const navigate = useNavigate();
  const [server, setServer] = useState(inst.server ?? "");
  const recent = useQuery(queries.recentServers());
  const source = sourceOf(inst);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Fact label="Last played" value={inst.last_played ? ago(inst.last_played) : "Not yet"} />
        <Fact label="Played" value={playTime(inst.play_time_secs)} />
        <Fact
          label="Comes from"
          value={
            source === "modrinth" && (inst.modpack?.title || inst.pack)
              ? ((inst.modpack
                  ? `${inst.modpack.title} ${inst.modpack.version_number}`
                  : inst.pack) ?? SOURCE_LABEL.modrinth)
              : SOURCE_LABEL[source]
          }
        />
      </div>

      <TuneCard inst={inst} running={running} />

      <SourceCard inst={inst} running={running} />

      <Card title="Join a server" bodyClassName="flex flex-col gap-4 p-5">
        <InputAction
          label="Server address"
          value={server}
          onChange={setServer}
          onSubmit={() => onJoin(server.trim())}
          placeholder="play.example.net"
          action="Join"
          icon={<Server />}
          disabled={running}
          mono
        />
        {(recent.data?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-2">
            {recent.data?.slice(0, 4).map((a) => (
              <button
                key={a}
                type="button"
                disabled={running}
                onClick={() => onJoin(a)}
                className="press rounded-md bg-sunken px-3 py-1.5 font-mono text-xs font-semibold shadow-[0_3px_0_var(--color-edge)] outline-none transition-[background-color,translate,box-shadow] duration-100 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[3px] active:shadow-none disabled:opacity-50"
              >
                {a}
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <NextStep
          icon={<CopyPlus />}
          title="Copy this setup"
          body="The same mods, settings and keys on another version."
          onClick={() => void navigate({ to: "/instances/copy", search: { from: inst.name } })}
        />
        <NextStep
          icon={<Users />}
          title="Host this for friends"
          body="A server on this computer that matches this instance."
          onClick={() => void navigate({ to: "/host/new", search: { step: "instance" } })}
        />
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="chunky flex flex-col gap-1 p-4">
      <span className="pixel-label">{label}</span>
      <span className="truncate font-extrabold">{value}</span>
    </div>
  );
}

function NextStep({
  icon,
  title,
  body,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="chunky press group flex items-center gap-4 p-4 text-left outline-none transition-[translate,box-shadow] duration-200 ease-[var(--ease-out)] hover:-translate-y-0.5 hover:shadow-[0_8px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-150 [&_svg]:size-5"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-md bg-sunken text-brand">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">{title}</span>
        <span className="text-sm text-muted-foreground">{body}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-brand transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1" />
    </button>
  );
}

/** Where it came from: pack updates, the Swoop layer, and performance mods for Custom. */
function SourceCard({ inst, running }: { inst: Instance; running: boolean }) {
  const client = useQueryClient();
  const source = sourceOf(inst);
  const layer = swoopLayerOf(inst);
  const status = useQuery({ ...packQueries.status(inst.name), enabled: source === "swoop" });
  // Whether Swoop exists for this version and loader, from the jars the launcher ships.
  const avail = useQuery({
    ...packQueries.availability(inst.game_version, inst.loader),
    enabled: inst.loader !== "vanilla",
  });
  const missing = swoopMissingNote(inst, avail.data);
  const switchable = coreSwitchable(inst, avail.data);
  const refresh = () => client.invalidateQueries({ queryKey: queries.instances().queryKey });

  const update = useMutation({
    mutationFn: () => packUpdate(inst.name),
    onSuccess: async (r) => {
      await client.invalidateQueries({ queryKey: packQueries.status(inst.name).queryKey });
      if (r.problems.length) toast.error("Updated with problems", r.problems.join(" "));
      else toast.success("Updated", "Your own mods and settings were kept.");
    },
    onError: (e) => !wasCancelled(e) && toast.error("Couldn't update", e.message),
  });
  const core = useMutation({
    mutationFn: (on: boolean) => setSwoopCore(inst, on),
    onSuccess: refresh,
    onError: (e) => toast.error("Couldn't change Swoop Core", e.message),
  });
  const perf = useMutation({
    mutationFn: () => addPerformanceMods(inst.name),
    onSuccess: async (r) => {
      await client.invalidateQueries({ queryKey: ["content", inst.name] });
      if (r.added.length) toast.success("Added", r.added.join(", "));
      else toast.success("Nothing to add", "This instance already has them.");
      if (r.problems.length) toast.error("Some couldn't be added", r.problems.join(" "));
    },
    onError: (e) => toast.error("Couldn't add performance mods", e.message),
  });

  const fabricLike =
    inst.loader === "fabric" || inst.loader === "legacy-fabric" || inst.loader === "quilt";

  return (
    <Card
      title={
        inst.modpack?.provider
          ? `${providerInfo(inst.modpack.provider).label} modpack`
          : SOURCE_LABEL[source]
      }
      bodyClassName="flex flex-col divide-y p-0"
    >
      {source === "swoop" && (
        <Row
          title={
            status.data?.update_available
              ? "An update to the Swoop modpack is ready"
              : `Swoop modpack${status.data?.installed_revision ? ` r${status.data.installed_revision}` : ""}`
          }
          body={
            status.data?.update_available
              ? `${status.data.changes.join(", ") || "New versions of its mods"}. Your own mods and settings stay.`
              : "Swoop, its resource pack and performance mods. Updates keep what you've added."
          }
          action={
            status.data?.update_available ? (
              <Button onClick={() => update.mutate()} disabled={running || update.isPending}>
                <RefreshCw /> {update.isPending ? "Updating" : "Update"}
              </Button>
            ) : null
          }
        />
      )}
      {(source === "modrinth" || source === "import") && (
        <ModpackRows inst={inst} running={running} />
      )}
      {source === "vanilla" && (
        <Row title="Plain Minecraft" body="No mods, exactly as Mojang ships it." />
      )}
      {missing && <Row title="Swoop" body={`${missing}. This instance runs without it.`} />}
      {switchable && (
        <Row
          title="Swoop Core"
          body="Swoop's settings, server features and skins alongside your mods. It doesn't change gameplay. Takes effect next launch."
          action={
            <button
              type="button"
              role="switch"
              aria-checked={layer !== "off"}
              aria-label="Swoop Core"
              disabled={core.isPending}
              onClick={() => core.mutate(layer === "off")}
              className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              <span
                className={cn(
                  "relative block h-6 w-11 rounded-sm transition-colors duration-200",
                  layer !== "off" ? "bg-primary" : "bg-sunken",
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 left-1 size-4 rounded-[2px] transition-[translate,background-color] duration-200",
                    layer !== "off"
                      ? "translate-x-5 bg-primary-foreground"
                      : "translate-x-0 bg-foreground",
                  )}
                />
              </span>
            </button>
          }
        />
      )}
      {source === "custom" && fabricLike && inst.loader !== "legacy-fabric" && (
        <Row
          title="Performance mods"
          body="The same performance mods as the Swoop modpack for this version. Adds nothing you already have."
          action={
            <Button
              variant="secondary"
              onClick={() => perf.mutate()}
              disabled={running || perf.isPending}
            >
              <Gauge /> {perf.isPending ? "Adding" : "Add"}
            </Button>
          }
        />
      )}
      {source === "modrinth" && !switchable && (
        <Row
          title="As its author made it"
          body="Updates follow the pack's own releases and keep what you've added."
        />
      )}
      {source === "import" && !switchable && (
        <Row
          title="Imported"
          body="Brought in from another launcher with its worlds and settings."
        />
      )}
    </Card>
  );
}

/** A modpack from any site: its update, and files the player has to download themselves
 *  (CurseForge lets authors keep other apps from downloading their mods). */
function ModpackRows({ inst, running }: { inst: Instance; running: boolean }) {
  const client = useQueryClient();
  const status = useQuery(modpackQueries.status(inst.name));
  const picker = useRef<HTMLInputElement>(null);
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: modpackQueries.status(inst.name).queryKey }),
      client.invalidateQueries({ queryKey: queries.instances().queryKey }),
      client.invalidateQueries({ queryKey: ["content", inst.name] }),
    ]);
  const update = useMutation({
    mutationFn: () => call("modpack_update", { instance: inst.name }),
    onSuccess: async (r) => {
      await refresh();
      toast.success("Updated", r.notes.join(" ") || "Your own mods and settings were kept.");
    },
    onError: (e) => !wasCancelled(e) && toast.error("Couldn't update", e.message),
  });
  const added = async (r: { added: number; missing: number }) => {
    await refresh();
    if (r.added === 0) toast.error("None of those are the files this pack needs");
    else if (r.missing > 0) toast.success(`Added ${nFiles(r.added)}`, `${r.missing} still to go.`);
    else toast.success(`Added ${nFiles(r.added)}`, "The pack has everything it needs.");
  };
  const fromDownloads = useMutation({
    mutationFn: () => call("modpack_manual_add", { instance: inst.name, paths: [] }),
    onSuccess: added,
    onError: (e) => toast.error("Couldn't add them", e.message),
  });
  const fromPicker = useMutation({
    // One at a time, each file's bytes sent as they are (a mod can be large).
    mutationFn: async (list: File[]) => {
      let result = { added: 0, missing: 0 };
      for (const f of list) {
        const r = await call("modpack_manual_file", {
          instance: inst.name,
          file: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
        });
        result = { added: result.added + r.added, missing: r.missing };
      }
      return result;
    },
    onSuccess: added,
    onError: (e) => toast.error("Couldn't add them", e.message),
  });
  const s = status.data;
  if (!s) return null;
  const site = s.provider ? providerInfo(s.provider).label : null;
  const busy = fromDownloads.isPending || fromPicker.isPending;

  return (
    <>
      {s.managed && s.update_available && s.latest && (
        <Row
          title={`An update to ${s.title ?? "the pack"} is ready`}
          body={`${s.latest.name}${site ? ` from ${site}` : ""}. Your own mods and settings stay.`}
          action={
            <Button onClick={() => update.mutate()} disabled={running || update.isPending}>
              <RefreshCw /> {update.isPending ? "Updating" : "Update"}
            </Button>
          }
        />
      )}
      {s.manual.length > 0 && (
        <div className="flex flex-col gap-3 px-5 py-4">
          <div>
            <p className="font-bold">{nFiles(s.manual.length)} to download yourself</p>
            <p className="text-sm text-muted-foreground">
              Their authors only allow downloads from CurseForge's site. Download each one, then let
              Swoop find them in your Downloads folder or pick them.
            </p>
          </div>
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto text-sm">
            {s.manual.map((m) => (
              <li key={m.id + m.path} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">
                  {m.name}
                  {m.file_name && (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {m.file_name}
                    </span>
                  )}
                </span>
                <Button variant="ghost" size="sm" onClick={() => openPage(m.url)}>
                  <ExternalLink /> Download
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => fromDownloads.mutate()} disabled={busy}>
              <FolderDown /> Downloaded them? Look in Downloads
            </Button>
            <Button variant="secondary" onClick={() => picker.current?.click()} disabled={busy}>
              <Upload /> Pick the files
            </Button>
            <input
              ref={picker}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length) fromPicker.mutate(list);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

function Row({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}
