// What the download page expects from a GitHub release.
//
// The release workflow must attach assets with exactly these names, so that
// https://github.com/xena-studios/swoop/releases/latest/download/<name> always
// points at the newest build. Keep this list and the release workflow in step. The mod
// and modpack files for other launchers are listed in mods.json (see mods.ts).

import { MOD_ASSETS } from "./mods";

export const REPO = "xena-studios/swoop";
export const REPO_URL = `https://github.com/${REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const latestAsset = (name: string) => `${RELEASES_URL}/latest/download/${name}`;

/** Raptr, the server host Swoop pairs with. */
export const RAPTR_URL = "https://raptr.dev";

export type OsId = "mac" | "windows" | "linux";

export interface Download {
  os: OsId;
  label: string;
  detail: string;
  file: string;
}

/** The desktop app, per OS and chip. */
export const DOWNLOADS: Download[] = [
  { os: "mac", label: "Apple Silicon", detail: "M1 and later · macOS 12.3+ · runs natively", file: "swoop-macos-arm64.dmg" },
  { os: "mac", label: "Intel", detail: "macOS 12.3+", file: "swoop-macos-x64.dmg" },
  { os: "windows", label: "Windows installer", detail: "Windows 10 and 11 · x64", file: "swoop-windows-x64-setup.exe" },
  { os: "linux", label: "Debian / Ubuntu (.deb)", detail: "x64", file: "swoop-linux-x64.deb" },
  { os: "linux", label: "AppImage", detail: "Any distro · x64", file: "swoop-linux-x64.AppImage" },
];

export const OS_NAMES: Record<OsId, string> = { mac: "macOS", windows: "Windows", linux: "Linux" };

export interface Release {
  version: string;
  date: string;
  url: string;
  /** Every mod and modpack file in src/data/mods.json is attached (the mod downloads work). */
  hasMods: boolean;
}

let cached: Promise<Release | null> | undefined;

/**
 * The newest published release, looked up once per build. Null (the "coming
 * soon" state) until a release with every desktop download exists, while the
 * repo is private, or when GitHub can't be reached. SWOOP_RELEASE=none skips the
 * lookup; GITHUB_TOKEN, when set, avoids the API's rate limit in CI.
 */
export function latestRelease(): Promise<Release | null> {
  cached ??= lookup();
  return cached;
}

async function lookup(): Promise<Release | null> {
  if (process.env.SWOOP_RELEASE === "none") return null;
  try {
    const headers: Record<string, string> = { accept: "application/vnd.github+json" };
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      tag_name: string;
      published_at: string;
      html_url: string;
      assets: { name: string }[];
    };
    const names = new Set(json.assets.map((a) => a.name));
    if (!DOWNLOADS.every((d) => names.has(d.file))) return null;
    return {
      version: json.tag_name.replace(/^v/, ""),
      date: json.published_at.slice(0, 10),
      url: json.html_url,
      hasMods: MOD_ASSETS.every((name) => names.has(name)),
    };
  } catch {
    return null;
  }
}
