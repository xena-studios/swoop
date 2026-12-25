// The icons for Swoop's downloads (GitHub releases, mod sites): the mark, and below it a box that says
// which download it is. Writes a 512px PNG for each beside this file. Needs the web workspace installed:
//   node assets/brand/listings/listings.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const web = process.env.SWOOP_WEB ?? join(root, "web");
const { chromium } = createRequire(join(web, "apps/site/package.json"))("@playwright/test");
const font = createRequire(join(web, "packages/tokens/package.json")).resolve(
  "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
);

const INK = "#14120F";
const WHITE = "#F3EFE7";
const EDGE = "#8f8b82"; // the solid bottom edge every Swoop button stands on
const mark = readFileSync(join(here, "../swoop/swoop.svg"), "utf8");
const labels = { swoop: "Client", core: "Core", modpack: "Modpack", ui: "UI", beacon: "Beacon" };

const page = (label) => `<!doctype html><style>
@font-face { font-family: DM; src: url(data:font/woff2;base64,${readFileSync(font).toString("base64")}); font-weight: 100 1000; }
body { margin: 0; width: 512px; height: 512px; background: ${INK}; color: ${WHITE}; position: relative; }
svg { position: absolute; left: 116px; top: 40px; width: 280px; height: 280px; }
div { position: absolute; left: 48px; right: 48px; top: 346px; height: 112px; border-radius: 28px; background: ${WHITE};
  color: ${INK}; box-shadow: 0 12px 0 ${EDGE}; font: 750 80px/108px DM; letter-spacing: -0.03em; text-align: center; }
</style>${mark}<div>${label}</div>`;

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 512, height: 512 } });
for (const [name, label] of Object.entries(labels)) {
  await tab.setContent(page(label));
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(here, `${name}.png`) });
}
await browser.close();
