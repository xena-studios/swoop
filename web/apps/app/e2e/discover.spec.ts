// Discover on the fake backend: switching sites, the project dialog's address, the gallery
// lightbox from the keyboard, CurseForge with no key (through Swoop's proxy) and out of reach,
// and choosing several results.
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("sites: each has its own results, kinds and address", async ({ page }) => {
  await page.goto("/#/mods");
  await settle(page);
  const sites = page.getByRole("radiogroup", { name: "Site" });
  await expect(sites.getByRole("radio", { name: "Modrinth" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("radiogroup", { name: "What to browse" })).toBeVisible();

  await sites.getByRole("radio", { name: "FTB" }).click();
  await expect(page).toHaveURL(/source=ftb/);
  await expect(page.getByText("FTB StoneBlock 3")).toBeVisible();
  // FTB only has modpacks, so there's nothing to choose between.
  await expect(page.getByRole("radiogroup", { name: "What to browse" })).toBeHidden();

  await sites.getByRole("radio", { name: "Technic" }).click();
  await expect(page).toHaveURL(/source=technic/);
  await expect(page.getByText("Tekkit Legends")).toBeVisible();

  await sites.getByRole("radio", { name: "ATLauncher" }).click();
  await expect(page.getByText("Sky Factory 4")).toBeVisible();

  // Filters live in the address too: a reload keeps them.
  await page.goto("/#/mods?source=modrinth&type=mod&for=*&q=sodium");
  await settle(page);
  await expect(page.getByRole("searchbox")).toHaveValue("sodium");
  await expect(page.locator("[data-results] [data-card]")).toHaveCount(1);
});

test("CurseForge browses mods without a key", async ({ page }) => {
  await page.goto("/#/mods?source=curseforge&type=mod&for=*");
  await settle(page);
  await expect(page.getByText("Just Enough Items (JEI)")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category" })).toBeVisible();
  await expect(page.getByText("CurseForge can't be reached right now")).toBeHidden();
});

test("CurseForge out of reach explains, and offers your own key", async ({ page }) => {
  await page.goto("/?cfdown#/mods?source=curseforge&type=mod&for=*");
  await settle(page);
  await expect(
    page.getByRole("heading", { name: "CurseForge can't be reached right now" }),
  ).toBeVisible();
  await expect(page.getByRole("searchbox")).toBeHidden();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Use your own key" }).click();
  await expect(page).toHaveURL(/#\/settings\?setting=curseforge-key/);
  // A deep link shows the advanced option even with advanced options off.
  await expect(page.getByRole("textbox", { name: "CurseForge API key" })).toBeVisible();
  await page.getByRole("textbox", { name: "CurseForge API key" }).fill("my-own-key");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByPlaceholder("Your key is saved")).toBeVisible();

  // With the player's own key, CurseForge answers again.
  await page.goBack();
  await settle(page);
  await expect(page.getByText("Just Enough Items (JEI)")).toBeVisible();
});

test("project dialog: a deep link opens it, tabs are in the address, Back closes it", async ({
  page,
}) => {
  await page.goto("/#/mods?type=mod&project=AANobbMI");
  await settle(page);
  const dialog = page.getByRole("dialog", { name: "Sodium" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("by jellysquid3, IMS, douira")).toBeVisible();
  await dialog.getByRole("tab", { name: /Versions/ }).click();
  await expect(page).toHaveURL(/tab=versions/);
  await dialog.getByRole("tab", { name: "Links" }).click();
  await expect(dialog.getByRole("button", { name: /Source code/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/project=/);

  // Opened from the results, Back closes it and leaves the results where they were.
  await page.goto("/#/mods?type=mod&for=*");
  await settle(page);
  await page.getByRole("button", { name: "Lithium" }).click();
  await expect(page.getByRole("dialog", { name: "Lithium" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL(/type=mod/);
});

test("gallery lightbox: arrows, wrap-around, and Escape closes only it", async ({ page }) => {
  await page.goto("/#/mods?type=mod&project=AANobbMI&tab=gallery");
  await settle(page);
  // On a busy machine the project can still be loading after the usual settle.
  await expect(page.getByRole("dialog", { name: "Sodium" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /^Open picture 1/ }).click();
  const box = page.getByRole("dialog", { name: /picture 1 of 4/ });
  await expect(box).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: /picture 2 of 4/ })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("dialog", { name: /picture 4 of 4/ })).toBeVisible();
  // The strip jumps straight to a picture.
  await page.getByRole("button", { name: /^Picture 2/ }).click();
  await expect(page.getByRole("dialog", { name: /picture 2 of 4/ })).toBeVisible();
  await page.getByRole("button", { name: "Show at full size" }).first().click();
  await expect(page.getByRole("button", { name: "Fit to the window" }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /picture/ })).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Sodium" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Sodium" })).toBeHidden();
});

test("results: arrow keys move between cards; selecting several adds them in one go", async ({
  page,
}) => {
  await page.goto("/#/mods?type=mod&for=*");
  await settle(page);
  await page.getByRole("searchbox").focus();
  await page.keyboard.press("ArrowDown");
  const cards = page.locator("[data-results] [data-card]");
  await expect(cards.nth(0)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(cards.nth(1)).toBeFocused();

  // Cmd/Ctrl-click selects instead of opening.
  await cards.nth(0).click({ modifiers: ["ControlOrMeta"] });
  await page
    .getByRole("checkbox", { name: /^Select / })
    .nth(2)
    .check();
  const bar = page.getByRole("region", { name: "Selected" });
  await expect(bar.getByText("2 selected")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await bar.getByRole("combobox").selectOption("Survival");
  await bar.getByRole("button", { name: "Add 2" }).click();
  await expect(page.getByText(/Added \d to Survival/)).toBeVisible({ timeout: 15_000 });
});

test("modpack: Create instance opens the creator with the pack chosen", async ({ page }) => {
  await page.goto("/#/mods?source=ftb&project=126");
  await settle(page);
  const dialog = page.getByRole("dialog", { name: "FTB Evolution" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Create instance" }).click();
  await expect(page).toHaveURL(/#\/instances\/new\?.*step=customize/);
  await expect(page.getByText("FTB Evolution").first()).toBeVisible();
});

test("right-click on a result: details, select, and the project's page", async ({ page }) => {
  await page.goto("/#/mods?source=modrinth&type=mod&for=*");
  await settle(page);
  await page.locator("[data-results] [data-card]").first().click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Show details" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "View on Modrinth" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Show details" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
