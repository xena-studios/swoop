// The background art: Swoop's own in-game scenery from assets/brand/backgrounds, bundled at
// build time. backgrounds.json lists every scene with its name, where it belongs in the
// Wardrobe's picker (`place`), a tiny placeholder (shown blurred at once, while the full one
// loads), its average colour, and `dark` for the ones too dark for light mode. Which scenes play
// behind the launcher depends on the accent (lib/accent.ts `scenes`).
import { type AccentId, accentById } from "./accent";

/** Where a scene belongs: by day, evening and night, underground and underwater, other worlds. */
export type Place = "day" | "evening" | "below" | "beyond";

interface Entry {
  id: string;
  name: string;
  place: Place;
  file: string;
  placeholder: string;
  colour: string;
  dark?: boolean;
}

export interface Background {
  id: string;
  name: string;
  place: Place;
  src: string;
  placeholder: string;
  colour: string;
  dark: boolean;
}

const DIR = "../../../../../assets/brand/backgrounds/";
const manifest = Object.values(
  import.meta.glob("../../../../../assets/brand/backgrounds/backgrounds.json", {
    eager: true,
    import: "default",
  }),
)[0] as Entry[] | undefined;
const urls = import.meta.glob("../../../../../assets/brand/backgrounds/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

export const backgrounds: Background[] = (manifest ?? []).flatMap((e) => {
  const src = urls[DIR + e.file];
  const placeholder = urls[DIR + e.placeholder];
  return src && placeholder
    ? [
        {
          id: e.id,
          name: e.name,
          place: e.place,
          src,
          placeholder,
          colour: e.colour,
          dark: e.dark ?? false,
        },
      ]
    : [];
});

/** The scenes that play behind the launcher for an accent, in order. Light mode leaves the dark
 *  ones out: they turn grey under its pale scrims. */
export function rotation(mode: "dark" | "light", accent: AccentId): Background[] {
  return accentById(accent)
    .scenes.flatMap((id) => backgrounds.find((b) => b.id === id) ?? [])
    .filter((b) => mode === "dark" || !b.dark);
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
