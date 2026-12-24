// The response headers in dist/_headers, checked two ways: the rules themselves, and the home
// page with its live demo loaded under exactly the headers Cloudflare would send (the test
// server sends none, so they're added here). A CSP that blanks the demo fails this.
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { builtRules, directives, headersFor } from "./headers";

const csp = (path: string) => headersFor(builtRules(), path).get("content-security-policy") ?? "";

test("_headers: every inline-script placeholder is filled in", () => {
  for (const path of ["/", "/demo/index.html"]) expect(csp(path)).not.toContain("__");
});

test("_headers: the site may frame its own demo, and nothing frames the site", () => {
  const site = directives(csp("/"));
  expect(site.get("frame-src")).toEqual(["'self'"]);
  expect(site.get("frame-ancestors")).toEqual(["'none'"]);
});

test("_headers: the demo has one policy of its own, framable only by the site", () => {
  const policy = csp("/demo/index.html");
  // One policy: the site-wide one is detached, not joined on with a comma.
  expect(policy).not.toContain(",");
  const demo = directives(policy);
  expect(demo.get("frame-ancestors")).toEqual(["'self'"]);
  expect(demo.get("default-src")).toEqual(["'none'"]);
  expect(demo.get("script-src")).toEqual(["'self'"]);
  // The other headers still apply under /demo/.
  expect(headersFor(builtRules(), "/demo/index.html").get("x-content-type-options")).toBe("nosniff");
});

test("_headers: hashed files are cached for good, the demo's too, and pages aren't", () => {
  const rules = builtRules();
  const cache = (path: string) => headersFor(rules, path).get("cache-control");
  const assets = readdirSync("dist/demo/assets");
  expect(assets.length).toBeGreaterThan(0);
  // Every file there carries a content hash in its name.
  for (const f of assets) expect(f).toMatch(/-[\w-]{8}\.\w+$/);
  expect(cache(`/demo/assets/${assets[0]}`)).toBe("public, max-age=31536000, immutable");
  expect(cache("/assets/x.css")).toBe("public, max-age=31536000, immutable");
  expect(cache("/demo/index.html")).toBeUndefined();
  expect(cache("/")).toBeUndefined();
});

test("pages preload the two faces their CSS uses", () => {
  const html = readFileSync("dist/index.html", "utf8");
  const fonts = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map((m) => m[1]);
  expect(fonts).toHaveLength(2);
  const css = readdirSync("dist/assets")
    .filter((f) => f.endsWith(".css"))
    .map((f) => readFileSync(`dist/assets/${f}`, "utf8"))
    .join("");
  for (const f of fonts) expect(css).toContain(f);
});

test("the home page's live demo runs under the production headers", async ({ page }) => {
  const rules = builtRules();
  // Policies apply to documents (the page and the demo's frame); the rest pass straight through.
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    const headers = { ...response.headers() };
    for (const [name, value] of headersFor(rules, new URL(route.request().url()).pathname)) {
      headers[name] = value;
    }
    await route.fulfill({ response, headers });
  });
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  page.on("pageerror", (e) => violations.push(String(e)));

  await page.goto("/");
  const iframe = page.locator("[data-demo] iframe");
  await iframe.scrollIntoViewIfNeeded();
  await expect(iframe).toHaveAttribute("src", /\/demo\//);
  const demo = page.frameLocator("[data-demo] iframe");
  // The launcher drew something: its root has content.
  await expect(demo.locator("#root > *").first()).toBeAttached({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  expect(violations).toEqual([]);
});
