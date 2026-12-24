// After `astro build`: fills dist/_headers' CSP with the SHA-256 of every inline
// script the build emitted (so those run and nothing else inline does), and
// checks that the sitemap leaves out noindex pages and that the files other things depend
// on made it into dist/.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist", import.meta.url));

const hashes = new Set();
for (const f of await readdir(dist, { recursive: true })) {
  if (!f.endsWith(".html")) continue;
  const html = await readFile(join(dist, f), "utf8");
  for (const [, attrs = "", body] of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script(?:[\s/][^>]*)?>/gi)) {
    if (/\ssrc\s*=/i.test(attrs) || !body) continue;
    // Data blocks (JSON-LD and the like) never run, so the CSP doesn't need them.
    const type = attrs.match(/\stype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();
    if (type && type !== "module" && type !== "text/javascript") continue;
    hashes.add(`'sha256-${createHash("sha256").update(body).digest("base64")}'`);
  }
}
const headersFile = join(dist, "_headers");
const text = await readFile(headersFile, "utf8");
const placeholder = " __INLINE_SCRIPTS__";
if (!text.includes(placeholder)) throw new Error("_headers has no inline-script placeholder");
await writeFile(headersFile, text.replace(placeholder, [...hashes].sort().map((h) => ` ${h}`).join("")));
console.log(`postbuild: ${hashes.size} inline script hashes in _headers`);

// The sitemap lists only pages search engines may index.
for (const f of await readdir(dist)) {
  if (!/^sitemap-\d+\.xml$/.test(f)) continue;
  for (const [, loc] of (await readFile(join(dist, f), "utf8")).matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(loc).pathname;
    const html = join(dist, path, path.endsWith("/") ? "index.html" : "");
    if (existsSync(html) && /<meta name="robots" content="noindex"/.test(await readFile(html, "utf8"))) {
      throw new Error(`postbuild: ${path} is noindex but in ${f} (astro.config.mjs, NOINDEX)`);
    }
  }
}

for (const file of ["index.html", "404.html", "robots.txt", "sitemap-index.xml", "docs/index.html", "og.png", "download/index.html", "legal/index.html", "legal/privacy/index.html", "legal/rules/index.html", "news/index.html", "news.json", "news.xml", "store/index.html", "store/coins/index.html", "store/item/cape-alabaster/index.html", "store/art/icons/cape-alabaster.png", "store/art/textures/capes/cape-alabaster.png", "cosmetics/index.html"]) {
  if (!existsSync(join(dist, file))) throw new Error(`postbuild: dist/${file} is missing`);
}
