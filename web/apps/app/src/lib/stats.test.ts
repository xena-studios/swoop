import { describe, expect, it } from "vitest";
import { byDay, byMonth, chartTop, clock, distance, longest, played, total } from "./stats";
import type { Instance } from "./swoop";

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime() / 1000;
const session = (start: number, end: number, instance = "A") => ({ instance, start, end });

describe("stats", () => {
  const now = new Date(2026, 11, 25, 15);

  it("counts each day's time, and splits a night over midnight", () => {
    const days = byDay(
      [
        session(at(2026, 12, 24, 23), at(2026, 12, 25, 1)),
        session(at(2026, 12, 25, 10), at(2026, 12, 25, 10, 30)),
        session(at(2026, 11, 1), at(2026, 11, 1, 5)),
      ],
      7,
      now,
    );
    expect(days.map((d) => d.secs)).toEqual([0, 0, 0, 0, 0, 3600, 5400]);
    expect(days[6]?.start).toEqual(new Date(2026, 11, 25));
  });

  it("counts months across a new year", () => {
    const months = byMonth(
      [session(at(2025, 12, 31, 23), at(2026, 1, 1, 2))],
      12,
      new Date(2026, 0, 5),
    );
    expect(months).toHaveLength(12);
    expect(months.slice(-2).map((m) => m.secs)).toEqual([3600, 7200]);
    expect(total(months)).toBe(10_800);
  });

  it("keeps the time of a deleted instance", () => {
    const list = [{ name: "A", play_time_secs: 100 }] as Instance[];
    const all = [session(0, 40), session(50, 80, "Gone")];
    expect(played(list, all)).toBe(130);
    expect(longest(all)).toBe(40);
    expect(longest([])).toBe(0);
  });

  it("picks a round top for the chart", () => {
    expect(chartTop([{ start: now, secs: 0 }])).toBe(1800);
    expect(chartTop([{ start: now, secs: 3 * 3600 }])).toBe(4 * 3600);
  });

  it("writes times and distances", () => {
    expect(clock(65)).toBe("1:05");
    expect(clock(3729)).toBe("1:02:09");
    expect(distance(840)).toBe("840 m");
    expect(distance(12_400)).toBe(`${(12.4).toLocaleString()} km`);
  });
});
