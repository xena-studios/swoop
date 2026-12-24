// A release build before anyone has signed in: no offline play, and Play and the quick picks
// lead to signing in before anything is installed. Looking around and setting up still work.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("offline play isn't offered until an account that owns Minecraft signs in", async ({
  page,
}) => {
  await page.goto("/?signed-out#/settings?setting=account");
  await settle(page);
  await expect(page.getByRole("button", { name: "Sign in with Microsoft" })).toBeVisible();
  await expect(page.getByText("After that you can play offline too.")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Account type" })).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Offline name", exact: true })).toBeHidden();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("Play leads to signing in, and starts nothing", async ({ page }) => {
  await page.goto("/?signed-out#/");
  await settle(page);
  const chip = page.getByRole("button", { name: /your player/ });
  await expect(chip).toContainText("Not signed in");
  // The offline name can't be played with, so it isn't shown as the player.
  await expect(page.getByText("Steve_Builds")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await page.locator('button[data-phase="ready"]').click();
  await expect(page).toHaveURL(/#\/settings\?setting=account/);
  await expect(page.getByRole("button", { name: "Sign in with Microsoft" })).toBeVisible();
  await page.goto("/?signed-out#/");
  await expect(page.locator('button[data-phase="ready"]')).toContainText("Sign in to play");
});

test("joining from Play leads to signing in", async ({ page }) => {
  await page.goto("/?signed-out#/");
  await settle(page);
  await page.getByRole("textbox", { name: "Server address" }).first().fill("play.example.net");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/#\/settings\?setting=account/);
});

test("first run: a quick pick leads to signing in and makes no instance", async ({ page }) => {
  await page.goto("/?empty&signed-out#/");
  await settle(page);
  await expect(page.getByText(/You can look around and set up instances first/)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const pick = page.getByRole("button", { name: /PvP 1\.8\.9/ }).first();
  await expect(pick).toContainText("Sign in to play");
  await pick.click();
  await expect(page).toHaveURL(/#\/settings\?setting=account/);
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  await expect(page.getByText("PvP 1.8.9")).toHaveCount(0);
});

test("an instance can still be set up, without trying to start it", async ({ page }) => {
  await page.goto("/?empty&signed-out#/instances/new?step=customize");
  await settle(page);
  await expect(page.getByText(/To play it, sign in with the Microsoft account/)).toBeVisible();
  await page.getByRole("button", { name: "Create instance" }).click();
  // Play comes back once the install is over.
  await expect(page.locator("button[data-phase]")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('button[data-phase="running"]')).toHaveCount(0);
  await expect(page.locator('button[data-phase="ready"]')).toContainText("Sign in to play", {
    timeout: 10_000,
  });
});

test("while Mojang hasn't approved sign-in, it says so and leaves the choice open", async ({
  page,
}) => {
  await page.goto("/?signed-out#/settings?setting=account");
  await settle(page);
  await page.getByRole("button", { name: "Sign in with Microsoft" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Microsoft sign-in isn't available yet");
  await expect(alert).toContainText("Swoop is waiting for Mojang to approve it");
  // Nothing about the build's own configuration, and no new attempt by itself.
  await expect(alert).not.toContainText("SWOOP_MSA_CLIENT_ID");
  await page.waitForTimeout(1500);
  await expect(alert).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Sign in with Microsoft" })).toBeEnabled();
});
