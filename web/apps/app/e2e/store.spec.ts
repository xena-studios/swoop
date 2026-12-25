// Buying in the Store, on the stand-in backend: a checkout there counts as paid the second time
// the launcher asks (lib/fake/cosmetics.ts).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("an item paid for in the browser shows up as owned", async ({ page }) => {
  await page.goto("/#/store/item/cape-aurora");
  await settle(page);
  await page.getByRole("button", { name: "Buy for $2.99" }).click();
  await expect(page.getByText("Finish paying in your browser.")).toBeVisible();
  await expect(page.getByText("Aurora is yours")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Wear it" })).toBeVisible();
});

test("Coins ask first, then buy", async ({ page }) => {
  await page.goto("/#/store/item/cape-aurora");
  await settle(page);
  await page.getByRole("button", { name: "Use 299 Coins" }).click();
  const dialog = page.getByRole("dialog", { name: "Buy Aurora?" });
  await expect(dialog).toContainText("You'll have 951 left.");
  const { violations } = await new AxeBuilder({ page })
    .exclude("[data-base-ui-focus-guard]")
    .analyze();
  expect(violations).toEqual([]);
  await dialog.getByRole("button", { name: "Use 299 Coins" }).click();
  await expect(page.getByRole("button", { name: "Wear it" })).toBeVisible();
  await page.goto("/#/store");
  await expect(page.getByText("951", { exact: true })).toBeVisible();
});

test("too few Coins says how many are missing", async ({ page }) => {
  await page.goto("/#/store/item/bundle-winter");
  await settle(page);
  await expect(page.getByRole("button", { name: "Use 2,499 Coins" })).toBeDisabled();
  await expect(page.getByText("You need 1,249 more Coins")).toBeVisible();
});

test("without a Microsoft account, Buy leads to signing in", async ({ page }) => {
  await page.goto("/?signed-out#/store/item/cape-aurora");
  await settle(page);
  await page.getByRole("link", { name: "Sign in with Microsoft to buy" }).click();
  await expect(page).toHaveURL(/#\/settings\?setting=account/);
});

test("buying signs the account in to Swoop first, and the Wardrobe offers it", async ({ page }) => {
  await page.goto("/?signedout#/wardrobe?tab=cosmetics");
  await settle(page);
  await expect(page.getByText("Sign in to see your cosmetics")).toBeVisible();
  await page.goto("/?signedout#/store/item/cape-aurora");
  await expect(page.getByRole("button", { name: /Use .* Coins/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Buy for $2.99" }).click();
  await expect(page.getByText("Finish paying in your browser.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use 299 Coins" })).toBeVisible();
});
