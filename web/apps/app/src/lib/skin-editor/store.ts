// What the editor keeps between visits: unsaved drafts (so closing the window loses nothing)
// and recently used colours. Browser storage only; reads and writes never throw.
import type { Variant } from "./uv";

export interface Draft {
  png: string;
  variant: Variant;
  name: string;
  /** Unix milliseconds. */
  saved: number;
}

const DRAFT = "swoop.skin-draft.";
const RECENT = "swoop.skin-recent-colors";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: drafts are a convenience.
  }
}

/** "new" for a skin not saved yet, else its library id. */
export const loadDraft = (key: string) => read<Draft>(DRAFT + key);
export const saveDraft = (key: string, d: Draft) => write(DRAFT + key, d);
export function clearDraft(key: string) {
  try {
    localStorage.removeItem(DRAFT + key);
  } catch {
    // ignore
  }
}

export const loadRecent = () => read<string[]>(RECENT) ?? [];
export function pushRecent(hex: string): string[] {
  const list = [hex, ...loadRecent().filter((c) => c !== hex)].slice(0, 10);
  write(RECENT, list);
  return list;
}

/** A palette in Minecraft's dye colours, plus skin and hair tones. */
export const PALETTE: { hex: string; name: string }[] = [
  { hex: "#f9fffe", name: "White" },
  { hex: "#9d9d97", name: "Light grey" },
  { hex: "#474f52", name: "Grey" },
  { hex: "#1d1d21", name: "Black" },
  { hex: "#835432", name: "Brown" },
  { hex: "#b02e26", name: "Red" },
  { hex: "#f9801d", name: "Orange" },
  { hex: "#fed83d", name: "Yellow" },
  { hex: "#80c71f", name: "Lime" },
  { hex: "#5e7c16", name: "Green" },
  { hex: "#169c9c", name: "Cyan" },
  { hex: "#3ab3da", name: "Light blue" },
  { hex: "#3c44aa", name: "Blue" },
  { hex: "#8932b8", name: "Purple" },
  { hex: "#c74ebd", name: "Magenta" },
  { hex: "#f38baa", name: "Pink" },
  { hex: "#f5d5b5", name: "Light skin" },
  { hex: "#e0ac69", name: "Skin" },
  { hex: "#c68642", name: "Tan skin" },
  { hex: "#8d5524", name: "Brown skin" },
  { hex: "#5a3825", name: "Dark skin" },
  { hex: "#3b2414", name: "Dark hair" },
  { hex: "#b5651d", name: "Auburn hair" },
  { hex: "#e6c87a", name: "Blond hair" },
];
