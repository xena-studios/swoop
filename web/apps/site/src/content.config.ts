import { glob } from "astro/loaders";
import { docsLoader } from "@astrojs/starlight/loaders";
import { docsSchema } from "@astrojs/starlight/schema";
import { defineCollection } from "astro:content";
import { z } from "astro/zod";

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
  // News for the site (/news) and the launcher's "What's new" (read from /news.json).
  // One Markdown file per post; docs/news.md explains how to add one.
  news: defineCollection({
    loader: glob({ pattern: "*.md", base: "./src/content/news" }),
    schema: z.object({
      title: z.string().max(90),
      date: z.coerce.date(),
      /** One or two sentences. The launcher shows this on its own. */
      summary: z.string().max(220),
      /** A path under public/ to our own art. Never Mojang's artwork. */
      image: z.string().startsWith("/").optional(),
      /** Where "Read more" goes instead of the article (a docs page, a release). */
      link: z.string().optional(),
      tags: z.array(z.enum(["release", "update", "server-owners", "launcher", "in-game"])).default([]),
      draft: z.boolean().default(false),
    }),
  }),
};
