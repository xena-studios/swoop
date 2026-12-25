// The header: a full-width bar at the top of every page, a floating pill once it scrolls.
import { expect, test } from "@playwright/test";

for (const path of ["/", "/store/", "/download/", "/news/", "/legal/privacy/"]) {
  test(`starts as a bar and gathers into a pill: ${path}`, async ({ page }) => {
    await page.goto(path);
    const header = page.locator("[data-site-header]");
    await expect(header).not.toHaveAttribute("data-pill");
    await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
    await expect(header).toHaveAttribute("data-pill");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(header).not.toHaveAttribute("data-pill");
  });
}
