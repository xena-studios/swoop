const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;

/** macOS keeps its own window buttons over the title bar; elsewhere the app draws them. */
export const isMac = /Mac/.test(ua);

/** Linux-only features (GameMode, MangoHud, PRIME offload, system libraries). `?fake&linux`
 *  shows them anywhere, for screenshots. */
export const isLinux =
  (/Linux/.test(ua) && !/Android/.test(ua)) || Boolean(params?.has("fake") && params.has("linux"));

export const isWindows = /Windows/.test(ua);

/** Where deleted instances, worlds and screenshots go (crates/swoop-desktop/src/trash.rs). */
export const trashName = isWindows ? "Recycle Bin" : "Trash";
