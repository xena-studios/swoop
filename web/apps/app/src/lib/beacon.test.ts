import { describe, expect, it } from "vitest";
import { readDisabled, readDisabledJson, writeDisabled, writeDisabledJson } from "./beacon";

const DEFAULT = `# Swoop Beacon
game: ""

pack:
  url: ""

modules:
  # Swoop modules your players can't use here, by id.
  disabled: []
`;

describe("beacon config", () => {
  it("reads the default and flow lists", () => {
    expect(readDisabled(DEFAULT)).toEqual([]);
    expect(readDisabled("modules:\n  disabled: [zoom, 'fullbright']  # pvp\n")).toEqual([
      "zoom",
      "fullbright",
    ]);
    expect(readDisabled(null)).toEqual([]);
  });

  it("reads block lists", () => {
    expect(readDisabled("modules:\n  disabled:\n    - zoom\n    - hitboxes\nother: 1\n")).toEqual([
      "zoom",
      "hitboxes",
    ]);
  });

  it("changes only the list, keeping comments and the rest", () => {
    const out = writeDisabled(DEFAULT, ["zoom", "reach"]);
    expect(out).toContain("  disabled: [zoom, reach]\n");
    expect(out).toContain("# Swoop modules your players can't use here, by id.");
    expect(out).toContain('game: ""');
    expect(readDisabled(out)).toEqual(["zoom", "reach"]);
  });

  it("replaces a block list", () => {
    const out = writeDisabled("modules:\n  disabled:\n    - zoom\n    - hitboxes\nother: 1\n", []);
    expect(out).toBe("modules:\n  disabled: []\nother: 1\n");
  });

  it("writes a minimal config when there's none", () => {
    expect(writeDisabled(null, ["zoom"])).toBe("modules:\n  disabled: [zoom]\n");
    expect(readDisabled(writeDisabled("game: x\n", ["waypoints"]))).toEqual(["waypoints"]);
  });
});

describe("Fabric beacon config", () => {
  it("reads modules.disabled", () => {
    expect(readDisabledJson('{"modules":{"disabled":["zoom","fullbright"]}}')).toEqual([
      "zoom",
      "fullbright",
    ]);
    expect(readDisabledJson(null)).toEqual([]);
    expect(readDisabledJson("not json")).toEqual([]);
    expect(readDisabledJson('{"modules":{"disabled":"zoom"}}')).toEqual([]);
  });
  it("writes modules.disabled and keeps the rest", () => {
    const before = '{"game":"26.4","modules":{"disabled":["zoom"],"note":1},"waypoints":[]}';
    const after = JSON.parse(writeDisabledJson(before, ["hitboxes"]));
    expect(after).toEqual({
      game: "26.4",
      modules: { disabled: ["hitboxes"], note: 1 },
      waypoints: [],
    });
  });
  it("starts a config when there's none or it's broken", () => {
    expect(JSON.parse(writeDisabledJson(null, ["zoom"]))).toEqual({
      modules: { disabled: ["zoom"] },
    });
    expect(JSON.parse(writeDisabledJson("{oops", []))).toEqual({ modules: { disabled: [] } });
  });
});
