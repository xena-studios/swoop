// RSS 2.0 for feed readers, from the same posts as /news and /news.json.
import type { APIRoute } from "astro";
import { feedItem, getNews } from "../data/news";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL("https://swoopclient.com");
  const posts = await getNews();
  const items = posts
    .map((p) => {
      const f = feedItem(p, base);
      return `    <item>
      <title>${esc(f.title)}</title>
      <link>${esc(f.url)}</link>
      <guid isPermaLink="false">swoop-news-${esc(f.id)}</guid>
      <pubDate>${p.data.date.toUTCString()}</pubDate>
      <description>${esc(f.summary)}</description>
    </item>`;
    })
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Swoop news</title>
    <link>${new URL("/news/", base).href}</link>
    <atom:link href="${new URL("/news.xml", base).href}" rel="self" type="application/rss+xml" />
    <description>News about Swoop, the open-source Minecraft launcher and client.</description>
    <language>en</language>
${posts[0] ? `    <lastBuildDate>${posts[0].data.date.toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
