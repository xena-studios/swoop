// What Swoop suggests changing so an instance runs well on this computer, in words
// (swoop-core tune.rs decides what).
import { queryOptions } from "@tanstack/react-query";
import { memory } from "./format";
import { call, type Instance, type Suggestion } from "./swoop";

/** "4 GB", and "1.5 GB". */
const size = (mb: number) => memory(mb).replace(".0", "");

export const tuneQuery = (inst: Instance) =>
  queryOptions({
    // The instance itself: a change to its settings, or a game played, asks again.
    queryKey: ["tune", inst.name, inst],
    queryFn: () => call("tune_report", { name: inst.name }),
    placeholderData: (before, query) => (query?.queryKey[1] === inst.name ? before : undefined),
  });

export function suggestionText(s: Suggestion, inst: Instance): { title: string; body: string } {
  switch (s.kind) {
    case "memory": {
      const has = `It has ${size(s.from)}.`;
      if (s.why === "high")
        return {
          title: `Take it down to ${size(s.to)} of memory`,
          body: `${has} That leaves the rest of this computer short, which makes the game slower.`,
        };
      return {
        title: `Give it ${size(s.to)} of memory`,
        body:
          s.why === "strained"
            ? `${has} Last time that ran short, and the game stuttered while it made room.`
            : `${has} ${inst.pack ? "A modpack this size" : `Minecraft ${inst.game_version}`} usually needs more.`,
      };
    }
    case "out_of_room":
      return {
        title: "It needs more memory than this computer can spare",
        body: "Last time it ran short. Fewer mods or a lower render distance will help.",
      };
    case "java":
      return {
        title: "Use Swoop's Java",
        body: "The Java it's set to is made for Intel processors, so it runs slower on this computer.",
      };
    case "render_distance":
      return {
        title: `Lower the render distance to ${s.to}`,
        body: `It's at ${s.from}, which is a lot of world for this computer to draw.`,
      };
    case "simulation_distance":
      return {
        title: `Lower the simulation distance to ${s.to}`,
        body: `It's at ${s.from}. That's how far away mobs and farms keep going in your own worlds.`,
      };
    case "graphics":
      return {
        title: "Switch from Fabulous to Fancy graphics",
        body: "Fabulous is the slowest kind. Water and clouds look a little different without it.",
      };
    case "launcher":
      return {
        title: "Close Swoop while this plays",
        body: "It gives the game the memory Swoop was using, and opens again when you quit.",
      };
  }
}

const HIDDEN = "swoop.tune.hidden";
const idOf = (name: string, s: Suggestion) => [name, s.kind, "to" in s ? s.to : ""].join("\n");

function hidden(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Leave a suggestion out from now on. One for another value is a new one. */
export function hideSuggestion(name: string, s: Suggestion) {
  localStorage.setItem(HIDDEN, JSON.stringify([...hidden(), idOf(name, s)].slice(-200)));
}

export function shownSuggestions(name: string, list: Suggestion[]): Suggestion[] {
  const gone = new Set(hidden());
  return list.filter((s) => !gone.has(idOf(name, s)));
}
