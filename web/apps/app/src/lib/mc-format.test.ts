import { describe, expect, it } from "vitest";
import { MC_COLORS, parseLine } from "./mc-format";

describe("console colours", () => {
  it("leaves plain lines alone", () => {
    expect(parseLine("[12:00:00 INFO]: Done")).toEqual([{ text: "[12:00:00 INFO]: Done" }]);
  });
  it("reads Minecraft § codes", () => {
    expect(parseLine("§aGreen §lbold§r plain")).toEqual([
      { text: "Green ", color: MC_COLORS.a },
      { text: "bold", color: MC_COLORS.a, bold: true },
      { text: " plain" },
    ]);
  });
  it("reads ANSI colours, bright colours, true colour and resets", () => {
    expect(parseLine("\u001b[31mred\u001b[0m \u001b[1;93mwarn\u001b[m")).toEqual([
      { text: "red", color: MC_COLORS["4"] },
      { text: " " },
      { text: "warn", bold: true, color: MC_COLORS.e },
    ]);
    expect(parseLine("\u001b[38;2;255;170;0mgold")).toEqual([
      { text: "gold", color: "rgb(255, 170, 0)" },
    ]);
  });
  it("drops other escapes", () => {
    expect(parseLine("a\u001b[2Kb")).toEqual([{ text: "ab" }]);
  });
});
