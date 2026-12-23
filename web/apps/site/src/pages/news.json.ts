// The news feed the launcher reads ("What's new" on its Home screen). Built once with the
// site; public/_headers lets any origin read it, so the desktop app can fetch it.
import type { APIRoute } from "astro";
import { feedItem, getNews } from "../data/news";

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL("https://swoopclient.com");
  const items = (await getNews()).map((p) => feedItem(p, base));
  return new Response(JSON.stringify({ version: 1, home: new URL("/news/", base).href, items }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
