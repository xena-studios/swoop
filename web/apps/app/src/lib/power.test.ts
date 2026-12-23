import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  ago,
  bytes,
  compareGame,
  formatEnv,
  groupInstances,
  needsCommandApproval,
  type Prefs,
  parseEnv,
  playTime,
  savePrefs,
  sortInstances,
  splitArgs,
} from "./power";
import type { Instance } from "./swoop";

const inst = (name: string, extra: Partial<Instance> = {}): Instance => ({
  name,
  game_version: "1.21.4",
  loader: "fabric",
  memory_mb: 2048,
  created: 0,
  ...extra,
});

describe("library ordering", () => {
  const list = [
    inst("b", { game_version: "1.8.9", last_played: 100, created: 3 }),
    inst("A10", { game_version: "26.4", last_played: 300, created: 1 }),
    inst("a2", { game_version: "1.21.11", created: 2 }),
  ];
  it("sorts by name with numbers in order", () => {
    expect(sortInstances(list, "name").map((i) => i.name)).toEqual(["a2", "A10", "b"]);
  });
  it("sorts by last played, never-played last", () => {
    expect(sortInstances(list, "played").map((i) => i.name)).toEqual(["A10", "b", "a2"]);
  });
  it("sorts by version, newest first", () => {
    expect(sortInstances(list, "version").map((i) => i.game_version)).toEqual([
      "26.4",
      "1.21.11",
      "1.8.9",
    ]);
    expect(compareGame("1.21.11", "1.21.4")).toBeGreaterThan(0);
    expect(compareGame("1.8", "1.8.9")).toBeLessThan(0);
  });
  it("groups alphabetically with ungrouped last", () => {
    const g = groupInstances([
      inst("x"),
      inst("y", { group: "PvP" }),
      inst("z", { group: "Optimized Fabric" }),
      inst("w", { group: "  " }),
    ]);
    expect(g.map(([name, items]) => [name, items.length])).toEqual([
      ["Optimized Fabric", 1],
      ["PvP", 1],
      ["", 2],
    ]);
  });
});

describe("command lines and env", () => {
  it("splits like the launcher", () => {
    expect(splitArgs("nice -n 10")).toEqual(["nice", "-n", "10"]);
    expect(splitArgs(`env "A B=1" 'c d' e\\ f`)).toEqual(["env", "A B=1", "c d", "e f"]);
    expect(() => splitArgs("bad 'quote")).toThrow();
  });
  it("parses KEY=value lines and reports bad ones", () => {
    const { env, bad } = parseEnv("A=1\n\n B_2 = x=y \n9BAD=1\nnope");
    expect(env).toEqual({ A: "1", B_2: " x=y" });
    expect(bad).toEqual(["9BAD=1", "nope"]);
    expect(formatEnv({ A: "1", B: "2" })).toBe("A=1\nB=2");
  });
});

describe("formatting", () => {
  it("play time", () => {
    expect(playTime(0)).toBe("Not yet");
    expect(playTime(20)).toBe("Under a minute");
    expect(playTime(95)).toBe("1m");
    expect(playTime(7384)).toBe("2h 3m");
  });
  it("ago", () => {
    const now = 1_000_000;
    expect(ago(null, now)).toBe("Never");
    expect(ago(now - 30, now)).toBe("Just now");
    expect(ago(now - 600, now)).toBe("10 minutes ago");
    expect(ago(now - 3600, now)).toBe("An hour ago");
    expect(ago(now - 86_400, now)).toBe("Yesterday");
    expect(ago(now - 3 * 86_400, now)).toBe("3 days ago");
  });
  it("bytes", () => {
    expect(bytes(512)).toBe("512 B");
    expect(bytes(5_501_524)).toBe("5.2 MB");
    expect(bytes(48_211_000)).toBe("46 MB");
  });
  it("recognises the play refusal that asks for approval", () => {
    expect(needsCommandApproval(new Error("CONFIRM_COMMANDS: X runs commands"))).toBe(true);
    expect(needsCommandApproval(new Error("other"))).toBe(false);
  });
});

describe("savePrefs", () => {
  it("merges quick saves onto each other and writes them one at a time", async () => {
    const client = new QueryClient();
    client.setQueryData<Prefs>(["prefs"], { show_advanced: false, proxy: null });
    const writes: Prefs[] = [];
    let open = 0;
    let most = 0;
    const write = async (p: Prefs) => {
      open++;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 5));
      writes.push(p);
      open--;
    };
    await Promise.all([
      savePrefs(client, { default_memory_mb: 4096 }, write),
      savePrefs(client, { default_jvm_args: ["-XX:+UseZGC"] }, write),
    ]);
    expect(most).toBe(1);
    expect(writes.at(-1)).toEqual({
      show_advanced: false,
      proxy: null,
      default_memory_mb: 4096,
      default_jvm_args: ["-XX:+UseZGC"],
    });
  });

  it("goes on after a failed save, and passes the failure on", async () => {
    const client = new QueryClient();
    const writes: Prefs[] = [];
    const failed = savePrefs(client, { proxy: "x" }, () => Promise.reject(new Error("disk")));
    const next = savePrefs(client, { show_advanced: true }, async (p) => {
      writes.push(p);
    });
    await expect(failed).rejects.toThrow("disk");
    await next;
    expect(writes).toHaveLength(1);
  });
});
