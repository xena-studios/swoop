import { describe, expect, it } from "vitest";
import { coverTransitionName, transitionKind } from "./motion";

describe("transitionKind", () => {
  it("skips the first load and plain search changes", () => {
    expect(transitionKind(undefined, "/")).toBe(false);
    expect(transitionKind("/instances/", "/instances/")).toBe(false);
    expect(transitionKind("/host/new", "/host/new", "start", "modpack")).toBe(false);
  });
  it("drills between the library and an instance", () => {
    expect(transitionKind("/instances/", "/instances/PvP%201.8.9")).toEqual(["drill-in"]);
    expect(transitionKind("/instances/PvP%201.8.9", "/instances")).toEqual(["drill-out"]);
  });
  it("slides creator steps the way you're going", () => {
    expect(transitionKind("/instances/new", "/instances/new", undefined, "version")).toEqual([
      "step-forward",
    ]);
    expect(transitionKind("/instances/new", "/instances/new", "customize", "version")).toEqual([
      "step-back",
    ]);
    expect(transitionKind("/instances/new", "/instances/new", "version", "start")).toEqual([
      "step-back",
    ]);
  });
  it("fades between rail screens", () => {
    expect(transitionKind("/", "/settings")).toEqual(["screen"]);
    expect(transitionKind("/instances/", "/instances/new")).toEqual(["screen"]);
  });
});

describe("coverTransitionName", () => {
  it("is a stable CSS identifier per instance", () => {
    const a = coverTransitionName("PvP 1.8.9");
    expect(a).toMatch(/^cover-[a-z0-9]+$/);
    expect(coverTransitionName("PvP 1.8.9")).toBe(a);
    expect(coverTransitionName("Survival")).not.toBe(a);
  });
});
