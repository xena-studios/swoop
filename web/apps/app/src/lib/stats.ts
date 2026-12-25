// The Stats screen's numbers. Swoop notes each time a game is played, and Minecraft keeps the
// player's counts in each world (crates/swoop-core/src/stats.rs); days and months are the
// player's own, so they're worked out here.
import { queryOptions } from "@tanstack/react-query";
import { call, type Instance, type PlaySession } from "./swoop";

export const statsQuery = () =>
  queryOptions({
    queryKey: ["stats"],
    queryFn: () => call("play_stats"),
    // Playing, deleting worlds and renaming instances all change it: read on every visit.
    staleTime: 0,
  });

export interface Bucket {
  /** Its first moment. */
  start: Date;
  secs: number;
}

/** Time played in each stretch between `edges`; a session across an edge counts on both sides. */
function fill(sessions: PlaySession[], edges: Date[]): Bucket[] {
  const at = edges.map((d) => d.getTime() / 1000);
  const out = edges.slice(0, -1).map((start) => ({ start, secs: 0 }));
  for (const s of sessions)
    for (let i = 0; i < out.length; i++) {
      const from = Math.max(s.start, at[i] as number);
      const to = Math.min(s.end, at[i + 1] as number);
      if (to > from) (out[i] as Bucket).secs += to - from;
    }
  return out;
}

/** The last `n` days, today last. */
export function byDay(sessions: PlaySession[], n: number, now = new Date()): Bucket[] {
  // Built from the date, not by adding 24 hours: some days are 23 or 25 long.
  const day = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
  return fill(
    sessions,
    Array.from({ length: n + 1 }, (_, i) => day(i - n + 1)),
  );
}

/** The last `n` months, this one last. */
export function byMonth(sessions: PlaySession[], n: number, now = new Date()): Bucket[] {
  return fill(
    sessions,
    Array.from(
      { length: n + 1 },
      (_, i) => new Date(now.getFullYear(), now.getMonth() + i - n + 1, 1),
    ),
  );
}

export const total = (buckets: Bucket[]) => buckets.reduce((sum, b) => sum + b.secs, 0);

export const longest = (sessions: PlaySession[]) =>
  sessions.reduce((max, s) => Math.max(max, s.end - s.start), 0);

/** All play time: every instance's own total, and what's noted of instances since deleted. */
export function played(instances: Instance[], sessions: PlaySession[]): number {
  const here = new Set(instances.map((i) => i.name));
  return (
    instances.reduce((sum, i) => sum + (i.play_time_secs ?? 0), 0) +
    sessions.reduce((sum, s) => sum + (here.has(s.instance) ? 0 : s.end - s.start), 0)
  );
}

const HOUR = 3600;
const TOPS = [0.5, 1, 2, 4, 6, 8, 12, 16, 24, 40, 60, 100, 160, 240, 400, 744].map((h) => h * HOUR);

/** The chart's top line: the first round number of hours every bar fits under. */
export const chartTop = (buckets: Bucket[]) => {
  const most = Math.max(0, ...buckets.map((b) => b.secs));
  return TOPS.find((t) => t >= most) ?? most;
};

/** "30m", "4h" for the chart's lines. */
export const hours = (secs: number) =>
  secs < HOUR ? `${Math.round(secs / 60)}m` : `${Math.round((secs / HOUR) * 10) / 10}h`;

/** "840 m", "12.4 km". */
export const distance = (m: number) =>
  m < 1000
    ? `${m.toLocaleString()} m`
    : `${(m / 1000).toLocaleString(undefined, { maximumFractionDigits: m < 100_000 ? 1 : 0 })} km`;

/** A running clock: "4:07", "1:02:09". */
export function clock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / HOUR);
  const m = Math.floor((s % HOUR) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
