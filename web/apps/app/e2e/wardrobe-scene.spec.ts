// The Wardrobe's background: a scene behind your player, picked from all of them and kept.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test("wardrobe: pick a scene by mouse or keyboard, and it stays", async ({ page }) => {
  await page.goto("/#/wardrobe");
  await settle(page);
  const button = page.getByRole("button", { name: /^Background:/ });
  await expect(button).toHaveText(/Quartz temple/);
  await button.click();
  const scenes = page.getByRole("radiogroup", { name: "Background" });
  await expect(scenes.getByRole("radio")).toHaveCount(28);
  const { violations } = await new AxeBuilder({ page })
    .include("[role=radiogroup][aria-labelledby]")
    .analyze();
  expect(violations).toEqual([]);
  await scenes.getByRole("radio", { name: "End city" }).click();
  await expect(button).toHaveText(/End city/);
  await page.keyboard.press("ArrowLeft");
  await expect(button).toHaveText(/Crimson forest/);
  await page.keyboard.press("Escape");
  await expect(scenes).toBeHidden();
  await expect(button).toBeFocused();
  await page.reload();
  await settle(page);
  await expect(button).toHaveText(/Crimson forest/);
});
