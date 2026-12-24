// axe-core on every page, dark and light, desktop and phone width. Fails on serious or critical
// issues; others are printed (docs/a11y.md lists the known ones).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/download/",
  "/news/",
  "/news/hud-and-styles/",
  "/changelog/",
  "/store/",
  "/store/capes/",
  "/store/wings/",
  "/store/pets/",
  "/store/bodywear/",
  "/store/hats/",
  "/store/emotes/",
  "/store/bundles/",
  "/store/item/cape-alabaster/",
  "/store/item/wings-frost/",
  "/store/item/pet-fox/",
  "/store/item/bundle-quarry/",
  "/store/item/cape-tidewater/",
  "/store/partners/",
  "/store/partners/fernhollow/",
  "/store/coins/",
  "/legal/",
  "/legal/privacy/",
  "/legal/rules/",
  "/docs/",
  "/docs/getting-started/",
  "/docs/supported-versions/",
  "/docs/instances/",
  "/docs/profiles/",
  "/docs/import/",
  "/docs/other-launchers/",
  "/docs/copy-setup/",
  "/docs/performance/",
  "/docs/beacon/",
  "/docs/server-api/",
  "/docs/troubleshooting/",
  "/docs/faq/",
  "/news/renderer-1-8-9/",
  "/404.html",
];

for (const scheme of ["dark", "light"] as const) {
  for (const width of [1280, 390]) {
    for (const path of PAGES) {
      test(`${path} (${scheme}, ${width})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await page.goto(path);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.evaluate(() => document.fonts.ready);
        // Bring every scroll-driven section into view so axe sees its final state.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(300);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);
        const results = await new AxeBuilder({ page })
          // Starlight's own search button: its name is "Search" while its visible text adds the
          // ⌘K hint. Third-party markup; listed in docs/a11y.md.
          .exclude("site-search button[data-open-modal]")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();
        for (const v of results.violations) {
          console.log(
            `[${scheme} ${width}] ${path}: ${v.impact} ${v.id} (${v.nodes.length}) ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(" "))
              .join(" | ")}`,
          );
        }
        const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      });
    }
  }
}
