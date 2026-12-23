// Right-clicks the app has no menu for. The web view's own menu (Reload, Back, Inspect…)
// makes Swoop feel like a web page, so it's off. Text fields and selected text keep a menu,
// the system's own one, with Cut, Copy, Paste and Select All as fits. Dev builds keep the
// web view's menu, with Inspect, behind ⌥/Alt+right-click.
//
// Things with their own menu (components/ui/menu.tsx ContextMenu) stop the event before it
// gets here.
import { invoke } from "@tauri-apps/api/core";
import { isEditable } from "@/lib/shortcuts";
import { inDesktop } from "@/lib/swoop";

/** Whether there's selected text under `target` (what a right-click on it should copy). */
export function selectionIn(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const sel = typeof getSelection === "function" ? getSelection() : null;
  if (!sel || sel.isCollapsed || !sel.toString().trim()) return false;
  for (let i = 0; i < sel.rangeCount; i++) {
    const range = sel.getRangeAt(i);
    if (range.intersectsNode(target)) return true;
  }
  return false;
}

type TextMenu = "edit" | "readonly" | "copy";

function kindOf(target: EventTarget | null): TextMenu {
  if (isEditable(target)) {
    const el = target as HTMLInputElement | HTMLTextAreaElement;
    return "readOnly" in el && el.readOnly ? "readonly" : "edit";
  }
  return "copy";
}

// Native menus are made once per kind and kept.
const made = new Map<TextMenu, Promise<{ popup: () => Promise<void> }>>();

async function build(kind: TextMenu) {
  const { Menu, MenuItem, PredefinedMenuItem } = await import("@tauri-apps/api/menu");
  const item = (name: "Cut" | "Copy" | "Paste" | "SelectAll" | "Separator") =>
    PredefinedMenuItem.new({ item: name });
  const items = await Promise.all(
    kind === "edit"
      ? [item("Cut"), item("Copy"), item("Paste"), item("Separator"), item("SelectAll")]
      : kind === "readonly"
        ? [item("Copy"), item("Separator"), item("SelectAll")]
        : [item("Copy")],
  );
  if (import.meta.env.DEV) {
    items.push(
      await item("Separator"),
      await MenuItem.new({
        text: "Inspect Element",
        action: () => void invoke("plugin:webview|internal_toggle_devtools").catch(() => {}),
      }),
    );
  }
  return Menu.new({ items });
}

/** The system's text menu for a right-click on a text field or selected text. In a plain
 *  browser the browser's own menu shows instead. */
export function showTextMenu(e: MouseEvent) {
  if (!inDesktop) return;
  e.preventDefault();
  const kind = kindOf(e.target);
  let menu = made.get(kind);
  if (!menu) {
    menu = build(kind);
    made.set(kind, menu);
  }
  void menu.then((m) => m.popup()).catch(() => made.delete(kind));
}

/** What a right-click that no menu took does. */
export function onStrayContextMenu(e: MouseEvent) {
  // Dev builds: ⌥/Alt+right-click is the web view's own menu, with Inspect.
  if (import.meta.env.DEV && e.altKey) return;
  if (isEditable(e.target) || selectionIn(e.target)) return showTextMenu(e);
  e.preventDefault();
}

/** Turns off the web view's menu everywhere but text. Once, from main.tsx. */
export function startNativeMenus() {
  document.addEventListener("contextmenu", onStrayContextMenu);
}
