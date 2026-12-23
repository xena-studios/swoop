import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { appendLog, LOG_LIMIT, mergeBacklog, refreshAfterGame } from "./live";

describe("refreshAfterGame", () => {
  it("marks the instance's lists and the instance list stale, and nothing else", () => {
    const client = new QueryClient();
    const keys = [
      ["worlds", "A"],
      ["screenshots", "A"],
      ["logs", "A"],
      ["log", "A", "latest.log"],
      ["servers", "A"],
      ["instances"],
      ["worlds", "B"],
      ["skins"],
    ];
    for (const k of keys) client.setQueryData(k, 1);
    refreshAfterGame(client, "A");
    const stale = keys
      .filter((k) => client.getQueryState(k)?.isInvalidated)
      .map((k) => k.join("/"));
    expect(stale).toEqual([
      "worlds/A",
      "screenshots/A",
      "logs/A",
      "log/A/latest.log",
      "servers/A",
      "instances",
    ]);
  });
});

describe("appendLog", () => {
  it("appends", () => {
    expect(appendLog(["a"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });
  it("keeps only the newest lines", () => {
    const full = Array.from({ length: LOG_LIMIT }, (_, i) => String(i));
    const next = appendLog(full, ["new"]);
    expect(next).toHaveLength(LOG_LIMIT);
    expect(next.at(-1)).toBe("new");
    expect(next[0]).toBe("1");
  });
});

describe("mergeBacklog", () => {
  it("is the backlog when nothing arrived live", () => {
    expect(mergeBacklog(["a", "b"], [])).toEqual(["a", "b"]);
  });
  it("drops live lines the backlog already has", () => {
    expect(mergeBacklog(["a", "b", "c"], ["b", "c", "d"])).toEqual(["a", "b", "c", "d"]);
  });
  it("keeps live lines that came after it", () => {
    expect(mergeBacklog(["a"], ["x", "y"])).toEqual(["a", "x", "y"]);
  });
});
