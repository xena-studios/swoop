// "Copy setup to another version": pick an instance and a version, see what happens to every
// mod, pack and setting (carried, converted, replaced, or not available and why), untick what
// you don't want, then create. Plan from crates/swoop-core/src/carryover.rs.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Link2 } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { Card, ScreenTitle } from "@/components/card";
import { InstanceCover } from "@/components/cover";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  activeCount,
  type CarryItem,
  type CarryPlan,
  carry,
  carryQueries,
  counts,
  GROUPS,
  isActive,
  onCarryDone,
  packSelected,
  STATUS_LABEL,
  STATUS_MARK,
  toggle,
} from "@/lib/carry";
import { cn } from "@/lib/cn";
import { loaderLabel } from "@/lib/format";
import { useEntrance } from "@/lib/motion";
import { queries } from "@/lib/queries";
import type { Instance, LoaderId } from "@/lib/swoop";
import { loaderFor } from "@/lib/versions";

export interface CarrySearch {
  from?: string;
  to?: string;
}

export const validateCarrySearch = (s: Record<string, unknown>): CarrySearch => ({
  ...(typeof s.from === "string" ? { from: s.from.slice(0, 64) } : {}),
  ...(typeof s.to === "string" && /^[\w.-]{1,32}$/.test(s.to) ? { to: s.to } : {}),
});

/** Versions people copy to most; the rest are in the list. */
const POPULAR = ["1.21.4", "1.20.1", "1.16.5", "1.12.2", "1.8.9"];

/** Unavailable mods past this many fold behind a "show" row, so a long list stays readable. */
const FOLD = 4;

export function CarryScreen() {
  const search = useSearch({ strict: false }) as CarrySearch;
  const navigate = useNavigate();
  const instances = useQuery(queries.instances());
  const versions = useQuery(queries.versions());
  const source = instances.data?.find((i) => i.name === search.from) ?? null;
  const [game, setGame] = useState<string | null>(search.to ?? null);
  const [loader, setLoader] = useState<LoaderId | "auto">("auto");

  const setSource = (name: string | null) =>
    void navigate({ to: "/instances/copy", search: name ? { from: name } : {}, replace: true });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ScreenTitle
        title="Copy setup"
        actions={
          <Button variant="secondary" onClick={() => window.history.back()}>
            <ArrowLeft /> Back
          </Button>
        }
      >
        Your mods, settings, key bindings and packs, on another version.
      </ScreenTitle>
      <div className="flex flex-col gap-6 px-8 pb-10">
        {!source ? (
          <SourcePicker
            instances={instances.data ?? []}
            loading={instances.isPending}
            onPick={(n) => setSource(n)}
          />
        ) : (
          <>
            <TargetPicker
              source={source}
              versions={(versions.data ?? [])
                // A setup moves with its loader; nothing before 1.3.1 has one.
                .filter((v) => v.kind === "release" && loaderFor(v.id) !== "vanilla")
                .map((v) => v.id)}
              game={game}
              onGame={(g) => {
                setGame(g);
                setLoader("auto");
              }}
              loader={loader}
              onLoader={setLoader}
              onChangeSource={() => setSource(null)}
            />
            {game && (
              <PlanView
                key={`${source.name}|${game}|${loader}`}
                source={source}
                game={game}
                loader={loader === "auto" ? null : loader}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- step 1: which instance ----------

function SourcePicker({
  instances,
  loading,
  onPick,
}: {
  instances: Instance[];
  loading: boolean;
  onPick: (name: string) => void;
}) {
  const entering = useEntrance();
  return (
    <Card title="Copy from" subtitle="Pick the instance you've set up the way you like.">
      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-20 rounded-lg" />
          ))}
        </div>
      ) : instances.length === 0 ? (
        <p className="text-sm text-muted-foreground">Make an instance first, then copy it here.</p>
      ) : (
        <div data-enter={entering || undefined} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {instances.map((inst, i) => (
            <button
              key={inst.name}
              type="button"
              onClick={() => onPick(inst.name)}
              style={{ "--i": i } as CSSProperties}
              className="group flex items-center gap-3 rounded-lg bg-sunken p-3 text-left shadow-[0_4px_0_var(--color-edge)] outline-none transition-[translate,box-shadow,background-color] duration-150 ease-[var(--ease-out)] hover:-translate-y-0.5 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none"
            >
              <InstanceCover inst={inst} className="size-12 shrink-0 rounded-md" />
              <span className="min-w-0">
                <span className="block truncate font-extrabold">{inst.name}</span>
                <span className="pixel-label block truncate">
                  {inst.game_version} · {loaderLabel[inst.loader]}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------- step 2: which version ----------

function TargetPicker({
  source,
  versions,
  game,
  onGame,
  loader,
  onLoader,
  onChangeSource,
}: {
  source: Instance;
  versions: string[];
  game: string | null;
  onGame: (g: string) => void;
  loader: LoaderId | "auto";
  onLoader: (l: LoaderId | "auto") => void;
  onChangeSource: () => void;
}) {
  const choices = useQuery({ ...queries.loaderChoices(game ?? ""), enabled: !!game });
  const quick = POPULAR.filter((v) => v !== source.game_version);
  const latest = versions[0];
  if (latest && latest !== source.game_version && !quick.includes(latest)) quick.unshift(latest);
  const loaderOptions = [
    { value: "auto" as const, label: "Best match" },
    ...(choices.data ?? []).map((c) => ({ value: c.loader, label: loaderLabel[c.loader] })),
  ];
  return (
    <Card
      title="Copy to"
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          From <strong className="text-foreground">{source.name}</strong> (
          {loaderLabel[source.loader]} {source.game_version})
          <Button variant="link" size="sm" className="h-auto px-0" onClick={onChangeSource}>
            Change
          </Button>
        </span>
      }
      bodyClassName="flex flex-col gap-5 p-6"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {quick.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onGame(v)}
            aria-pressed={game === v}
            className={cn(
              "h-10 rounded-md px-4 text-base font-bold shadow-[0_4px_0_var(--color-edge)] outline-none transition-[translate,box-shadow,background-color,color] duration-150 ease-[var(--ease-out)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none",
              game === v
                ? "bg-primary text-primary-foreground shadow-[0_4px_0_var(--color-brand-edge)]"
                : "bg-sunken hover:bg-muted",
            )}
          >
            {v}
          </button>
        ))}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          or
          <select
            className="h-10 rounded-md bg-sunken px-3 text-base font-bold text-foreground shadow-[0_4px_0_var(--color-edge)] outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
            value={game && !quick.includes(game) ? game : ""}
            onChange={(e) => e.target.value && onGame(e.target.value)}
          >
            <option value="">Another version…</option>
            {versions
              .filter((v) => v !== source.game_version)
              .map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
          </select>
        </label>
      </div>
      {game && (
        <div className="flex flex-col gap-2">
          <p className="pixel-label">Mod loader</p>
          <Segmented
            label="Mod loader"
            value={loader}
            onChange={onLoader}
            options={loaderOptions}
          />
        </div>
      )}
    </Card>
  );
}

// ---------- step 3: the plan ----------

function PlanView({
  source,
  game,
  loader,
}: {
  source: Instance;
  game: string;
  loader: LoaderId | null;
}) {
  const q = useQuery(carryQueries.plan(source.name, game, loader));
  const [plan, setPlan] = useState<CarryPlan | null>(null);
  useEffect(() => setPlan(q.data ?? null), [q.data]);

  if (q.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <p className="text-sm text-muted-foreground">
          Checking every mod, pack and setting against {game}…
        </p>
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-28 rounded-xl" />
        ))}
      </div>
    );
  }
  if (q.isError || !plan) {
    return (
      <Card title="Couldn't make a plan">
        <p className="text-sm text-muted-foreground">{q.error?.message ?? "Try again."}</p>
      </Card>
    );
  }
  return <Plan plan={plan} onPlan={setPlan} source={source} />;
}

function Plan({
  plan,
  onPlan,
  source,
}: {
  plan: CarryPlan;
  onPlan: (p: CarryPlan) => void;
  source: Instance;
}) {
  const entering = useEntrance(1200);
  const c = counts(plan);
  const pack = packSelected(plan);
  return (
    <div className="flex gap-6 max-lg:flex-col">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div
          className="chunky flex flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4"
          data-enter={entering || undefined}
        >
          <p className="text-sm">
            <span className="font-extrabold">
              {loaderLabel[plan.loader as LoaderId] ?? plan.loader} {plan.game}.
            </span>{" "}
            <span className="text-muted-foreground">{plan.loader_reason}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(c) as (keyof typeof c)[])
              .filter((k) => c[k] > 0)
              .map((k) => (
                <span
                  key={k}
                  className={cn(
                    "rounded-md bg-sunken px-2.5 py-1 text-xs font-bold",
                    statusTone(k),
                  )}
                >
                  {STATUS_MARK[k]} {c[k]} {STATUS_LABEL[k].toLowerCase()}
                </span>
              ))}
          </div>
        </div>
        {GROUPS.map((g, gi) => {
          const items = plan.items.filter((i) => i.group === g.id);
          if (items.length === 0) return null;
          return (
            <PlanGroup
              key={g.id}
              title={g.title}
              items={items}
              plan={plan}
              pack={pack}
              index={gi}
              entering={entering}
              onToggle={(id) => onPlan(toggle(plan, id))}
            />
          );
        })}
      </div>
      <CreatePanel plan={plan} source={source} />
    </div>
  );
}

function statusTone(s: CarryItem["status"]) {
  return {
    carried: "text-ok-text",
    converted: "text-brand",
    replaced: "text-brand",
    unavailable: "text-muted-foreground",
  }[s];
}

function PlanGroup({
  title,
  items,
  plan,
  pack,
  index,
  entering,
  onToggle,
}: {
  title: string;
  items: CarryItem[];
  plan: CarryPlan;
  pack: boolean;
  index: number;
  entering: boolean;
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  // Unavailable mods fold away past a few, so what does carry stays easy to see.
  const ordered = useMemo(
    () =>
      [...items].sort(
        (a, b) => Number(a.status === "unavailable") - Number(b.status === "unavailable"),
      ),
    [items],
  );
  const unavailable = ordered.filter((i) => i.status === "unavailable");
  const shown =
    open || unavailable.length <= FOLD
      ? ordered
      : ordered.slice(0, ordered.length - unavailable.length + FOLD);
  const hidden = ordered.length - shown.length;
  const active = items.filter((i) => isActive(plan, i)).length;
  return (
    <Card
      className="plan-group"
      title={title}
      actions={
        <span className="pixel-label tabular-nums">
          {active} of {items.length}
        </span>
      }
      bodyClassName="p-0"
    >
      <ul data-enter={entering || undefined} style={{ "--group": index } as CSSProperties}>
        {shown.map((item, i) => (
          <PlanRow
            key={item.id}
            item={item}
            covered={pack && item.via_pack}
            active={isActive(plan, item)}
            index={i}
            onToggle={() => onToggle(item.id)}
          />
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-2 border-t px-5 py-3 text-left text-sm font-bold text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45 focus-visible:ring-inset"
        >
          <ChevronDown className="size-4" /> Show {hidden} more that aren't available
        </button>
      )}
    </Card>
  );
}

function PlanRow({
  item,
  covered,
  active,
  index,
  onToggle,
}: {
  item: CarryItem;
  covered: boolean;
  active: boolean;
  index: number;
  onToggle: () => void;
}) {
  const disabled = !item.selectable || covered;
  return (
    <li
      style={{ "--i": index } as CSSProperties}
      className={cn(
        "flex items-start gap-4 border-t px-5 py-3.5 first:border-t-0 transition-opacity duration-200",
        !active && "opacity-60",
      )}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: a styled checkbox (chunky like the rest of the app); role and aria-checked carry the state */}
      <button
        type="button"
        role="checkbox"
        aria-checked={covered ? "mixed" : item.selected}
        aria-label={`${item.selected ? "Leave out" : "Include"} ${item.title}`}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-[4px] shadow-[0_3px_0_var(--color-edge)] outline-none transition-[background-color,translate,box-shadow] duration-150 ease-[var(--ease-out)] focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[3px] active:shadow-none disabled:cursor-not-allowed disabled:active:translate-y-0",
          item.selected && !covered ? "bg-primary text-primary-foreground" : "bg-sunken",
        )}
      >
        <Check
          className={cn(
            "size-4 transition-[opacity,scale] duration-150 ease-[var(--ease-out)]",
            item.selected && !covered ? "scale-100 opacity-100" : "scale-50 opacity-0",
          )}
          strokeWidth={3}
        />
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="truncate font-bold">{item.title}</span>
          <span className={cn("pixel-label", statusTone(item.status))}>
            {STATUS_MARK[item.status]} {STATUS_LABEL[item.status]}
          </span>
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {covered ? "Comes with the modpack." : item.detail}
        </p>
      </div>
    </li>
  );
}

function CreatePanel({ plan, source }: { plan: CarryPlan; source: Instance }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const instances = useQuery(queries.instances());
  const suggested = `${source.name.replace(/\s*\d+(\.\d+)+$/, "")} ${plan.game}`.trim();
  const [name, setName] = useState(suggested);
  const [link, setLink] = useState(false);
  const taken = (instances.data ?? []).some(
    (i) => i.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const n = activeCount(plan);

  const create = useMutation({
    mutationFn: () => carry("carry_apply", { plan, name: name.trim(), link }),
    onSuccess: async (created) => {
      const off = await onCarryDone((d) => {
        if (d.instance !== created) return;
        void off();
        if (d.error) toast.error(`Couldn't finish ${created}`, d.error);
        else if (d.outcome && d.outcome.problems.length > 0)
          toast.error(
            `${created} is ready, with ${d.outcome.problems.length} left out`,
            d.outcome.problems.slice(0, 3).join(" · "),
          );
        else toast.success(`${created} is ready`, "Same setup, new version.");
        void client.invalidateQueries({ queryKey: ["instances"] });
      });
      await client.invalidateQueries({ queryKey: ["instances"] });
      void navigate({ to: "/instances", search: { fresh: created } });
    },
    onError: (e) => toast.error("Couldn't start the copy", e.message),
  });

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-4 self-start lg:sticky lg:top-6 max-lg:w-full">
      <Card title="New instance" bodyClassName="flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-1.5">
          <span className="pixel-label">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={64}
            className="h-11 rounded-md bg-sunken px-3 font-bold shadow-[inset_0_2px_0_var(--color-edge)] outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
          />
          {taken && (
            <span className="text-xs text-danger-text">An instance has this name already.</span>
          )}
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={link}
          onClick={() => setLink(!link)}
          className="flex items-start gap-3 rounded-lg bg-sunken p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          <span
            className={cn(
              "relative mt-0.5 h-6 w-11 shrink-0 rounded-sm transition-colors duration-200",
              link ? "bg-primary" : "bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute top-1 size-4 rounded-[2px] transition-[left,background-color] duration-200 ease-[var(--ease-out)]",
                link ? "left-6 bg-primary-foreground" : "left-1 bg-foreground",
              )}
            />
          </span>
          <span>
            <span className="flex items-center gap-1.5 font-bold">
              <Link2 className="size-4" /> Keep settings in sync
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Key bindings, video and sound settings and Swoop's HUD follow between {source.name}{" "}
              and the copy each time a game closes. You can unlink it any time.
            </span>
          </span>
        </button>
        <Button
          size="lg"
          disabled={n === 0 || !name.trim() || taken || create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? "Starting…" : `Create with ${n} item${n === 1 ? "" : "s"}`}
          <ArrowRight />
        </Button>
        <p className="text-xs text-muted-foreground">
          {source.name} isn't changed. Worlds are only copied when you tick them.
        </p>
      </Card>
    </aside>
  );
}
