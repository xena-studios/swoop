// Discover: modpacks, mods, resource packs and shaders from Modrinth and CurseForge, and
// modpacks from FTB, ATLauncher and Technic. Pick a site, search and filter (all of it kept in
// the address), open a project in a dialog, and add it, or several at once, to an instance.
// Arrow keys move through the results, Return opens one, Escape closes what's open.
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import {
  CalendarClock,
  Check,
  CheckSquare,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  Layers,
  Package,
  Paintbrush,
  PanelRight,
  Search,
  SearchX,
  Sparkles,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ScreenTitle } from "@/components/card";
import {
  Empty,
  LoaderChips,
  ProjectIcon,
  SourceBadge,
  Stat,
  selectClass,
} from "@/components/discover/bits";
import { PROJECT_TABS, ProjectDialog, type ProjectTab } from "@/components/discover/project-dialog";
import { InstallButton } from "@/components/install-button";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { ContextMenu, type MenuList } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  compactCount,
  contentQueries,
  type Kind,
  kindLabel,
  kindNoun,
  type Sort,
  sortLabel,
} from "@/lib/content";
import {
  ago,
  type DiscoverHit,
  type DiscoverQuery,
  discoverQueries,
  installable,
  installProject,
  LOADERS,
  loaderName,
  openLink,
  SOURCES,
  type Source,
  sourceInfo,
} from "@/lib/discover";
import { loaderLabel } from "@/lib/format";
import { curseforgeProblem, needsCurseforgeKey } from "@/lib/modpacks";
import { useEntrance } from "@/lib/motion";
import { queries } from "@/lib/queries";
import { loadSelected } from "@/lib/selected";
import { settingsLink } from "@/lib/settings-link";
import type { Instance } from "@/lib/swoop";
import { compareVersions } from "@/lib/versions";

export interface ModsSearch {
  /** The site browsed; Modrinth when absent. */
  source?: Source;
  type?: Kind;
  /** The search words. */
  q?: string;
  /** Minecraft version filter (when not adding to an instance). */
  game?: string;
  loader?: string;
  /** One category id. */
  cat?: string;
  sort?: Sort;
  /** Only show what runs on this instance; "*" for every instance. */
  for?: string;
  /** The open project. */
  project?: string;
  /** The open project's tab. */
  tab?: ProjectTab;
}

const KINDS: Kind[] = ["modpack", "mod", "resourcepack", "shader"];
const KIND_ICON: Record<Kind, ReactNode> = {
  mod: <Package />,
  resourcepack: <Paintbrush />,
  shader: <Sparkles />,
  modpack: <Layers />,
};
const SORTS: Sort[] = ["relevance", "downloads", "follows", "newest", "updated"];

/** `for` value meaning "every instance": results aren't filtered. */
const ALL = "*";

const text = (v: unknown, max: number, re?: RegExp): string | undefined =>
  typeof v === "string" && v.length > 0 && v.length <= max && (!re || re.test(v)) ? v : undefined;

export function validateModsSearch(s: Record<string, unknown>): ModsSearch {
  const out: ModsSearch = {};
  if (SOURCES.some((x) => x.id === s.source)) out.source = s.source as Source;
  if (typeof s.type === "string" && KINDS.includes(s.type as Kind)) out.type = s.type as Kind;
  const q = text(s.q, 100);
  if (q) out.q = q;
  const game = text(s.game, 32, /^[\w.+-]+$/);
  if (game) out.game = game;
  if (typeof s.loader === "string" && (LOADERS as readonly string[]).includes(s.loader))
    out.loader = s.loader;
  const cat = text(s.cat, 48, /^[\w-]+$/);
  if (cat) out.cat = cat;
  if (typeof s.sort === "string" && SORTS.includes(s.sort as Sort)) out.sort = s.sort as Sort;
  const f = text(s.for, 64);
  if (f) out.for = f;
  // Ids: Modrinth's, CurseForge's and FTB's numbers, Technic's slugs.
  const project = text(s.project, 128, /^[A-Za-z0-9_.+-]+$/);
  if (project) out.project = project;
  if (typeof s.tab === "string" && (PROJECT_TABS as readonly string[]).includes(s.tab))
    out.tab = s.tab as ProjectTab;
  return out;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function ModsScreen() {
  const search = useSearch({ from: "/mods" });
  const navigate = useNavigate({ from: "/mods" });
  const router = useRouter();
  const source: Source = search.source ?? "modrinth";
  const info = sourceInfo(source);
  const kind: Kind = search.type && info.kinds.includes(search.type) ? search.type : "modpack";
  const canAdd = installable(source, kind);
  const instances = useQuery(queries.instances());
  const list = instances.data ?? [];
  // Mods and packs say what they're added to: the instance picked on Play unless the player
  // chose another, or "*" for every instance. Modpacks make a new instance, so aren't scoped.
  const remembered = loadSelected();
  const target =
    search.for ??
    (list.some((i) => i.name === remembered) ? remembered : undefined) ??
    list[0]?.name;
  const scope = !canAdd || target === ALL ? null : (list.find((i) => i.name === target) ?? null);

  const set = (patch: Partial<ModsSearch>, push = false) =>
    void navigate({ search: (s) => ({ ...s, ...patch }), replace: !push });

  // The search box answers as you type; the address follows a moment later.
  const [typed, setTyped] = useState(search.q ?? "");
  const query = useDebounced(typed.trim(), 280);
  // The words last sent to the address, to tell its own changes from a link or Back.
  const sent = useRef(search.q ?? "");
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the words settle
  useEffect(() => {
    if (query === sent.current) return;
    sent.current = query;
    set({ q: query || undefined });
  }, [query]);
  useEffect(() => {
    const q = search.q ?? "";
    if (q === sent.current) return;
    sent.current = q;
    setTyped(q);
  }, [search.q]);

  // An instance decides version and loader; otherwise the filters do.
  const loaderApplies = info.loaderKinds.includes(kind);
  const filters: DiscoverQuery = {
    query,
    kind,
    game: scope ? scope.game_version : (search.game ?? null),
    loader: scope
      ? source === "curseforge" && kind !== "mod"
        ? null
        : scope.loader
      : loaderApplies
        ? (search.loader ?? null)
        : null,
    category: info.categories ? (search.cat ?? null) : null,
    // Most downloaded first until there are words to match; then the site's best match.
    sort:
      info.sorts.length === 0
        ? null
        : search.sort && info.sorts.includes(search.sort)
          ? search.sort
          : query
            ? "relevance"
            : "downloads",
  };

  // CurseForge goes through Swoop's proxy (or a key): always asked, so "Try again" really
  // tries again. Only when every route fails does the page say it can't be reached.
  const results = useInfiniteQuery(discoverQueries.search(source, filters));
  // Pages can overlap when a site's ranking shifts between requests: keep the first of each.
  const seen = new Set<string>();
  const hits = (results.data?.pages.flatMap((p) => p.hits) ?? []).filter(
    (h) => !seen.has(h.id) && Boolean(seen.add(h.id)),
  );
  const total = results.data?.pages[0]?.total ?? 0;
  const keyMissing =
    source === "curseforge" && results.isError && needsCurseforgeKey(results.error);

  // Load the next page a little before the end comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = results;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const entering = useEntrance();
  // What the scoped instance already has, so its Add buttons start as Added.
  const installed = useQuery({ ...contentQueries.list(scope?.name ?? ""), enabled: !!scope });
  const have = new Set(
    (installed.data ?? []).flatMap((i) => [
      ...(i.project_id ? [i.project_id] : []),
      ...(i.curseforge_id ? [String(i.curseforge_id)] : []),
    ]),
  );

  // Selecting several to add at once (mods, resource packs and shaders).
  const [picked, setPicked] = useState<DiscoverHit[]>([]);
  const toggle = (h: DiscoverHit) =>
    setPicked((p) => (p.some((x) => x.id === h.id) ? p.filter((x) => x.id !== h.id) : [...p, h]));
  // A new site or kind starts a new selection.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on these only
  useEffect(() => setPicked([]), [source, kind]);

  // The dialog: opening adds a history entry, so Back closes it; closing goes back to it.
  const opened = useRef(false);
  const open = (id: string) => {
    opened.current = true;
    set({ project: id, tab: undefined }, true);
  };
  const close = () => {
    if (opened.current) {
      opened.current = false;
      router.history.back();
    } else set({ project: undefined, tab: undefined });
  };
  // Escape with nothing open clears the selection.
  useEffect(() => {
    if (search.project || picked.length === 0) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setPicked([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [search.project, picked.length]);

  const filtered =
    Boolean(query) ||
    Boolean(filters.category) ||
    (!scope && (Boolean(search.game) || Boolean(filters.loader))) ||
    Boolean(scope);
  const clearFilters = () => {
    setTyped("");
    set({
      q: undefined,
      game: undefined,
      loader: undefined,
      cat: undefined,
      for: canAdd ? ALL : search.for,
    });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="@container flex min-w-0 flex-1 flex-col overflow-y-auto">
        <ScreenTitle
          title="Discover"
          actions={
            canAdd ? (
              <ScopePicker
                instances={list}
                value={scope?.name ?? null}
                onChange={(name) => set({ for: name ?? ALL })}
              />
            ) : undefined
          }
        >
          {kind === "modpack"
            ? `${info.credit.replace(/\.$/, "")}. Each one becomes its own instance.`
            : `${kindLabel[kind]} from ${info.label}${scope ? `, filtered to what runs on ${scope.name}` : ""}.`}
        </ScreenTitle>

        <div className="flex flex-col gap-4 px-8 pb-1">
          <Segmented
            label="Site"
            size="sm"
            value={source}
            onChange={(s) =>
              set({
                source: s === "modrinth" ? undefined : s,
                type: sourceInfo(s).kinds.includes(kind) && kind !== "modpack" ? kind : undefined,
                cat: undefined,
                sort: undefined,
                loader: undefined,
                project: undefined,
                tab: undefined,
              })
            }
            options={SOURCES.map((s) => ({
              value: s.id,
              label: s.label,
              icon: <img src={s.mark} alt="" className="size-4 rounded-[3px] object-contain" />,
            }))}
          />
          {info.kinds.length > 1 && (
            <Segmented
              label="What to browse"
              value={kind}
              onChange={(k) =>
                set({
                  type: k === "modpack" ? undefined : k,
                  cat: undefined,
                  loader: undefined,
                  project: undefined,
                  tab: undefined,
                })
              }
              options={info.kinds.map((k) => ({
                value: k,
                label: kindLabel[k],
                icon: KIND_ICON[k],
              }))}
            />
          )}
        </div>

        <div
          hidden={keyMissing}
          className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-background/90 px-8 pt-4 pb-4 backdrop-blur-md"
        >
          <label className="relative min-w-56 flex-1">
            <span className="sr-only">
              Search {info.label} {kindLabel[kind].toLowerCase()}
            </span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  focusCard(0);
                }
              }}
              placeholder={`Search ${kindLabel[kind].toLowerCase()}`}
              className="h-10 w-full rounded-md bg-sunken pr-10 pl-10 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
            />
            {typed && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setTyped("")}
                className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          {!scope && (
            <GameFilter
              value={search.game ?? null}
              onChange={(g) => set({ game: g ?? undefined })}
              instances={list}
            />
          )}
          {!scope && loaderApplies && (
            <Select
              label="Loader"
              value={search.loader ?? ""}
              onChange={(v) => set({ loader: v || undefined })}
              options={[
                { value: "", label: "Any loader" },
                ...LOADERS.map((l) => ({ value: l, label: loaderName[l] ?? l })),
              ]}
            />
          )}
          {info.categories && !keyMissing && (
            <CategoryFilter
              source={source}
              kind={kind}
              value={search.cat ?? null}
              onChange={(c) => set({ cat: c ?? undefined })}
            />
          )}
          {info.sorts.length > 0 && (
            <Select
              label="Sort"
              value={filters.sort ?? "downloads"}
              onChange={(v) => set({ sort: v as Sort })}
              options={info.sorts.map((s) => ({ value: s, label: sortLabel[s] }))}
            />
          )}
        </div>

        <div className="flex flex-col gap-3 px-8 pb-28">
          <p className="pixel-label h-4" aria-live="polite">
            {results.isSuccess &&
              !keyMissing &&
              `${compactCount(total)}${total >= 10_000 && source === "curseforge" ? "+" : ""} ${total === 1 ? kindNoun[kind] : kindLabel[kind].toLowerCase()} on ${info.label}${scope ? ` for ${scope.name}` : ""}`}
          </p>
          {keyMissing ? (
            <CurseforgeUnreachable error={results.error} onRetry={() => void results.refetch()} />
          ) : results.isPending ? (
            <ResultSkeletons count={8} />
          ) : results.isError ? (
            <Empty
              title={`Couldn't reach ${info.label}`}
              body={results.error.message}
              action={<Button onClick={() => void results.refetch()}>Try again</Button>}
            />
          ) : hits.length === 0 ? (
            <Empty
              icon={<SearchX />}
              title="Nothing found"
              body={
                scope
                  ? `Nothing here runs on ${scope.name} (${scope.game_version}, ${loaderLabel[scope.loader]}). Try other words, or show what runs anywhere.`
                  : query
                    ? `${info.label} has no ${kindLabel[kind].toLowerCase()} matching "${query}" with these filters.`
                    : "Try fewer filters."
              }
              action={
                filtered ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : null
              }
            />
          ) : (
            <ul
              data-enter={entering || undefined}
              data-results
              className="grid grid-cols-1 gap-3 @min-[62rem]:grid-cols-2"
            >
              {hits.map((h, i) => (
                <li key={h.id} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                  <ResultCard
                    hit={h}
                    index={i}
                    scope={scope}
                    installed={have.has(h.id)}
                    selectable={canAdd}
                    selected={picked.some((p) => p.id === h.id)}
                    selecting={picked.length > 0}
                    onToggle={() => toggle(h)}
                    onOpen={() => open(h.id)}
                  />
                </li>
              ))}
            </ul>
          )}
          {isFetchingNextPage && <ResultSkeletons count={2} />}
          <div ref={sentinel} aria-hidden="true" className="h-px" />
        </div>
      </div>

      {canAdd && picked.length > 0 && (
        <SelectionBar
          source={source}
          picked={picked}
          instances={list}
          scope={scope}
          onClear={() => setPicked([])}
          onDone={(ids) => setPicked((p) => p.filter((h) => !ids.includes(h.id)))}
        />
      )}

      {search.project && (
        <ProjectDialog
          key={`${source}:${search.project}`}
          source={source}
          kind={kind}
          id={search.project}
          tab={search.tab}
          onTab={(tab) => set({ tab: tab === "overview" ? undefined : tab })}
          onClose={close}
          scope={scope?.name ?? null}
        />
      )}
    </div>
  );
}

// ---------- keyboard: arrows move between cards ----------

function cards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-results] [data-card]")];
}

function focusCard(i: number) {
  const all = cards();
  all[Math.max(0, Math.min(all.length - 1, i))]?.focus();
}

function onCardKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
  const grid = e.currentTarget.closest("[data-results]");
  const columns = grid
    ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length
    : 1;
  const step =
    e.key === "ArrowDown"
      ? columns
      : e.key === "ArrowUp"
        ? -columns
        : e.key === "ArrowRight"
          ? 1
          : e.key === "ArrowLeft"
            ? -1
            : 0;
  if (!step) return;
  e.preventDefault();
  if (index + step < 0) {
    // Above the first row: back to the search box.
    document.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    return;
  }
  focusCard(index + step);
}

// ---------- filters ----------

function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; group?: string }[];
  className?: string;
}) {
  return (
    <label className="flex min-w-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(selectClass, "max-w-48", className)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Minecraft versions: the ones the player's instances run first, then every release. */
function GameFilter({
  value,
  onChange,
  instances,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  instances: Instance[];
}) {
  const versions = useQuery(queries.versions());
  const mine = [...new Set(instances.map((i) => i.game_version))].sort((a, b) =>
    compareVersions(b, a),
  );
  const releases = (versions.data ?? [])
    .filter((v) => v.kind === "release" && !mine.includes(v.id))
    .map((v) => v.id);
  return (
    <label className="flex min-w-0 items-center">
      <span className="sr-only">Minecraft version</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(selectClass, "max-w-44")}
      >
        <option value="">Any version</option>
        {mine.length > 0 && (
          <optgroup label="Your instances">
            {mine.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </optgroup>
        )}
        {releases.length > 0 && (
          <optgroup label="Every release">
            {releases.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </optgroup>
        )}
        {value && !mine.includes(value) && !releases.includes(value) && (
          <option value={value}>{value}</option>
        )}
      </select>
    </label>
  );
}

function CategoryFilter({
  source,
  kind,
  value,
  onChange,
}: {
  source: Source;
  kind: Kind;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const cats = useQuery(discoverQueries.categories(source, kind));
  if (!cats.data?.length) return null;
  return (
    <Select
      label="Category"
      value={value ?? ""}
      onChange={(v) => onChange(v || null)}
      options={[
        { value: "", label: "Any category" },
        ...cats.data.map((c) => ({ value: c.id, label: c.name })),
      ]}
    />
  );
}

function ScopePicker({
  instances,
  value,
  onChange,
}: {
  instances: Instance[];
  value: string | null;
  onChange: (name: string | null) => void;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="pixel-label shrink-0">Adding to</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(selectClass, "max-w-64")}
      >
        <option value="">Any instance (show everything)</option>
        {instances.map((i) => (
          <option key={i.name} value={i.name}>
            {i.name} ({i.game_version})
          </option>
        ))}
      </select>
    </label>
  );
}

// ---------- results ----------

function ResultCard({
  hit,
  index,
  scope,
  installed,
  selectable,
  selected,
  selecting,
  onToggle,
  onOpen,
}: {
  hit: DiscoverHit;
  index: number;
  scope: Instance | null;
  installed: boolean;
  selectable: boolean;
  selected: boolean;
  /** Something is selected: checkboxes stay shown. */
  selecting: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const updated = ago(hit.updated);
  const click = (e: MouseEvent) => {
    // Cmd- or Ctrl-click selects instead of opening.
    if (selectable && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onToggle();
      return;
    }
    onOpen();
  };
  // Right-click: the same things the card does, plus the project's page where it has one.
  const page =
    hit.source === "modrinth" ? `https://modrinth.com/project/${encodeURIComponent(hit.id)}` : null;
  const menu: MenuList = [
    { label: "Show details", icon: <PanelRight />, shortcut: "open", onSelect: onOpen },
    ...(selectable
      ? [{ label: selected ? "Deselect" : "Select", icon: <CheckSquare />, onSelect: onToggle }]
      : []),
    ...(page
      ? [
          "separator" as const,
          { label: "View on Modrinth", icon: <ExternalLink />, onSelect: () => openLink(page) },
          {
            label: "Copy link",
            icon: <Copy />,
            onSelect: () =>
              void navigator.clipboard
                .writeText(page)
                .then(() => toast.success("Link copied"))
                .catch(() => toast.error("Couldn't copy the link")),
          },
        ]
      : []),
  ];
  return (
    <ContextMenu entries={menu} label={hit.title}>
      {/* The whole card opens the project through one full-size button underneath; the checkbox
          and Add button sit above it, so no control is nested inside another. */}
      <div
        data-selected={selected || undefined}
        className={cn(
          "group/row chunky relative flex h-full min-h-[8.75rem] items-start gap-4 p-4",
          "transition-[translate,box-shadow,background-color] duration-150 ease-[var(--ease-out)] has-[>button:active]:translate-y-[4px] has-[>button:active]:shadow-[0_2px_0_var(--color-edge)] has-[>button:active]:duration-75",
          "has-[>button:focus-visible]:ring-3 has-[>button:focus-visible]:ring-ring/45",
          selected
            ? "bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_6%)] ring-2 ring-foreground/70"
            : "hover:bg-[color-mix(in_oklab,var(--color-raised),var(--color-foreground)_3%)]",
        )}
      >
        <button
          type="button"
          data-card
          aria-label={hit.title}
          aria-haspopup="dialog"
          onClick={click}
          onKeyDown={(e) => onCardKey(e, index)}
          className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none"
        />
        <div className="relative shrink-0">
          <ProjectIcon src={hit.icon_url} title={hit.title} className="size-16" />
          {selectable && (
            <label
              className={cn(
                "absolute -top-2 -left-2 z-10 grid size-7 cursor-pointer place-items-center rounded-md bg-background shadow-[0_2px_0_var(--color-edge)] transition-opacity duration-150",
                "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/45",
                selected || selecting
                  ? "opacity-100"
                  : "opacity-0 group-hover/row:opacity-100 group-has-[:focus-visible]/row:opacity-100",
              )}
            >
              <input
                type="checkbox"
                checked={selected}
                onChange={onToggle}
                aria-label={`Select ${hit.title}`}
                className="peer absolute inset-0 cursor-pointer opacity-0"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 place-items-center rounded-[5px] border-2",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-muted-foreground/60",
                )}
              >
                {selected && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            </label>
          )}
        </div>
        <div className="pointer-events-none min-w-0 flex-1">
          <p className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-base font-extrabold">{hit.title}</span>
            {hit.author && (
              <span className="min-w-0 shrink truncate text-xs text-muted-foreground">
                by {hit.author}
              </span>
            )}
          </p>
          <p className="mt-1 line-clamp-2 min-h-10 text-sm break-words text-muted-foreground">
            {hit.description}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <SourceBadge source={hit.source} />
            {hit.downloads > 0 && (
              <Stat icon={<Download />} value={compactCount(hit.downloads)} label="downloads" />
            )}
            {hit.follows !== null && hit.follows > 0 && (
              <Stat icon={<Heart />} value={compactCount(hit.follows)} label="follows" />
            )}
            {updated && <Stat icon={<CalendarClock />} value={updated} label="updated" />}
            <LoaderChips loaders={hit.loaders} />
            {hit.kind === "modpack" && hit.game_versions[0] && (
              <span className="text-xs font-semibold text-muted-foreground">
                {hit.game_versions[0]}
                {hit.game_versions.length > 1 ? ` +${hit.game_versions.length - 1}` : ""}
              </span>
            )}
          </p>
        </div>
        {scope && installable(hit.source, hit.kind) && (
          <div className="relative z-10 self-center">
            <InstallButton
              source={hit.source}
              instance={scope.name}
              project={hit.id}
              title={hit.title}
              kind={hit.kind}
              installed={installed}
            />
          </div>
        )}
      </div>
    </ContextMenu>
  );
}

function ResultSkeletons({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 @min-[62rem]:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders with no identity
        <div key={i} className="chunky flex min-h-[8.75rem] items-start gap-4 p-4">
          <div className="skeleton size-16 shrink-0 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="skeleton h-4 w-1/2 rounded" />
            <div className="skeleton h-3.5 w-full rounded" />
            <div className="skeleton h-3.5 w-3/4 rounded" />
            <div className="skeleton mt-1.5 h-3 w-2/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Every route to CurseForge failed: Swoop's proxy, and any key to fall back on. */
function CurseforgeUnreachable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const navigate = useNavigate();
  const problem = curseforgeProblem(error);
  return (
    <Empty
      icon={<CloudOff />}
      title={problem.title}
      body={
        <>
          {problem.body} If you have a CurseForge API key of your own, you can use it instead (an
          advanced option in Settings).
        </>
      }
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {problem.retry && <Button onClick={onRetry}>Try again</Button>}
          <Button variant="secondary" onClick={() => void navigate(settingsLink("curseforge-key"))}>
            <KeyRound /> Use your own key
          </Button>
        </div>
      }
    />
  );
}

// ---------- adding several at once ----------

function SelectionBar({
  source,
  picked,
  instances,
  scope,
  onClear,
  onDone,
}: {
  source: Source;
  picked: DiscoverHit[];
  instances: Instance[];
  scope: Instance | null;
  onClear: () => void;
  onDone: (ids: string[]) => void;
}) {
  const client = useQueryClient();
  const [into, setInto] = useState<string>(scope?.name ?? instances[0]?.name ?? "");
  const [busy, setBusy] = useState<{ at: number; of: number } | null>(null);
  useEffect(() => {
    if (scope) setInto(scope.name);
  }, [scope]);
  const run = async () => {
    if (!into) return;
    const done: string[] = [];
    const failed: string[] = [];
    // One after another: each plans first, so a clash or a missing build fails alone.
    for (const [i, h] of picked.entries()) {
      setBusy({ at: i + 1, of: picked.length });
      try {
        await installProject(source, into, h.id);
        done.push(h.id);
      } catch (e) {
        failed.push(`${h.title}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setBusy(null);
    void client.invalidateQueries({ queryKey: ["content", into] });
    void client.invalidateQueries({ queryKey: ["content-fit"] });
    if (done.length)
      toast.success(
        `Added ${done.length} to ${into}`,
        failed.length ? `Not added: ${failed.join("; ")}` : "And anything they need.",
      );
    else toast.error("Nothing was added", failed.join("; "));
    onDone(done);
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-4">
      <section
        aria-label="Selected"
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-3 rounded-xl bg-popover py-2.5 pr-2.5 pl-4 shadow-[0_6px_0_var(--color-edge),0_18px_40px_rgb(0_0_0/0.35)] [animation:rise_240ms_var(--ease-out)_both]"
      >
        <p className="text-sm font-bold tabular-nums" aria-live="polite">
          {busy ? `Adding ${busy.at} of ${busy.of}` : `${picked.length} selected`}
        </p>
        <label className="flex min-w-0 items-center gap-2">
          <span className="pixel-label">To</span>
          <select
            value={into}
            onChange={(e) => setInto(e.target.value)}
            disabled={Boolean(busy)}
            className={cn(selectClass, "h-9 max-w-52")}
          >
            {instances.map((i) => (
              <option key={i.name} value={i.name}>
                {i.name} ({i.game_version})
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          className="h-9"
          onClick={() => void run()}
          disabled={!into || Boolean(busy)}
        >
          Add {picked.length}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onClear}
          disabled={Boolean(busy)}
          aria-label="Clear the selection"
        >
          <X />
        </Button>
      </section>
    </div>
  );
}
