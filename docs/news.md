# News

The site's news (swoopclient.com/news) and the launcher's "What's new" on Home are the same
posts, from one place: `web/apps/site/src/content/news/`.

## Posting news

1. Add a Markdown file to `web/apps/site/src/content/news/`. The file name is the URL:
   `waypoints.md` becomes `/news/waypoints/`.
2. Fill in the front matter:

   ```md
   ---
   title: Waypoints on 1.8.9
   date: 2026-12-17T15:00:00Z
   summary: One or two sentences. The launcher shows this on its own.
   image: /backgrounds/sunset-forest.webp   # optional, our own art under public/ only
   link: /docs/server-api/                  # optional "Read more" target
   tags: [in-game]                          # release, update, server-owners, launcher, in-game
   draft: false                             # drafts show in `pnpm --filter @swoop/site dev` only
   ---
   ```

3. Write the post below it. Same rules as the rest of the site: plain words, no slogans, and
   say plainly when something isn't released yet.
4. Build and deploy the site (`pnpm --filter @swoop/site build`, then the usual deploy).

## How the launcher gets it

- The site build writes `/news.json` (and `/news.xml` for feed readers). `public/_headers` lets
  any origin read `news.json`, cached for ten minutes.
- The launcher (`web/apps/app/src/lib/news.ts`) fetches `https://swoopclient.com/news.json`,
  shows the last copy it saved straight away, and refreshes when it's older than 15 minutes or
  when the window comes back into focus. Cards open the article in the browser.
- Offline and on first run it shows the snapshot bundled at build time:
  `web/apps/app/scripts/sync-news.mjs` copies the site's built `news.json` into
  `web/apps/app/src/lib/news-snapshot.json` before every app build. Build the site first to
  bundle the newest posts; otherwise the committed snapshot is used.
- `VITE_SWOOP_SITE_URL` points a dev build at another copy of the site (a local preview).
- The feed's shape (`version: 1`) is shared by both apps: change it backwards compatibly, or
  bump the version and keep serving the old one until launchers have updated.
