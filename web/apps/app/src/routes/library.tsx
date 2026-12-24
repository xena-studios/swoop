import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronRight, Download, LayoutGrid, Play, Plus, Rows3, Settings2 } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { CancelInstall, useStop } from "@/components/cancel-install";
import { ScreenTitle } from "@/components/card";
import { InstanceCover, PosterCard, UpdateNotes } from "@/components/cover";
import { ImportDialog, ImportOffer } from "@/components/import-dialog";
import {
  InstanceContextMenu,
  InstanceMoreButton,
  useInstanceMenu,
} from "@/components/instance-actions";
import { PlayButton } from "@/components/play-button";
import { PlayProblem } from "@/components/play-problem";
import { StateLabel } from "@/components/state";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePageShortcuts } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { TRADEMARK_NOTICE, updateName } from "@/lib/covers";
import { loaderLabel, memory, percent } from "@/lib/format";
import { useLive } from "@/lib/live";
import { coverTransitionName, useEntrance } from "@/lib/motion";
import { signInLink, usePlayer } from "@/lib/player";
import {
  ago,
  groupInstances,
  playFailed,
  playTime,
  powerQueries,
  type SortKey,
  sortInstances,
  useMemoryOf,
} from "@/lib/power";
import { queries } from "@/lib/queries";
import { loadSelected, saveSelected } from "@/lib/selected";
import { call, type Instance } from "@/lib/swoop";

const SORT_KEY = "swoop.library.sort";
const VIEW_KEY = "swoop.library.view";
const COLLAPSED_KEY = "swoop.library.collapsed";

function stored<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

const SORTS = ["played", "name", "version", "created"] as const;
const SORT_LABEL: Record<SortKey, string> = {
  played: "Last played",
  name: "Name",
  version: "Version",
  created: "Newest",
};

/** Every instance as a poster (or a row), in groups, with the chosen one's details beside
 *  them. A fresh one (just made in the creator) is chosen and animates in. */
export function Library() {
  const qc = useQueryClient();
  const instances = useQuery(queries.instances());
  const prefs = useQuery(powerQueries.prefs());
  const { fresh, import: dropped } = useSearch({ strict: false }) as {
    fresh?: string;
    import?: string;
  };
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string | null>(() => fresh ?? loadSelected());
  const [sort, setSort] = useState<SortKey>(() => stored(SORT_KEY, "played", SORTS));
  const [pickedView, setView] = useState<"grid" | "list">(() =>
    stored(VIEW_KEY, "grid", ["grid", "list"] as const),
  );
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]") as string[]);
    } catch {
      return new Set();
    }
  });
  // A zip dropped on the window (lib/drop-target) opens the import dialog with its path.
  const [importing, setImporting] = useState(Boolean(dropped));
  useEffect(() => {
    if (dropped) setImporting(true);
  }, [dropped]);
  // Sorting, the list view and groups are power-user tools ("Show advanced options"); without
  // them the library is the poster grid, most recently played first.
  const advanced = prefs.data?.show_advanced ?? false;
  const list = sortInstances(instances.data ?? [], advanced ? sort : "played");
  const view = advanced ? pickedView : "grid";
  const groups: [string, Instance[]][] = advanced ? groupInstances(list) : [["", list]];
  const grouped = groups.some(([g]) => g !== "");
  const selected = list.find((i) => i.name === picked) ?? list[0];
  const entering = useEntrance();
  const pick = (name: string) => {
    setPicked(name);
    saveSelected(name);
  };
  const toggleGroup = (g: string) => {
    const next = new Set(collapsed);
    if (next.has(g)) next.delete(g);
    else next.add(g);
    setCollapsed(next);
    store(COLLAPSED_KEY, JSON.stringify([...next]));
  };
  const moveTo = useMutation({
    mutationFn: ({ inst, group }: { inst: Instance; group: string }) =>
      call("update_instance", { instance: { ...inst, group: group || null } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queries.instances().queryKey }),
    onError: (e) => toast.error("Couldn't move it", e.message),
  });
  const onDrop = (group: string, name: string) => {
    const inst = list.find((i) => i.name === name);
    if (inst && (inst.group ?? "") !== group) moveTo.mutate({ inst, group });
  };

  let index = 0;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <ScreenTitle
          title="Library"
          actions={
            <>
              <Button variant="secondary" size="lg" onClick={() => setImporting(true)}>
                <Download /> Import
              </Button>
              <Link to="/instances/new" className={buttonVariants({ size: "lg" })}>
                <Plus /> New instance
              </Link>
            </>
          }
        >
          Your instances. Each one has its own version, mods, worlds and settings.
        </ScreenTitle>
        <ImportOffer />
        <ImportDialog
          open={importing}
          initialPath={dropped}
          onOpenChange={(o) => {
            setImporting(o);
            if (!o && dropped) void navigate({ to: ".", search: {}, replace: true });
          }}
        />
        {advanced && list.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-8 pb-5">
            <label className="flex items-center gap-2">
              <span className="pixel-label">Sort</span>
              <select
                value={sort}
                onChange={(e) => {
                  const v = e.target.value as SortKey;
                  setSort(v);
                  store(SORT_KEY, v);
                }}
                className="h-9 rounded-md bg-sunken px-2.5 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                {SORTS.map((k) => (
                  <option key={k} value={k}>
                    {SORT_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <div
              role="radiogroup"
              aria-label="View"
              className="ml-auto flex gap-1 rounded-md bg-sunken p-1"
            >
              {(
                [
                  ["grid", <LayoutGrid key="g" />, "Posters"],
                  ["list", <Rows3 key="l" />, "List"],
                ] as const
              ).map(([v, icon, label]) => (
                // biome-ignore lint/a11y/useSemanticElements: a two-option icon toggle
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  aria-label={label}
                  title={label}
                  onClick={() => {
                    setView(v);
                    store(VIEW_KEY, v);
                  }}
                  className={cn(
                    "grid size-7 place-items-center rounded-sm transition-colors [&_svg]:size-4",
                    view === v
                      ? "bg-brand text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>
        )}
        <div data-enter={entering || undefined} className="flex flex-col gap-6 px-8 pb-8">
          {instances.isPending && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-5 gap-y-7">
              {[0, 1, 2].map((n) => (
                <div key={n} aria-hidden="true" className="flex flex-col gap-2.5">
                  <div className="skeleton aspect-square rounded-xl" />
                  <div className="skeleton h-4 w-2/3 rounded-sm" />
                  <div className="skeleton h-3 w-1/2 rounded-sm" />
                </div>
              ))}
            </div>
          )}
          {groups.map(([group, items]) => {
            const shut = collapsed.has(group);
            return (
              <GroupSection
                key={group || "_"}
                group={group}
                count={items.length}
                show={grouped}
                collapsed={shut}
                onToggle={() => toggleGroup(group)}
                onDrop={(name) => onDrop(group, name)}
              >
                {!shut &&
                  (view === "grid" ? (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-5 gap-y-7">
                      {items.map((i) => (
                        <LibraryPoster
                          key={i.name}
                          index={index++}
                          inst={i}
                          selected={i.name === selected?.name}
                          fresh={i.name === fresh}
                          onSelect={() => pick(i.name)}
                        />
                      ))}
                    </div>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {items.map((i) => (
                        <LibraryRow
                          key={i.name}
                          index={index++}
                          inst={i}
                          advanced={advanced}
                          selected={i.name === selected?.name}
                          onSelect={() => pick(i.name)}
                        />
                      ))}
                    </ul>
                  ))}
              </GroupSection>
            );
          })}
          {!instances.isPending && (
            <Link
              style={{ "--i": list.length } as CSSProperties}
              to="/instances/new"
              className={cn(
                "grid place-items-center rounded-xl border-2 border-dashed border-rule text-muted-foreground transition-[color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-brand hover:text-brand focus-visible:border-brand active:scale-[0.98] active:duration-100",
                view === "grid" && list.length > 0 ? "h-24" : "aspect-[3/1] max-w-sm",
              )}
            >
              <span className="flex items-center gap-3">
                <Plus className="size-6" />
                <span className="display text-lg">New instance</span>
              </span>
            </Link>
          )}
        </div>
        {!instances.isPending && (
          <p className="mt-auto px-8 pb-6 text-xs text-muted-foreground">{TRADEMARK_NOTICE}</p>
        )}
      </div>
      {selected && <InstanceDetail key={selected.name} inst={selected} onRenamed={pick} />}
      {/* Holds the detail panel's place while the list loads, so the grid doesn't narrow
          when it arrives. */}
      {instances.isPending && (
        <aside
          aria-hidden="true"
          className="flex w-80 shrink-0 flex-col gap-5 border-l border-rule bg-background/60 px-6 pt-12 pb-6 max-lg:hidden"
        >
          <div className="skeleton aspect-square w-full rounded-xl" />
          <div className="skeleton h-6 w-3/4 rounded-sm" />
          <div className="skeleton h-4 w-1/2 rounded-sm" />
        </aside>
      )}
    </div>
  );
}

const DRAG_TYPE = "application/x-swoop-instance";

/** A group of the library: a header that collapses it and takes dropped instances. */
function GroupSection({
  group,
  count,
  show,
  collapsed,
  onToggle,
  onDrop,
  children,
}: {
  group: string;
  count: number;
  show: boolean;
  collapsed: boolean;
  onToggle: () => void;
  onDrop: (name: string) => void;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  if (!show) return <section>{children}</section>;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop zone for dragged instances; moving is also in each instance's menu
    <section
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        const name = e.dataTransfer.getData(DRAG_TYPE);
        if (name) onDrop(name);
      }}
      className={cn(
        "-mx-3 rounded-xl px-3 pb-2 transition-[background-color,box-shadow] duration-150",
        over && "bg-brand-wash/60 ring-2 ring-brand/50",
      )}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={onToggle}
        className="group/h mb-3 flex w-full items-center gap-2 rounded-md py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        <ChevronRight
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none",
            !collapsed && "rotate-90",
          )}
        />
        <span className="display text-xl">{group || "Ungrouped"}</span>
        <span className="pixel-label">{count}</span>
        <span className="ml-2 h-px flex-1 bg-rule" />
      </button>
      {children}
    </section>
  );
}

/** The list view's row: small cover, name, version, group, play time, and Play. */
function LibraryRow({
  inst,
  index,
  selected,
  advanced,
  onSelect,
}: {
  inst: Instance;
  index: number;
  selected: boolean;
  advanced: boolean;
  onSelect: () => void;
}) {
  const mem = useMemoryOf(inst);
  const live = useLive(inst.name);
  const play = usePlay(inst);
  return (
    <InstanceContextMenu
      inst={inst}
      onOpen={onSelect}
      render={
        <li
          style={{ "--i": index } as CSSProperties}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(DRAG_TYPE, inst.name);
            e.dataTransfer.effectAllowed = "move";
          }}
          className={cn(
            "group/row flex items-center gap-4 rounded-lg px-3 py-2 transition-[background-color,box-shadow] duration-150 data-popup-open:bg-raised",
            selected ? "bg-raised ring-2 ring-brand" : "hover:bg-raised",
          )}
        />
      }
    >
      <button
        type="button"
        onClick={onSelect}
        // Return and a double-click play it, as on the cards; Space selects.
        onDoubleClick={() => live.state === "stopped" && play.mutate()}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
          e.preventDefault();
          onSelect();
          if (live.state === "stopped") play.mutate();
        }}
        className="flex min-w-0 flex-1 items-center gap-4 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        <span className="size-11 shrink-0 overflow-hidden rounded-md">
          <InstanceCover inst={inst} className="size-full" bare />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{inst.name}</span>
          <span className="pixel-label block truncate">
            {inst.game_version} · {loaderLabel[inst.loader]}
            {advanced && inst.loader_version ? ` ${inst.loader_version}` : ""}
            {inst.pack ? ` · ${inst.pack}` : ""}
          </span>
        </span>
        <span className="w-24 shrink-0 text-right text-xs text-muted-foreground tabular-nums max-sm:hidden">
          {playTime(inst.play_time_secs)}
        </span>
        <span className="w-28 shrink-0 text-right text-xs text-muted-foreground max-md:hidden">
          {ago(inst.last_played)}
        </span>
        {advanced && (
          <span className="w-16 shrink-0 text-right font-mono text-xs text-muted-foreground max-lg:hidden">
            {memory(mem)}
          </span>
        )}
      </button>
      {live.state !== "stopped" ? (
        <>
          <StateLabel state={live.state} />
          <CancelInstall name={inst.name} />
        </>
      ) : (
        <Button
          size="sm"
          aria-label={`Play ${inst.name}`}
          onClick={(e) => e.detail < 2 && play.mutate()}
          className="opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
        >
          <Play /> Play
        </Button>
      )}
    </InstanceContextMenu>
  );
}

function LibraryPoster({
  inst,
  index,
  selected,
  fresh,
  onSelect,
}: {
  index: number;
  inst: Instance;
  selected: boolean;
  fresh: boolean;
  onSelect: () => void;
}) {
  const live = useLive(inst.name);
  const stop = useStop(inst.name);
  const play = usePlay(inst);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drag handle for grouping; the card inside is the control
    <div
      style={{ "--i": index } as CSSProperties}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, inst.name);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={
        fresh ? "animate-in fade-in zoom-in-90 slide-in-from-bottom-4 duration-500" : undefined
      }
    >
      <InstanceContextMenu inst={inst} onOpen={onSelect}>
        <PosterCard
          transitionName={coverTransitionName(inst.name)}
          label={inst.name}
          meta={`${inst.game_version} · ${loaderLabel[inst.loader]}`}
          selected={selected}
          onSelect={onSelect}
          onPlay={live.state === "stopped" ? () => play.mutate() : undefined}
          onCancel={live.state === "installing" ? () => stop.mutate() : undefined}
          cover={<InstanceCover inst={inst} className="size-full" />}
          badge={
            live.state !== "stopped" ? (
              <span className="rounded-sm bg-black/75 px-2 py-1">
                <StateLabel state={live.state} />
              </span>
            ) : undefined
          }
        />
      </InstanceContextMenu>
    </div>
  );
}

function usePlay(inst: Instance) {
  return useMutation({
    mutationFn: () => call("play", { name: inst.name, server: null }),
    onError: (e) => playFailed(e, inst.name),
  });
}

/** The chosen instance: its cover, what it is, and the button that starts it. */
function InstanceDetail({
  inst,
  onRenamed,
}: {
  inst: Instance;
  onRenamed: (name: string) => void;
}) {
  const mem = useMemoryOf(inst);
  const live = useLive(inst.name);
  const pct = percent(live.done, live.total);
  const play = usePlay(inst);
  const stop = useStop(inst.name);
  const { needsSignIn } = usePlayer();
  const navigate = useNavigate();
  // The chosen instance is the library's selection: ⌘↩ plays it and ⌘⌫ deletes it.
  const menu = useInstanceMenu(inst, { onRenamed });
  usePageShortcuts(menu.entries);
  const name = updateName(inst.game_version);
  const created = inst.created
    ? new Date(inst.created * 1000).toLocaleDateString(undefined, { dateStyle: "medium" })
    : null;

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-5 overflow-y-auto border-l border-rule bg-background/60 px-6 pt-12 pb-6 max-lg:hidden">
      <InstanceCover
        inst={inst}
        className="aspect-square w-full shrink-0 rounded-xl shadow-[0_6px_0_var(--color-edge)]"
      />
      <div className="min-w-0">
        <h2 className="display truncate text-2xl leading-tight">{inst.name}</h2>
        <p className="pixel-label mt-1">
          {name ? `${inst.game_version} · ${name}` : inst.game_version}
        </p>
      </div>
      <UpdateNotes version={inst.game_version} />
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Fact term="Loader" value={loaderLabel[inst.loader]} />
        <Fact term="Memory" value={memory(mem)} />
        {inst.pack && <Fact term="Modpack" value={inst.pack} wide />}
        {inst.server && <Fact term="Server" value={inst.server} wide />}
        <Fact term="Played" value={playTime(inst.play_time_secs)} />
        <Fact term="Last played" value={ago(inst.last_played)} />
        {inst.group && <Fact term="Group" value={inst.group} wide />}
        {created && <Fact term="Created" value={created} wide />}
      </dl>

      <div className="mt-auto flex flex-col gap-3">
        <p
          aria-live="polite"
          className={cn(
            "h-4 truncate text-xs font-semibold transition-opacity duration-200",
            live.state === "installing" ? "opacity-100" : "opacity-0",
          )}
        >
          {live.stage ?? "Preparing"}
        </p>
        <PlayProblem instance={inst.name} className="p-3 text-xs" />
        <div className="flex gap-2">
          <Link
            to="/instances/$name"
            params={{ name: inst.name }}
            aria-label="Instance settings"
            className={buttonVariants({ variant: "secondary", size: "icon", className: "size-12" })}
          >
            <Settings2 />
          </Link>
          <InstanceMoreButton inst={inst} entries={menu.entries} />
          {menu.dialogs}
          <PlayButton
            className="min-w-0 flex-1"
            state={live.state}
            pct={pct}
            starting={play.isPending}
            playLabel={needsSignIn ? "Sign in to play" : "Play"}
            onPlay={() => (needsSignIn ? void navigate(signInLink) : play.mutate())}
            onStop={() => stop.mutate()}
          />
        </div>
      </div>
    </aside>
  );
}

function Fact({ term, value, wide }: { term: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
      <dt className="pixel-label">{term}</dt>
      <dd className="mt-0.5 truncate font-semibold">{value}</dd>
    </div>
  );
}
