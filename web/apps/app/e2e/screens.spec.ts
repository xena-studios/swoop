// Screens load their code on first use (router.tsx). Nothing blank may show while that runs.
import { expect, test } from "@playwright/test";

/** Hold one screen's code back, as a slow disk would. */
const SLOW_MS = 1500;

test("the splash stays until a deep-linked screen is there", async ({ page }) => {
  await page.route("**/src/routes/settings.tsx*", async (route) => {
    await new Promise((r) => setTimeout(r, SLOW_MS));
    await route.continue();
  });
  // Every frame: once the splash hands over, the screen has to have something on it.
  await page.addInitScript(() => {
    const w = window as unknown as { blank: number };
    w.blank = 0;
    const look = () => {
      const root = document.documentElement;
      const booted = document.getElementById("root") && !root.classList.contains("booting");
      if (booted && !document.querySelector("main h1")) w.blank++;
      requestAnimationFrame(look);
    };
    document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(look));
  });
  await page.goto("/#/settings?category=appearance");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { blank: number }).blank)).toBe(0);
});

test("the current screen stays until the next one is there", async ({ page }) => {
  let held = false;
  await page.route("**/src/routes/store.tsx*", async (route) => {
    held = true;
    await new Promise((r) => setTimeout(r, SLOW_MS));
    await route.continue();
  });
  await page.goto("/");
  const rail = page.getByRole("navigation").first();
  await rail.getByRole("link", { name: "Store" }).click();
  await expect.poll(() => held).toBe(true);
  await expect(page.locator("main h1, main h2").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Store" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Store" })).toBeVisible();
});
