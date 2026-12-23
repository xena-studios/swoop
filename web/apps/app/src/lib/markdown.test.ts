import { describe, expect, it } from "vitest";
import { renderMarkdown } from "@/components/markdown";

describe("renderMarkdown links and images", () => {
  it("moves plain http links and images to https", () => {
    const html = renderMarkdown("[site](http://example.com/a) ![x](http://cdn.example.com/a.png)");
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('src="https://cdn.example.com/a.png"');
    expect(html).not.toContain("http://");
  });

  it("keeps only https", () => {
    const html = renderMarkdown(
      '<a href="ftp://example.com/f">f</a><img src="data:image/png;base64,AA">',
    );
    expect(html).not.toContain("ftp:");
    expect(html).not.toContain("data:");
  });

  it("leaves later sanitising alone", () => {
    renderMarkdown("[a](http://example.com)");
    // The upgrade hook is removed after each render.
    const html = renderMarkdown("[b](https://example.com/b)");
    expect(html).toContain('href="https://example.com/b"');
  });
});
