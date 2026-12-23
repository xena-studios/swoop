import { describe, expect, it } from "vitest";
import type { Instance } from "@/lib/swoop";
import { freeName } from "./start-chooser";

const inst = (name: string): Instance => ({
  name,
  game_version: "1.8.9",
  loader: "legacy-fabric",
  memory_mb: 2048,
  created: 0,
});

describe("freeName", () => {
  it("keeps a free name and numbers a taken one", () => {
    expect(freeName("PvP 1.8.9", [])).toBe("PvP 1.8.9");
    expect(freeName("PvP 1.8.9", [inst("pvp 1.8.9")])).toBe("PvP 1.8.9 (2)");
    expect(freeName("PvP 1.8.9", [inst("PvP 1.8.9"), inst("PvP 1.8.9 (2)")])).toBe("PvP 1.8.9 (3)");
  });
});
