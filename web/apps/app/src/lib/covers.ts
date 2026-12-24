// Cover pictures for versions: one of Swoop's own in-game captures per version family
// (assets/brand/covers, loaded by lib/art.ts). components/cover.tsx frames them all the same
// way. The only thing read from Mojang is the text of each update's patch-note summary, for
// the version details; no Mojang artwork is used anywhere.
import { queryOptions, useQuery } from "@tanstack/react-query";
import { type CoverPicture, coverPictures } from "./art";

/** Off switch for the patch-note summaries read from Mojang's feed. */
export const MOJANG_NOTES_ENABLED = true;

const FEED_URL = "https://launchercontent.mojang.com/v2/javaPatchNotes.json";

export const NOTES_CREDIT = "Update notes © Mojang Studios";
export const TRADEMARK_NOTICE =
  "Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft. Minecraft is a trademark of Mojang Synergies AB.";

/** Update names, by version family. Plain text; no logos. */
const UPDATE_NAMES: Record<string, string> = {
  "26.4": "Deep Freeze",
  "26.3": "Wilderness Bound",
  "26.2": "Chaos Cubed",
  "26.1": "Tiny Takeover",
  "1.21": "Tricky Trials",
  "1.20": "Trails & Tales",
  "1.19": "The Wild Update",
  "1.18": "Caves & Cliffs: Part II",
  "1.17": "Caves & Cliffs: Part I",
  "1.16": "Nether Update",
  "1.15": "Buzzy Bees",
  "1.14": "Village & Pillage",
  "1.13": "Update Aquatic",
  "1.12": "World of Color",
  "1.11": "Exploration Update",
  "1.10": "Frostburn Update",
  "1.9": "Combat Update",
  "1.8": "Bountiful Update",
  "1.7": "The Update that Changed the World",
  "1.6": "Horse Update",
  "1.5": "Redstone Update",
  "1.4": "Pretty Scary Update",
};

/** The 1.21.x game drops had their own names. */
const DROP_NAMES: Record<string, string> = {
  "1.21.2": "Bundles of Bravery",
  "1.21.3": "Bundles of Bravery",
  "1.21.4": "The Garden Awakens",
  "1.21.5": "Spring to Life",
  "1.21.6": "Chase the Skies",
  "1.21.7": "Chase the Skies",
  "1.21.8": "Chase the Skies",
  "1.21.9": "The Copper Age",
  "1.21.10": "The Copper Age",
  "1.21.11": "Mounts of Mayhem",
};

/** "1.21.4" → "1.21", "26.4.1" → "26.4", "1.8.9" → "1.8". Snapshots keep their own id. */
export function familyOf(version: string): string {
  const m = /^(\d+)\.(\d+)/.exec(version);
  return m ? `${m[1]}.${m[2]}` : version;
}

export function updateName(version: string): string | null {
  return DROP_NAMES[version] ?? UPDATE_NAMES[familyOf(version)] ?? null;
}

/** "1.21 · Tricky Trials", or just the number. */
export function versionTitle(version: string): string {
  const name = updateName(version);
  return name ? `${version} · ${name}` : version;
}

// ---------- cover pictures ----------

export interface Cover {
  /** Undefined only if the pictures are missing from the build. */
  art: CoverPicture | undefined;
  /** The label drawn on the cover. */
  title: string;
}

const SNAPSHOTS = "Snapshots";

/** [major, minor] of a numbered family ("1.21" → [1, 21]), else null. */
function rank(family: string): [number, number] | null {
  const m = /^(\d+)\.(\d+)$/.exec(family);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

const older = (a: [number, number], b: [number, number]) => a[0] - b[0] || a[1] - b[1];

/** Numbered families with a picture, newest first. */
const numbered = coverPictures
  .flatMap((p) => {
    const r = rank(p.family);
    return r ? [{ r, p }] : [];
  })
  .sort((a, b) => older(b.r, a.r));

/** The picture for a family: its own, else the nearest older family's (a new update before
 *  its picture exists), else the oldest. Snapshot ids ("25w02a") get the Snapshots picture,
 *  and anything else without a number (old betas) the oldest release's. Exported for tests. */
export function pictureFor(family: string): CoverPicture | undefined {
  const own = coverPictures.find((p) => p.family === family);
  if (own) return own;
  const r = rank(family);
  if (r) return (numbered.find((e) => older(e.r, r) <= 0) ?? numbered.at(-1))?.p;
  if (/^\d+w\d+[a-z]$/.test(family))
    return coverPictures.find((p) => p.family === SNAPSHOTS) ?? numbered[0]?.p;
  return numbered.at(-1)?.p;
}

/** The cover for a version ("1.21.4", "25w02a") or for the "Snapshots" group. */
export function coverFor(version: string): Cover {
  return { art: pictureFor(familyOf(version)), title: version };
}

// ---------- patch-note summaries (text only) ----------

interface FeedEntry {
  version: string;
  type: string;
  shortText?: string;
}

/** One summary per family: the family's own release (the ".0") if it has one, else its
 *  newest release. Exported for tests. */
export function notesFromFeed(entries: FeedEntry[]): Map<string, string> {
  const out = new Map<string, { summary: string; exact: boolean }>();
  for (const e of entries) {
    if (e.type !== "release") continue;
    const summary = summarise(e.shortText ?? "");
    if (!summary) continue;
    const family = familyOf(e.version);
    const exact = e.version === family;
    const have = out.get(family);
    if (have && (have.exact || !exact)) continue;
    out.set(family, { summary, exact });
  }
  return new Map([...out].map(([k, { summary }]) => [k, summary]));
}

/** The feed's summaries are HTML-escaped and sometimes run into a changelog; keep the
 *  first paragraph. */
export function summarise(text: string): string {
  const decoded = text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    // Last, so an escaped "&amp;lt;" stays the text "&lt;".
    .replace(/&amp;/g, "&");
  return (decoded.split(/\n\s*\n|\n/)[0] ?? "").trim();
}

export const notesQuery = () =>
  queryOptions({
    queryKey: ["update-notes"],
    queryFn: async () => {
      const res = await fetch(FEED_URL);
      if (!res.ok) throw new Error(`Mojang's feed answered ${res.status}`);
      const body = (await res.json()) as { entries?: FeedEntry[] };
      return notesFromFeed(body.entries ?? []);
    },
    staleTime: 6 * 60 * 60_000,
    gcTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });

/** The patch-note summary for a release's family, once the feed has loaded; null for
 *  snapshots, families the feed doesn't have, or with the off switch. */
export function useUpdateNotes(version: string | null): string | null {
  const enabled = MOJANG_NOTES_ENABLED && Boolean(version && rank(familyOf(version)));
  const feed = useQuery({ ...notesQuery(), enabled });
  return enabled && version ? (feed.data?.get(familyOf(version)) ?? null) : null;
}
