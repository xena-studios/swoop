import { describe, expect, it } from "vitest";

// The app's own modules, as text: none of them may pull a fake backend into the main bundle.
const sources = import.meta.glob<string>(
  ["./*.ts", "./*.tsx", "../components/**/*.tsx", "../routes/*.tsx", "../*.tsx"],
  { query: "?raw", import: "default", eager: true },
);
// skins-fake is small and only paints stand-in skins; skins.ts and cloud.ts use it directly.
const ALLOWED = new Set(["./skins.ts", "./cloud.ts"]);

describe("fake backends", () => {
  it("are only loaded on first use, through lib/fake-lazy.ts", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !/fake|\.test\./.test(path) && !ALLOWED.has(path))
      .filter(([, text]) =>
        /^import (?!type)[^;]*from "(\.\/|@\/lib\/)[\w-]*fake(\.ts)?";/m.test(text),
      )
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
