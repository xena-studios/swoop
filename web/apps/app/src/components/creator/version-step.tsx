// The version step: release families as posters, a family's versions beside them, and the
// loader for whoever wants to pick one.
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, Star } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { CoverArt, PosterCard, UpdateNotes } from "@/components/cover";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { coverFor, familyOf, TRADEMARK_NOTICE, updateName } from "@/lib/covers";
import { loaderLabel } from "@/lib/format";
import { packQueries, swoopMissingNote } from "@/lib/pack";
import { queries } from "@/lib/queries";
import type { GameVersion, LoaderId } from "@/lib/swoop";
import { badgeFor, isPreRelease, loaderFor, loaderWhy, POPULAR } from "@/lib/versions";

export function VersionStep({
  entering,
  versions,
  latest,
  selected,
  vanilla,
  onSelect,
  onVanilla,
  loaderPick,
  loaderVersion,
  onLoader,
  onlyLoader,
  packOnly,
  onNext,
  loaderMode,
}: {
  /** Show only the versions this loader has builds for (picked on the start screen). */
  onlyLoader: LoaderId | null;
  /** The Swoop modpack: only 1.7 and newer (older releases launch, but the pack isn't made for them). */
  packOnly: boolean;
  /** "none": Vanilla; "swoop": Fabric preselected with the other loaders on offer; "full": every
   *  loader and Vanilla (Custom). */
  loaderMode: LoaderMode;
  entering: boolean;
  versions: GameVersion[] | undefined;
  latest: string | undefined;
  selected: string;
  vanilla: boolean;
  onSelect: (v: string) => void;
  onVanilla: (v: boolean) => void;
  loaderPick: LoaderId | null;
  loaderVersion: string | null;
  onLoader: (loader: LoaderId | null, version: string | null) => void;
  onNext: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [snapshots, setSnapshots] = useState(false);
  const games = useQuery({
    ...queries.loaderGames(onlyLoader ?? "fabric"),
    enabled: onlyLoader !== null,
  });
  // Until the loader's list arrives, show nothing rather than versions it can't run; if it
  // can't be fetched, show every version (the loader picker still checks each one).
  const supported = useMemo(
    () => (onlyLoader && !games.isError ? new Set(games.data ?? []) : null),
    [onlyLoader, games.data, games.isError],
  );
  const shown = useMemo(() => {
    let out = supported ? (versions ?? []).filter((v) => supported.has(v.id)) : versions;
    if (packOnly) out = out?.filter((v) => !beforePack(v.id));
    return out;
  }, [versions, supported, packOnly]);
  // A loader for older games only (Babric: Beta 1.7.3) has no releases to choose from.
  const noReleases =
    Boolean(games.data && shown?.length) && !shown?.some((v) => v.kind === "release");
  const all = snapshots || (onlyLoader !== null && noReleases);
  // The pack: a version before 1.7 (the default from another path) moves to the newest release.
  useEffect(() => {
    if (!packOnly || !beforePack(selected)) return;
    const first = shown?.find((v) => v.kind === "release");
    if (first) onSelect(first.id);
  }, [packOnly, selected, shown, onSelect]);
  // Coming from the start screen with a loader: land on its newest release.
  useEffect(() => {
    if (!supported || !games.data || supported.has(selected)) return;
    const first = shown?.find((v) => v.kind === "release") ?? shown?.[0];
    if (first) onSelect(first.id);
  }, [supported, games.data, selected, shown, onSelect]);
  const families = useMemo(() => {
    const q = filter.trim();
    const releases = (shown ?? []).filter(
      (v) =>
        v.kind === "release" &&
        (!q ||
          v.id.includes(q) ||
          (updateName(v.id) ?? "").toLowerCase().includes(q.toLowerCase())),
    );
    const out = groupFamilies(releases);
    if (!all) return out;
    for (const g of GROUPS) {
      const vs = (shown ?? []).filter((v) => v.kind === g.kind && (!q || v.id.includes(q)));
      if (!vs.length) continue;
      if (g.id === SNAPSHOTS) out.unshift({ id: g.id, versions: vs });
      else out.push({ id: g.id, versions: vs });
    }
    return out;
  }, [shown, filter, all]);
  const selectedKind = (versions ?? []).find((v) => v.id === selected)?.kind;
  const selectedFamily = GROUPS.find((g) => g.kind === selectedKind)?.id ?? familyOf(selected);
  const family = families.find((f) => f.id === selectedFamily);
  const auto = loaderFor(selected);

  return (
    <div className="flex items-start gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Find a version"
              placeholder="Find a version or update"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-11 pl-10"
            />
          </div>
          <Segmented
            label="Which versions"
            value={all ? "all" : "releases"}
            onChange={(v) => setSnapshots(v === "all")}
            options={[
              { value: "releases", label: "Releases" },
              { value: "all", label: "All versions" },
            ]}
          />
        </div>

        {!versions || (onlyLoader && !games.data && !games.isError) ? (
          <div
            role="status"
            aria-label="Loading versions"
            className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-6"
          >
            {Array.from({ length: 10 }, (_, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders
              <div key={n} aria-hidden="true" className="flex flex-col gap-2.5">
                <div className="skeleton aspect-square rounded-xl" />
                <div className="skeleton h-4 w-1/2 rounded-sm" />
              </div>
            ))}
          </div>
        ) : families.length === 0 ? (
          <p className="text-muted-foreground">No version matches "{filter}".</p>
        ) : (
          <div
            data-enter={entering || undefined}
            className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-6"
          >
            {families.map((f, i) => (
              <div key={f.id} style={{ "--i": i } as CSSProperties}>
                <FamilyPoster
                  family={f}
                  latest={latest}
                  selected={f.id === selectedFamily}
                  onSelect={() => onSelect(defaultIn(f))}
                  onPlay={() => {
                    onSelect(f.id === selectedFamily ? selected : defaultIn(f));
                    onNext();
                  }}
                />
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{TRADEMARK_NOTICE}</p>
      </div>

      <VersionDetail
        family={family}
        selected={selected}
        latest={latest}
        vanilla={vanilla}
        auto={auto}
        onSelect={onSelect}
        onVanilla={onVanilla}
        loaderPick={loaderPick}
        loaderVersion={loaderVersion}
        onLoader={onLoader}
        onNext={onNext}
        loaderMode={loaderMode}
        settling={Boolean(supported && !supported.has(selected))}
      />
    </div>
  );
}

type LoaderMode = "none" | "swoop" | "full";

const SNAPSHOTS = "snapshots";
/** The groups that aren't a release family, by the manifest's kind; shown with "All versions". */
const GROUPS = [
  { id: SNAPSHOTS, kind: "snapshot", label: "Snapshots" },
  { id: "beta", kind: "old_beta", label: "Beta" },
  { id: "alpha", kind: "old_alpha", label: "Alpha" },
] as const;
const groupOf = (id: string) => GROUPS.find((g) => g.id === id);

/** Versions before 1.7 (1.0 to 1.6.4, Beta, Alpha): they launch, but the Swoop modpack isn't
 *  made for them. */
export function beforePack(id: string): boolean {
  if (isPreRelease(id) || /^(?:11w|12w0)/.test(id)) return true;
  const m = /^1\.(\d+)(?:\.|$)/.exec(id);
  return m !== null && Number(m[1]) < 7;
}

interface Family {
  id: string;
  versions: GameVersion[];
}

/** Releases grouped by family ("1.21" holds 1.21 to 1.21.11), newest first. */
function groupFamilies(releases: GameVersion[]): Family[] {
  const out: Family[] = [];
  for (const v of releases) {
    const id = familyOf(v.id);
    const last = out.at(-1);
    if (last && last.id === id) last.versions.push(v);
    else out.push({ id, versions: [v] });
  }
  return out;
}

/** What picking a family selects: its popular version if it has one (1.8.9), else its newest. */
function defaultIn(f: Family): string {
  return (f.versions.find((v) => POPULAR.has(v.id)) ?? f.versions[0])?.id ?? f.id;
}

function FamilyPoster({
  family,
  latest,
  selected,
  onSelect,
  onPlay,
}: {
  family: Family;
  latest: string | undefined;
  selected: boolean;
  onSelect: () => void;
  onPlay: () => void;
}) {
  const group = groupOf(family.id);
  const lead = defaultIn(family);
  const cover = group
    ? { ...coverFor(group.id === SNAPSHOTS ? "Snapshots" : lead), title: group.label }
    : coverFor(family.id);
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  const name = group ? group.label : updateName(family.id);
  const badge = family.versions.some((v) => v.id === latest)
    ? "New"
    : family.versions.some((v) => v.id === "1.8.9")
      ? "PvP classic"
      : null;
  return (
    <PosterCard
      label={group ? group.label : family.id}
      meta={
        group
          ? count(family.versions.length, "build")
          : (name ?? count(family.versions.length, "release"))
      }
      selected={selected}
      onSelect={onSelect}
      onPlay={onPlay}
      playLabel="Choose"
      cover={<CoverArt cover={cover} className="size-full" />}
      badge={
        badge ? (
          <span className="rounded-sm bg-primary px-2 py-1 font-pixel text-xs text-primary-foreground shadow-[0_3px_0_var(--color-brand-edge)]">
            {badge}
          </span>
        ) : POPULAR.has(lead) ? (
          <span className="grid size-7 place-items-center rounded-sm bg-black/70">
            <Star className="size-4 fill-brand text-brand" aria-label="Popular" />
          </span>
        ) : undefined
      }
    />
  );
}

function VersionDetail({
  family,
  selected,
  latest,
  vanilla,
  auto,
  onSelect,
  onVanilla,
  loaderPick,
  loaderVersion,
  onLoader,
  onNext,
  loaderMode,
  settling,
}: {
  loaderMode: LoaderMode;
  /** The version shown isn't one the chosen loader has; the right one comes next. */
  settling: boolean;
  family: Family | undefined;
  selected: string;
  latest: string | undefined;
  vanilla: boolean;
  auto: LoaderId;
  onSelect: (v: string) => void;
  onVanilla: (v: boolean) => void;
  loaderPick: LoaderId | null;
  loaderVersion: string | null;
  onLoader: (loader: LoaderId | null, version: string | null) => void;
  onNext: () => void;
}) {
  const choices = useQuery(queries.loaderChoices(selected));
  // Loaders other than Swoop's own Fabric family, when this version has them.
  const others = (choices.data ?? []).filter(
    (ch) => ch.loader !== "fabric" && ch.loader !== "legacy-fabric",
  );
  const picked = others.find((ch) => ch.loader === loaderPick);
  // A loader picked for another version that this one doesn't have: back to Fabric. Not while
  // the picker is still moving to a version it runs on.
  useEffect(() => {
    if (loaderPick && choices.data && !picked && !settling) onLoader(null, null);
  }, [loaderPick, choices.data, picked, settling, onLoader]);
  const shownLoader: LoaderId = vanilla ? "vanilla" : (picked?.loader ?? auto);
  const avail = useQuery({
    ...packQueries.availability(selected, shownLoader),
    enabled: Boolean(selected) && shownLoader !== "vanilla",
  });
  const missing = swoopMissingNote({ game_version: selected, loader: shownLoader }, avail.data);
  const group = family ? groupOf(family.id) : undefined;
  const noNotes = group !== undefined;
  const cover = coverFor(group?.id === SNAPSHOTS ? "Snapshots" : selected);
  const name = updateName(selected);
  const current = family?.versions.find((v) => v.id === selected);
  const badge = current ? badgeFor(current, latest) : null;
  return (
    <aside className="sticky top-0 flex w-72 shrink-0 flex-col gap-5 self-start max-lg:hidden">
      <CoverArt
        cover={cover}
        className="aspect-square w-full shrink-0 rounded-xl shadow-[0_6px_0_var(--color-edge)]"
      />
      <div>
        <p className="display flex items-center gap-2 text-3xl leading-none">
          {selected}
          {badge && (
            <span className="rounded-sm bg-primary px-2 py-1 font-pixel text-xs text-primary-foreground">
              {badge}
            </span>
          )}
        </p>
        {name && <p className="pixel-label mt-2">{name}</p>}
      </div>
      <UpdateNotes version={noNotes ? null : selected} />
      <label className="flex flex-col gap-1.5">
        <span className="pixel-label">Version</span>
        <select
          value={selected}
          onChange={(e) => onSelect(e.target.value)}
          className="h-11 rounded-md bg-sunken px-3 font-mono text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          {(family?.versions ?? []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.id}
            </option>
          ))}
        </select>
      </label>
      {loaderMode === "none" ? (
        <p className="text-sm text-muted-foreground">Plain Minecraft, no mods.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5">
            <span className="pixel-label">Mod loader</span>
            <select
              value={vanilla ? "vanilla" : (picked?.loader ?? "auto")}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "vanilla") onVanilla(true);
                else if (v === "auto") onLoader(null, null);
                else onLoader(v as LoaderId, null);
              }}
              className="h-11 rounded-md bg-sunken px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
            >
              <option value="auto">
                {loaderLabel[auto]}
                {others.length > 0 ? " (recommended)" : ""}
              </option>
              {others.map((ch) => (
                <option key={ch.loader} value={ch.loader}>
                  {loaderLabel[ch.loader]}
                </option>
              ))}
              {loaderMode === "full" && auto !== "vanilla" && (
                <option value="vanilla">Vanilla</option>
              )}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            {loaderWhy[shownLoader]}
            {missing && ` ${missing}.`}
          </p>
          {picked && (
            <label className="flex flex-col gap-1.5">
              <span className="pixel-label">{loaderLabel[picked.loader]} version</span>
              <select
                value={loaderVersion ?? picked.default_version ?? ""}
                onChange={(e) => onLoader(picked.loader, e.target.value)}
                className="h-11 rounded-md bg-sunken px-3 font-mono text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                {picked.builds.map((b) => (
                  <option key={b.version} value={b.version}>
                    {b.label}
                    {b.recommended ? " (recommended)" : b.stable ? "" : " (beta)"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <Button size="lg" onClick={onNext}>
        Next <ArrowRight />
      </Button>
    </aside>
  );
}
