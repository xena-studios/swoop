import { describe, expect, it } from "vitest";
import { clean } from "@/components/instance-advanced";
import { effectiveJvmArgs, effectiveMemory } from "./power";
import type { Instance } from "./swoop";
import { resolveTheme } from "./theme";

const inst: Instance = {
  name: "A",
  game_version: "1.21.4",
  loader: "fabric",
  memory_mb: 3072,
  created: 1,
  jvm_args: ["-Down=1"],
};

describe("defaults for instances", () => {
  it("uses the instance's own until it chooses the default", () => {
    const prefs = { show_advanced: false, default_memory_mb: 6144, default_jvm_args: ["-Dg=1"] };
    expect(effectiveMemory(inst, prefs)).toBe(3072);
    expect(effectiveJvmArgs(inst, prefs)).toEqual(["-Down=1"]);
    const using = { ...inst, launch: { default_memory: true, default_jvm_args: true } };
    expect(effectiveMemory(using, prefs)).toBe(6144);
    expect(effectiveJvmArgs(using, prefs)).toEqual(["-Dg=1"]);
    // No default set: its own memory.
    expect(effectiveMemory(using, { show_advanced: false })).toBe(3072);
  });

  it("keeps 'close the launcher' when cleaning a form", () => {
    expect(clean({ keep_launcher_open: false, maximized: false, wrapper: " " })).toEqual({
      keep_launcher_open: false,
    });
    expect(clean({ keep_launcher_open: null, gamemode: true })).toEqual({ gamemode: true });
  });
});

describe("theme", () => {
  it("resolves System from the computer", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
  });
});
