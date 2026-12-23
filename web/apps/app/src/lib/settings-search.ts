// Searching Settings (routes/settings.tsx): every setting in components/settings/registry.tsx
// by its label, description and keywords, grouped by category in the registry's order.

export interface Searchable {
  id: string;
  category: string;
  label: string;
  description: string;
  keywords?: readonly string[];
}

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** How well a setting matches: 0 for no match, higher for a better one. Every word of the
 *  query has to appear somewhere; a label that starts with the query ranks first. */
export function score(item: Searchable, query: string): number {
  const q = fold(query.trim());
  if (!q) return 0;
  const label = fold(item.label);
  const keywords = (item.keywords ?? []).map(fold);
  const all = `${label} ${fold(item.description)} ${keywords.join(" ")}`;
  const words = q.split(/\s+/);
  if (!words.every((w) => all.includes(w))) return 0;
  if (label.startsWith(q)) return 4;
  if (label.includes(q)) return 3;
  if (keywords.some((k) => k.startsWith(q))) return 2;
  return 1;
}

/** The settings matching a query, grouped by category in the order categories are given,
 *  best match first inside each. Categories with no matches are left out. */
export function searchSettings<T extends Searchable>(
  items: readonly T[],
  categories: readonly string[],
  query: string,
): { category: string; items: T[] }[] {
  const hits = items.map((item, i) => ({ item, i, s: score(item, query) })).filter((h) => h.s > 0);
  return categories
    .map((category) => ({
      category,
      items: hits
        .filter((h) => h.item.category === category)
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .map((h) => h.item),
    }))
    .filter((g) => g.items.length > 0);
}
