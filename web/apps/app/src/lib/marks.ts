// The mod loaders' own marks (src/assets/brands), shown to name them.
import fabric from "@/assets/brands/fabric.png";
import forge from "@/assets/brands/forge.svg";
import neoforge from "@/assets/brands/neoforge.png";
import quilt from "@/assets/brands/quilt.png";
import type { LoaderId } from "@/lib/swoop";

/** `pixel`: pixel art, which stays sharp. */
export const LOADER_MARKS: Record<
  Exclude<LoaderId, "vanilla">,
  { src: string; pixel?: boolean }
> = {
  fabric: { src: fabric, pixel: true },
  "legacy-fabric": { src: fabric, pixel: true },
  quilt: { src: quilt },
  neoforge: { src: neoforge, pixel: true },
  forge: { src: forge },
};
