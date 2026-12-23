# web/

The web side of Swoop: a pnpm workspace (Node 24 from `.nvmrc`, pnpm from
`packageManager`), laid out as in Raptr.

| Path | What |
|---|---|
| [`apps/app`](apps/app) | The launcher's interface: React 19 + Vite + Tailwind v4, inside the desktop app (Tauri) |
| [`apps/site`](apps/site) | [swoopclient.com](https://swoopclient.com): Astro (static) + Starlight docs at `/docs` + Tailwind v4 |
| [`apps/api`](apps/api) | `api.swoopclient.com`: Cloudflare Workers + Hono, D1, R2 and a Durable Object for presence ([docs](../docs/swoop-api.md)) |
| [`packages/raptr-protocol`](packages/raptr-protocol) | Raptr's protocol types, for the Host area (copied by `scripts/sync-raptr-protocol.sh`) |
| [`packages/tokens`](packages/tokens) | The design tokens: one `tokens.json` → CSS variables and a Tailwind theme |

```sh
pnpm --dir web install
pnpm --dir web desktop   # the desktop app (Tauri) with the interface hot-reloading
pnpm --dir web app       # the interface alone at http://localhost:5173, on fake data
pnpm --dir web site      # the site at http://localhost:4321
pnpm --dir web api       # the API under wrangler dev at http://localhost:8787
pnpm --dir web build     # tokens, the app (apps/app/dist) and the site (apps/site/dist)
pnpm --dir web check     # Biome, tokens, TypeScript, astro check
pnpm --dir web test      # Vitest for the app and the API
pnpm --dir web e2e       # Playwright and accessibility checks for the app and the site
pnpm --dir web format    # Biome fixes and formatting
pnpm --dir web tauri …   # the Tauri CLI, run against crates/swoop-desktop
```

## The site (`apps/site`)

- **Generated, committed files:** `src/data/mods.json` (from the jars swoop-core
  bundles: `cargo run -q -p swoop-cli -- downloads --json`; CI checks it) and
  `public/og.png` (`pnpm --filter @swoop/site og`, after changing the hero copy).
- **Copied at build time, not committed:** the cosmetics catalog and art
  (`scripts/sync-cosmetics.mjs`, from `assets/cosmetics`) and the live demo of the
  launcher in `public/demo/` (`scripts/build-demo.mjs`).

## Release assets the site expects

The download page links to `releases/latest/download/<name>`, so the release workflow must
attach exactly these names (also in `apps/site/src/data/release.ts`):

| Asset | What |
|---|---|
| `swoop-macos-arm64.dmg`, `swoop-macos-x64.dmg` | macOS app |
| `swoop-windows-x64-setup.exe` | Windows installer (NSIS) |
| `swoop-linux-x64.deb`, `swoop-linux-x64.AppImage` | Linux app |

## Deploying

Nothing deploys from CI yet. The domain, the site and the API are set up by hand the first
time ([docs/OWNER-TODO.md](../docs/OWNER-TODO.md), section 8).
