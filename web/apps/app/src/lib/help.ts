// Help, on every platform: Settings → Help and the macOS Help menu (lib/menu.ts) share these.
// The pages match crates/swoop-desktop/src/menu.rs.
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/swoop";

export const HELP_LINKS = {
  help: "https://swoopclient.com/docs/",
  commandLine: "https://swoopclient.com/docs/getting-started/#build-from-source",
  issues: "https://github.com/xena-studios/swoop/issues",
  legal: "https://swoopclient.com/legal/",
  source: "https://github.com/xena-studios/swoop",
} as const;

/** Copy what a report needs (versions, system, Java, instances; no user names) and open the
 *  issues page to paste it into. */
export async function reportProblem(): Promise<void> {
  const report = await call("diagnostics");
  try {
    await navigator.clipboard.writeText(report);
    toast.success("Copied what we need to the clipboard", "Paste it into the report.");
  } catch {
    toast.error("Couldn't copy the details", "They're in diagnostics.txt in the logs folder.");
  }
  await call("open_url", { url: HELP_LINKS.issues });
}

/** Opens a page in the player's browser, and says so when that fails. */
export function openPage(url: string): void {
  void call("open_url", { url }).catch((e: unknown) =>
    toast.error("Couldn't open that page", e instanceof Error ? e.message : String(e)),
  );
}

/** Copies text and says so: "Link copied", or that it couldn't. */
export function copyText(text: string, what: string): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success(`${what} copied`))
    .catch(() => toast.error(`Couldn't copy the ${what.toLowerCase()}`));
}

/** "0.1.0 (a22b689)": the version, with the build's commit when there is one. */
export function versionLabel(version: string, commit: string | null | undefined): string {
  return commit ? `${version} (${commit})` : version;
}
