import { describe, expect, it } from "vitest";
import {
  LEVELS,
  type Level,
  levelAt,
  levels,
  matches,
  splitMatches,
  visible,
  windowed,
} from "./console";

const LOG = [
  "[19:41:02] [main/INFO]: Loading Minecraft 26.4",
  "[19:41:04] [main/WARN]: Reference map 'iris.refmap.json' could not be read",
  "[19:41:09] [Render thread/ERROR]: Couldn't load a texture",
  'java.lang.NullPointerException: Cannot invoke "Object.toString()"',
  "\tat net.minecraft.client.gui.screen.TitleScreen.render(TitleScreen.java:221)",
  "Caused by: java.io.IOException: gone",
  "\t... 12 more",
  "[19:41:12] [Render thread/DEBUG]: Sound engine started",
  "[INFO] Setting user: AppTest",
  "plain line from a mod",
];

describe("levels", () => {
  it("reads tags and keeps stack traces with their error", () => {
    expect(levels(LOG)).toEqual([
      "info",
      "warn",
      "error",
      "error",
      "error",
      "error",
      "error",
      "debug",
      "info",
      "info",
    ]);
  });
  it("gives one line the same level as the whole read", () => {
    const all = levels(LOG);
    expect(LOG.map((_, i) => levelAt(LOG, i))).toEqual(all);
  });
  it("treats a bare exception as an error and leading plain lines as info", () => {
    expect(levels(["hello", "java.lang.IllegalStateException", "\tat a.b(C.java:1)"])).toEqual([
      "info",
      "error",
      "error",
    ]);
  });
});

describe("visible", () => {
  it("keeps every line when every level is shown", () => {
    expect(visible(LOG, new Set(LEVELS))).toHaveLength(LOG.length);
  });
  it("filters by level", () => {
    expect(visible(LOG, new Set<Level>(["warn"]))).toEqual([1]);
    expect(visible(LOG, new Set<Level>(["error"]))).toEqual([2, 3, 4, 5, 6]);
  });
  it("is fast enough for 100,000 lines", () => {
    const big = Array.from({ length: 100_000 }, (_, i) => LOG[i % LOG.length] as string);
    const t = performance.now();
    const rows = visible(big, new Set<Level>(["error", "warn"]));
    matches(big, rows, "texture");
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe("matches", () => {
  it("finds rows containing the query, ignoring case", () => {
    expect(matches(LOG, [0, 1, 2, 7], "LOAD")).toEqual([0, 2]);
    expect(matches(LOG, [0, 1], "")).toEqual([]);
  });
  it("splits a line around each match", () => {
    expect(splitMatches("a Sound sound", "sound")).toEqual([
      ["a ", false],
      ["Sound", true],
      [" ", false],
      ["sound", true],
    ]);
    expect(splitMatches("abc", "")).toEqual([["abc", false]]);
    expect(splitMatches("abc", "x")).toEqual([["abc", false]]);
  });
});

describe("windowed", () => {
  it("draws what's on screen plus a margin", () => {
    expect(windowed(100_000, 20, 20_000, 400, 10)).toEqual({ start: 990, end: 1030 });
    expect(windowed(5, 20, 0, 400, 10)).toEqual({ start: 0, end: 5 });
  });
});
