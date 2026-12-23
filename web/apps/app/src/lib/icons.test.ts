import { describe, expect, it } from "vitest";
import { DEFAULT_HEAD, ICONS, LOGO, runs } from "./icons";

describe("pixel art", () => {
  it("every icon is square and fully coloured", () => {
    for (const { art } of [...Object.values(ICONS), { art: DEFAULT_HEAD }, { art: LOGO }]) {
      const width = art.rows[0]?.length;
      for (const row of art.rows) {
        expect(row.length).toBe(width);
        for (const c of row) if (c !== ".") expect(art.palette[c]).toBeDefined();
      }
    }
  });
  it("merges runs", () => {
    expect(runs({ rows: ["aab."], palette: { a: "#000", b: "#fff" } })).toEqual([
      { x: 0, y: 0, w: 2, fill: "#000" },
      { x: 2, y: 0, w: 1, fill: "#fff" },
    ]);
  });
});
