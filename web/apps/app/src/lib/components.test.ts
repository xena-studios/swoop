import { describe, expect, it } from "vitest";
import { checkCoords, movable, type Row } from "./components";

const row = (kind: Row["kind"], id: string): Row => ({
  id,
  kind,
  name: id,
  version: null,
  detail: null,
  enabled: true,
  reset_by_update: false,
});

describe("checkCoords", () => {
  it("takes group:artifact:version with an optional classifier and extension", () => {
    expect(checkCoords("org.ow2.asm:asm:9.7")).toBeNull();
    expect(checkCoords("org.lwjgl:lwjgl:3.3.3:natives-macos-arm64")).toBeNull();
    expect(checkCoords("a:b:1@zip")).toBeNull();
  });
  it("refuses anything else, including path tricks", () => {
    for (const bad of ["asm", "a:b", "a:b:c:d:e", "..:b:1", "a:b/../c:1", "a:b:1@"])
      expect(checkCoords(bad), bad).not.toBeNull();
  });
});

describe("movable", () => {
  it("moves within a kind only", () => {
    const rows = [
      row("minecraft", ""),
      row("library", "lib:a"),
      row("library", "lib:b"),
      row("patch", "patch:p"),
    ];
    expect(movable(rows, rows[1] as Row)).toEqual({ up: false, down: true });
    expect(movable(rows, rows[2] as Row)).toEqual({ up: true, down: false });
    expect(movable(rows, rows[3] as Row)).toEqual({ up: false, down: false });
    expect(movable(rows, rows[0] as Row)).toEqual({ up: false, down: false });
  });
});
