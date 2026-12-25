import { describe, expect, it } from "vitest";
import tokensJson from "../../../../packages/tokens/tokens.json";
import { ACCENTS, accentById, applyAccent } from "./accent";
import { backgrounds, rotation } from "./art";

const tokens = tokensJson as unknown as {
  color: Record<"dark" | "light", Record<string, string>>;
  contrast: { pairs: [string, string, number][] };
};

// WCAG 2, as packages/tokens/build.mjs computes it.
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("accent themes", () => {
  it("start with Monotone, and every id is unique", () => {
    expect(ACCENTS[0]?.id).toBe("monotone");
    expect(new Set(ACCENTS.map((a) => a.id)).size).toBe(ACCENTS.length);
    expect(accentById("nope").id).toBe("monotone");
  });

  for (const theme of ACCENTS.filter((a) => a.dark && a.light)) {
    for (const mode of ["dark", "light"] as const) {
      it(`${theme.label} (${mode}) passes the tokens' contrast pairs`, () => {
        const colours: Record<string, string> = { ...tokens.color[mode], ...theme[mode] };
        for (const [fg, bg, min] of tokens.contrast.pairs) {
          const r = ratio(colours[fg] as string, colours[bg] as string);
          expect(r, `${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
        }
      });
    }
  }

  it("have scenes that exist, at least two in light mode", () => {
    for (const a of ACCENTS) {
      for (const id of a.scenes)
        expect(
          backgrounds.some((b) => b.id === id),
          id,
        ).toBe(true);
      expect(rotation("dark", a.id).length, a.label).toBe(a.scenes.length);
      expect(rotation("light", a.id).length, a.label).toBeGreaterThanOrEqual(2);
      expect(rotation("light", a.id).some((b) => b.dark)).toBe(false);
    }
    expect(rotation("dark", "monotone")[0]?.id).toBe("quartz-temple-night");
    expect(rotation("light", "monotone")[0]?.id).toBe("quartz-temple");
  });

  it("sets the variables for a colour and clears them for Monotone", () => {
    const root = document.createElement("div");
    applyAccent("lapis", "dark", root);
    expect(root.style.getPropertyValue("--swoop-accent")).toBe(accentById("lapis").dark?.accent);
    expect(root.dataset.accent).toBe("lapis");
    applyAccent("monotone", "dark", root);
    expect(root.style.getPropertyValue("--swoop-accent")).toBe("");
    expect(root.dataset.accent).toBeUndefined();
  });
});
