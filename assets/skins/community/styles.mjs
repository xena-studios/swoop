// The styles, in gallery order. Each has a file under designs/ that exports its skins.

export const STYLES = [
  "painterly",
  "flat",
  "pastel",
  "retro",
  "anime",
  "gothic",
  "plush",
  "forged",
  "neon",
  "comic",
  "everyday",
  "cookie",
];

/** Every design of every style, each marked with its style. */
export async function all() {
  const out = [];
  for (const style of STYLES) {
    const { default: designs } = await import(`./designs/${style}.mjs`);
    out.push(...designs.map((d) => ({ ...d, style })));
  }
  return out;
}
