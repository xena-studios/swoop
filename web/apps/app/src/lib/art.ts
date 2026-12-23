// The background art: Swoop's own in-game scenery from assets/brand/backgrounds, bundled at
// build time. backgrounds.json is the launcher's rotation, in order: each picture with a tiny
// placeholder (shown blurred at once, while the full one loads), its average colour, and
// `night` for the night scenes.

interface Entry {
  id: string;
  file: string;
  placeholder: string;
  colour: string;
  night?: boolean;
}

export interface Background {
  id: string;
  src: string;
  placeholder: string;
  colour: string;
  night: boolean;
}

const DIR = "../../../../../assets/brand/backgrounds/";
const manifest = Object.values(
  import.meta.glob("../../../../../assets/brand/backgrounds/backgrounds.json", {
    eager: true,
    import: "default",
  }),
)[0] as Entry[] | undefined;
// The warm captures stay in the folder for the site's news covers; they aren't in
// the rotation, so they're left out of the bundle too.
const urls = import.meta.glob(
  [
    "../../../../../assets/brand/backgrounds/*.webp",
    "!../../../../../assets/brand/backgrounds/{sunset-forest,golden-sea,autumn-valley,meadow-dawn,village-day,snowy-village-night}*",
  ],
  { eager: true, query: "?url", import: "default" },
) as Record<string, string>;

export const backgrounds: Background[] = (manifest ?? []).flatMap((e) => {
  const src = urls[DIR + e.file];
  const placeholder = urls[DIR + e.placeholder];
  return src && placeholder
    ? [{ id: e.id, src, placeholder, colour: e.colour, night: e.night ?? false }]
    : [];
});

/** The rotation for a theme, and where it starts: the temple at night in dark mode, by day in
 *  light mode (which leaves the night scenes out, as they turn grey under its pale scrims). */
export function rotation(mode: "dark" | "light"): { list: Background[]; start: number } {
  const list = mode === "light" ? backgrounds.filter((b) => !b.night) : backgrounds;
  const first = mode === "light" ? "quartz-temple" : "quartz-temple-night";
  return {
    list,
    start: Math.max(
      0,
      list.findIndex((b) => b.id === first),
    ),
  };
}

// The version covers: one capture per version family, from assets/brand/covers, bundled the
// same way. covers.json gives each one's family ("1.21", "26.4", "Snapshots"), a tiny
// placeholder and its average colour. lib/covers.ts picks one for a version.

interface CoverEntry {
  family: string;
  file: string;
  placeholder: string;
  colour: string;
}

export interface CoverPicture {
  family: string;
  src: string;
  placeholder: string;
  colour: string;
}

const COVERS = "../../../../../assets/brand/covers/";
const coverManifest = Object.values(
  import.meta.glob("../../../../../assets/brand/covers/covers.json", {
    eager: true,
    import: "default",
  }),
)[0] as CoverEntry[] | undefined;
const coverUrls = import.meta.glob("../../../../../assets/brand/covers/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export const coverPictures: CoverPicture[] = (coverManifest ?? []).flatMap((e) => {
  const src = coverUrls[COVERS + e.file];
  const placeholder = coverUrls[COVERS + e.placeholder];
  return src && placeholder ? [{ family: e.family, src, placeholder, colour: e.colour }] : [];
});
