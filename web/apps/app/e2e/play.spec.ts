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

test("first start: cancelling the setup leaves nothing behind", async ({ page }) => {
  await page.goto("/?empty&slow#/");
  await settle(page);
  const go = page.getByRole("button", { name: "Continue without signing in" });
  await go.click();
  await page.getByRole("button", { name: "Cancel Minecraft 1.21.4" }).click();
  await expect(go).toBeEnabled();
  await quiet(page);
  await page.getByRole("button", { name: "skip setup" }).click();
  await expect(page.getByRole("heading", { name: "No instances yet" })).toBeVisible();
});

/** New instance, Vanilla, "Create and play", up to its install. */
async function createAndPlay(page: Page, url: string) {
  await page.goto(url);
  await settle(page);
  await page.getByRole("button", { name: /^Vanilla/ }).click();
  await page.getByRole("button", { name: /^Next/ }).click();
  await page.getByRole("button", { name: "Create and play" }).click();
}

test("Create and play: starts once the install is over", async ({ page }) => {
  await createAndPlay(page, "/#/instances/new");
  await expect(page.locator(button)).toHaveAttribute("data-phase", "running", { timeout: 20_000 });
  await quiet(page);
});

test("Create and play: doesn't start when the install is cancelled", async ({ page }) => {
  await createAndPlay(page, "/?slow#/instances/new");
  await expect(page.locator(button)).toHaveAttribute("data-phase", "installing");
  await page.locator(button).click();
  // Gone, and the instance chosen before it is back.
  await expect(page.locator(button)).toHaveAttribute("data-phase", "ready");
  await page.waitForTimeout(2500);
  await expect(page.locator(button)).toHaveAttribute("data-phase", "ready");
  await quiet(page);
});

test("cancelling a new instance from its own page goes back to the Library", async ({ page }) => {
  await createAndPlay(page, "/?slow#/instances/new");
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

test("new instance: every modpack site and mod loader is there to pick", async ({ page }) => {
  await page.goto("/#/instances/new");
  await settle(page);
  for (const name of [
    /^Swoop/,
    /^Vanilla/,
    /^Import/,
    /^Copy an instance/,
    /^Technic/,
    /^NeoForge/,
  ])
    await expect(page.getByRole("button", { name })).toBeVisible();
  // Swoop on another loader: a dropdown beside the version.
  await page.getByRole("button", { name: /^Swoop/ }).click();
  await expect(page.getByRole("combobox", { name: "Mod loader" })).toHaveValue("auto");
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

test("the launcher goes to the game's page while it runs, and says how long you played", async ({
  page,
}) => {
  await page.goto("/#/");
  await settle(page);
  await page.locator(button).click();
  await expect(page).toHaveURL(/instances\/PvP%201\.8\.9\?tab=playing/, { timeout: 20_000 });
  await expect(page.getByRole("radio", { name: "Playing" })).toBeChecked();
  await expect(page.getByText("Playing for", { exact: true })).toBeVisible();
  await expect(page.getByText(/^\d+%$/)).toBeVisible({ timeout: 10_000 });
  // Another tab and back while it runs.
  await page.getByRole("radio", { name: "Overview" }).click();
  await page.getByRole("radio", { name: "Playing" }).click();
  await page.locator(button).click();
  await expect(page.getByText("You played for", { exact: true })).toBeVisible();
  // Leaving the tab puts it away.
  await page.getByRole("radio", { name: "Overview" }).click();
  await expect(page.getByRole("radio", { name: "Playing" })).toHaveCount(0);
});

test("a game starting doesn't take you from another screen", async ({ page }) => {
  await page.goto("/#/");
  await settle(page);
  await page.locator(button).click();
  await page.getByRole("link", { name: "Wardrobe" }).click();
  await page.waitForTimeout(4000);
  await expect(page).toHaveURL(/#\/wardrobe/);
});

test("stats: from the library, by day and by month", async ({ page }) => {
  await page.goto("/#/instances/");
  await settle(page);
  await page.getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { name: "Stats" })).toBeVisible();
  await expect(page.getByText("Last 30 days: 13h 50m")).toBeVisible();
  await page.locator("[data-bar]").nth(28).hover();
  await expect(page.getByText(/: 1h 40m$/)).toBeVisible();
  await page.getByRole("radio", { name: "12 months" }).click();
  await expect(page.locator("[data-bar]")).toHaveCount(12);
  await page.goto("/?empty#/stats");
  await settle(page);
  await expect(page.getByText("Nothing to count yet")).toBeVisible();
});

test("an instance says what would run better on this computer, and changes it", async ({
  page,
}) => {
  await page.goto("/#/instances/PvP%201.8.9");
  await settle(page);
  await expect(page.getByText("Set up well for this computer")).toBeVisible();
  await page.goto("/#/instances/Survival");
  await expect(page.getByText("Run better on this computer")).toBeVisible();
  await page.getByRole("button", { name: "Change: Give it 6 GB of memory" }).click();
  await expect(page.getByText("Give it 6 GB of memory")).toHaveCount(0);
  await expect(page.getByText("1.21.4 · Fabric · 6.0 GB")).toBeVisible();
  await page.getByRole("button", { name: "Hide: Switch from Fabulous" }).click();
  await page.getByRole("button", { name: "Change: Lower the render distance" }).click();
  await expect(page.getByText("Set up well for this computer")).toBeVisible();
});

test("a loader for old versions lands on the newest version it runs", async ({ page }) => {
  for (const [loader, version] of [
    ["LiteLoader", "1.12.2"],
    ["Ornithe", "1.14.4"],
    ["Babric", "b1.7.3"],
  ] as const) {
    await page.goto("/#/instances/new");
    await page.getByRole("button", { name: loader }).click();
    await expect(page.locator("label", { hasText: /^Version/ }).locator("select")).toHaveValue(
      version,
    );
    await expect(page.getByLabel("Mod loader")).toHaveValue(loader.toLowerCase());
    await expect(page.getByText(`Versions ${loader} runs on.`)).toBeVisible();
  }
});
