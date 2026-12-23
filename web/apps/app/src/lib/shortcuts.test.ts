import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  accelerator,
  comboLabel,
  isEditable,
  matches,
  SHORTCUTS,
  type ShortcutId,
} from "./shortcuts";

const menuRs = readFileSync(
  resolve(process.cwd(), "../../../crates/swoop-desktop/src/menu.rs"),
  "utf8",
);

/** `item("id", "Label", Some("CmdOrCtrl+X"))` in menu.rs, over one line or several. */
function menuBar(): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of menuRs.matchAll(/item\(\s*"([\w-]+)",\s*"[^"]*",\s*Some\("([^"]+)"\)/g)) {
    out.set(m[1] as string, m[2] as string);
  }
  return out;
}

describe("shortcuts", () => {
  it("match the macOS menu bar", () => {
    const bar = menuBar();
    // The menu bar has these; a new accelerator there needs adding to SHORTCUTS too.
    expect(bar.size).toBeGreaterThan(10);
    for (const [id, accel] of bar) {
      // "reload" is a dev-only item with no counterpart in menus.
      if (id === "reload") continue;
      expect(SHORTCUTS[id as ShortcutId], `menu.rs "${id}"`).toBeDefined();
      expect(accelerator(SHORTCUTS[id as ShortcutId]), `menu.rs "${id}"`).toBe(accel);
    }
  });

  it("don't give one key two jobs", () => {
    const seen = new Map<string, string>();
    for (const [id, c] of Object.entries(SHORTCUTS)) {
      const label = comboLabel(c, true);
      expect(seen.get(label), `${id} and ${seen.get(label)} share ${label}`).toBeUndefined();
      seen.set(label, id);
    }
  });

  it("print as each platform does", () => {
    expect(comboLabel(SHORTCUTS.play, true)).toBe("⌘↩");
    expect(comboLabel(SHORTCUTS.play, false)).toBe("Ctrl+Enter");
    expect(comboLabel({ mod: true, key: "Backspace" }, true)).toBe("⌘⌫");
    expect(comboLabel(SHORTCUTS.settings, false)).toBe("Ctrl+,");
    expect(comboLabel({ key: "Delete" }, false)).toBe("Delete");
  });

  it("match key presses with the right modifier", () => {
    const press = (key: string, mods: Partial<KeyboardEvent> = {}) => ({
      key,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      ...mods,
    });
    expect(matches(press("Enter", { metaKey: true }), SHORTCUTS.play, true)).toBe(true);
    expect(matches(press("Enter", { ctrlKey: true }), SHORTCUTS.play, true)).toBe(false);
    expect(matches(press("Enter", { ctrlKey: true }), SHORTCUTS.play, false)).toBe(true);
    expect(matches(press("Enter"), SHORTCUTS.open, true)).toBe(true);
    expect(matches(press("Enter", { shiftKey: true }), SHORTCUTS.open, true)).toBe(false);
    expect(matches(press("N", { metaKey: true }), SHORTCUTS.new, true)).toBe(true);
  });

  it("leave text fields alone", () => {
    const input = document.createElement("input");
    const box = document.createElement("input");
    box.type = "checkbox";
    expect(isEditable(input)).toBe(true);
    expect(isEditable(box)).toBe(false);
    expect(isEditable(document.createElement("textarea"))).toBe(true);
    expect(isEditable(document.createElement("button"))).toBe(false);
  });
});
