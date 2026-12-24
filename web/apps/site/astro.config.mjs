// swoopclient.com: the site (landing, download, legal) and the docs at /docs
// (Starlight), built to static files in dist/ and served by a Cloudflare Worker
// with static assets only (wrangler.jsonc).
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";
import { syncCosmetics } from "./scripts/sync-cosmetics.mjs";

/** Pages marked noindex (Base's `noindex`), kept out of the sitemap. scripts/postbuild.mjs
 *  fails the build if a noindex page turns up in it anyway. */
const NOINDEX = ["/store/thanks/"];

export default defineConfig({
  site: "https://swoopclient.com",
  output: "static",
  trailingSlash: "ignore",
  // Hashed build files go in /assets (cached forever by public/_headers).
  build: { assets: "assets" },
  // The old cosmetics page is the store now.
  redirects: { "/cosmetics": "/store/" },
  vite: {
    plugins: [tailwindcss()],
    // Fonts are files, not data: URLs, since the CSP's font-src is 'self'.
    build: { assetsInlineLimit: 0 },
  },
  integrations: [
    // Starlight adds this itself unless it's here; here, it can leave pages out.
    sitemap({ filter: (page) => !NOINDEX.includes(new URL(page).pathname) }),
    // The store's catalog and pictures, copied in from assets/cosmetics before anything reads them.
    { name: "swoop-cosmetics", hooks: { "astro:config:setup": () => syncCosmetics() } },
    starlight({
      // "Page · Swoop" in the tab, like the rest of the site; the header sets it in lowercase
      // as the wordmark (starlight.css).
      title: "Swoop",
      titleDelimiter: "·",
      description:
        "How to install and use Swoop, and how to set up Swoop Beacon on your server.",
      logo: {
        dark: "./src/assets/brand/swoop-white.svg",
        light: "./src/assets/brand/swoop-ink.svg",
        // The title beside it says "swoop", so the mark is decorative.
        alt: "",
      },
      favicon: "/favicon.svg",
      // Our own 404 page (src/pages/404.astro) covers the whole site.
      disable404Route: true,
      customCss: ["./src/styles/starlight.css"],
      // Download beside GitHub in the docs header, as on every other page.
      components: { SocialIcons: "./src/components/docs/SocialIcons.astro" },
      head: [
        { tag: "meta", attrs: { property: "og:image", content: "https://swoopclient.com/og.png" } },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
      ],
      expressiveCode: {
        themes: ["github-dark-default"],
        // Wrap long lines instead of scrolling sideways: no keyboard-trapped scroll areas on
        // phones, and nothing hidden off the edge.
        defaultProps: { wrap: true },
        styleOverrides: {
          borderRadius: "6px",
          frames: { frameBoxShadowCssValue: "none" },
        },
      },
      social: [{ icon: "github", label: "Source code", href: "https://github.com/xena-studios/swoop" }],
      editLink: { baseUrl: "https://github.com/xena-studios/swoop/edit/main/web/apps/site/" },
      plugins: [
        starlightLinksValidator({
          exclude: ["/", "/download", "/download/", "/download/#other-launchers", "/legal", "/legal/", "/legal/privacy", "/legal/privacy/", "/legal/rules/", "/#features", "/#servers", "/news/*/"],
        }),
      ],
      sidebar: [
        {
          label: "Getting started",
          items: [{ label: "Welcome", link: "/docs/" }, "docs/getting-started", "docs/supported-versions"],
        },
        {
          label: "Using Swoop",
          items: [
            "docs/instances",
            "docs/profiles",
            "docs/import",
            "docs/other-launchers",
            "docs/copy-setup",
            "docs/performance",
          ],
        },
        { label: "Server owners", items: ["docs/beacon", "docs/server-api"] },
        { label: "Help", items: ["docs/troubleshooting", "docs/faq"] },
      ],
    }),
  ],
});
