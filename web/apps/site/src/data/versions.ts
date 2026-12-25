// Minecraft's versions for the home page's version browser, oldest first, one entry for each
// family we have a capture of (public/covers). What runs where matches the docs' Supported
// versions page; Java is what Mojang asks for.
export interface GameVersion {
  id: string;
  /** Mojang's name for the update; the newest ones have none here. */
  name?: string;
  year: number;
  /** The Java version, as Mojang asks for it. */
  java: string;
  loaders: string[];
  swoop: string;
}

const OLD = "Minecraft as it was, set up for you";
const CORE = "Settings and cosmetics";
const FULL = "The HUD, the menu and the modules";
const LF = "Legacy Fabric";
const v = (id: string, name: string | undefined, year: number, java: string, loaders: string[], swoop: string): GameVersion => ({ id, name, year, java, loaders, swoop });

export const versions: GameVersion[] = [
  v("1.0", "Adventure Update", 2011, "8", [], OLD),
  v("1.1", undefined, 2012, "8", [], OLD),
  v("1.2", undefined, 2012, "8", [], OLD),
  v("1.3", undefined, 2012, "8", [LF], OLD),
  v("1.4", "Pretty Scary Update", 2012, "8", [LF], OLD),
  v("1.5", "Redstone Update", 2013, "8", [LF], OLD),
  v("1.6", "Horse Update", 2013, "8", [LF], OLD),
  v("1.7", "The Update that Changed the World", 2013, "8", ["Forge", LF], CORE),
  v("1.8", "Bountiful Update", 2014, "8", ["Forge", LF], FULL),
  v("1.9", "Combat Update", 2016, "8", ["Forge", LF], FULL),
  v("1.10", "Frostburn Update", 2016, "8", ["Forge", LF], FULL),
  v("1.11", "Exploration Update", 2016, "8", ["Forge", LF], FULL),
  v("1.12", "World of Color Update", 2017, "8", ["Forge", LF], FULL),
  v("1.13", "Update Aquatic", 2018, "8", ["Forge", LF], FULL),
  v("1.14", "Village & Pillage", 2019, "8", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.15", "Buzzy Bees", 2019, "8", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.16", "Nether Update", 2020, "8", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.17", "Caves & Cliffs, part one", 2021, "16", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.18", "Caves & Cliffs, part two", 2021, "17", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.19", "The Wild Update", 2022, "17", ["Fabric", "Forge", "Quilt"], FULL),
  v("1.20", "Trails & Tales", 2023, "17, or 21 from 1.20.5", ["Fabric", "NeoForge", "Forge", "Quilt"], FULL),
  v("1.21", "Tricky Trials", 2024, "21", ["Fabric", "NeoForge", "Forge", "Quilt"], FULL),
  v("26.1", undefined, 2026, "25", ["Fabric", "NeoForge", "Forge"], FULL),
  v("26.2", undefined, 2026, "25", ["Fabric", "NeoForge", "Forge"], FULL),
  v("26.3", undefined, 2026, "25", ["Fabric", "NeoForge", "Forge"], FULL),
  v("26.4", undefined, 2026, "25", ["Fabric", "NeoForge", "Forge"], FULL),
];
