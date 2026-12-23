// A release build before anyone has signed in: no offline play, and the way to sign in is clear.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test("offline play isn't offered until an account that owns Minecraft signs in", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?signed-out#/settings?setting=account");
  await settle(page);
  await expect(page.getByRole("button", { name: "Sign in with Microsoft" })).toBeVisible();
  await expect(page.getByText("After that you can play offline too.")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Account type" })).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Offline name", exact: true })).toBeHidden();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await page.goto("/?signed-out#/");
  await settle(page);
  await expect(page.getByText("Not signed in")).toBeVisible();
});
