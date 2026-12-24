import { describe, expect, it } from "vitest";

// The app's own modules, as text: none of them may pull a fake backend into the build.
const sources = import.meta.glob<string>(
  ["./*.ts", "./*.tsx", "../components/**/*.tsx", "../routes/*.tsx", "../*.tsx"],
  { query: "?raw", import: "default", eager: true },
);

describe("fake backends", () => {
  it("are only loaded on first use, through lib/fake-lazy.ts", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !/fake|\.test\./.test(path))
      .filter(([, text]) =>
        /^import (?!type)[^;]*from "(\.\/|@\/lib\/)[\w-]*fake(\.ts)?";/m.test(text),
      )
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
