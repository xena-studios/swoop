// Crash reports as the power commands name them (crates/swoop-core gamefiles.rs `log_path`):
// `crash-reports/<file>`, `logs/<file>` or a JVM crash log `hs_err_pid<n>.log` in the game
// folder itself.

/** The name `crash_read` takes for a crash notice's report path, or null when it isn't one
 *  of those places. */
export function reportFile(path: string | null | undefined): string | null {
  if (!path) return null;
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  const name = parts.at(-1);
  const folder = parts.at(-2);
  if (!name) return null;
  if (folder === "crash-reports" || folder === "logs") return `${folder}/${name}`;
  if (/^hs_err_pid\d+\.log$/.test(name)) return name;
  return null;
}

/** "crash-reports/crash-2026-12-16_21.03.44-client.txt" -> "crash-2026-12-16_21.03.44-client.txt". */
export function fileLabel(file: string): string {
  return file.split("/").pop() ?? file;
}
