import { expect, test } from "@playwright/test";
import { modules } from "../src/data/features";

test("modules can be searched and filtered", async ({ page }) => {
  await page.goto("/features/");
  const shown = page.locator("[data-module]:visible");
  const all = await shown.count();
  await expect(page.getByRole("status")).toHaveText(`${all} modules`);

  const box = page.getByRole("searchbox", { name: "Search modules" });
  await box.fill("keystr");
  await expect(shown).toHaveCount(1);
  await expect(page.getByRole("status")).toHaveText("1 module");
  await box.fill("");
  await page.getByRole("button", { name: "HUD", exact: true }).click();
  await expect(shown).toHaveCount(modules.filter((m) => m.kind === "HUD").length);
  await box.fill("zoom");
  await expect(page.getByText("Nothing matches that.")).toBeVisible();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(shown).toHaveCount(1);
});
