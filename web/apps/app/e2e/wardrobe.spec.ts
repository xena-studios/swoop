// The Wardrobe: trying skins on, wearing cosmetics and Minecraft capes, and what's worn shown
// under the player.
import { expect, test } from "@playwright/test";
import { axe, settle } from "./helpers";

test("a saved skin is tried on, then worn", async ({ page }) => {
  await page.goto("/#/wardrobe");
  await settle(page);
  const player = page.getByRole("region", { name: "Your player" });
  await page.getByRole("button", { name: /^Sky runner/ }).click();
  await expect(player.getByText("Trying on")).toBeVisible();
  const bar = page.getByRole("region", { name: "The skin you picked" });
  await expect(bar.getByLabel("Skin name")).toHaveValue("Sky runner");
  const { violations } = await (await axe(page)).analyze();
  expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  await bar.getByRole("button", { name: "Wear offline" }).click();
  await expect(bar.getByRole("button", { name: "Worn offline" })).toBeDisabled();
  await expect(player.getByRole("button", { name: "Skin: Sky runner" })).toBeVisible();
  await bar.getByRole("button", { name: "Stop trying it on" }).click();
  await expect(bar).toBeHidden();
  await expect(player.getByText("Trying on")).toBeHidden();
});

test("a player's skin by name, and one from the community, can be added", async ({ page }) => {
  await page.goto("/#/wardrobe");
  await settle(page);
  await page.getByLabel("Minecraft username").fill("Notch");
  await page.keyboard.press("Enter");
  const found = page.getByRole("region", { name: "The player you found" });
  await found.getByRole("button", { name: "Add to my skins" }).click();
  await expect(page.getByLabel("Skin name")).toHaveValue("Notch");

  await page.getByRole("radio", { name: "Community" }).click();
  await page.getByRole("button", { name: "Violet mage" }).click();
  await expect(page.getByRole("region", { name: "Your player" })).toContainText("Violet mage");
  const bar = page.getByRole("region", { name: "The skin you picked" });
  await bar.getByRole("button", { name: "Add to my skins" }).click();
  await expect(page.getByText("Added to your skins")).toBeVisible();
  await page.getByRole("radio", { name: "Skins" }).click();
  await expect(page.getByRole("button", { name: /^Violet mage/ })).toBeVisible();
});

test("cosmetics and Minecraft capes go on and come off with a click", async ({ page }) => {
  await page.goto("/?msa#/wardrobe?tab=cosmetics");
  await settle(page);
  const cape = page.getByRole("button", { name: /^Cape:/ });
  await expect(cape).toHaveAccessibleName("Cape: Frost");
  const capes = page.getByRole("region", { name: "Capes", exact: true });
  await capes.getByRole("button", { name: /Snowfall/ }).click();
  await expect(cape).toHaveAccessibleName("Cape: Snowfall");
  await capes.getByRole("button", { name: /Snowfall/ }).click();
  // Nothing from Swoop on: the Minecraft cape shows.
  await expect(cape).toHaveAccessibleName("Cape: Migrator");
  const minecraft = page.getByRole("region", { name: "Minecraft capes" });
  await minecraft.getByRole("button", { name: /Anniversary/ }).click();
  await expect(cape).toHaveAccessibleName("Cape: Anniversary");
  await minecraft.getByRole("button", { name: /Anniversary/ }).click();
  await expect(cape).toHaveAccessibleName("Cape: nothing");
});
