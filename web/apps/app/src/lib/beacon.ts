// "Client features" on the Host screen: which Swoop modules a server turns off for its
// players, through the Swoop Beacon plugin (mods/swoop-beacon). Its config.yml keeps them
// under `modules.disabled`; these helpers read and change just that, keeping the rest of
// the file (comments included) as the owner left it.

/** Where the beacon lives on a Paper server. */
export const BEACON_JAR = "plugins/swoop-beacon.jar";
export const BEACON_CONFIG = "plugins/SwoopBeacon/config.yml";

export interface ModuleGroup {
  title: string;
  modules: { id: string; name: string }[];
}

/** Swoop's modules a server may want off, by the ids in docs/mod-v0.1.md, grouped like
 *  the in-game settings. Performance modules aren't here: nothing to gain from blocking
 *  them. */
export const MODULE_GROUPS: ModuleGroup[] = [
  {
    title: "HUD",
    modules: [
      { id: "fps", name: "FPS" },
      { id: "cps", name: "CPS" },
      { id: "keystrokes", name: "Keystrokes" },
      { id: "armor", name: "Armour status" },
      { id: "potions", name: "Potion effects" },
      { id: "coords", name: "Coordinates" },
      { id: "ping", name: "Ping" },
      { id: "clock", name: "Clock" },
      { id: "combo", name: "Combo counter" },
      { id: "reach", name: "Reach display" },
      { id: "compass", name: "Compass" },
      { id: "server", name: "Server address" },
      { id: "online", name: "Players online" },
      { id: "worldtime", name: "World time" },
      { id: "day", name: "Day counter" },
      { id: "light", name: "Light level" },
      { id: "speed", name: "Speed" },
      { id: "rotation", name: "Rotation" },
      { id: "nethercoords", name: "Nether coordinates" },
      { id: "saturation", name: "Saturation" },
      { id: "xp", name: "XP to next level" },
      { id: "arrows", name: "Arrow count" },
      { id: "helditems", name: "Held item count" },
      { id: "totems", name: "Totem count" },
      { id: "freeslots", name: "Free slots" },
    ],
  },
  {
    title: "PvP and visuals",
    modules: [
      { id: "zoom", name: "Zoom" },
      { id: "fullbright", name: "Fullbright" },
      { id: "hitboxes", name: "Hitboxes" },
      { id: "togglesprint", name: "Toggle sprint" },
      { id: "crosshair", name: "Custom crosshair" },
      { id: "hitcolor", name: "Hit colour" },
      { id: "lowfire", name: "Low fire" },
      { id: "particles", name: "Particle multiplier" },
      { id: "clearwater", name: "Clear water" },
      { id: "nofog", name: "No fog" },
      { id: "itemmodel", name: "Item position" },
    ],
  },
  {
    title: "Social",
    modules: [{ id: "waypoints", name: "Waypoints" }],
  },
];

/** The ones PvP servers usually turn off. */
export const COMMONLY_DISABLED = ["zoom", "fullbright", "hitboxes", "reach", "combo", "waypoints"];

/** `modules.disabled` from the beacon's config.yml (flow `[a, b]` or a `- a` list). */
export function readDisabled(yaml: string | null): string[] {
  if (!yaml) return [];
  const lines = yaml.split("\n");
  const at = findDisabled(lines);
  if (at === -1) return [];
  const value = (lines[at] ?? "").replace(/^\s*disabled:\s*/, "").replace(/\s+#.*$/, "");
  if (value.startsWith("[")) {
    return value
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map(unquote)
      .filter(Boolean);
  }
  const out: string[] = [];
  for (const line of lines.slice(at + 1)) {
    const item = line.match(/^\s*-\s*(.+?)\s*(#.*)?$/);
    if (item?.[1]) out.push(unquote(item[1]));
    else if (line.trim() && !line.trim().startsWith("#")) break;
  }
  return out;
}

/** The config with `modules.disabled` set to `ids` (a minimal config when there's none
 *  yet: the plugin fills in the rest of its defaults). */
export function writeDisabled(yaml: string | null, ids: string[]): string {
  const value = `disabled: [${ids.join(", ")}]`;
  if (!yaml?.trim()) return `modules:\n  ${value}\n`;
  const lines = yaml.split("\n");
  const at = findDisabled(lines);
  if (at === -1) {
    const modules = lines.findIndex((l) => /^modules:\s*(#.*)?$/.test(l));
    if (modules === -1) return `${yaml.replace(/\n*$/, "\n")}\nmodules:\n  ${value}\n`;
    lines.splice(modules + 1, 0, `  ${value}`);
    return lines.join("\n");
  }
  const indent = (lines[at] ?? "").match(/^\s*/)?.[0] ?? "  ";
  // Drop an old block list's items.
  let end = at + 1;
  while (end < lines.length && /^\s*-\s/.test(lines[end] ?? "")) end++;
  lines.splice(at, end - at, `${indent}${value}`);
  return lines.join("\n");
}

/** The `disabled:` line inside `modules:`. */
function findDisabled(lines: string[]): number {
  const modules = lines.findIndex((l) => /^modules:\s*(#.*)?$/.test(l));
  if (modules === -1) return -1;
  for (let i = modules + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^\S/.test(line)) return -1;
    if (/^\s+disabled:/.test(line)) return i;
  }
  return -1;
}

function unquote(s: string): string {
  return s.trim().replace(/^["']|["']$/g, "");
}

// ---------- Fabric servers ----------
// The Fabric beacon (mods/beacon-fabric) is a server mod with a JSON config, the same
// shape the proxy plugins use (beacon-core's BeaconConfig).

/** Where the Fabric beacon lives on a Fabric server. */
export const FABRIC_BEACON_JAR = "mods/swoop-beacon-fabric.jar";
export const FABRIC_BEACON_CONFIG = "config/swoop-beacon.json";

/** `modules.disabled` from swoop-beacon.json; nothing when it's missing or unreadable. */
export function readDisabledJson(json: string | null): string[] {
  if (!json?.trim()) return [];
  try {
    const list = (JSON.parse(json) as { modules?: { disabled?: unknown } }).modules?.disabled;
    return Array.isArray(list) ? list.filter((m): m is string => typeof m === "string") : [];
  } catch {
    return [];
  }
}

/** swoop-beacon.json with `modules.disabled` set to `ids`, keeping every other setting. A
 *  file that isn't valid JSON is replaced (the beacon couldn't read it either). */
export function writeDisabledJson(json: string | null, ids: string[]): string {
  let config: Record<string, unknown> = {};
  try {
    const parsed: unknown = json?.trim() ? JSON.parse(json) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      config = parsed as Record<string, unknown>;
  } catch {
    config = {};
  }
  const modules =
    config.modules && typeof config.modules === "object" && !Array.isArray(config.modules)
      ? (config.modules as Record<string, unknown>)
      : {};
  return `${JSON.stringify({ ...config, modules: { ...modules, disabled: ids } }, null, 2)}\n`;
}
