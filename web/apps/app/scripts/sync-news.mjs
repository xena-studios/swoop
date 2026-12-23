// Copies the site's built news feed (web/apps/site/dist/news.json) into the app as the
// bundled snapshot it shows offline and on first run. Runs before every app build; when the
// site hasn't been built, the snapshot already in the repo stays as it is.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const from = fileURLToPath(new URL("../../site/dist/news.json", import.meta.url));
const to = fileURLToPath(new URL("../src/lib/news-snapshot.json", import.meta.url));

if (!existsSync(from)) {
  console.log("sync-news: site not built, keeping the bundled snapshot");
} else {
  const feed = JSON.parse(await readFile(from, "utf8"));
  if (feed.version !== 1 || !Array.isArray(feed.items))
    throw new Error("sync-news: unexpected news.json shape");
  const next = `${JSON.stringify(feed, null, 2)}\n`;
  const prev = existsSync(to) ? await readFile(to, "utf8") : "";
  if (next !== prev) await writeFile(to, next);
  console.log(`sync-news: ${feed.items.length} posts${next === prev ? " (unchanged)" : ""}`);
}
