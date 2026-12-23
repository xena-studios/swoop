import { describe, expect, it } from "vitest";
import type { CrashNotice } from "@/lib/swoop";
import { crashQueue, nextCrashNotice, queueCrashNotices } from "./crash-notice";

const notice = (summary: string): CrashNotice => ({
  instance: "PvP 1.8.9",
  summary,
  exit_code: 1,
  swoop_involved: false,
  suspects: [],
  disabled: [],
  report: `/crash-reports/${summary}.txt`,
});

describe("crash notice queue", () => {
  it("shows each crash once, in order, however many times it's handed over", () => {
    queueCrashNotices([notice("a")]);
    queueCrashNotices([notice("a"), notice("b")]);
    expect(crashQueue().map((n) => n.summary)).toEqual(["a", "b"]);
    nextCrashNotice();
    queueCrashNotices([notice("a")]);
    expect(crashQueue().map((n) => n.summary)).toEqual(["b"]);
    nextCrashNotice();
    expect(crashQueue()).toEqual([]);
  });
});
