// Zoom: at the smallest window (820x560) and at the same window zoomed to 200% (410 wide), no
// screen scrolls sideways.
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

const ROUTES = [
  "/#/",
  "/?empty#/",
  "/#/instances/",
  "/#/instances/new?step=version",
  "/#/instances/new?step=customize",
  "/#/instances/PvP%201.8.9",
  "/#/stats",
  "/#/mods",
  "/#/wardrobe",
  "/#/wardrobe/new",
  "/#/store",
  "/#/store/item/cape-aurora",
  "/#/wardrobe?tab=cosmetics",
  "/#/host",
  "/#/settings",
];

for (const [width, height, zoom] of [
  [820, 560, "100%"],
  [410, 560, "200%"],
] as const) {
  test(`no sideways scrolling at ${zoom}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const wide: string[] = [];
    for (const path of ROUTES) {
      // The first start only shows on a computer that hasn't been set up.
      if (path.includes("empty")) await page.evaluate(() => localStorage.clear());
      await page.goto(path);
      await settle(page);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (over > 1) wide.push(`${path} (+${over}px)`);
    }
    expect(wide).toEqual([]);
  });
}
