import { describe, expect, it } from "vitest";
import { decodeBase64, visibleText } from "../src/util.ts";

describe("visibleText", () => {
  it("drops characters nobody can see", () => {
    // A direction override, zero-width space, BOM, Hangul filler, line separator, tag, bell.
    expect(visibleText("a\u202eb\u200bc\ufeffd\u3164e\u2028f\u{e0041}g\u0007")).toBe("abcdefg");
    expect(visibleText("\u200d\u3164 \u2800")).toBe("");
    expect(visibleText("a\nb")).toBe("ab");
    expect(visibleText("a\nb", true)).toBe("a\nb");
  });

  it("keeps ordinary text, joined emoji and joiners inside words", () => {
    for (const s of ["Café №1 – 日本語 العربية", "👨‍👩‍👧 👩🏽‍🚀 ❤️‍🔥", "می‌خواهم", "क्‍ष"]) {
      expect(visibleText(s)).toBe(s);
    }
    expect(visibleText("a \u200d b\u200d")).toBe("a  b");
  });
});

describe("decodeBase64", () => {
  it("decodes, and answers 400 to anything else", () => {
    expect([...decodeBase64("AQID")]).toEqual([1, 2, 3]);
    for (const s of ["A", "AAAAA", "AA=A", "not base64!"]) {
      expect(() => decodeBase64(s), s).toThrow(expect.objectContaining({ status: 400 }));
    }
  });
});
