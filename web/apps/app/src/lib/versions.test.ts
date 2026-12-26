import { describe, expect, it } from "vitest";
import {
  compareVersions,
  eraOf,
  groupEras,
  loaderFor,
  loaderVersionLabel,
  recommendedMemory,
} from "./versions";

describe("versions", () => {
  it("orders release ids", () => {
    expect(compareVersions("1.8.9", "1.14")).toBeLessThan(0);
    expect(compareVersions("1.21.4", "1.21")).toBeGreaterThan(0);
    expect(compareVersions("26.4", "1.21.4")).toBeGreaterThan(0);
  });
  it("picks the loader", () => {
    expect(loaderFor("1.8.9")).toBe("legacy-fabric");
    expect(loaderFor("1.13.2")).toBe("legacy-fabric");
    expect(loaderFor("1.3.1")).toBe("legacy-fabric");
    // Nothing older has a loader: vanilla.
    for (const v of [
      "1.2.5",
      "1.0",
      "b1.7.3",
      "a1.2.6",
      "c0.30_01c",
      "rd-132211",
      "inf-20100618",
      "12w08a",
      "11w47a",
    ])
      expect(loaderFor(v)).toBe("vanilla");
    expect(loaderFor("1.14")).toBe("fabric");
    expect(loaderFor("26.4")).toBe("fabric");
  });
  it("groups eras in order", () => {
    expect(eraOf("1.8.9")).toBe("1.8");
    expect(eraOf("26.4")).toBe("26");
    const eras = groupEras(
      ["1.21.4", "1.21", "1.20.1", "1.8.9", "1.8"].map((id) => ({
        id,
        kind: "release" as const,
        released: "",
      })),
    );
    expect(eras.map((e) => e.id)).toEqual(["1.21", "1.20", "1.8"]);
    expect(eras[0]?.versions).toHaveLength(2);
  });
  it("suggests memory", () => {
    expect(recommendedMemory("1.8.9", false)).toBe(2048);
    expect(recommendedMemory("1.21.4", false)).toBe(3072);
    expect(recommendedMemory("1.21.4", true)).toBe(6144);
  });
});

describe("loaders", () => {
  it("shows Forge versions without the game version", () => {
    expect(loaderVersionLabel({ game_version: "1.20.1", loader_version: "1.20.1-47.4.28" })).toBe(
      "47.4.28",
    );
    expect(
      loaderVersionLabel({ game_version: "1.8.9", loader_version: "1.8.9-11.15.1.2318-1.8.9" }),
    ).toBe("11.15.1.2318");
    expect(loaderVersionLabel({ game_version: "1.21.1", loader_version: "21.1.268" })).toBe(
      "21.1.268",
    );
  });
});
