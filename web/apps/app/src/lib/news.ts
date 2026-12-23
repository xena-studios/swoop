// "What's new" on Home: the same posts as swoopclient.com/news, read from the site's
// /news.json. Shows straight away from the last copy it fetched, or from the snapshot bundled
// at build time (scripts/sync-news.mjs), then refreshes in the background.
import { queryOptions } from "@tanstack/react-query";
import snapshot from "./news-snapshot.json";

export interface NewsItem {
  id: string;
  title: string;
  /** ISO 8601. */
  date: string;
  summary: string;
  /** The article on the site. */
  url: string;
  link: string | null;
  image: string | null;
  tags: string[];
}

export interface NewsFeed {
  version: 1;
  /** The site's news page. */
  home: string;
  items: NewsItem[];
}

/** Where the site lives; `VITE_SWOOP_SITE_URL` points a dev build at a local copy. */
const SITE =
  (import.meta.env.VITE_SWOOP_SITE_URL as string | undefined) || "https://swoopclient.com";
export const NEWS_URL = new URL("/news.json", SITE).href;

const STORE_KEY = "swoop.news.v1";

/** A feed from the network or storage, or null if it isn't one we understand. */
export function parseFeed(value: unknown): NewsFeed | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<NewsFeed>;
  if (v.version !== 1 || typeof v.home !== "string" || !Array.isArray(v.items)) return null;
  const items = v.items.filter(
    (i): i is NewsItem =>
      !!i &&
      typeof i.id === "string" &&
      typeof i.title === "string" &&
      typeof i.date === "string" &&
      !Number.isNaN(Date.parse(i.date)) &&
      typeof i.summary === "string" &&
      typeof i.url === "string" &&
      /^https:\/\//.test(i.url),
  );
  return { version: 1, home: v.home, items };
}

const bundled = parseFeed(snapshot) ?? { version: 1, home: `${SITE}/news/`, items: [] };

interface Saved {
  feed: NewsFeed;
  /** When it was fetched (ms). */
  at: number;
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { feed?: unknown; at?: unknown };
    const feed = parseFeed(saved.feed);
    return feed && typeof saved.at === "number" ? { feed, at: saved.at } : null;
  } catch {
    return null;
  }
}

function save(feed: NewsFeed) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ feed, at: Date.now() }));
  } catch {
    // Storage full or blocked: the bundled snapshot still covers the next start.
  }
}

async function fetchNews(): Promise<NewsFeed> {
  const res = await fetch(NEWS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`News: HTTP ${res.status}`);
  const feed = parseFeed(await res.json());
  if (!feed) throw new Error("News: unexpected feed");
  save(feed);
  return feed;
}

export const newsQuery = () => {
  const saved = loadSaved();
  return queryOptions({
    queryKey: ["news"],
    queryFn: fetchNews,
    // Show the last copy (or the bundled one) at once; refetch when it's older than this.
    initialData: saved?.feed ?? bundled,
    initialDataUpdatedAt: saved?.at ?? 0,
    staleTime: 15 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
};

/** "Dec 17", in the player's locale. */
export const newsDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
