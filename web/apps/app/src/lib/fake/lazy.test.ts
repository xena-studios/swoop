import { describe, expect, it } from "vitest";

// The app's own modules, as text: none of them may pull a fake backend into the build.
const sources = import.meta.glob<string>(["../../**/*.ts", "../../**/*.tsx", "!./**"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const eager = /^import (?!type)[^;]*from "[^"]*\/fake\/(?!lazy(?:\.ts)?")[^"]*";/m;

describe("fake backends", () => {
  it("are only loaded on first use, through lib/fake/lazy.ts", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !path.includes(".test."))
      .filter(([, text]) => eager.test(text))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    expect(offenders).toEqual([]);
  });

  it("would be caught", () => {
    expect(eager.test('import { fake } from "./fake/app";')).toBe(true);
    expect(eager.test('import { fake } from "@/lib/fake/app";')).toBe(true);
    expect(eager.test('import { fake } from "./fake/lazy";')).toBe(false);
    expect(eager.test('import type { X } from "./fake/app";')).toBe(false);
  });
});
