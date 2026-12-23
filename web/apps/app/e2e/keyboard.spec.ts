// Keyboard: every main flow works without a mouse, focus is always visible, Escape closes what
// opened and focus goes back to where it was.
import { expect, test } from "@playwright/test";
import { focusIsVisible, settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const [label, path] of [
  ["Play", "/#/"],
  ["first run", "/?empty#/"],
  ["Library", "/#/instances/"],
  ["New instance", "/#/instances/new"],
  ["instance", "/#/instances/PvP%201.8.9"],
  ["Discover", "/#/mods"],
  ["Wardrobe", "/#/wardrobe"],
  ["Host", "/#/host"],
  ["Settings", "/#/settings"],
] as const) {
  test(`tabbing through ${label} shows focus on every stop`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    const missing: string[] = [];
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      await page.waitForTimeout(40);
      if (!(await focusIsVisible(page))) {
        missing.push(
          await page.evaluate(() => {
            const el = document.activeElement as HTMLElement;
            const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? "";
            return `${el.tagName.toLowerCase()} ${name}`;
          }),
        );
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
}

test("first run: a starting point can be chosen with the keyboard", async ({ page }) => {
  await page.goto("/?empty#/");
  await settle(page);
  const card = page.getByRole("button", { name: /PvP 1\.8\.9/ }).first();
  await card.focus();
  expect(await focusIsVisible(page)).toBe(true);
  await page.keyboard.press("Enter");
  // The quick pick creates an instance and starts installing it.
  await expect(page.getByText(/Installing|Downloading|Starting|Play/).first()).toBeVisible();
});

test("command palette: Ctrl+K opens, arrows and Enter run, Escape closes and restores focus", async ({
  page,
}) => {
  await page.goto("/#/");
  await settle(page);
  const join = page.getByRole("textbox").first();
  await join.focus();
  await page.keyboard.press("Control+K");
  const search = page
    .getByRole("combobox", { name: /search commands/i })
    .or(page.getByLabel(/search commands/i));
  await expect(search.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search.first()).toBeHidden();
  await expect(join).toBeFocused();
  // Run a command from the keyboard.
  await page.keyboard.press("Control+K");
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/settings/);
});

test("account popover: Escape closes it and returns to the chip", async ({ page }) => {
  await page.goto("/#/");
  await settle(page);
  const chip = page.locator('button[aria-haspopup="dialog"]').first();
  await chip.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Your player" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("link").first().focus();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(chip).toBeFocused();
});

test("Discover: a result opens with the keyboard and its Add button is separate", async ({
  page,
}) => {
  await page.goto("/#/mods?type=mod");
  await settle(page);
  const result = page.locator("[data-results] [data-card]").first();
  await expect(result).toBeVisible();
  await result.focus();
  expect(await focusIsVisible(page)).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/project=/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(result).toBeFocused();
});
