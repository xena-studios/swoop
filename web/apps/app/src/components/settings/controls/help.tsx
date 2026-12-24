// Settings → Help and about: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FolderOpen } from "lucide-react";
import { Mark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { TRADEMARK_NOTICE } from "@/lib/covers";
import { HELP_LINKS, openPage, reportProblem, versionLabel } from "@/lib/help";
import { appVersion, call } from "@/lib/swoop";

import { run } from "./shared";

export function ReportProblemControl() {
  return (
    <Button variant="secondary" onClick={run(reportProblem)}>
      <ExternalLink /> Report
    </Button>
  );
}

export function LogsFolderControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("show_logs_folder"))}>
      <FolderOpen /> Show
    </Button>
  );
}

export function HelpSiteControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("open_url", { url: HELP_LINKS.help }))}>
      <ExternalLink /> Open
    </Button>
  );
}

/** Swoop's command line isn't part of the app: the docs say how to get it. */
export function CommandLineControl() {
  return (
    <Button
      variant="secondary"
      onClick={run(() => call("open_url", { url: HELP_LINKS.commandLine }))}
    >
      <ExternalLink /> Open
    </Button>
  );
}

export function LegalControl() {
  return (
    <Button variant="secondary" onClick={run(() => call("open_url", { url: HELP_LINKS.legal }))}>
      <ExternalLink /> Open
    </Button>
  );
}

/** The same version, build and credits as the macOS About panel. */
export function AboutControl() {
  const about = useQuery({
    queryKey: ["about"],
    queryFn: () => call("about"),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const link = (url: string, text: string) => (
    <button
      type="button"
      className="rounded-sm font-semibold text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
      onClick={() => openPage(url)}
    >
      {text}
    </button>
  );
  const a = about.data;
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div>
        <dt className="pixel-label">Version</dt>
        <dd className="mt-1 flex items-center gap-2 font-mono">
          <Mark className="size-4" />
          {a ? versionLabel(a.version, a.commit) : appVersion}
        </dd>
      </div>
      <div>
        <dt className="pixel-label">Website</dt>
        <dd className="mt-1">
          {link(a?.website ?? "https://swoopclient.com", "swoopclient.com")} ·{" "}
          {link(HELP_LINKS.source, "Source code")}
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="pixel-label">Credits</dt>
        <dd className="mt-1 flex flex-col gap-2 text-muted-foreground">
          {a?.copyright && <p>{a.copyright}</p>}
          {(a?.credits ?? TRADEMARK_NOTICE).split("\n\n").map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>Player heads by {link("https://crafatar.com", "Crafatar")}.</p>
        </dd>
      </div>
    </dl>
  );
}
