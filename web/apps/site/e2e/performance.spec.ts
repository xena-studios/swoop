import { expect, test } from "@playwright/test";

test("comparisons count up, move on, and stay where you put them", async ({ page }) => {
  await page.goto("/");
  const scene = page.locator("[data-perf]");
  await scene.scrollIntoViewIfNeeded();
  await expect(scene.getByRole("button", { name: "OneClient" })).toHaveAttribute("aria-pressed", "true", { timeout: 8000 });

  await scene.getByRole("button", { name: "1.15.2" }).click();
  await expect(scene.locator("[data-where]")).toHaveText("A busy town on 1.15.2");
  await expect(scene.locator("[data-count=swoop]")).toHaveText("221", { timeout: 4000 });
  await expect(scene.locator("[data-count=without]")).toHaveText("108");
  await expect(scene.getByRole("row", { name: /CPU time per frame/ })).toHaveText(/3\.8 ms.*8\.3 ms/s);
  await expect(scene.getByRole("button", { name: "Play" })).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(scene.getByRole("button", { name: "1.15.2" })).toHaveAttribute("aria-pressed", "true");
});

test("with reduced motion the numbers are simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const scene = page.locator("[data-perf]");
  await scene.scrollIntoViewIfNeeded();
  await expect(scene.locator("[data-count=swoop]")).toHaveText("551");
  await expect(scene.getByRole("button", { name: "Pause" })).toBeHidden();
  await scene.getByRole("button", { name: "1.15.2" }).click();
  await expect(scene.locator("[data-count=swoop]")).toHaveText("221", { timeout: 200 });
});

test("every comparison fits a phone, and they're all the same height", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const pair = page.locator("[data-pair]");
  const heights = new Set<number>();
  for (const tab of await page.locator("[data-scene]").all()) {
    await tab.click();
    expect(await pair.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    heights.add((await pair.boundingBox())?.height ?? 0);
  }
  expect(heights.size).toBe(1);
});
