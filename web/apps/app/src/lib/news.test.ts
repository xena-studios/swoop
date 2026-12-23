import { describe, expect, it } from "vitest";
import { NEWS_URL, parseFeed } from "./news";
import snapshot from "./news-snapshot.json";

const item = {
  id: "a",
  title: "A post",
  date: "2026-12-17T09:00:00.000Z",
  summary: "What changed.",
  url: "https://swoopclient.com/news/a/",
  link: null,
  image: null,
  tags: ["launcher"],
};

describe("news feed", () => {
  it("reads a valid feed", () => {
    const feed = parseFeed({ version: 1, home: "https://swoopclient.com/news/", items: [item] });
    expect(feed?.items).toHaveLength(1);
  });

  it("rejects other shapes and versions", () => {
    expect(parseFeed(null)).toBeNull();
    expect(parseFeed({ version: 2, home: "x", items: [] })).toBeNull();
    expect(parseFeed({ version: 1, items: [] })).toBeNull();
  });

  it("drops items it can't show safely", () => {
    const feed = parseFeed({
      version: 1,
      home: "https://swoopclient.com/news/",
      items: [
        item,
        { ...item, id: "b", url: "javascript:alert(1)" },
        { ...item, id: "c", date: "not a date" },
        { ...item, id: "d", title: 5 },
      ],
    });
    expect(feed?.items.map((i) => i.id)).toEqual(["a"]);
  });

  it("ships a usable snapshot", () => {
    const feed = parseFeed(snapshot);
    expect(feed?.items.length).toBeGreaterThan(0);
  });

  it("reads from the site by default", () => {
    expect(NEWS_URL).toBe("https://swoopclient.com/news.json");
  });
});
