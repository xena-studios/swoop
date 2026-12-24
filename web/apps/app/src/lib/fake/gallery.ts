// Gallery pictures for the fake backends (`?fake`, the site's live demo): Swoop's own
// in-game captures, bundled with the app, so a project's gallery works offline.
import { backgrounds, coverPictures } from "../art";

// Absolute, so descriptions can show them too (components/markdown.tsx keeps only http(s)).
const absolute = (src: string) =>
  typeof location === "undefined" ? src : new URL(src, location.href).href;
const pool = [
  ...backgrounds.map((b) => ({ src: absolute(b.src), name: b.id })),
  ...coverPictures.map((c) => ({ src: absolute(c.src), name: `Minecraft ${c.family}` })),
];

const CAPTIONS = [
  "Spawn at first light",
  "The base after a week",
  "Night over the valley",
  "Down in the caves",
  "The village rebuilt",
  "Shaders on, view distance up",
];

/** `n` pictures, starting somewhere picked by `seed` so projects don't all look the same. */
export function fakeGallery(
  seed: string,
  n: number,
): { url: string; title: string | null; description: string | null }[] {
  if (pool.length === 0) return [];
  const start = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0);
  return Array.from({ length: Math.min(n, pool.length) }, (_, i) => {
    const p = pool[(start + i * 3) % pool.length] as (typeof pool)[number];
    return {
      url: p.src,
      title: i === 2 ? null : (CAPTIONS[(start + i) % CAPTIONS.length] ?? null),
      description: i === 0 ? `Captured in ${p.name.replace(/-/g, " ")}.` : null,
    };
  });
}

/** A project icon for the fake backends: the cover for the project's newest version family
 *  (Swoop's own capture, bundled), or one picked by `seed`. Offline, like the gallery. */
export function fakeIcon(seed: string, games: string[] = []): string | null {
  if (coverPictures.length === 0) return null;
  const family = (v: string) => /^\d+\.\d+/.exec(v)?.[0];
  const want = games.map(family).find((f) => coverPictures.some((c) => c.family === f));
  const start = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0);
  const c =
    coverPictures.find((x) => x.family === want) ?? coverPictures[start % coverPictures.length];
  return c ? absolute(c.src) : null;
}
