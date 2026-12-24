// Settings: categories, search across all of them, and deep links to a category or a setting.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { focusIsVisible, settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("categories: each has its own URL and heading", async ({ page }) => {
  await page.goto("/#/settings");
  await settle(page);
  const nav = page.getByRole("navigation", { name: "Settings categories" });
  await expect(nav.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Appearance" }).click();
  await expect(page).toHaveURL(/#\/settings\?category=appearance/);
  await expect(page.getByRole("heading", { level: 2, name: "Appearance" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
});

test("search: finds settings across categories, grouped, and says when nothing matches", async ({
  page,
}) => {
  await page.goto("/#/settings");
  await settle(page);
  const search = page.getByRole("searchbox", { name: "Search settings" });
  await search.fill("discord");
  await expect(page.getByRole("heading", { name: "Friends and privacy" })).toBeVisible();
  await expect(page.getByText("Discord presence")).toBeVisible();
  // An advanced setting stays out of the results until advanced options are on.
  await expect(page.getByText("Show server in Discord")).toBeHidden();
  await search.fill("show advanced options");
  await page.getByRole("switch", { name: "Show advanced options" }).click();
  await search.fill("discord");
  await expect(page.getByText("Show server in Discord")).toBeVisible();
  // A keyword that isn't in the label: "ram" finds Default memory in Game.
  await search.fill("ram");
  await expect(page.getByRole("heading", { name: "Game" })).toBeVisible();
  await expect(page.getByText("Default memory", { exact: true })).toBeVisible();
  await search.fill("zzzz");
  await expect(page.getByRole("heading", { name: "No settings match" })).toBeVisible();
  // Escape clears it and the category comes back.
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.getByRole("heading", { level: 2, name: "General" })).toBeVisible();
});

test("search: Enter opens the first match, ArrowDown moves into the results", async ({ page }) => {
  await page.goto("/#/settings");
  await settle(page);
  const search = page.getByRole("searchbox", { name: "Search settings" });
  await search.fill("appear offline");
  await search.press("ArrowDown");
  expect(await focusIsVisible(page)).toBe(true);
  await search.fill("theme");
  await search.press("Enter");
  await expect(page).toHaveURL(/#\/settings\?setting=theme/);
  await expect(page.getByRole("heading", { level: 2, name: "Appearance" })).toBeVisible();
  await expect(page.locator("#setting-theme")).toBeFocused();
});

test("basic settings: the technical ones wait for advanced options", async ({ page }) => {
  await page.goto("/#/settings?category=game");
  await settle(page);
  const nav = page.getByRole("navigation", { name: "Settings categories" });
  await expect(page.locator("#setting-keep-open")).toBeVisible();
  await expect(page.locator("#setting-default-memory")).toHaveCount(0);
  // Nothing in it without advanced options, so it isn't offered.
  await expect(nav.getByRole("link", { name: "Downloads and storage" })).toHaveCount(0);
  await page.goto("/#/settings?category=storage");
  await page.getByRole("link", { name: "Show advanced options" }).click();
  await page.getByRole("switch", { name: "Show advanced options" }).click();
  await nav.getByRole("link", { name: "Downloads and storage" }).click();
  for (const id of ["parallel-downloads", "proxy", "data-folder"])
    await expect(page.locator(`#setting-${id}`)).toBeVisible();
  await nav.getByRole("link", { name: "Help and about" }).click();
  await expect(page.locator("#setting-command-line")).toBeVisible();
});

test("deep link: a setting opens its category, scrolled to and highlighted", async ({ page }) => {
  await page.goto("/#/settings?setting=data-folder");
  await settle(page);
  await expect(
    page.getByRole("heading", { level: 2, name: "Downloads and storage" }),
  ).toBeVisible();
  const row = page.locator("#setting-data-folder");
  await expect(row).toBeInViewport();
  await expect(row).toBeFocused();
  // The highlight fades after a moment.
  await expect(row).not.toHaveAttribute("data-highlighted", /.*/, { timeout: 4000 });
});

test("deep link: the page's own query (the demo's ?fake) stays out of the route", async ({
  page,
}) => {
  await page.goto("/?fake#/settings?setting=data-folder");
  await settle(page);
  await expect(
    page.getByRole("heading", { level: 2, name: "Downloads and storage" }),
  ).toBeVisible();
  await expect(page.locator("#setting-data-folder")).toBeInViewport();
});

test("deep link: an advanced setting shows even with advanced options off", async ({ page }) => {
  await page.goto("/#/settings?setting=java");
  await settle(page);
  await expect(page.locator("#setting-java")).toBeInViewport();
  await page.goto("/#/settings?category=game");
  await settle(page);
  await expect(page.locator("#setting-java")).toHaveCount(0);
});

test("deep link: the command palette goes to a setting", async ({ page }) => {
  await page.goto("/#/");
  await settle(page);
  await page.keyboard.press("Control+K");
  await page.keyboard.type("accent");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/settings\?setting=accent/);
  await expect(page.locator("#setting-accent")).toBeInViewport();
});

test("command palette: Enter counts even before the settings have loaded", async ({ page }) => {
  let load = () => {};
  const held = new Promise<void>((resolve) => {
    load = resolve;
  });
  await page.route("**/components/settings/registry.tsx*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/#/");
  await settle(page);
  await page.keyboard.press("Control+K");
  await page.keyboard.type("accent");
  await expect(page.getByRole("dialog", { name: "Commands" })).toBeVisible();
  await expect(page.getByText("Nothing matches.")).toHaveCount(0);
  await page.keyboard.press("Enter");
  load();
  await expect(page).toHaveURL(/#\/settings\?setting=accent/);
  await expect(page.locator("#setting-accent")).toBeInViewport();
});

test("deleting the Swoop account asks first, then signs out", async ({ page }) => {
  await page.goto("/#/settings?category=friends");
  await settle(page);
  const button = page.getByRole("button", { name: "Delete…" });
  await button.click();
  const dialog = page.getByRole("dialog", { name: /Delete .+'s Swoop account\?/ });
  await expect(dialog).toContainText("including any you bought");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
  await button.click();
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Your Swoop account is deleted")).toBeVisible();
  await expect(button).toBeHidden();
  await expect(page.getByRole("button", { name: "Open Friends" })).toBeVisible();
});

for (const scheme of ["dark", "light"] as const) {
  test(`search results pass axe (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.setItem("swoop-theme", "system"));
    await page.goto("/#/settings");
    await settle(page);
    await page.getByRole("searchbox", { name: "Search settings" }).fill("show");
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
