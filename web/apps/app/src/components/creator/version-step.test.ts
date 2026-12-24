import { describe, expect, it } from "vitest";
import { beforePack } from "./version-step";

describe("beforePack", () => {
  it("is true for 1.6.4 and older, Beta, Alpha and Classic", () => {
    for (const v of [
      "1.0",
      "1.2.5",
      "1.3.1",
      "1.5.2",
      "1.6.4",
      "b1.7.3",
      "a1.2.6",
      "c0.30_01c",
      "rd-132211",
      "12w08a",
    ])
      expect(beforePack(v)).toBe(true);
    for (const v of ["1.7.10", "1.7.2", "1.8.9", "1.12.2", "1.20.1", "26.4", "26.1.2", "25w14a"])
      expect(beforePack(v)).toBe(false);
  });
});
