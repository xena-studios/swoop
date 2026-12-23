// Every keyboard shortcut the app shows, in one place: the macOS menu bar's
// (crates/swoop-desktop/src/menu.rs, checked by shortcuts.test.ts), the command palette's,
// and the ones that act on a focused item. Menus print them with `shortcutLabel`, so a hint
// can't disagree with what the key does. ⌘ on macOS, Ctrl elsewhere.
import { isMac } from "@/lib/platform";

export interface Combo {
  /** ⌘ on macOS, Ctrl elsewhere. */
  mod?: boolean;
  shift?: boolean;
  /** `KeyboardEvent.key`, lower case for letters. */
  key: string;
}

/** Menu bar commands (menu.rs ids) and item actions. */
export const SHORTCUTS = {
  // The menu bar.
  settings: { mod: true, key: "," },
  quit: { mod: true, key: "q" },
  new: { mod: true, key: "n" },
  import: { mod: true, key: "o" },
  join: { mod: true, key: "j" },
  home: { mod: true, key: "1" },
  instances: { mod: true, key: "2" },
  mods: { mod: true, key: "3" },
  wardrobe: { mod: true, key: "4" },
  store: { mod: true, key: "5" },
  host: { mod: true, key: "6" },
  play: { mod: true, key: "Enter" },
  stop: { mod: true, key: "." },
  console: { mod: true, key: "l" },
  // The command palette (components/power-overlays.tsx).
  palette: { mod: true, key: "k" },
  // On a focused item (a library card, a world, a screenshot, a mod…).
  open: { key: "Enter" },
  /** ⌘⌫ on macOS, as in Finder; the Delete key elsewhere, as in Explorer. */
  delete: isMac ? { mod: true, key: "Backspace" } : { key: "Delete" },
} satisfies Record<string, Combo>;

export type ShortcutId = keyof typeof SHORTCUTS;

/** menu.rs's accelerator spelling, for the menu bar's own items. */
export function accelerator(c: Combo): string {
  const key = c.key.length === 1 ? c.key.toUpperCase() : c.key;
  return [c.mod && "CmdOrCtrl", c.shift && "Shift", key].filter(Boolean).join("+");
}

const MAC_KEYS: Record<string, string> = {
  Enter: "↩",
  Backspace: "⌫",
  Delete: "⌦",
  Escape: "⎋",
  ArrowUp: "↑",
  ArrowDown: "↓",
};
const OTHER_KEYS: Record<string, string> = { Escape: "Esc" };

/** As menus print it: `⌘⌫` on macOS, `Ctrl+Enter` elsewhere. */
export function comboLabel(c: Combo, mac = isMac): string {
  const key = c.key.length === 1 ? c.key.toUpperCase() : c.key;
  if (mac) return `${c.shift ? "⇧" : ""}${c.mod ? "⌘" : ""}${MAC_KEYS[key] ?? key}`;
  return [c.mod && "Ctrl", c.shift && "Shift", OTHER_KEYS[key] ?? key].filter(Boolean).join("+");
}

export const shortcutLabel = (id: ShortcutId, mac = isMac) => comboLabel(SHORTCUTS[id], mac);

/** The `aria-keyshortcuts` spelling: `Meta+Backspace`, `Control+Enter`. */
export function ariaShortcut(c: Combo, mac = isMac): string {
  const key = c.key.length === 1 ? c.key.toUpperCase() : c.key;
  return [c.mod && (mac ? "Meta" : "Control"), c.shift && "Shift", key].filter(Boolean).join("+");
}

/** Whether a key press is this shortcut. */
export function matches(
  e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
  c: Combo,
  mac = isMac,
): boolean {
  const mod = mac ? e.metaKey : e.ctrlKey;
  // The other modifier must be up, so Ctrl+Enter on a Mac isn't ⌘↩.
  const other = mac ? e.ctrlKey : e.metaKey;
  if (Boolean(c.mod) !== mod || other || e.altKey) return false;
  if (Boolean(c.shift) !== e.shiftKey) return false;
  return e.key.toLowerCase() === c.key.toLowerCase();
}

/** Text fields keep their own keys (⌘⌫ deletes a line, Return submits). */
export function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  if (t instanceof HTMLTextAreaElement) return !t.readOnly && !t.disabled;
  if (t instanceof HTMLInputElement)
    return ![
      "button",
      "checkbox",
      "radio",
      "range",
      "color",
      "file",
      "submit",
      "reset",
      "image",
    ].includes(t.type);
  return t instanceof HTMLSelectElement;
}
