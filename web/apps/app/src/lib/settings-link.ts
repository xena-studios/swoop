// Deep links into Settings: `#/settings?category=game` opens a category, and
// `#/settings?setting=java` opens the setting's category, scrolls to it and highlights it.
// The ids are the ones in components/settings/registry.tsx.

export const SETTINGS_CATEGORIES = [
  "general",
  "appearance",
  "accounts",
  "friends",
  "game",
  "modpacks",
  "storage",
  "help",
] as const;
export type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number];

export interface SettingsSearch {
  category?: SettingsCategory;
  setting?: string;
}

export const validateSettingsSearch = (s: Record<string, unknown>): SettingsSearch => ({
  ...(typeof s.category === "string" && SETTINGS_CATEGORIES.includes(s.category as SettingsCategory)
    ? { category: s.category as SettingsCategory }
    : {}),
  ...(typeof s.setting === "string" && /^[a-z0-9-]{1,48}$/.test(s.setting)
    ? { setting: s.setting }
    : {}),
});

/** Navigate options for one setting: `navigate(settingsLink("java"))` or `<Link {...}>`. */
export const settingsLink = (setting: string) => ({
  to: "/settings" as const,
  search: { setting },
});

/** Navigate options for a category. */
export const settingsCategoryLink = (category: SettingsCategory) => ({
  to: "/settings" as const,
  search: { category },
});

/** The same as a hash URL, for plain links (toasts, the menu). */
export const settingsHref = (setting: string) => `/settings?setting=${setting}`;
