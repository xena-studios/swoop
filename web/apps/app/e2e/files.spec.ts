// An instance's console, crash reports, worlds, servers and screenshots, on the fake backend:
// axe on each, the keyboard paths, and the console staying usable at 100,000 lines.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { settle } from "./helpers";

const INSTANCE = "/#/instances/PvP%201.8.9";
const shots = process.env.SWOOP_SHOTS;

async function scan(page: Page) {
  // Let fades finish: axe mid-fade reads a low contrast. Spinners never end, so they don't count.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          (a.playState !== "running" && !a.pending) ||
          a.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY,
      ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    // The instance's side column (settings, the advanced profile card) isn't what's tested here.
    .exclude(".xl\\:grid-cols-\\[1fr_22rem\\] > div:nth-child(2)")
    // Base UI's focus guards: they move focus on at once, and only Safari gets a role on them.
    .exclude("[data-base-ui-focus-guard]")
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) =>
        `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} (${n.any[0]?.message ?? n.html})`).join(" | ")}`,
    );
}

/** What's wrong on the page. Looks again before failing: on a slow machine a fade can still start
 * under the first look. A real problem stays. */
async function axe(page: Page) {
  const first = await scan(page);
  if (first.length === 0) return first;
  await page.waitForTimeout(1000);
  return scan(page);
}

async function snap(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false });
}

/** Turn on "Show advanced options" (Console and Logs), then open the instance. */
async function openInstance(page: Page, search = "") {
  await page.goto(`/${search}#/settings`);
  await settle(page);
  await page.getByRole("switch", { name: /Show advanced options/ }).click();
  await page.waitForTimeout(300);
  await page.evaluate((hash) => {
    location.hash = hash;
  }, INSTANCE.slice(1));
  await settle(page);
}

async function tab(page: Page, name: string) {
  await page.getByRole("radio", { name }).click();
  await page.waitForTimeout(500);
}

for (const scheme of ["dark", "light"] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1280, height: 900 });
    });

    test("console: 100,000 lines, search, levels, follow", async ({ page }) => {
      await openInstance(page);
      await tab(page, "Console");
      const flood = await page.evaluate(async () => {
        const { fakeGameLog } = await import("/src/lib/fake/app.ts");
        const kinds = [
          "[12:00:00] [Render thread/INFO]: Rendering chunk",
          "[12:00:00] [Server thread/WARN]: Can't keep up!",
          "[12:00:00] [Render thread/DEBUG]: tick",
          "[12:00:00] [Render thread/ERROR]: Texture missing",
          "java.lang.IllegalStateException: boom",
          "\tat a.b.C.d(C.java:1)",
        ];
        const lines = Array.from({ length: 100_000 }, (_, i) => `${kinds[i % kinds.length]} #${i}`);
        const t = performance.now();
        for (let i = 0; i < lines.length; i += 1000)
          fakeGameLog("PvP 1.8.9", lines.slice(i, i + 1000));
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        return performance.now() - t;
      });
      console.log(`[${scheme}] 100k lines in ${Math.round(flood)} ms`);
      const log = page.getByRole("log", { name: "Game output" });
      // Drawn: only a window of rows, and it followed to the newest.
      await expect(log.getByText("#99999", { exact: false })).toBeVisible();
      expect(await log.locator("[data-row]").count()).toBeLessThan(200);

      // Wrapped, it draws the newest few thousand and says how many it left out.
      await page.getByRole("button", { name: "Wrap" }).click();
      await expect(log.getByText(/97,000 older lines hidden/)).toBeVisible();
      await page.getByRole("button", { name: "Wrap" }).click();

      // Scrolling up pauses following.
      await log.evaluate((el) => {
        el.scrollTop = 1000;
        el.dispatchEvent(new Event("scroll"));
      });
      await expect(page.getByRole("button", { name: /Jump to latest/ })).toBeVisible();
      await page.evaluate(async () => {
        const { fakeGameLog } = await import("/src/lib/fake/app.ts");
        fakeGameLog("PvP 1.8.9", ["[12:00:01] [Render thread/INFO]: after pause"]);
      });
      await expect(page.getByRole("button", { name: /1 new/ })).toBeVisible();
      await snap(page, `console-paused-${scheme}`);
      await page.getByRole("button", { name: /Jump to latest/ }).click();
      await expect(log.getByText("after pause")).toBeVisible();

      // Search: count, Enter steps, highlight.
      const search = page.getByRole("textbox", { name: "Search the console" });
      await search.fill("#4242");
      await expect(page.getByText("1/11")).toBeVisible();
      await search.press("Enter");
      await expect(page.getByText("2/11")).toBeVisible();
      await expect(log.locator("mark").first()).toBeVisible();
      await snap(page, `console-search-${scheme}`);

      // Levels: only warnings.
      await search.fill("");
      for (const l of ["Info", "Errors", "Debug"])
        await page.getByRole("button", { name: l, exact: true }).click();
      await expect(log.getByText("Can't keep up!").first()).toBeVisible();
      await expect(log.getByText("Texture missing")).toHaveCount(0);
      // Let the level buttons finish their colour change: axe mid-fade reads a low contrast.
      await page.waitForTimeout(300);
      expect(await axe(page)).toEqual([]);

      await page.getByRole("button", { name: "Clear" }).click();
      await expect(log.getByText("The game's log shows here")).toBeVisible();
    });

    test("crash report from the notice and from Logs", async ({ page }) => {
      await page.goto(`/?crash${INSTANCE.slice(1)}`);
      await settle(page);
      const notice = page.getByRole("dialog");
      await notice.getByRole("button", { name: "Read the report" }).click();
      await expect(notice.getByText("Likely cause")).toBeVisible();
      // Enabled once the report has loaded.
      await expect(notice.getByRole("button", { name: "Share" })).toBeEnabled();
      await expect(notice.getByRole("button", { name: "Show in folder" })).toBeVisible();
      await snap(page, `crash-notice-report-${scheme}`);
      expect(await axe(page)).toEqual([]);
      await notice.getByRole("button", { name: "Done" }).click();

      await openInstance(page);
      await tab(page, "Logs");
      await page.getByRole("combobox", { name: "Log file" }).selectOption("hs_err_pid4242.log");
      await expect(page.getByText("graphics driver").first()).toBeVisible();
      await page.getByRole("button", { name: "Share" }).click();
      await expect(page.getByRole("dialog", { name: "Share this report?" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await snap(page, `logs-crash-${scheme}`);
      expect(await axe(page)).toEqual([]);
    });

    test("logs: drawn like the console, search, copy", async ({ page, browserName }) => {
      await openInstance(page);
      await tab(page, "Logs");
      const log = page.getByRole("log", { name: "Log: logs/latest.log" });
      await expect(log.getByText("Loading 132 mods")).toBeVisible();
      await page.getByRole("textbox", { name: "Search the log" }).fill("mixin");
      await expect(log.getByText("Loading 132 mods")).toHaveCount(0);
      await expect(log.getByText(/specified mixin/)).toBeVisible();
      await page.getByRole("textbox", { name: "Search the log" }).fill("no line has this");
      await expect(log.getByText("Nothing matches.")).toBeVisible();
      await page.getByRole("textbox", { name: "Search the log" }).fill("");
      // WebKit has no such permission: a click may copy.
      if (browserName === "chromium")
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.getByRole("button", { name: "Copy", exact: true }).click();
      await expect(page.getByText("Log copied")).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });

    test("worlds: details, seed, rename", async ({ page }) => {
      await openInstance(page);
      await tab(page, "Worlds");
      await page.getByRole("button", { name: /^Survival/ }).click();
      await expect(page.getByText("-4172144997902289642")).toBeVisible();
      await expect(page.getByRole("button", { name: "Copy seed" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Export as .zip" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Add from .zip" })).toBeVisible();
      await snap(page, `worlds-${scheme}`);
      expect(await axe(page)).toEqual([]);

      await page.getByRole("button", { name: "Rename Creative build" }).click();
      const field = page.getByRole("textbox", { name: "World name" });
      await expect(field).toBeFocused();
      await field.fill("Big castle");
      await field.press("Enter");
      await expect(page.getByRole("button", { name: /^Big castle/ })).toBeVisible();
    });

    test("worlds: a data pack dropped on an open world is added to it", async ({ page }) => {
      await openInstance(page);
      await tab(page, "Worlds");
      await page.getByRole("button", { name: /^Survival/ }).click();
      const heading = page.getByText("Datapacks", { exact: true });
      await expect(heading).toBeVisible();
      await heading.evaluate((el) => {
        const data = new DataTransfer();
        data.items.add(new File(["pk"], "terralith.zip", { type: "application/zip" }));
        el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true }));
      });
      await expect(page.getByText("Data pack added")).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove terralith.zip" })).toBeVisible();
    });

    test("servers: list, add, reorder, play", async ({ page }) => {
      await openInstance(page);
      await tab(page, "Servers");
      await expect(page.getByText("mc.hypixel.net")).toBeVisible();
      await snap(page, `servers-${scheme}`);
      expect(await axe(page)).toEqual([]);

      await page.getByRole("button", { name: "Add server" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Name").fill("Test SMP");
      await dialog.getByLabel("Address").fill("test.example.net");
      await dialog.getByLabel("Server resource packs").selectOption("yes");
      // The submit button fades in from disabled.
      await page.waitForTimeout(400);
      await snap(page, `servers-add-${scheme}`);
      expect(await axe(page)).toEqual([]);
      await dialog.getByRole("button", { name: "Add server" }).click();
      await expect(page.getByText("test.example.net")).toBeVisible();

      await page.getByRole("button", { name: "Move Test SMP up" }).click();
      const items = page.getByRole("list", { name: "Servers" }).getByRole("listitem");
      await expect(items.nth(2)).toContainText("Test SMP");
      await expect(page.getByRole("button", { name: "Play on Hypixel" })).toBeEnabled();
    });

    test("screenshots: viewer moves with the arrow keys", async ({ page }) => {
      await openInstance(page);
      await tab(page, "Screenshots");
      await page
        .getByRole("button", { name: /^Screenshot from/ })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("1 of 5")).toBeVisible();
      await page.keyboard.press("ArrowRight");
      await expect(dialog.getByText("2 of 5")).toBeVisible();
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      await expect(dialog.getByText("5 of 5")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Copy image" })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Show in folder" })).toBeVisible();
      await snap(page, `screenshot-viewer-${scheme}`);
      expect(await axe(page)).toEqual([]);
    });
  });
}
