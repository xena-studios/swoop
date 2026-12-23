// Skins: typed wrappers over the desktop app's Wardrobe commands
// (crates/swoop-desktop/src/skins.rs) and their query options. The library API is kept
// generic — a skin is a 64×64 PNG plus a name and a model — so anything that makes skins
// (a file, a username, an editor) saves through the same calls. In a plain browser the
// commands run on lib/skins-fake.ts.
import { queryOptions } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { skinsFake } from "./skins-fake";
import { inDesktop, invokeBytes } from "./swoop";

export type Variant = "classic" | "slim";

export interface SkinEntry {
  id: string;
  name: string;
  variant: Variant;
  /** "file", "username", "editor" or "account". */
  source: string;
  /** Unix seconds. */
  created: number;
  updated: number;
}

export interface Library {
  skins: SkinEntry[];
  /** The skin worn when playing offline. */
  selected: string | null;
}

export interface CapeView {
  id: string;
  name: string;
  /** A data: URL, or null when it couldn't be downloaded. */
  image: string | null;
  active: boolean;
}

export interface AccountSkin {
  kind: "msa" | "offline";
  name: string;
  uuid: string;
  /** A data: URL of the skin the player wears now. */
  skin: string | null;
  variant: Variant;
  capes: CapeView[];
  error: string | null;
}

export interface PlayerSkin {
  name: string;
  variant: Variant;
  /** A data: URL, 64×64. */
  skin: string;
}

interface SkinCommands {
  skins_list: [Record<string, never>, Library];
  skins_image: [{ id: string }, string];
  skins_add_bytes: [
    { bytes: SkinBytes; name: string; variant?: Variant | null; source?: string | null },
    SkinEntry,
  ];
  skins_add_path: [{ path: string }, SkinEntry];
  skins_add_username: [{ username: string }, SkinEntry];
  /** A player's skin to look at before saving it. */
  skins_lookup: [{ username: string }, PlayerSkin];
  /** Steve or Alex (data: URL) as a starting point, fetched from Mojang at runtime. */
  skins_template: [{ variant: Variant }, string];
  skins_update: [
    { id: string; name?: string | null; variant?: Variant | null; bytes?: SkinBytes | null },
    SkinEntry,
  ];
  skins_delete: [{ id: string }, null];
  skins_select: [{ id: string | null }, null];
  skins_account: [Record<string, never>, AccountSkin];
  /** "account" when uploaded to Microsoft, "offline" when selected for offline play. */
  skins_apply: [{ id: string }, "account" | "offline"];
  skins_reset: [Record<string, never>, null];
  skins_set_cape: [{ cape: string | null }, null];
  /** Saves a PNG of the 3D view into Downloads; returns the path. */
  skins_save_picture: [{ bytes: SkinBytes; name?: string | null }, string];
}

export type SkinCommand = keyof SkinCommands;

/** An image's bytes. Sent to the app as the raw request body, never as JSON numbers. */
export type SkinBytes = Uint8Array | number[];

export async function skinCall<C extends SkinCommand>(
  command: C,
  ...args: SkinCommands[C][0] extends Record<string, never> ? [] : [SkinCommands[C][0]]
): Promise<SkinCommands[C][1]> {
  const a = (args[0] ?? {}) as Record<string, unknown>;
  try {
    if (!inDesktop) return (await skinsFake(command, a)) as SkinCommands[C][1];
    if (a.bytes instanceof Uint8Array || Array.isArray(a.bytes)) {
      const { bytes, ...rest } = a;
      return await invokeBytes<SkinCommands[C][1]>(command, bytes as SkinBytes, rest);
    }
    return await invoke<SkinCommands[C][1]>(command, a);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const skinQueries = {
  library: () =>
    queryOptions({ queryKey: ["skins", "library"], queryFn: () => skinCall("skins_list") }),
  image: (id: string) =>
    queryOptions({
      queryKey: ["skins", "image", id],
      queryFn: () => skinCall("skins_image", { id }),
      staleTime: Number.POSITIVE_INFINITY,
    }),
  account: () =>
    queryOptions({
      queryKey: ["skins", "account"],
      queryFn: () => skinCall("skins_account"),
      staleTime: 60_000,
    }),
};

/** PNG bytes from a File, ready for skins_add_bytes / skins_update. */
export async function fileBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

/** PNG bytes from a canvas (an editor's live texture). */
export async function canvasBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("Couldn't read the image");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Checks a picked file's size before sending it (the backend checks again). */
export async function checkSkinFile(file: File): Promise<string | null> {
  if (file.type && file.type !== "image/png") return "A skin has to be a PNG image";
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ok = img.naturalWidth === 64 && (img.naturalHeight === 64 || img.naturalHeight === 32);
    return ok
      ? null
      : `A skin has to be 64×64 (or old-style 64×32). This one is ${img.naturalWidth}×${img.naturalHeight}.`;
  } catch {
    return "That file isn't a PNG image";
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A name from a file name: "cool_skin (1).png" → "cool skin". */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/\s*\(\d+\)$/, "");
  const clean = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return clean.slice(0, 48) || "Skin";
}

export const isValidUsername = (name: string) => /^[A-Za-z0-9_]{1,16}$/.test(name.trim());
