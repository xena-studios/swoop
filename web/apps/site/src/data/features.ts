// The features page (/features/): the big things first, then every in-game module in a grid
// you can search, then the launcher's smaller tools. Only what's built goes in here. The
// modules match docs/modules.md; a new module is one line in `modules`.

import type { IconName } from "./icons";

export interface Highlight {
  name: string;
  icon: IconName;
  text: string;
  href: string;
  /** Opens with Microsoft sign-in, which waits on Mojang's approval. */
  signIn?: true;
}
export const highlights: Highlight[] = [
  { name: "Every version", icon: "layers", text: "Releases, snapshots, Beta, Alpha and Classic, each with the Java it needs.", href: "/docs/supported-versions/" },
  { name: "Forge and Fabric", icon: "puzzle", text: "Plus NeoForge, Quilt and Legacy Fabric. Keep an instance of each, with Swoop's client on all of them.", href: "/docs/mods/" },
  { name: "Modpacks and mods", icon: "package", text: "Search Modrinth, FTB, ATLauncher and Technic, and install with everything a mod needs.", href: "/docs/instances/" },
  { name: "Import", icon: "download", text: "Bring instances from Prism, MultiMC, CurseForge, ATLauncher or the official launcher.", href: "/docs/import/" },
  { name: "Performance", icon: "gauge", text: "Swoop's own renderer on 1.8 to 1.12.2, and the best performance mods on newer versions.", href: "/docs/performance/" },
  { name: "Profiles", icon: "sliders-horizontal", text: "Save your HUD and settings, take them to every version, and switch them by server.", href: "/docs/profiles/" },
  { name: "Friends", icon: "users", text: "See who's online and where, chat, and invite them to your server.", href: "/docs/friends/", signIn: true },
  { name: "Cosmetics", icon: "shirt", text: "Capes and wings, seen in game by other Swoop players.", href: "/docs/cosmetics/", signIn: true },
  { name: "Emotes", icon: "smile", text: "Wave, dance, shrug and more from a wheel. Friends on Swoop see them too.", href: "/docs/friends/#emotes", signIn: true },
  { name: "Store", icon: "shopping-bag", text: "The Winter collection, in dollars or Swoop Coins.", href: "/store/" },
  { name: "Join by address", icon: "server", text: "Type a server's address. Swoop picks the version and installs the server's pack.", href: "/docs/servers/" },
  { name: "Skins", icon: "palette", text: "A library in 3D, an editor to draw your own, and skins other players shared.", href: "/docs/getting-started/" },
];

export const kinds = ["HUD", "PvP", "Visual", "Quality of life", "Performance"] as const;
export type Kind = (typeof kinds)[number];
export interface Module {
  name: string;
  kind: Kind;
  text: string;
  icon: IconName;
}
const of = (kind: Kind, list: [name: string, icon: IconName, text: string][]): Module[] =>
  list.map(([name, icon, text]) => ({ name, kind, text, icon }));

export const modules: Module[] = [
  ...of("HUD", [
    ["FPS", "gauge", "Frames per second."],
    ["1% low FPS", "trending-down", "The frame rate in the slowest moments."],
    ["Frame time", "activity", "How long each frame takes to draw."],
    ["CPS", "mouse-pointer-click", "Clicks per second."],
    ["Keystrokes", "keyboard", "The keys and buttons you're pressing."],
    ["Armour", "shield", "Your armour and how much is left of it."],
    ["Potion effects", "flask-conical", "Active effects and the time left."],
    ["Coordinates", "map-pin", "Where you are."],
    ["Ping", "wifi", "Your connection to the server."],
    ["Server TPS", "refresh-cw", "How well the server is keeping up. 20 is full speed."],
    ["Clock", "clock", "The time, without leaving the game."],
    ["Combo", "swords", "Hits in a row the server confirmed."],
    ["Reach", "ruler", "The distance of your last confirmed hit."],
    ["Compass", "compass", "The compass points in a strip across the screen."],
    ["Speed", "chevrons-right", "How fast you're moving, in blocks per second."],
    ["Rotation", "rotate-3d", "The exact direction you're looking."],
    ["Nether coordinates", "door-open", "Where a portal here would lead."],
    ["Light level", "lightbulb", "The light where you stand."],
    ["World time", "sunrise", "The time of day in the world."],
    ["Day counter", "calendar-days", "How many days the world has seen."],
    ["Saturation", "drumstick", "The hidden food value under your hunger bar."],
    ["XP to next level", "star", "How much more XP you need."],
    ["Arrow count", "move-up-right", "How many arrows you're carrying."],
    ["Held item count", "boxes", "How many of the held item you have in total."],
    ["Totem count", "heart-pulse", "Totems of undying you're carrying. From 1.11."],
    ["Free slots", "backpack", "How many inventory slots are empty."],
    ["Server address", "server", "The server you're on."],
    ["Players online", "users", "How many players are on the server."],
    ["Session time", "hourglass", "How long the game has been running."],
    ["Stopwatch", "timer", "Start, stop and clear it with one key."],
    ["Memory", "cpu", "How much of the game's memory is in use."],
  ]),
  ...of("PvP", [
    ["Toggle Sprint", "footprints", "Tap sprint or sneak to keep it on."],
    ["Zoom", "zoom-in", "Hold C to zoom, and scroll to adjust."],
    ["Crosshair", "crosshair", "Draw your own."],
    ["Hit Colour", "palette", "The tint on players and mobs when hit."],
    ["Hitboxes", "square-dashed", "Minecraft's hitboxes, coloured by type."],
    ["1.7 Animations", "history", "Blockhitting and the old rod, on older versions."],
  ]),
  ...of("Visual", [
    ["3D Skin Layers", "box", "The outer layer of skins and player heads, in 3D."],
    ["Cosmetics", "shirt", "Your cape and wings, and other players'."],
    ["Swoop badges", "badge-check", "A mark by the names of Swoop players who show it."],
    ["Fullbright", "sun", "See in the dark."],
    ["No Fog", "cloud-off", "Removes distance fog."],
    ["Clear Water", "waves", "Less fog underwater."],
    ["Low Fire", "flame", "Lowers the fire when you're burning."],
    ["Hit Particles", "sparkles", "More, fewer or no hit particles."],
    ["Held Item", "hand", "Size and position of the item in your hand."],
  ]),
  ...of("Quality of life", [
    ["Waypoints", "flag", "Mark places with a beam."],
    ["Better F3", "bug", "A clearer debug screen."],
    ["Friend toasts", "bell", "A notice when a friend comes online or writes."],
  ]),
  ...of("Performance", [
    ["Terrain renderer", "mountain", "Draws the world faster on 1.8 to 1.12.2."],
    ["Entity culling", "eye-off", "Skips mobs and chests behind walls."],
    ["Faster chunks", "grid-3x3", "Stops the game repeating work every frame."],
    ["Less garbage", "recycle", "Fewer pauses while memory is cleaned up."],
  ]),
];

/** The launcher's smaller tools. */
export const tools: [name: string, icon: IconName, text: string][] = [
  ["Copy setup", "copy", "The same mods, settings and HUD on another version."],
  ["Updates that keep your changes", "refresh-cw", "A pack update leaves the mods you added and removed alone."],
  ["Version and loader editor", "arrow-left-right", "Change either one on an instance you already have."],
  ["Memory and Java arguments", "memory-stick", "Per instance, with a suggestion to start from."],
  ["Worlds", "globe", "Rename them, back them up and import them as zip files."],
  ["Live console", "terminal", "What the game is saying, with search."],
  ["Crash viewer", "triangle-alert", "Explains the likely cause and names the mods involved."],
  ["Export", "share", "As a Modrinth, CurseForge or Prism pack."],
  ["Host a server", "server", "Make one with Raptr from inside the launcher."],
];
