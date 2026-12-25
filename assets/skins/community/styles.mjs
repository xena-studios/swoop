// The styles, in gallery order. Each has a file under designs/ that exports its skins, and three
// pen names (the small cookie set has one). The names are Swoop's own (the gallery shows "Juniper Vale for Swoop"): two words
// with a space, so none can be a Minecraft account, and none is a real artist. authors.mjs says
// whose each skin is.

import { BY } from "./authors.mjs";

export const AUTHORS = {
  painterly: ["Odalys Fenwright", "Tarek Lindholt", "Minjae Corrow"],
  flat: ["Bixby Oyelaran", "Anouk Haverstick", "Square Lantern"],
  pastel: ["Lilou Adeyinka", "Tansy Morikawa", "Cloud Ledger"],
  retro: ["Dov Pettibrook", "Imani Skarsgate", "Rusty Modem"],
  anime: ["Kestrel Ibarrola", "Sunniva Takemori", "Ninth Platform"],
  gothic: ["Zsofia Dunmarrow", "Mateus Hollowell", "Quiet Cellar"],
  plush: ["Pim Achterwood", "Nandini Buttrick", "Crooked Bobbin"],
  forged: ["Halvard Nakagawa", "Soledad Wickham", "Tin Harbour"],
  neon: ["Abeni Vanterholm", "Ilya Quickmire", "Lemon Substation"],
  comic: ["Gus Tamarind", "Yesenia Blott", "Loud Marmalade"],
  everyday: ["Tobiah Wrenfield", "Marisol Quayle", "Corduroy Station"],
  cookie: ["Hazel Crumbwright"],
};
export const STYLES = Object.keys(AUTHORS);

/** Every design of every style, each marked with its style and author. */
export async function all() {
  const authors = new Map(
    Object.entries(BY).flatMap(([author, ids]) => ids.split(/\s+/).map((id) => [id, author])),
  );
  const out = [];
  for (const style of STYLES) {
    const { default: designs } = await import(`./designs/${style}.mjs`);
    out.push(...designs.map((d) => ({ ...d, style, author: authors.get(d.id) })));
  }
  return out;
}
