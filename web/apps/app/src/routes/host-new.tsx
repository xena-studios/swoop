// Making a server, a full page like the instance creator: pick what it runs (a Modrinth
// modpack, the version one of your instances plays, or plain Paper), then name it and
// accept Minecraft's EULA. Raptr's engine makes it (create_server) and installs it in the
// background; the Host screen shows it installing.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Download, Package, Search } from "lucide-react";
import { type ReactNode, useDeferredValue, useState } from "react";
import { Card } from "@/components/card";
import { InstanceIcon, PixelArt } from "@/components/pixel";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { openPage } from "@/lib/help";
import { ICONS } from "@/lib/icons";
import { queries } from "@/lib/queries";
import { host, raptr, serverVersionFor } from "@/lib/raptr";
import type { Instance, PackHit } from "@/lib/swoop";

export type HostStep = "start" | "modpack" | "instance" | "paper" | "finish";
export interface HostNewSearch {
  step?: HostStep;
}

type Kind = "modpack" | "instance" | "paper";
type Egg = "minecraft/paper" | "minecraft/fabric" | "minecraft/vanilla";

interface Pack {
  versionId: string;
  title: string;
  version: string;
  iconUrl: string | null;
  game: string | null;
}

interface Choices {
  kind: Kind;
  pack: Pack | null;
  instance: Instance | null;
  egg: Egg;
  version: string | null;
  name: string;
  named: boolean;
  eula: boolean;
}

const eggLabel: Record<Egg, string> = {
  "minecraft/paper": "Paper",
  "minecraft/fabric": "Fabric",
  "minecraft/vanilla": "Vanilla",
};

const engineVersions = (egg: Egg) => ({
  queryKey: ["host", "versions", egg],
  queryFn: async () => {
    await host.ensure();
    return raptr.call("versions", { egg, limit: 400 });
  },
  staleTime: 30 * 60_000,
});

export function HostCreator() {
  const search = useSearch({ from: "/host/new" });
  const navigate = useNavigate();
  const client = useQueryClient();
  const step: HostStep = search.step ?? "start";
  const go = (to: HostStep) => void navigate({ to: "/host/new", search: { step: to } });

  const [c, setC] = useState<Choices>({
    kind: "paper",
    pack: null,
    instance: null,
    egg: "minecraft/paper",
    version: null,
    name: "",
    named: false,
    eula: false,
  });
  const set = (patch: Partial<Choices>) => setC((prev) => ({ ...prev, ...patch }));

  const suggested =
    c.kind === "modpack" && c.pack
      ? `${c.pack.title} server`
      : c.kind === "instance" && c.instance
        ? `${c.instance.name} server`
        : "Friends SMP";
  const name = c.named ? c.name : suggested;

  const create = useMutation({
    mutationFn: async () => {
      await host.ensure();
      // A modpack sets the server's type, version and memory; Raptr remembers the pack,
      // which server_status reports for invite links.
      if (c.kind === "modpack" && c.pack)
        return raptr.call("modpack_create", {
          name,
          version: c.pack.versionId,
          accept_eula: c.eula,
        });
      return raptr.call("create_server", {
        name,
        accept_eula: c.eula,
        egg: c.egg,
        version: c.version,
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["host", "servers"] });
      toast.success(`Making ${name}`, "It installs in the background; start it when it's ready.");
      void navigate({ to: "/host" });
    },
    onError: (e) => toast.error("Couldn't make the server", e.message),
  });

  const titles: Record<HostStep, { title: string; sub: string }> = {
    start: { title: "New server", sub: "What should it run?" },
    modpack: { title: "Pick a modpack", sub: "Friends get the same pack when they join." },
    instance: { title: "Match an instance", sub: "A server for the version you already play." },
    paper: { title: "Paper", sub: "Fast, with plugins. Every Minecraft client joins it." },
    finish: { title: "Name it", sub: "Last step." },
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <header
        data-tauri-drag-region="deep"
        className="flex flex-wrap items-end gap-4 px-8 pt-12 pb-6"
      >
        <Button
          variant="secondary"
          size="icon"
          aria-label="Back"
          onClick={() =>
            step === "start" ? void navigate({ to: "/host" }) : window.history.back()
          }
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h1 className="display text-4xl leading-none">{titles[step].title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{titles[step].sub}</p>
        </div>
      </header>
      <div className="px-8 pb-10">
        {step === "start" && (
          <StartStep
            onPick={(kind) => {
              set({ kind, egg: "minecraft/paper", version: null });
              go(kind);
            }}
          />
        )}
        {step === "modpack" && (
          <ModpackStep
            chosen={c.pack}
            onChoose={(pack) => set({ pack })}
            onNext={() => go("finish")}
          />
        )}
        {step === "instance" && (
          <InstanceStep choices={c} onChange={set} onNext={() => go("finish")} />
        )}
        {step === "paper" && (
          <PaperStep
            version={c.version}
            onChange={(version) => set({ version })}
            onNext={() => go("finish")}
          />
        )}
        {step === "finish" && (
          <FinishStep
            choices={c}
            name={name}
            onName={(n) => set({ name: n, named: n.trim() !== "" })}
            onEula={(eula) => set({ eula })}
            onCreate={() => create.mutate()}
            creating={create.isPending}
          />
        )}
      </div>
    </div>
  );
}

// ---------- start ----------

function StartStep({ onPick }: { onPick: (kind: Kind) => void }) {
  const cards: { kind: Kind; title: string; body: string; icon: string }[] = [
    {
      kind: "modpack",
      title: "Modpack",
      body: "Any Modrinth pack. Friends' Swoop installs the same one when they join.",
      icon: "potion",
    },
    {
      kind: "instance",
      title: "My version",
      body: "Match one of your instances: the server runs the version you play.",
      icon: "sword",
    },
    {
      kind: "paper",
      title: "Paper",
      body: "The classic: fast, with plugins, and any Minecraft client can join.",
      icon: "server",
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
      {cards.map((card) => (
        <button
          key={card.kind}
          type="button"
          onClick={() => onPick(card.kind)}
          className="chunky press group flex flex-col items-start gap-4 p-6 text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-1 hover:shadow-[0_10px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-75"
        >
          <span className="grid size-20 place-items-center rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)] transition-transform duration-200 group-hover:scale-105">
            <PixelArt
              art={ICONS[card.icon]?.art ?? { rows: [], palette: {} }}
              className="size-14"
            />
          </span>
          <span className="display text-2xl">{card.title}</span>
          <span className="text-sm text-muted-foreground">{card.body}</span>
          <span className="mt-auto flex items-center gap-1 text-sm font-extrabold text-brand">
            Choose <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </button>
      ))}
    </div>
  );
}

// ---------- modpack ----------

const compact = new Intl.NumberFormat(undefined, { notation: "compact" });

function ModpackStep({
  chosen,
  onChoose,
  onNext,
}: {
  chosen: Pack | null;
  onChoose: (p: Pack) => void;
  onNext: () => void;
}) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const results = useQuery(queries.modpacks(deferred));
  const [project, setProject] = useState<PackHit | null>(null);
  const versions = useQuery({
    ...queries.packVersions(project?.project_id ?? ""),
    enabled: project !== null,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search modpacks"
          placeholder="Search Modrinth modpacks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-12 pl-12 text-base shadow-[0_4px_0_var(--color-edge)]"
          autoFocus
        />
      </div>
      {project && (
        <Card
          title={project.title}
          subtitle="Choose a version."
          actions={
            <Button onClick={onNext} disabled={chosen?.title !== project.title}>
              Next <ArrowRight />
            </Button>
          }
          bodyClassName="p-4"
        >
          {versions.isPending ? (
            <p className="p-2 text-sm text-muted-foreground">Loading versions…</p>
          ) : (
            <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
              {versions.data?.slice(0, 30).map((v) => {
                const on = chosen?.versionId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      onChoose({
                        versionId: v.id,
                        title: project.title,
                        version: v.version_number,
                        iconUrl: project.icon_url,
                        game: v.game_versions[0] ?? null,
                      })
                    }
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
                      on ? "bg-primary font-bold text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    <span className="truncate">{v.name}</span>
                    <span className="shrink-0 font-mono text-xs opacity-80">
                      {v.game_versions.slice(0, 2).join(", ")}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}
      {results.isError && (
        <p className="text-danger-text">Couldn't reach Modrinth: {results.error.message}</p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-5">
        {results.data?.map((hit) => (
          <button
            key={hit.project_id}
            type="button"
            onClick={() => setProject(hit)}
            aria-pressed={project?.project_id === hit.project_id}
            className={cn(
              "chunky press flex gap-4 p-4 text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none active:duration-75",
              project?.project_id === hit.project_id && "ring-3 ring-brand",
            )}
          >
            {hit.icon_url ? (
              <img
                src={hit.icon_url}
                alt=""
                className="size-16 shrink-0 rounded-md bg-sunken object-cover"
              />
            ) : (
              <span className="grid size-16 shrink-0 place-items-center rounded-md bg-sunken">
                <Package className="size-7 text-muted-foreground" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold">{hit.title}</span>
              <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {hit.description}
              </span>
              <span className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <Download className="size-3.5" /> {compact.format(hit.downloads)}
              </span>
            </span>
          </button>
        ))}
        {results.isPending &&
          ["a", "b", "c", "d", "e", "f"].map((k) => (
            <div key={k} className="chunky skeleton h-24" />
          ))}
      </div>
    </div>
  );
}

// ---------- matching an instance ----------

function InstanceStep({
  choices,
  onChange,
  onNext,
}: {
  choices: Choices;
  onChange: (patch: Partial<Choices>) => void;
  onNext: () => void;
}) {
  const instances = useQuery(queries.instances());
  const inst = choices.instance;
  const offered = useQuery({ ...engineVersions(choices.egg), enabled: inst !== null });
  const match =
    inst && offered.data
      ? serverVersionFor(
          inst.game_version,
          offered.data.map((v) => v.id),
        )
      : null;
  const eggs: Egg[] =
    inst?.loader === "fabric"
      ? ["minecraft/paper", "minecraft/fabric", "minecraft/vanilla"]
      : ["minecraft/paper", "minecraft/vanilla"];

  return (
    <div className="flex flex-col gap-6">
      {instances.data?.length === 0 && (
        <p className="text-muted-foreground">No instances yet: make one in Instances first.</p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
        {instances.data?.map((i) => (
          <button
            key={i.name}
            type="button"
            aria-pressed={inst?.name === i.name}
            onClick={() => onChange({ instance: i, version: null })}
            className={cn(
              "chunky press flex items-center gap-4 p-4 text-left outline-none transition-[translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_0_var(--color-edge)] focus-visible:ring-3 focus-visible:ring-ring/45",
              inst?.name === i.name && "ring-3 ring-brand",
            )}
          >
            <InstanceIcon inst={i} className="size-12 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate font-extrabold">{i.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{i.game_version}</span>
            </span>
          </button>
        ))}
      </div>
      {inst && (
        <Card title="Server type" subtitle={`For ${inst.name} (${inst.game_version}).`}>
          <div className="flex flex-col gap-5">
            <Segmented
              label="Server type"
              value={choices.egg}
              onChange={(egg) => onChange({ egg, version: null })}
              options={eggs.map((e) => ({ value: e, label: eggLabel[e] }))}
            />
            <p className="text-sm text-muted-foreground">
              {offered.isPending
                ? "Checking versions…"
                : match
                  ? match === inst.game_version
                    ? `${eggLabel[choices.egg]} ${match}.`
                    : `${eggLabel[choices.egg]} ${match}: ${inst.game_version} players join it (1.8 versions all speak the same protocol).`
                  : `${eggLabel[choices.egg]} doesn't have a server for ${inst.game_version}. Try another type.`}
            </p>
            <Button
              className="self-start"
              disabled={!match}
              onClick={() => {
                onChange({ version: match });
                onNext();
              }}
            >
              Next <ArrowRight />
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

// ---------- plain Paper ----------

function PaperStep({
  version,
  onChange,
  onNext,
}: {
  version: string | null;
  onChange: (v: string) => void;
  onNext: () => void;
}) {
  const offered = useQuery(engineVersions("minecraft/paper"));
  const [filter, setFilter] = useState("");
  const list = (offered.data ?? []).filter((v) => v.id.includes(filter.trim()));
  const picked = version ?? offered.data?.[0]?.id ?? null;
  return (
    <Card
      title="Version"
      subtitle="Newest first."
      actions={
        <Button
          disabled={!picked}
          onClick={() => {
            if (picked) onChange(picked);
            onNext();
          }}
        >
          Next <ArrowRight />
        </Button>
      }
      className="max-w-2xl"
    >
      <Input
        aria-label="Find a version"
        placeholder="Find a version"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="mb-4 font-mono"
      />
      {offered.isPending ? (
        <p className="text-sm text-muted-foreground">Asking Raptr for versions…</p>
      ) : offered.isError ? (
        <p className="text-sm text-danger-text">{offered.error.message}</p>
      ) : (
        <div className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2 overflow-y-auto pr-1">
          {list.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={picked === v.id}
              onClick={() => onChange(v.id)}
              className={cn(
                "rounded-md px-3 py-2 font-mono text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
                picked === v.id
                  ? "bg-primary font-bold text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)]"
                  : "bg-sunken hover:bg-muted",
              )}
            >
              {v.id}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------- finishing ----------

function FinishStep({
  choices,
  name,
  onName,
  onEula,
  onCreate,
  creating,
}: {
  choices: Choices;
  name: string;
  onName: (n: string) => void;
  onEula: (on: boolean) => void;
  onCreate: () => void;
  creating: boolean;
}) {
  const runs: ReactNode =
    choices.kind === "modpack" && choices.pack ? (
      <>
        {choices.pack.title} <span className="font-mono">{choices.pack.version}</span>
      </>
    ) : (
      <>
        {eggLabel[choices.egg]} <span className="font-mono">{choices.version ?? "newest"}</span>
      </>
    );
  return (
    <div className="grid max-w-4xl gap-6 md:grid-cols-[1fr_18rem]">
      <Card title="Name and rules">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="host-server-name" className="font-bold">
              Name
            </label>
            <Input
              id="host-server-name"
              value={name}
              onChange={(e) => onName(e.target.value)}
              maxLength={48}
            />
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-sunken p-4">
            <input
              type="checkbox"
              checked={choices.eula}
              onChange={(e) => onEula(e.target.checked)}
              className="mt-1 size-4 accent-[var(--color-brand)]"
            />
            <span className="text-sm">
              I agree to the{" "}
              <button
                type="button"
                className="font-bold text-brand underline-offset-4 hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  openPage("https://aka.ms/MinecraftEULA");
                }}
              >
                Minecraft EULA
              </button>
              . Every Minecraft server needs its owner to.
            </span>
          </label>
          <Button
            size="lg"
            className="self-start"
            disabled={!choices.eula || !name.trim() || creating}
            onClick={onCreate}
          >
            {creating ? (
              "Making it…"
            ) : (
              <>
                <Check /> Make server
              </>
            )}
          </Button>
        </div>
      </Card>
      <Card title="Preview" bodyClassName="flex flex-col gap-3 p-5">
        <span className="grid size-16 place-items-center rounded-lg bg-sunken shadow-[0_4px_0_var(--color-edge)]">
          {choices.kind === "modpack" && choices.pack?.iconUrl ? (
            <img src={choices.pack.iconUrl} alt="" className="size-12 rounded-md" />
          ) : (
            <PixelArt art={ICONS.server?.art ?? { rows: [], palette: {} }} className="size-11" />
          )}
        </span>
        <p className="truncate text-lg font-extrabold">{name || "Unnamed"}</p>
        <p className="text-sm text-muted-foreground">{runs}</p>
        <p className="text-xs text-muted-foreground">
          Runs on this computer. Raptr downloads it and the right Java.
        </p>
      </Card>
    </div>
  );
}
