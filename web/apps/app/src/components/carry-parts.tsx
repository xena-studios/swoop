// Small pieces of "Copy setup" and Swoop Essentials that live on other screens: the
// instance settings row (copy + linked settings), the creator's
// Essentials text, and the Content tab's Essentials group.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CopyPlus, Gauge, Link2, RefreshCw, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { carry, carryQueries, type EssentialItem } from "@/lib/carry";
import { cn } from "@/lib/cn";
import type { Instance } from "@/lib/swoop";

/** Instance settings: copy this setup, and whether it's linked with other instances. */
export function CarrySettings({ inst }: { inst: Instance }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const link = useQuery(carryQueries.link(inst.name));
  const others = link.data?.instances.filter((i) => i !== inst.name) ?? [];
  const unlink = useMutation({
    mutationFn: () => carry("carry_unlink", { name: inst.name }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["carry-link"] });
      toast.success("Unlinked", `${inst.name} keeps its own settings from now on.`);
    },
    onError: (e) => toast.error("Couldn't unlink", e.message),
  });
  return (
    <div className="flex flex-col gap-3 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">Copy to another version</p>
          <p className="text-sm text-muted-foreground">
            Make the same setup for another Minecraft version.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void navigate({ to: "/instances/copy", search: { from: inst.name } })}
        >
          <CopyPlus /> Copy setup
        </Button>
      </div>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-sunken p-3">
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <Link2 className="size-4 shrink-0 text-brand" />
            <span>
              Settings in sync with <strong>{others.join(", ")}</strong>.
            </span>
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            <Unlink /> Unlink
          </Button>
        </div>
      )}
    </div>
  );
}

/** The creator's Essentials card text, for the chosen version and loader. */
export function EssentialsBlurb({ game, loader }: { game: string; loader: string }) {
  const q = useQuery(carryQueries.essentialsSummary(game, loader));
  if (!q.data) return <>Performance mods for this version.</>;
  if (q.data.builtin) return <>{q.data.builtin}</>;
  if (!q.data.available || q.data.mods.length === 0)
    return <>Swoop has no performance mods it has checked for this version and loader.</>;
  return (
    <>
      {q.data.mods.join(", ")}. Only builds made for {game} are added.
    </>
  );
}

const STATE_TEXT: Record<EssentialItem["state"]["state"], string> = {
  present: "In",
  add: "Missing",
  skipped: "Skipped",
  unavailable: "Not for this version",
};

/** The Content tab's Swoop Essentials group: what's covered, and "Update Essentials". */
export function EssentialsGroup({ inst, running }: { inst: Instance; running: boolean }) {
  const client = useQueryClient();
  const q = useQuery(carryQueries.essentials(inst.name));
  const update = useMutation({
    mutationFn: () => carry("essentials_update", { name: inst.name }),
    onSuccess: (problems) => {
      void client.invalidateQueries({ queryKey: ["essentials", inst.name] });
      void client.invalidateQueries({ queryKey: ["content", inst.name] });
      if (problems.length > 0)
        toast.error("Some couldn't be added", problems.slice(0, 3).join(" · "));
      else toast.success("Swoop Essentials is up to date");
    },
    onError: (e) => toast.error("Couldn't update Essentials", e.message),
  });
  if (inst.loader === "vanilla" || q.isError) return null;
  const p = q.data;
  const missing = p?.items.filter((i) => i.state.state === "add").length ?? 0;
  const needsUpdate = missing > 0 || (p?.remove.length ?? 0) > 0;
  return (
    <section aria-label="Swoop Essentials" className="border-b">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
        <h3 className="pixel-label flex items-center gap-2 [&_svg]:size-3.5">
          <Gauge /> Swoop Essentials
          {p && <span className="tabular-nums">revision {p.revision}</span>}
        </h3>
        {p && !p.builtin && needsUpdate && (
          <Button size="sm" disabled={running || update.isPending} onClick={() => update.mutate()}>
            <RefreshCw className={cn(update.isPending && "animate-spin")} />
            {update.isPending
              ? "Updating"
              : missing > 0
                ? `Update Essentials (${missing})`
                : "Update Essentials"}
          </Button>
        )}
      </div>
      <div className="px-5 pb-5">
        {!p ? (
          <div className="skeleton h-8 rounded-md" aria-hidden="true" />
        ) : p.builtin ? (
          <p className="text-sm text-muted-foreground">{p.builtin}</p>
        ) : p.covered_by ? (
          <p className="text-sm text-muted-foreground">Already covered by {p.covered_by}.</p>
        ) : p.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Swoop has no performance mods it has checked for this version and loader.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {p.items.map((i) => (
              <li
                key={i.slug}
                title={"detail" in i.state ? i.state.detail : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-bold",
                  i.state.state === "present"
                    ? "bg-brand-wash text-foreground"
                    : i.state.state === "add"
                      ? "bg-sunken text-brand"
                      : "bg-sunken text-muted-foreground",
                )}
              >
                {i.title} · {STATE_TEXT[i.state.state]}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
