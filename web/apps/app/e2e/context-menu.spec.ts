// Right-click menus (components/ui/menu.tsx) on the fake backend: they open at the pointer and
// from the keyboard, close on Escape, run their actions, and the web view's own menu stays off
// except on text. Chromium here reports itself as Windows (Ctrl and Delete), WebKit
// as a Mac (Command, and Command-Delete to delete).
import { expect, type Page, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#/instances/");
  await settle(page);
});

const poster = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name.replaceAll(".", "\\.")}\\b`) }).first();

test("right-click opens the instance menu at the pointer; Escape closes it", async ({
  page,
  browserName,
}) => {
  const card = poster(page, "Survival");
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  if (!box) throw new Error("no card");
  await page.mouse.click(box.x + 40, box.y + 50, { button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  // It opens where the pointer is.
  const at = await menu.boundingBox();
  expect(Math.abs((at?.x ?? 0) - (box.x + 40))).toBeLessThan(24);
  await expect(menu.getByRole("menuitem")).toHaveText([
    /^Play/,
    "Open",
    "Open folder",
    "Edit…",
    "Make a copy",
    "Export…",
    "Desktop shortcut",
    /^Delete…/,
  ]);
  // The shortcut is announced and shown.
  await expect(menu.getByRole("menuitem", { name: /^Delete/ })).toHaveAttribute(
    "aria-keyshortcuts",
    browserName === "webkit" ? "Meta+Backspace" : "Delete",
  );
  // Submenus open to the side.
  await menu.getByRole("menuitem", { name: "Make a copy" }).hover();
  await expect(page.getByRole("menuitem", { name: "Same version…" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("Shift+F10 and the menu key open it from the keyboard", async ({ page }) => {
  await poster(page, "Survival").focus();
  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu");
  // It takes focus just after it shows; an arrow key before that goes to the card.
  await expect(menu).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.locator("[data-highlighted]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await poster(page, "Survival").focus();
  await page.keyboard.press("ContextMenu");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("an item's action runs on the fake backend: Delete moves the instance away", async ({
  page,
  browserName,
}) => {
  await poster(page, "Survival").click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Delete/ }).click();
  const dialog = page.getByRole("dialog");
  // It says where it goes: the Recycle Bin here (a Windows browser), the Trash on a Mac.
  await expect(dialog).toContainText(
    browserName === "webkit" ? "goes to the Trash" : "goes to the Recycle Bin",
  );
  await dialog.getByRole("button", { name: /Move to/ }).click();
  await expect(poster(page, "Survival")).toHaveCount(0);
});

test("the shortcut a menu shows works on the focused item", async ({ page, browserName }) => {
  await poster(page, "Survival").focus();
  await page.keyboard.press(browserName === "webkit" ? "Meta+Backspace" : "Delete");
  await expect(page.getByRole("dialog")).toContainText("Delete Survival?");
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(poster(page, "Survival")).toHaveCount(1);
});

test("the … button shows the same list, less what has its own button", async ({ page }) => {
  await poster(page, "PvP 1.8.9").click();
  await page.getByRole("button", { name: "More for PvP 1.8.9" }).click();
  const items = page.getByRole("menu").getByRole("menuitem");
  await expect(items.first()).toHaveText("Open folder");
  await expect(items.last()).toHaveText(/^Delete…/);
});

test("the web view's own menu is off, except on text fields and selected text", async ({
  page,
}) => {
  const blocked = (selector: string) =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) throw new Error(`no ${s}`);
      const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      return !el.dispatchEvent(e);
    }, selector);
  // Blank app chrome: nothing.
  expect(await blocked("h1")).toBe(true);
  expect(await blocked("main")).toBe(true);
  // A text field keeps its menu (in the desktop app, the system's Cut, Copy, Paste).
  await page.goto("/#/mods");
  await settle(page);
  await page.locator("input").first().waitFor();
  expect(await blocked("input")).toBe(false);
  // Selected text keeps it too.
  const selected = await page.evaluate(() => {
    // Selectable content (a log, an address): here, a paragraph made for the test.
    const h = document.createElement("p");
    h.className = "selectable";
    h.textContent = "play.example.net";
    document.querySelector("main")?.append(h);
    const range = document.createRange();
    range.selectNodeContents(h);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    return !h.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });
  expect(selected).toBe(false);
});
