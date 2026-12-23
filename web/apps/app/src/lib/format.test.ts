import { describe, expect, it } from "vitest";
import { memory, percent, stateTone } from "./format";

describe("format", () => {
  it("memory", () => expect(memory(2048)).toBe("2.0 GB"));
  it("percent", () => {
    expect(percent(50, 200)).toBe(25);
    expect(percent(null, 200)).toBeNull();
    expect(percent(5, 0)).toBeNull();
  });
  it("tones", () => expect(stateTone("installing")).toBe("warn"));
});
