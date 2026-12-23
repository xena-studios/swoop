// Menus for things on screen: the right-click menu and the "…" button, drawn from one list so
// the two never disagree. A list is plain data (`MenuEntry`): icon, label, a shortcut from
// lib/shortcuts, disabled, destructive, separators and submenus.
//
// The right-click menu (`ContextMenu`) opens at the pointer, or from the keyboard with
// Shift+F10 or the menu key on a focused item; Escape closes it. While an item has focus, the
// shortcuts its menu shows work on it (⌘⌫ to delete, ⌘↩ to play, Return to open). Text fields
// and selected text inside it keep the text menu (lib/native-menu.ts).
import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { Menu } from "@base-ui/react/menu";
import { ChevronRight, Ellipsis } from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { selectionIn, showTextMenu } from "@/lib/native-menu";
import {
  ariaShortcut,
  isEditable,
  matches,
  SHORTCUTS,
  type ShortcutId,
  shortcutLabel,
} from "@/lib/shortcuts";

export interface MenuAction {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  /** Shown on the right, and works while the item has focus (see `ContextMenu`). */
  shortcut?: ShortcutId;
  disabled?: boolean;
  /** Deleting and removing: drawn in the danger colour. */
  destructive?: boolean;
  /** The thing's main action (Play, Open): only in the right-click menu, because the button
   *  for it already sits beside the "…" button. */
  primary?: boolean;
}
export interface MenuSubmenu {
  label: string;
  icon?: ReactNode;
  submenu: MenuEntry[];
  disabled?: boolean;
}
export type MenuEntry = MenuAction | MenuSubmenu | "separator";
/** What a menu hook returns: entries, with falsy values (`cond && entry`) for ones that
 *  don't apply. */
export type MenuList = (MenuEntry | false | null | undefined | "" | 0)[];

/** Drops what doesn't apply, and separators at the ends or next to each other. */
export function cleanEntries(list: MenuList, where: "context" | "overflow"): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of list) {
    if (!e) continue;
    if (e === "separator") {
      if (out.length && out[out.length - 1] !== "separator") out.push(e);
      continue;
    }
    if ("onSelect" in e && e.primary && where === "overflow") continue;
    if ("submenu" in e) {
      const sub = cleanEntries(e.submenu, where);
      if (sub.length) out.push({ ...e, submenu: sub });
      continue;
    }
    out.push(e);
  }
  while (out[out.length - 1] === "separator") out.pop();
  return out;
}

/** The action a key press runs: a shortcut shown in the menu, on an item that's enabled. */
export function shortcutAction(
  entries: MenuEntry[],
  e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
): MenuAction | null {
  for (const x of entries) {
    if (x === "separator") continue;
    if ("submenu" in x) {
      const hit = !x.disabled && shortcutAction(x.submenu, e);
      if (hit) return hit;
      continue;
    }
    if (x.shortcut && !x.disabled && matches(e, SHORTCUTS[x.shortcut])) return x;
  }
  return null;
}

// The look: the chunky surface of the app's other popovers, items that fill on highlight.
export const MENU_POPUP =
  "chunky min-w-52 max-w-80 origin-[var(--transform-origin)] p-1.5 outline-none shadow-[0_6px_0_var(--color-edge),0_18px_44px_rgb(0_0_0/0.35)] transition-[opacity,scale] duration-150 ease-[var(--ease-out)] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-none";
export const MENU_ITEM =
  "flex h-9 cursor-default items-center gap-2.5 rounded-md px-2.5 text-sm font-semibold outline-none select-none data-disabled:opacity-45 data-highlighted:bg-muted data-popup-open:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";
const DANGER = "text-danger-text [&_svg]:text-danger-text";
const SEPARATOR = "mx-1 my-1.5 h-px bg-rule";

function Items({ entries }: { entries: MenuEntry[] }) {
  // When any item has an icon, the ones without keep its space, so labels line up.
  const icons = entries.some((e) => e !== "separator" && e.icon);
  const icon = (node: ReactNode) =>
    icons ? (node ?? <span aria-hidden="true" className="size-4 shrink-0" />) : null;
  return entries.map((e, i) => {
    if (e === "separator")
      // biome-ignore lint/suspicious/noArrayIndexKey: separators have nothing else to tell them apart
      return <Menu.Separator key={`sep${i}`} className={SEPARATOR} />;
    if ("submenu" in e)
      return (
        <Menu.SubmenuRoot key={e.label}>
          <Menu.SubmenuTrigger disabled={e.disabled} className={MENU_ITEM}>
            {icon(e.icon)}
            <span className="min-w-0 flex-1 truncate">{e.label}</span>
            <ChevronRight className="-mr-1" />
          </Menu.SubmenuTrigger>
          <Menu.Portal>
            <Menu.Positioner sideOffset={6} alignOffset={-6} className="z-50 outline-none">
              <Menu.Popup className={MENU_POPUP}>
                <Items entries={e.submenu} />
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.SubmenuRoot>
      );
    return (
      <Menu.Item
        key={e.label}
        disabled={e.disabled}
        onClick={e.onSelect}
        // Screen readers announce the key from here; the glyphs are for the eye.
        aria-keyshortcuts={e.shortcut ? ariaShortcut(SHORTCUTS[e.shortcut]) : undefined}
        className={cn(MENU_ITEM, e.destructive && DANGER)}
      >
        {icon(e.icon)}
        <span className="min-w-0 flex-1 truncate">{e.label}</span>
        {e.shortcut && (
          <span
            aria-hidden="true"
            className="ml-4 shrink-0 font-sans text-xs font-medium tracking-wide text-muted-foreground"
          >
            {shortcutLabel(e.shortcut)}
          </span>
        )}
      </Menu.Item>
    );
  });
}

/** A "…" button with the thing's menu (everything but its primary action). */
export function ActionMenu({
  entries,
  label,
  render,
  className,
  align = "end",
  sideOffset = 8,
}: {
  entries: MenuList;
  /** Its accessible name and tooltip, like "More for Survival". */
  label: string;
  /** The button to draw (a `Button`), instead of the plain icon button. */
  render?: ReactElement;
  className?: string;
  align?: "start" | "center" | "end";
  sideOffset?: number;
}) {
  const list = cleanEntries(entries, "overflow");
  if (!list.length) return null;
  return (
    <Menu.Root>
      <Tip label="More">
        <Menu.Trigger
          aria-label={label}
          render={render}
          className={
            render
              ? className
              : cn(
                  "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45 data-popup-open:bg-muted data-popup-open:text-foreground [&_svg]:size-4",
                  className,
                )
          }
        >
          <Ellipsis />
        </Menu.Trigger>
      </Tip>
      <Menu.Portal>
        <Menu.Positioner sideOffset={sideOffset} align={align} className="z-50 outline-none">
          <Menu.Popup className={MENU_POPUP}>
            <Items entries={list} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/**
 * Right-click (or Shift+F10, or the menu key) on `children` opens this menu at the pointer.
 * The wrapper is a `display: contents` div unless `render` gives an element to use instead
 * (an `<li>` in a list).
 */
export function ContextMenu({
  entries,
  children,
  render,
  onOpen,
  label,
}: {
  entries: MenuList;
  children?: ReactNode;
  render?: ReactElement;
  /** Called as it opens: lists select the item that was right-clicked. */
  onOpen?: () => void;
  /** Names the menu for screen readers, like "Survival". */
  label?: string;
}) {
  const list = cleanEntries(entries, "context");
  // A keyboard-opened menu also gets the browser's own contextmenu event on some systems;
  // the second one is dropped.
  const keyOpened = useRef(0);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented || isEditable(e.target)) return;
    if ((e.key === "F10" && e.shiftKey) || e.key === "ContextMenu") {
      e.preventDefault();
      e.stopPropagation();
      const el = e.target as HTMLElement;
      const r = el.getBoundingClientRect();
      keyOpened.current = performance.now();
      el.dispatchEvent(
        new window.MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: r.left + Math.min(24, r.width / 2),
          clientY: r.top + Math.min(r.height, 32),
        }),
      );
      return;
    }
    const hit = shortcutAction(list, e);
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      hit.onSelect();
    }
  };

  const onContextMenuCapture = (e: MouseEvent<HTMLElement>) => {
    if (e.isTrusted && performance.now() - keyOpened.current < 600) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Text fields and selected text get the text menu (Cut, Copy, Paste) instead.
    if (isEditable(e.target) || selectionIn(e.target)) {
      e.stopPropagation();
      showTextMenu(e.nativeEvent);
      return;
    }
    if (list.length) onOpen?.();
  };

  if (!list.length) return children;
  return (
    <BaseContextMenu.Root>
      <BaseContextMenu.Trigger
        render={render ?? <div className="contents" />}
        onKeyDown={onKeyDown}
        onContextMenuCapture={onContextMenuCapture}
      >
        {children}
      </BaseContextMenu.Trigger>
      <BaseContextMenu.Portal>
        <BaseContextMenu.Positioner className="z-50 outline-none">
          <BaseContextMenu.Popup aria-label={label} className={MENU_POPUP}>
            <Items entries={list} />
          </BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}

/** A thing's shortcuts while it's on screen as the one in view (the instance page, the
 *  library's chosen instance): ⌘↩, ⌘⌫ and the rest of its menu's, outside text fields and
 *  open dialogs. A focused item's own menu (`ContextMenu`) answers first. */
export function usePageShortcuts(entries: MenuList) {
  const latest = useRef(entries);
  latest.current = entries;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || isEditable(e.target)) return;
      // A dialog or menu that's open has the keyboard.
      if (document.querySelector("[role=dialog],[role=alertdialog],[role=menu]")) return;
      const hit = shortcutAction(cleanEntries(latest.current, "context"), e);
      if (hit) {
        e.preventDefault();
        hit.onSelect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
