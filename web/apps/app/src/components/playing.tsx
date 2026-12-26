// An instance's Playing tab: where the launcher stays while its game runs. How long it's been
// up, what it's using, and what it prints. After it closes, how long you played, until you
// leave.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { Console } from "@/components/console";
import { TuneCard } from "@/components/tune-card";
import { memory } from "@/lib/format";
import type { Live } from "@/lib/live";
import { playTime } from "@/lib/power";
import { clock } from "@/lib/stats";
import { call, type Instance } from "@/lib/swoop";

const EVERY = 2000; // ms between looks at what the game uses
const KEPT = 31; // of them, so the lines cover a minute

export function Playing({ inst, live }: { inst: Instance; live: Live }) {
  const running = live.state === "running";
  return (
    <div className="flex flex-col gap-6">
      {running ? (
        <Now key={live.startedAt} name={inst.name} startedAt={live.startedAt} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Tile label="You played for">
            {playTime(Math.max(1, (live.endedAt ?? 0) - (live.startedAt ?? 0)))}
          </Tile>
          <Tile label="Played in all">{playTime(inst.play_time_secs)}</Tile>
        </div>
      )}
      {!running && <TuneCard inst={inst} running={live.state !== "stopped"} onlyChanges />}
      <Card title="Console" subtitle="What the game prints while it runs." bodyClassName="p-4">
        <Console
          instance={inst.name}
          lines={live.log}
          received={live.received}
          className="h-[26rem]"
        />
      </Card>
    </div>
  );
}

interface Sample {
  memory: number;
  /** Percent of the whole computer; null until there are two looks to compare. */
  cpu: number | null;
}

function Now({ name, startedAt }: { name: string; startedAt: number | null }) {
  const samples = useUsage(name);
  const now = samples.at(-1);
  const cpu = samples.flatMap((s) => (s.cpu === null ? [] : [s.cpu]));
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Tile label="Playing for">
        <Clock since={startedAt} />
      </Tile>
      <Tile
        label="Memory"
        line={<Line values={samples.map((s) => s.memory)} top={(m) => m * 1.25} />}
      >
        {now ? memory(now.memory) : "…"}
      </Tile>
      <Tile label="Processor" line={<Line values={cpu} top={(m) => Math.max(25, m * 1.25)} />}>
        {cpu.length ? `${Math.round(cpu.at(-1) as number)}%` : "…"}
      </Tile>
    </div>
  );
}

function Tile({ label, children, line }: { label: string; children: ReactNode; line?: ReactNode }) {
  return (
    <div className="chunky relative flex h-28 flex-col gap-1 p-4">
      <span className="pixel-label">{label}</span>
      <span className="display text-3xl leading-none tabular-nums">{children}</span>
      {line}
    </div>
  );
}

function Clock({ since }: { since: number | null }) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, []);
  // A timer isn't announced every second to a screen reader.
  return <span role="timer">{clock(now - (since ?? now))}</span>;
}

/** The last minute, along the bottom of its tile, growing in from the right. The number
 *  above it says the value now. */
function Line({ values, top }: { values: number[]; top: (max: number) => number }) {
  if (values.length < 2) return null;
  const max = top(Math.max(...values));
  const points = values.map((v, i) => `${KEPT - values.length + i},${1 - v / max}`);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${KEPT - 1} 1`}
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-11 w-full overflow-hidden rounded-b-xl"
    >
      <polygon
        points={`${KEPT - values.length},1 ${points.join(" ")} ${KEPT - 1},1`}
        className="fill-brand/10"
      />
      <polyline
        points={points.join(" ")}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-brand"
      />
    </svg>
  );
}

/** What the game uses, looked at every couple of seconds while this is on screen. */
function useUsage(name: string): Sample[] {
  const [samples, setSamples] = useState<Sample[]>([]);
  const last = useRef<{ at: number; cpu: number } | null>(null);
  useEffect(() => {
    let gone = false;
    const look = async () => {
      if (document.hidden) return;
      // Not known (the game just closed, or the system won't say): the last values stay.
      const u = await call("game_usage", { name }).catch(() => null);
      if (gone || !u) return;
      const at = performance.now();
      const before = last.current;
      last.current = { at, cpu: u.cpu_ms };
      const cpu =
        before && at > before.at
          ? Math.min(100, Math.max(0, ((u.cpu_ms - before.cpu) / (at - before.at) / u.cores) * 100))
          : null;
      setSamples((s) => [...s, { memory: u.memory_mb, cpu }].slice(-KEPT));
    };
    void look();
    const t = setInterval(() => void look(), EVERY);
    return () => {
      gone = true;
      clearInterval(t);
    };
  }, [name]);
  return samples;
}
