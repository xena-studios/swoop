// The Play button's life, what a failed start says, and the choices that are tucked away.
import { expect, type Page, test } from "@playwright/test";
import { settle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const button = "button[data-phase]";

test("Play: an install can be cancelled from the same button", async ({ page }) => {
  await page.goto("/?slow#/");
  await settle(page);
  const play = page.locator(button);
  // A double-click starts it; the second click isn't a cancel.
  await play.dblclick();
  await expect(play).toHaveAttribute("data-phase", "installing");
  await expect(play).toHaveAccessibleName(/^Installing.*cancel$/);
  await play.click();
  await expect(play).toHaveAttribute("data-phase", "ready");
  // It stays stopped, with nothing to complain about.
  await page.waitForTimeout(2000);
  await expect(play).toHaveAttribute("data-phase", "ready");
  await expect(page.locator("[data-play-problem]")).toHaveCount(0);
});

/** Nothing on screen says something went wrong. */
async function quiet(page: Page) {
  await page.waitForTimeout(400);
  await expect(page.getByText(/^Couldn't|You cancelled/)).toHaveCount(0);
  await expect(page.locator("[data-play-problem]")).toHaveCount(0);
}

test("library: an install can be cancelled from its card", async ({ page }) => {
  await page.goto("/?slow#/instances/");
  await settle(page);
  // A double-click only starts it.
  await page.getByRole("button", { name: "Play PvP 1.8.9" }).dblclick();
  await page.getByRole("button", { name: "Cancel PvP 1.8.9" }).click();
  await expect(page.getByRole("button", { name: "Play PvP 1.8.9" })).toBeVisible();
  await quiet(page);
});

test("a pack update can be cancelled, and that isn't an error", async ({ page }) => {
  await page.goto("/?slow#/instances/PvP%201.8.9");
  await settle(page);
  await page.getByRole("button", { name: "Update", exact: true }).click();
  const play = page.locator(button);
  await expect(play).toHaveAttribute("data-phase", "installing");
  await play.click();
  await expect(play).toHaveAttribute("data-phase", "ready");
  await expect(page.getByRole("button", { name: "Update", exact: true })).toBeEnabled();
  await quiet(page);
});

test("first run: cancelling a pick leaves nothing behind", async ({ page }) => {
  await page.goto("/?empty&slow#/");
  await settle(page);
  const pick = page.getByRole("button", { name: /^PvP 1\.8\.9/ });
  await pick.click();
  await page.getByRole("button", { name: "Cancel PvP 1.8.9" }).click();
  await expect(pick).toBeEnabled();
  await quiet(page);
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByRole("button", { name: "Play PvP 1.8.9" })).toHaveCount(0);
});

test("Create and play: starts once the install is over, or not at all when cancelled", async ({
  page,
}) => {
  const create = async (url: string) => {
    await page.goto(url);
    await settle(page);
    await page.getByRole("button", { name: /^Vanilla/ }).click();
    await page.getByRole("button", { name: /^Next/ }).click();
    await page.getByRole("button", { name: "Create and play" }).click();
    await expect(page.locator(button)).toHaveAttribute("data-phase", "installing");
  };
  await create("/#/instances/new");
  await expect(page.locator(button)).toHaveAttribute("data-phase", "running", { timeout: 15_000 });
  await quiet(page);
  await page.locator(button).click();

  await create("/?slow#/instances/new");
  await page.locator(button).click();
  // Gone, and the instance chosen before it is back.
  await expect(page.locator(button)).toHaveAttribute("data-phase", "ready");
  await page.waitForTimeout(2500);
  await expect(page.locator(button)).toHaveAttribute("data-phase", "ready");
  await quiet(page);
});

test("cancelling a new instance from its own page goes back to the Library", async ({ page }) => {
  await page.goto("/?slow#/instances/new");
  await settle(page);
  await page.getByRole("button", { name: /^Vanilla/ }).click();
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByRole("button", { name: "Create and play" }).click();
  await expect(page.locator(button)).toHaveAttribute("data-phase", "installing");
  await page.evaluate(() => {
    const name = document.querySelector("main .text-xl.font-extrabold")?.textContent ?? "";
    location.hash = `/instances/${encodeURIComponent(name)}`;
  });
  await expect(
    page.getByRole("tab", { name: "Overview" }).or(page.getByRole("radio", { name: "Overview" })),
  ).toBeVisible();
  await page.locator(button).click();
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
  await quiet(page);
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
