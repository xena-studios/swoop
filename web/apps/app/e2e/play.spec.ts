// The Play button's life, what a failed start says, and the choices that are tucked away.
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const button = "button[data-phase]";

test("Play: an install can be cancelled from the same button", async ({ page }) => {
  await page.goto("/#/");
  await settle(page);
  const play = page.locator(button);
  // A double-click starts it; the second click isn't a cancel.
  await play.dblclick();
  await expect(play).toHaveAttribute("data-phase", "installing");
  await expect(play).toHaveAccessibleName(/^Installing.*cancel$/);
  await page.waitForTimeout(600);
  await play.click();
  await expect(play).toHaveAttribute("data-phase", "ready");
  // It stays stopped, with nothing to complain about.
  await page.waitForTimeout(2000);
  await expect(play).toHaveAttribute("data-phase", "ready");
  await expect(page.locator("[data-play-problem]")).toHaveCount(0);
});

test("a failed start is said once, in plain words", async ({ page }) => {
  await page.goto("/?playfail#/");
  await settle(page);
  await page.locator(button).click();
  const problem = page.locator("[data-play-problem]");
  await expect(problem).toContainText("Couldn't start the game");
  await expect(problem).toContainText("couldn't reach the internet");
  await page.waitForTimeout(600);
  await expect(page.getByText("Couldn't start the game")).toHaveCount(1);
});

test("new instance: four choices, and everything with advanced options on", async ({ page }) => {
  await page.goto("/#/instances/new");
  await settle(page);
  const choices = page.getByRole("button", { name: /Choose$/ });
  await expect(choices).toHaveCount(4);
  await expect(page.getByText("NeoForge", { exact: true })).toHaveCount(0);
  // "A modpack" still reaches every site.
  await page.getByRole("button", { name: /^A modpack/ }).click();
  await expect(page.getByRole("radio", { name: "Technic" })).toBeVisible();
  await page.goto("/#/settings?setting=show-advanced");
  await settle(page);
  await page.getByRole("switch", { name: "Show advanced options" }).click();
  await page.getByRole("link", { name: "Library" }).click();
  await page.getByRole("link", { name: "New instance" }).first().click();
  for (const name of [/^NeoForge/, /^Technic/, /^Copy an instance/])
    await expect(page.getByRole("button", { name })).toBeVisible();
});

test("an instance has one Advanced section, with its Java arguments", async ({ page }) => {
  await page.goto("/#/instances/PvP%201.8.9");
  await settle(page);
  await expect(page.getByRole("button", { name: "Advanced" })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Edit PvP/ });
  await expect(dialog.getByLabel("Show the console when it starts")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Advanced" }).click();
  await expect(dialog.getByRole("textbox", { name: "Offline name" })).toHaveCount(0);
  const args = dialog.getByRole("textbox", { name: "Java arguments" });
  await args.fill("-Xss2M -Dswoop.test=true");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByRole("button", { name: "Advanced" }).click();
  await expect(args).toHaveValue("-Xss2M -Dswoop.test=true");
});

test("CurseForge without Swoop's access says so, and doesn't offer another try", async ({
  page,
}) => {
  await page.goto("/?cfmissing#/mods?source=curseforge&type=mod&for=*");
  await settle(page);
  await expect(
    page.getByRole("heading", { name: "CurseForge isn't available in Swoop yet" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Use your own key" })).toBeVisible();
});
