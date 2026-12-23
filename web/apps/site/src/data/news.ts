// The news, newest first, for the /news pages and the feeds. Drafts show in `astro dev`
// only, never in a build.
import { type CollectionEntry, getCollection } from "astro:content";

export type NewsPost = CollectionEntry<"news">;

export async function getNews(): Promise<NewsPost[]> {
  const posts = await getCollection("news", (p) => import.meta.env.DEV || !p.data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const newsPath = (p: NewsPost) => `/news/${p.id}/`;

/** "Dec 17, 2026", in UTC so a build anywhere gives the same text. */
export const newsDate = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Our own captures, for posts without an image of their own: each post always gets the same one.
const covers = [
  "/backgrounds/sunset-forest.webp",
  "/backgrounds/snowy-peaks.webp",
  "/backgrounds/village-day.webp",
  "/backgrounds/golden-sea.webp",
  "/backgrounds/snowy-village-night.webp",
  "/backgrounds/autumn-valley.webp",
  "/backgrounds/meadow-dawn.webp",
  "/backgrounds/quartz-temple.webp",
  "/backgrounds/temple-ridge.webp",
  "/backgrounds/frozen-sea.webp",
  "/backgrounds/ice-spikes.webp",
];
export function newsCover(p: NewsPost): string {
  if (p.data.image) return p.data.image;
  let h = 0;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return covers[h % covers.length];
}

export const tagLabel: Record<string, string> = {
  release: "Release",
  update: "Update",
  "server-owners": "Server owners",
  launcher: "Launcher",
  "in-game": "In-game",
};

/** The shape of /news.json, which the launcher reads. Keep it backward compatible. */
export interface NewsFeedItem {
  id: string;
  title: string;
  /** ISO 8601. */
  date: string;
  summary: string;
  /** Absolute URL of the article on the site. */
  url: string;
  /** Absolute URL of the post's "Read more" link (a docs page, a release), if it has one. */
  link: string | null;
  /** Absolute URL of our own image, if the post has one. */
  image: string | null;
  tags: string[];
}

export function feedItem(p: NewsPost, site: URL): NewsFeedItem {
  return {
    id: p.id,
    title: p.data.title,
    date: p.data.date.toISOString(),
    summary: p.data.summary,
    url: new URL(newsPath(p), site).href,
    link: p.data.link ? new URL(p.data.link, site).href : null,
    image: p.data.image ? new URL(p.data.image, site).href : null,
    tags: p.data.tags,
  };
}
