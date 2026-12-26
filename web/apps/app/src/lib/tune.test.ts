import { afterEach, expect, it, vi } from "vitest";
import type { Instance, Suggestion } from "./swoop";
import { hideSuggestion, shownSuggestions, suggestionText } from "./tune";

const inst = { name: "A", game_version: "1.21.4", loader: "fabric", memory_mb: 3072 } as Instance;
const more = (to: number): Suggestion => ({ kind: "memory", from: 3072, to, why: "strained" });

afterEach(() => vi.unstubAllGlobals());

it("says what to change and why", () => {
  expect(suggestionText(more(4096), inst).title).toBe("Give it 4 GB of memory");
  expect(suggestionText({ kind: "memory", from: 2048, to: 3072, why: "low" }, inst).body).toBe(
    "It has 2 GB. Minecraft 1.21.4 usually needs more.",
  );
  expect(suggestionText({ kind: "memory", from: 16384, to: 8192, why: "high" }, inst).title).toBe(
    "Take it down to 8 GB of memory",
  );
});

it("a hidden one stays away, until it's about another value", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
  });
  const java: Suggestion = { kind: "java" };
  hideSuggestion("A", more(4096));
  expect(shownSuggestions("A", [more(4096), java])).toEqual([java]);
  expect(shownSuggestions("A", [more(6144)])).toHaveLength(1);
  expect(shownSuggestions("B", [more(4096)])).toHaveLength(1);
});
