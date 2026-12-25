// Stats: how much you've played and what, and what Minecraft counted in your worlds. All of it
// is worked out on this computer and stays there.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Card } from "@/components/card";
import { InstanceIcon } from "@/components/pixel";
import { Segmented } from "@/components/segmented";
import { cn } from "@/lib/cn";
import { playTime } from "@/lib/power";
import { queries } from "@/lib/queries";
import {
  type Bucket,
  byDay,
  byMonth,
  chartTop,
  distance,
  hours,
  longest,
  played,
  statsQuery,
  total,
} from "@/lib/stats";
import type { Instance, PlaySession, WorldTotals } from "@/lib/swoop";

const none = (secs: number) => (secs > 0 ? playTime(secs) : "None");

export function StatsScreen() {
  const stats = useQuery(statsQuery());
  const instances = useQuery(queries.instances());
  const list = instances.data ?? [];
  const sessions = stats.data?.sessions ?? [];
  const all = played(list, sessions);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <header
        data-tauri-drag-region="deep"
        className="flex flex-wrap items-center gap-5 px-8 pt-12 pb-6"
      >
        <Link
          to="/instances"
          aria-label="Library"
          className="grid size-10 place-items-center rounded-md text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="display text-4xl leading-none">Stats</h1>
          <p className="mt-2 text-base text-muted-foreground">
            How much you've played, and what you did there. Only on this computer.
          </p>
        </div>
      </header>
      {stats.isPending || instances.isPending ? null : stats.isError ? (
        <p className="px-8 text-sm text-muted-foreground">{stats.error.message}</p>
      ) : all === 0 && stats.data.worlds.worlds === 0 ? (
        <div className="mx-8 grid place-items-center gap-2 rounded-xl border-2 border-dashed border-rule p-10 text-center">
          <p className="font-extrabold">Nothing to count yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Play something and your time shows up here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 px-8 pb-10">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Figure label="Played in all">{none(all)}</Figure>
            <Figure label="Last 7 days">{none(total(byDay(sessions, 7)))}</Figure>
            <Figure label="Longest session">{none(longest(sessions))}</Figure>
          </dl>
          <TimeChart sessions={sessions} all={all} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <MostPlayed list={list} />
            <Worlds totals={stats.data.worlds} />
          </div>
        </div>
      )}
    </div>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="chunky flex flex-col gap-1.5 p-5">
      <dt className="pixel-label">{label}</dt>
      <dd className="display text-3xl leading-none">{children}</dd>
    </div>
  );
}

type Range = "days" | "months";
const long = (b: Bucket, range: Range) =>
  b.start.toLocaleDateString(
    undefined,
    range === "days"
      ? { weekday: "short", day: "numeric", month: "short" }
      : { month: "long", year: "numeric" },
  );

/** Time played, a bar a day (or a month). The line over it reads out the bar pointed at. */
function TimeChart({ sessions, all }: { sessions: PlaySession[]; all: number }) {
  const [range, setRange] = useState<Range>("days");
  const [at, setAt] = useState<number | null>(null);
  const bars = range === "days" ? byDay(sessions, 30) : byMonth(sessions, 12);
  const top = chartTop(bars);
  const over = at === null ? undefined : bars[at];
  const first = sessions[0];
  const noted = sessions.reduce((sum, s) => sum + s.end - s.start, 0);
  return (
    <Card
      title="Time played"
      subtitle={
        over
          ? `${long(over, range)}: ${none(over.secs).toLowerCase()}`
          : `${range === "days" ? "Last 30 days" : "Last 12 months"}: ${none(total(bars)).toLowerCase()}`
      }
      actions={
        <Segmented<Range>
          label="Show"
          size="sm"
          value={range}
          onChange={(r) => {
            setRange(r);
            setAt(null);
          }}
          options={[
            { value: "days", label: "30 days" },
            { value: "months", label: "12 months" },
          ]}
        />
      }
      bodyClassName="px-6 pt-6 pb-5"
    >
      <div aria-hidden="true" className="grid grid-cols-[2.25rem_1fr] gap-x-2">
        <div className="relative h-44 text-right text-xs text-muted-foreground tabular-nums">
          <span className="absolute top-0 right-0 -translate-y-1/2">{hours(top)}</span>
          <span className="absolute top-1/2 right-0 -translate-y-1/2">{hours(top / 2)}</span>
          <span className="absolute right-0 bottom-0 translate-y-1/2">0</span>
        </div>
        <div className="relative h-44 border-b border-rule bg-[linear-gradient(var(--color-rule),var(--color-rule)),linear-gradient(var(--color-rule),var(--color-rule))] bg-[size:100%_1px] bg-[position:0_0,0_50%] bg-no-repeat">
          <div key={range} className="flex h-full" onPointerLeave={() => setAt(null)}>
            {bars.map((b, i) => (
              <div
                key={b.start.getTime()}
                data-bar=""
                onPointerEnter={() => setAt(i)}
                className="flex h-full flex-1 items-end px-px"
              >
                <div
                  style={{ height: `${(b.secs / top) * 100}%` }}
                  className={cn(
                    "mx-auto w-full max-w-6 origin-bottom animate-[grow-up_420ms_var(--ease-out)_backwards] rounded-t-[4px] bg-brand transition-opacity duration-150",
                    b.secs > 0 && "min-h-[3px]",
                    at !== null && at !== i && "opacity-45",
                  )}
                />
              </div>
            ))}
          </div>
        </div>
        <div />
        <div className="mt-2 flex text-xs text-muted-foreground">
          {bars.map((b, i) => (
            <span key={b.start.getTime()} className="relative h-4 flex-1">
              {(range === "months" || (bars.length - 1 - i) % 7 === 0) && (
                <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                  {b.start.toLocaleDateString(
                    undefined,
                    range === "months" ? { month: "short" } : { day: "numeric", month: "short" },
                  )}
                </span>
              )}
            </span>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>Time played by {range === "days" ? "day" : "month"}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.start.getTime()}>
              <th scope="row">{long(b, range)}</th>
              <td>{none(b.secs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Play time from before Swoop noted days (or from another launcher) is only in the total. */}
      {all - noted > 60 && (
        <p className="mt-4 text-xs text-muted-foreground">
          {first
            ? `Counted by day since ${new Date(first.start * 1000).toLocaleDateString(undefined, { dateStyle: "medium" })}. The total also has what you played before that.`
            : "Counted by day from your next game on. The total has what you played before."}
        </p>
      )}
    </Card>
  );
}

function MostPlayed({ list }: { list: Instance[] }) {
  const top = list
    .filter((i) => (i.play_time_secs ?? 0) > 0)
    .sort((a, b) => (b.play_time_secs ?? 0) - (a.play_time_secs ?? 0))
    .slice(0, 6);
  const most = top[0]?.play_time_secs ?? 1;
  return (
    <Card title="Most played" bodyClassName="p-3">
      {top.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">None of your instances yet.</p>
      ) : (
        <ul className="flex flex-col">
          {top.map((i) => (
            <li key={i.name}>
              <Link
                to="/instances/$name"
                params={{ name: i.name }}
                className="flex items-center gap-3 rounded-md p-3 outline-none transition-colors duration-100 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken">
                  <InstanceIcon inst={i} className="size-7" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-extrabold">{i.name}</span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {playTime(i.play_time_secs)}
                    </span>
                  </span>
                  <span className="mt-1.5 block h-1.5 rounded-[2px] bg-sunken">
                    <span
                      className="block h-full min-w-1 rounded-[2px] bg-brand"
                      style={{ width: `${((i.play_time_secs ?? 0) / most) * 100}%` }}
                    />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Worlds({ totals: t }: { totals: WorldTotals }) {
  const rows: [string, string][] = [
    ["Blocks mined", t.blocks_mined.toLocaleString()],
    ["Distance", distance(t.distance_m)],
    ["Mobs killed", t.mobs_killed.toLocaleString()],
    ["Deaths", t.deaths.toLocaleString()],
    ["Jumps", t.jumps.toLocaleString()],
  ];
  return (
    <Card
      title="In your worlds"
      subtitle={
        t.worlds === 0
          ? undefined
          : `From ${t.worlds === 1 ? "your singleplayer world" : `your ${t.worlds} singleplayer worlds`}. Servers keep their own.`
      }
      bodyClassName="px-6 py-3"
    >
      {t.worlds === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          What you mine, fight and travel in singleplayer is added up here.
        </p>
      ) : (
        <dl className="flex flex-col divide-y">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-lg font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
