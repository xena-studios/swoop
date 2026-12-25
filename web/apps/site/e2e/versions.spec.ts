import { expect, test } from "@playwright/test";

test("picking a version shows its picture and what it needs", async ({ page }) => {
  await page.goto("/");
  const versions = page.locator("[data-versions]");
  await versions.scrollIntoViewIfNeeded();
  await versions.getByRole("radio", { name: "1.8", exact: true }).check({ force: true });
  await expect(versions.locator("[data-id]")).toHaveText("1.8");
  await expect(versions.locator("[data-year]")).toHaveText("2014");
  await expect(versions.locator("[data-java]")).toHaveText("8");
  await expect(versions.locator(".vs-view img")).toHaveCount(1);
  await expect(versions.locator(".vs-view img")).toHaveAttribute("src", "/covers/1.8.webp");
});
