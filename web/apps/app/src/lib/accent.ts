// Settings → Appearance → Accent. Swoop's tokens are monotone (ink and warm white); an
// accent theme is the only colour, and the player picks it. Each one sets the --swoop-accent*
// variables on <html> for the current light or dark mode, and passes the same contrast pairs
// as @swoop/tokens (accent.test.ts checks them against tokens.json).
// public/theme.js applies the saved one before anything draws, from ACCENT_VARS_KEY.

/** The accent variables a theme sets, without the --swoop- prefix. */
export type AccentVars = {
  accent: string;
  "accent-strong": string;
  "accent-wash": string;
  "on-accent": string;
};

export interface AccentTheme {
  id: string;
  label: string;
  /** Null for Monotone: the tokens' own ink (light) and warm white (dark). */
  dark: AccentVars | null;
  light: AccentVars | null;
}

export const ACCENTS: AccentTheme[] = [
  { id: "monotone", label: "Monotone", dark: null, light: null },
  {
    id: "gold",
    label: "Gold",
    dark: {
      accent: "#F5A524",
      "accent-strong": "#FFBE4D",
      "accent-wash": "#2B2213",
      "on-accent": "#1A1206",
    },
    light: {
      accent: "#8A5200",
      "accent-strong": "#6B3F00",
      "accent-wash": "#F1E2C4",
      "on-accent": "#FFF8EC",
    },
  },
  {
    id: "jade",
    label: "Jade",
    dark: {
      accent: "#4CC79A",
      "accent-strong": "#6FDBB2",
      "accent-wash": "#142620",
      "on-accent": "#06140F",
    },
    light: {
      accent: "#146B4C",
      "accent-strong": "#0C5239",
      "accent-wash": "#D9E9DF",
      "on-accent": "#F2FBF6",
    },
  },
  {
    id: "lapis",
    label: "Lapis",
    dark: {
      accent: "#7EA6FF",
      "accent-strong": "#A1BEFF",
      "accent-wash": "#181F31",
      "on-accent": "#0A1020",
    },
    light: {
      accent: "#2A4FB5",
      "accent-strong": "#1D3C91",
      "accent-wash": "#DFE4F2",
      "on-accent": "#F4F6FD",
    },
  },
  {
    id: "coral",
    label: "Coral",
    dark: {
      accent: "#FF8A73",
      "accent-strong": "#FFA897",
      "accent-wash": "#2E1B17",
      "on-accent": "#1E0B07",
    },
    light: {
      accent: "#A8361F",
      "accent-strong": "#862814",
      "accent-wash": "#F2DDD5",
      "on-accent": "#FFF5F2",
    },
  },
  {
    id: "amethyst",
    label: "Amethyst",
    dark: {
      accent: "#B897FF",
      "accent-strong": "#CCB3FF",
      "accent-wash": "#221C31",
      "on-accent": "#130B24",
    },
    light: {
      accent: "#6A3FB8",
      "accent-strong": "#552D9A",
      "accent-wash": "#E6DEF0",
      "on-accent": "#F8F4FF",
    },
  },
];

export type AccentId = string;

/** Where the choice is kept. */
export const ACCENT_KEY = "swoop-accent";
/** The chosen theme's variables for both modes, for public/theme.js to apply before drawing. */
export const ACCENT_VARS_KEY = "swoop-accent-vars";

export const DEFAULT_ACCENT = "monotone";

export function accentById(id: string | null | undefined): AccentTheme {
  return ACCENTS.find((a) => a.id === id) ?? (ACCENTS[0] as AccentTheme);
}

export function storedAccent(): AccentId {
  try {
    return accentById(localStorage.getItem(ACCENT_KEY)).id;
  } catch {
    return DEFAULT_ACCENT;
  }
}

const NAMES: (keyof AccentVars)[] = ["accent", "accent-strong", "accent-wash", "on-accent"];

/** Set (or, for Monotone, clear) the accent variables on <html> for a light or dark mode. */
export function applyAccent(id: AccentId, mode: "dark" | "light", root = document.documentElement) {
  const theme = accentById(id);
  const vars = theme[mode];
  for (const n of NAMES) {
    if (vars) root.style.setProperty(`--swoop-${n}`, vars[n]);
    else root.style.removeProperty(`--swoop-${n}`);
  }
  if (vars) root.dataset.accent = theme.id;
  else delete root.dataset.accent;
}

/** Remember the choice, and the variables theme.js needs to draw it next start. */
export function saveAccent(id: AccentId) {
  const theme = accentById(id);
  try {
    localStorage.setItem(ACCENT_KEY, theme.id);
    if (theme.dark && theme.light)
      localStorage.setItem(
        ACCENT_VARS_KEY,
        JSON.stringify({ id: theme.id, dark: theme.dark, light: theme.light }),
      );
    else localStorage.removeItem(ACCENT_VARS_KEY);
  } catch {
    // Storage off: the choice lasts until the app closes.
  }
}
