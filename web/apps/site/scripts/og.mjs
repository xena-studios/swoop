// The share image (public/og.png, 1200x630): the logo, the hero headline and one line of what
// Swoop is, over one of Swoop's own backgrounds. Run `node scripts/og.mjs` after changing the
// hero copy, so links shared anywhere say the same thing as the site.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const fonts = join(site, "../../packages/tokens/node_modules/@fontsource-variable");
const url = (p) => pathToFileURL(p).href;
const mark = readFileSync(join(site, "src/assets/brand/swoop.svg"), "utf8").replace(/<title>[^<]*<\/title>/, "");

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Epilogue; font-weight: 100 900; src: url(${url(join(fonts, "epilogue/files/epilogue-latin-wght-normal.woff2"))}); }
@font-face { font-family: "DM Sans"; font-weight: 100 1000; src: url(${url(join(fonts, "dm-sans/files/dm-sans-latin-wght-normal.woff2"))}); }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #12100c; }
.bg { position: absolute; inset: 0; background: url(${url(join(site, "public/backgrounds/autumn-valley.webp"))}) center / cover; }
.shade { position: absolute; inset: 0; background:
  linear-gradient(90deg, rgb(18 16 12 / 0.92) 0%, rgb(18 16 12 / 0.7) 45%, rgb(18 16 12 / 0.25) 100%),
  linear-gradient(0deg, rgb(18 16 12 / 0.55), transparent 40%); }
.copy { position: absolute; inset: 64px 72px; color: #f3efe7; display: flex; flex-direction: column; }
.logo { display: flex; align-items: center; gap: 12px; }
.logo svg { width: 58px; height: 58px; color: #f3efe7; }
.word { font: 800 52px/1 Epilogue; letter-spacing: -0.06em; transform: translateY(-2px); }
h1 { margin: 58px 0 0; font: 800 80px/0.98 Epilogue; letter-spacing: -0.045em; }
.soft { color: #a8a196; }
p { margin: 30px 0 0; font: 400 25px/1.35 "DM Sans"; max-width: 880px; }
.domain { margin-top: auto; font: 500 21px/1 "DM Sans"; color: #a8a196; }
</style>
<div class="bg"></div><div class="shade"></div>
<div class="copy">
  <div class="logo">${mark.replace("<svg ", '<svg fill="currentColor" ')}<span class="word">swoop</span></div>
  <h1>The last Minecraft client<br><span class="soft">you'll ever need.</span></h1>
  <p>Free and open source. Plays every version of Minecraft.</p>
  <div class="domain">swoopclient.com</div>
</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// From a file, so the page may load the fonts and background from disk.
const dir = mkdtempSync(join(tmpdir(), "swoop-og-"));
writeFileSync(join(dir, "og.html"), html);
await page.goto(url(join(dir, "og.html")), { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(site, "public/og.png") });
await browser.close();
rmSync(dir, { recursive: true });
// 256 colours keeps it near 300 KB instead of 700 (needs Python with Pillow; skipped without).
const out = join(site, "public/og.png");
try {
  execFileSync("python3", ["-I", "-c", "import sys;from PIL import Image as I;im=I.open(sys.argv[1]).convert('RGB');im.quantize(256,method=I.Quantize.MEDIANCUT,dither=I.Dither.FLOYDSTEINBERG).save(sys.argv[1],optimize=True)", out]);
} catch {
  console.warn("og.png left full size: no python3 with Pillow");
}
console.log("wrote public/og.png");
