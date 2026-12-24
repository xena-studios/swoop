// Every setting in Settings, in the order they show. Adding one is an entry here plus its
// control (components/settings/controls/); search, deep links (lib/settings-link.ts) and the
// command palette pick it up from this list.
import {
  CircleHelp,
  Download,
  Gamepad2,
  type LucideIcon,
  Package,
  Palette,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";
import * as accounts from "@/components/settings/controls/accounts";
import * as appearance from "@/components/settings/controls/appearance";
import * as friends from "@/components/settings/controls/friends";
import * as game from "@/components/settings/controls/game";
import * as general from "@/components/settings/controls/general";
import * as help from "@/components/settings/controls/help";
import * as modpacks from "@/components/settings/controls/modpacks";
import * as storage from "@/components/settings/controls/storage";
import type { ControlProps } from "@/components/settings/parts";
import type { SettingsCategory } from "@/lib/settings-link";

export interface Category {
  id: SettingsCategory;
  label: string;
  icon: LucideIcon;
}

export const CATEGORIES: Category[] = [
  { id: "general", label: "General", icon: Settings },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "accounts", label: "Accounts", icon: UserRound },
  { id: "friends", label: "Friends and privacy", icon: Users },
  { id: "game", label: "Game", icon: Gamepad2 },
  { id: "modpacks", label: "Modpacks", icon: Package },
  { id: "storage", label: "Downloads and storage", icon: Download },
  { id: "help", label: "Help and about", icon: CircleHelp },
];

export interface SettingDef {
  id: string;
  category: SettingsCategory;
  /** The heading it sits under inside its category. */
  section: string;
  label: string;
  /** One line on what it does. Searched, with the label and keywords. */
  description: string;
  keywords?: string[];
  /** "row": the control on the right (the default). "block": the control under the text. */
  layout?: "row" | "block";
  control: ComponentType<ControlProps>;
  /** Shown under the row, full width (e.g. the memory slider under its switch). */
  extra?: ComponentType;
  /** Only with "Show advanced options" on. A deep link to it shows it anyway. */
  advanced?: boolean;
  /** Removes or resets something: shown apart, at the end of its category. */
  danger?: boolean;
  /** A hook: false hides it (a build without the feature, not signed in). */
  useShown?: () => boolean;
}

export const SETTINGS: SettingDef[] = [
  // General
  {
    id: "updates",
    category: "general",
    section: "Updates",
    label: "Swoop updates",
    description: "Swoop checks for new versions and installs them when you restart.",
    keywords: ["version", "upgrade", "check", "restart", "release notes"],
    layout: "block",
    control: general.UpdatesControl,
  },
  {
    id: "update-channel",
    category: "general",
    section: "Updates",
    label: "Update channel",
    description: "Beta gets new versions first. Going back to Stable never installs an older one.",
    keywords: ["beta", "stable", "test builds"],
    control: general.UpdateChannelControl,
    useShown: general.useUpdatesSupported,
  },
  {
    id: "show-advanced",
    category: "general",
    section: "Controls",
    label: "Show advanced options",
    description: "Extra columns, menus and settings everywhere, opened instead of tucked away.",
    keywords: ["power user", "expert", "console", "java"],
    control: general.ShowAdvancedControl,
  },

  // Appearance
  {
    id: "theme",
    category: "appearance",
    section: "Look",
    label: "Theme",
    description: "System follows your computer's light or dark mode.",
    keywords: ["dark mode", "light mode", "night"],
    control: appearance.ThemeControl,
  },
  {
    id: "accent",
    category: "appearance",
    section: "Look",
    label: "Accent",
    description: "Colours the Play button, the current place in the sidebar, and links.",
    keywords: ["colour", "color", "monotone"],
    layout: "block",
    control: appearance.AccentControl,
  },

  // Accounts
  {
    id: "account",
    category: "accounts",
    section: "Player",
    label: "Play as",
    description: "Offline works in singleplayer and on offline-mode servers.",
    keywords: ["microsoft", "sign in", "login", "username", "offline name", "account"],
    layout: "block",
    control: accounts.AccountControl,
  },
  {
    id: "offline-names",
    category: "accounts",
    section: "Player",
    label: "Offline names",
    description: "Switch between them from your player chip on Play.",
    keywords: ["profiles", "username"],
    layout: "block",
    control: accounts.OfflineNamesControl,
    advanced: true,
  },
  {
    id: "skin",
    category: "accounts",
    section: "Player",
    label: "Skin and cape",
    description: "Change them in the Wardrobe.",
    keywords: ["wardrobe", "cosmetics"],
    control: accounts.SkinControl,
  },

  // Friends and privacy
  {
    id: "friends-account",
    category: "friends",
    section: "Friends",
    label: "Friends",
    description: "Friends need a Microsoft account, signed in to Swoop from the Friends panel.",
    keywords: ["sign in"],
    control: friends.FriendsAccountControl,
    useShown: friends.useFriendsSignedOut,
  },
  {
    id: "friend-requests",
    category: "friends",
    section: "Friends",
    label: "Who can send you friend requests",
    description: "Saved on Swoop's servers, so it follows your account.",
    keywords: ["add", "block", "privacy"],
    layout: "block",
    control: friends.FriendRequestsControl,
    useShown: friends.useFriendsSignedIn,
  },
  {
    id: "friends-show-server",
    category: "friends",
    section: "Friends",
    label: "Show my server to friends",
    description: "Friends see the server you joined through Swoop and can join you.",
    keywords: ["privacy", "join"],
    control: friends.FriendsShowServerControl,
    useShown: friends.useFriendsSignedIn,
  },
  {
    id: "appear-offline",
    category: "friends",
    section: "Friends",
    label: "Appear offline",
    description: "Friends see you as offline. You still see them and get their messages.",
    keywords: ["invisible", "status", "privacy"],
    control: friends.AppearOfflineControl,
    useShown: friends.useFriendsSignedIn,
  },
  {
    id: "discord-presence",
    category: "friends",
    section: "Discord",
    label: "Discord presence",
    description: "Shows the version, instance and server you're playing on your Discord profile.",
    keywords: ["rich presence", "status"],
    control: friends.DiscordPresenceControl,
  },
  {
    id: "discord-server",
    category: "friends",
    section: "Discord",
    label: "Show server in Discord",
    description: "Adds the server address to your Discord presence.",
    keywords: ["rich presence", "privacy"],
    control: friends.DiscordServerControl,
    advanced: true,
  },
  {
    id: "swoop-badge",
    category: "friends",
    section: "In game",
    label: "Show me as a Swoop user",
    description: "Other Swoop players see a small Swoop badge by your name in game.",
    keywords: ["badge", "privacy", "nametag", "tab list"],
    control: friends.SwoopBadgeControl,
    useShown: friends.useFriendsSignedIn,
  },
  {
    id: "delete-account",
    category: "friends",
    section: "Swoop account",
    label: "Delete my Swoop account",
    description: "Everything Swoop's servers keep for you. Your Minecraft account isn't touched.",
    keywords: ["remove", "privacy", "data", "erase"],
    control: friends.DeleteAccountControl,
    useShown: friends.useFriendsSignedIn,
  },

  // Game
  {
    id: "keep-open",
    category: "game",
    section: "While you play",
    label: "Keep the launcher open",
    description: "Off: Swoop closes while the game runs, so the game gets that memory.",
    keywords: ["close", "minimize", "hide", "launch"],
    control: game.KeepOpenControl,
  },
  {
    id: "default-memory",
    category: "game",
    section: "Defaults for instances",
    label: "Default memory",
    description: "For instances set to use the default. Off: each uses what Swoop suggested.",
    keywords: ["ram", "heap", "xmx", "performance"],
    control: game.DefaultMemoryControl,
    extra: game.DefaultMemoryAmount,
    advanced: true,
  },
  {
    id: "default-jvm-args",
    category: "game",
    section: "Defaults for instances",
    label: "Default Java arguments",
    description: "For instances set to use the default, on one line.",
    keywords: ["jvm", "flags", "garbage collector", "gc"],
    layout: "block",
    control: game.DefaultJvmArgsControl,
    advanced: true,
  },
  {
    id: "java",
    category: "game",
    section: "Java",
    label: "Java versions",
    description: "Swoop downloads the Java each version needs. You can pick your own.",
    keywords: ["jre", "jdk", "runtime"],
    layout: "block",
    control: game.JavaControl,
    advanced: true,
  },

  // Modpacks
  {
    id: "core-default",
    category: "modpacks",
    section: "New modpacks",
    label: "Add Swoop Core to new modpacks",
    description: "Swoop's settings, server features and skins. Doesn't change gameplay.",
    keywords: ["modrinth", "mod"],
    control: modpacks.CoreDefaultControl,
  },
  {
    id: "import",
    category: "modpacks",
    section: "Other launchers",
    label: "Import instances",
    description: "From Prism, MultiMC, CurseForge, ATLauncher or the Minecraft Launcher.",
    keywords: ["migrate", "zip", "move"],
    control: modpacks.ImportControl,
  },
  {
    id: "curseforge-key",
    category: "modpacks",
    section: "Other launchers",
    label: "Use your own CurseForge key",
    description:
      "Optional. Swoop reaches CurseForge without one; yours is used instead if you add it.",
    keywords: ["api", "token", "curseforge"],
    layout: "block",
    control: modpacks.CurseforgeKeyControl,
    advanced: true,
  },
  {
    id: "curseforge-key-remove",
    category: "modpacks",
    section: "Remove",
    label: "Remove your CurseForge key",
    description: "Swoop goes back to reaching CurseForge on its own.",
    keywords: ["api", "delete", "clear"],
    control: modpacks.RemoveCurseforgeKeyControl,
    danger: true,
    useShown: modpacks.useHasOwnCurseforgeKey,
  },

  // Downloads and storage
  {
    id: "parallel-downloads",
    category: "storage",
    section: "Network",
    label: "Downloads at once",
    description: "1 to 128, or empty for the default. Applies from the next start.",
    keywords: ["parallel", "speed", "concurrent"],
    control: storage.ParallelDownloadsControl,
    advanced: true,
  },
  {
    id: "proxy",
    category: "storage",
    section: "Network",
    label: "Proxy",
    description: "Send Swoop's downloads through a proxy. Applies from the next start.",
    keywords: ["http", "socks", "network"],
    layout: "block",
    control: storage.ProxyControl,
    advanced: true,
  },
  {
    id: "data-folder",
    category: "storage",
    section: "Storage",
    label: "Data folder",
    description: "Instances, Java, libraries and settings. Move it if you're short on space.",
    keywords: ["disk", "drive", "location", "path", "move"],
    layout: "block",
    control: storage.DataFolderControl,
    advanced: true,
  },

  // Help and about
  {
    id: "report-problem",
    category: "help",
    section: "Help",
    label: "Report a problem",
    description: "Copies your system details (no user names) and opens GitHub issues.",
    keywords: ["bug", "issue", "crash", "diagnostics"],
    control: help.ReportProblemControl,
  },
  {
    id: "logs-folder",
    category: "help",
    section: "Help",
    label: "Logs folder",
    description: "The launcher's logs, with a fresh diagnostics.txt for a report.",
    keywords: ["log", "diagnostics", "debug"],
    control: help.LogsFolderControl,
    advanced: true,
  },
  {
    id: "help-site",
    category: "help",
    section: "Help",
    label: "Swoop help",
    description: "Guides, troubleshooting and the FAQ.",
    keywords: ["docs", "faq", "guide"],
    control: help.HelpSiteControl,
  },
  {
    id: "command-line",
    category: "help",
    section: "Help",
    label: "Command line",
    description: "Install and start instances from a terminal, for scripts and testing.",
    keywords: ["cli", "terminal", "script", "swoop-cli"],
    control: help.CommandLineControl,
    advanced: true,
  },
  {
    id: "legal",
    category: "help",
    section: "Help",
    label: "Legal and licences",
    description: "Trademarks, licences, third-party credits and privacy.",
    keywords: ["license", "privacy", "terms"],
    control: help.LegalControl,
  },
  {
    id: "about",
    category: "help",
    section: "About",
    label: "About Swoop",
    description: "Version, website and credits.",
    keywords: ["version", "credits", "source"],
    layout: "block",
    control: help.AboutControl,
  },
];

export const settingById = (id: string) => SETTINGS.find((s) => s.id === id);
export const categoryById = (id: string) => CATEGORIES.find((c) => c.id === id);
