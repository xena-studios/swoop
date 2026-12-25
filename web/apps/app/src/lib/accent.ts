// Settings → Appearance → Accent. Swoop's tokens are monotone (ink and warm white); an
// accent theme is the only colour, and the player picks it. Each one sets the --swoop-accent*
// variables on <html> for the current light or dark mode, and passes the same contrast pairs
// as @swoop/tokens (accent.test.ts checks them against tokens.json). They're named after things
// in Minecraft, share one lightness and strength per mode so none shouts louder than the rest,
// and there's no red or plain green, which mean "danger" and "ok".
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
  /** The scenes that play behind the launcher with it (assets/brand/backgrounds), first one
   *  first. At least two of them work in light mode. */
  scenes: string[];
}

export const ACCENTS: AccentTheme[] = [
  {
    id: "monotone",
    label: "Monotone",
    dark: null,
    light: null,
    scenes: [
      "quartz-temple-night",
      "quartz-temple",
      "snowy-peaks",
      "ice-spikes",
      "temple-ridge",
      "sea-of-fog",
      "ice-spikes-night",
      "frozen-sea",
      "temple-dawn",
      "ice-cave",
    ],
  },
  {
    id: "sandstone",
    label: "Sandstone",
    dark: {
      accent: "#DFC89A",
      "accent-strong": "#F2DFBB",
      "accent-wash": "#272218",
      "on-accent": "#140F06",
    },
    light: {
      accent: "#69552B",
      "accent-strong": "#533F14",
      "accent-wash": "#E5DFD2",
      "on-accent": "#FDFAF4",
    },
    scenes: ["desert-temple", "sea-of-fog", "golden-sea", "badlands"],
  },
  {
    id: "gold",
    label: "Gold",
    dark: {
      accent: "#F3AF40",
      "accent-strong": "#FFCA7D",
      "accent-wash": "#2D200E",
      "on-accent": "#140E06",
    },
    light: {
      accent: "#7A5200",
      "accent-strong": "#5D3E02",
      "accent-wash": "#ECDDC9",
      "on-accent": "#FDF9F4",
    },
    scenes: ["golden-sea", "sunset-forest", "snowy-village-night", "sunflower-meadow"],
  },
  {
    id: "copper",
    label: "Copper",
    dark: {
      accent: "#E99A69",
      "accent-strong": "#F6B58E",
      "accent-wash": "#301E13",
      "on-accent": "#160D07",
    },
    light: {
      accent: "#8B440C",
      "accent-strong": "#6D3200",
      "accent-wash": "#F2DACD",
      "on-accent": "#FFF9F5",
    },
    scenes: ["badlands", "autumn-valley", "sunset-forest", "meadow-dawn"],
  },
  {
    id: "coral",
    label: "Coral",
    dark: {
      accent: "#FD8A72",
      "accent-strong": "#FFAF9D",
      "accent-wash": "#321C18",
      "on-accent": "#170C0A",
    },
    light: {
      accent: "#A1321D",
      "accent-strong": "#851700",
      "accent-wash": "#F4D9D2",
      "on-accent": "#FEF9F7",
    },
    scenes: ["meadow-dawn", "autumn-valley", "crimson-forest", "badlands"],
  },
  {
    id: "cherry",
    label: "Cherry",
    dark: {
      accent: "#F5B1C9",
      "accent-strong": "#FFCFDF",
      "accent-wash": "#2D1E23",
      "on-accent": "#170C10",
    },
    light: {
      accent: "#90355D",
      "accent-strong": "#761C47",
      "accent-wash": "#F2D7E0",
      "on-accent": "#FFF8FA",
    },
    scenes: ["cherry-dusk", "temple-dawn", "cherry-hill", "sea-of-fog"],
  },
  {
    id: "chorus",
    label: "Chorus",
    dark: {
      accent: "#DB97E5",
      "accent-strong": "#EBB4F3",
      "accent-wash": "#2B1D2D",
      "on-accent": "#140C15",
    },
    light: {
      accent: "#7D3488",
      "accent-strong": "#651A70",
      "accent-wash": "#EAD9ED",
      "on-accent": "#FDF8FD",
    },
    scenes: ["end-city", "temple-dawn", "cherry-hill"],
  },
  {
    id: "amethyst",
    label: "Amethyst",
    dark: {
      accent: "#BA9CFA",
      "accent-strong": "#CDB8FF",
      "accent-wash": "#251F32",
      "on-accent": "#100E17",
    },
    light: {
      accent: "#6639A8",
      "accent-strong": "#501E8E",
      "accent-wash": "#E2DCF3",
      "on-accent": "#FBF9FF",
    },
    scenes: ["ice-cave", "end-city", "ice-spikes-night", "temple-dawn"],
  },
  {
    id: "lapis",
    label: "Lapis",
    dark: {
      accent: "#89ABFD",
      "accent-strong": "#A9C3FE",
      "accent-wash": "#1B2234",
      "on-accent": "#0B0F18",
    },
    light: {
      accent: "#2B4BAC",
      "accent-strong": "#183392",
      "accent-wash": "#D6E0F6",
      "on-accent": "#F8FAFE",
    },
    scenes: ["ice-spikes-night", "snowy-peaks", "snowy-village-night", "frozen-sea"],
  },
  {
    id: "diamond",
    label: "Diamond",
    dark: {
      accent: "#76D9E8",
      "accent-strong": "#A1EDF8",
      "accent-wash": "#11272A",
      "on-accent": "#051214",
    },
    light: {
      accent: "#01616B",
      "accent-strong": "#014951",
      "accent-wash": "#CEE4E8",
      "on-accent": "#F4FCFD",
    },
    scenes: ["coral-reef", "ice-spikes", "ancient-city", "frozen-sea"],
  },
  {
    id: "jade",
    label: "Jade",
    dark: {
      accent: "#59CBA3",
      "accent-strong": "#88DDBC",
      "accent-wash": "#10281F",
      "on-accent": "#07120E",
    },
    light: {
      accent: "#0D684D",
      "accent-strong": "#004F39",
      "accent-wash": "#D1E5DC",
      "on-accent": "#F5FCF9",
    },
    scenes: ["jungle-hills", "coral-reef", "lush-cave", "temple-ridge"],
  },
  {
    id: "moss",
    label: "Moss",
    dark: {
      accent: "#B3CE6F",
      "accent-strong": "#CCE298",
      "accent-wash": "#202612",
      "on-accent": "#0E1107",
    },
    light: {
      accent: "#4D5D18",
      "accent-strong": "#384601",
      "accent-wash": "#DCE3D0",
      "on-accent": "#F9FBF5",
    },
    scenes: ["lush-cave", "jungle-hills", "village-day", "sunflower-meadow"],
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
