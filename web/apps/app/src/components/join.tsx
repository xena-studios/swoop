import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FileCode2, ShieldAlert, Users, Wifi } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { ExplainedError } from "@/lib/errors";
import { loaderLabel } from "@/lib/format";
import { queries } from "@/lib/queries";
import { call, type JoinInfo, type JoinPreview } from "@/lib/swoop";

/** Joining by address: ask the server what it needs (plan_join), have the player confirm a
 *  pack's files (mods are code), then install and launch (join_server). `pack` is an
 *  invite link's `modrinth:<version id>`, for servers that don't advertise their own.
 *  A `fromLink` join (a `swoop://` link) first shows where the pack comes from: nothing is
 *  downloaded from there until the player agrees.
 *  `alwaysConfirm` asks even with nothing to install (a friend's invite). */
export function useJoin({ alwaysConfirm = false }: { alwaysConfirm?: boolean } = {}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<JoinInfo | null>(null);
  const [preview, setPreview] = useState<JoinPreview | null>(null);
  const [source, setSource] = useState<Source>({ pack: null, fromLink: false });

  const join = useMutation({
    // `confirmedPack`: the hash of the pack the player saw (or null: none was shown). The
    // server is asked again on join and can't slip in a different one.
    mutationFn: ({ address, confirmedPack }: { address: string; confirmedPack: string | null }) =>
      call("join_server", { address, ...source, confirmedPack }),
    onSuccess: async (instance) => {
      setPlan(null);
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      await client.invalidateQueries({ queryKey: queries.recentServers().queryKey });
      void navigate({ to: "/instances/$name", params: { name: instance } });
    },
    onError: (e) => {
      // The approval dialog asks about the instance's commands, then joins again.
      if (e.message.startsWith("CONFIRM_COMMANDS")) return;
      toast.error("Couldn't join", <ExplainedError message={e.message} />);
    },
  });
  const check = useMutation({
    mutationFn: (from: Source & { address: string }) => call("plan_join", from),
    onSuccess: (p) => {
      setPreview(null);
      // Nothing to install beyond the game itself: go straight in.
      if (alwaysConfirm || (p.pack && p.pack.files.length > 0)) setPlan(p);
      else join.mutate({ address: p.address, confirmedPack: null });
    },
    onError: unreachable,
  });
  const inspect = useMutation({
    mutationFn: ({ address, pack }: { address: string; pack: string | null }) =>
      call("inspect_join", { address, pack }),
    onSuccess: (p, { pack }) => {
      // No pack: nothing comes from an address the player hasn't seen.
      if (p.pack) setPreview(p);
      else check.mutate({ address: p.address, pack, fromLink: true });
    },
    onError: unreachable,
  });

  return {
    start: (address: string, pack: string | null = null, fromLink = false) => {
      setSource({ pack, fromLink });
      if (fromLink) inspect.mutate({ address: address.trim(), pack });
      else check.mutate({ address: address.trim(), pack, fromLink });
    },
    busy: inspect.isPending || check.isPending || join.isPending,
    confirm: preview ? (
      <Dialog open onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{preview.address} has a modpack</DialogTitle>
            <DialogDescription>
              Swoop would download it from the address below. You see what's in it before anything
              is installed.
            </DialogDescription>
          </DialogHeader>
          <PreviewView preview={preview} />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => check.mutate({ address: preview.address, ...source })}
              disabled={check.isPending}
            >
              {check.isPending ? "Downloading…" : "Download modpack"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ) : (
      <Dialog open={plan !== null} onOpenChange={(o) => !o && setPlan(null)}>
        <DialogContent className="sm:max-w-lg">
          {plan && (
            <>
              <DialogHeader>
                <DialogTitle>Join {plan.address}?</DialogTitle>
                <DialogDescription>
                  {plan.pack
                    ? "This server sets up its own mods. Here's what it installs."
                    : "Swoop sets up the right version and joins."}
                </DialogDescription>
              </DialogHeader>
              <JoinPlanView plan={plan} />
              <DialogFooter>
                <Button variant="secondary" onClick={() => setPlan(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() =>
                    join.mutate({ address: plan.address, confirmedPack: plan.pack?.sha1 ?? null })
                  }
                  disabled={join.isPending}
                >
                  {join.isPending ? "Joining…" : "Install & join"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    ),
  };
}

/** Where a join came from: an invite link's pack, and whether it was a `swoop://` link. */
interface Source {
  pack: string | null;
  fromLink: boolean;
}

function unreachable(e: Error) {
  toast.error(
    "Couldn't reach that server",
    /timed out|refused|unreachable|lookup|dns/i.test(e.message) ? (
      <ExplainedError message={`${e.message}. Check the address and that the server is on.`} />
    ) : (
      <ExplainedError message={e.message} />
    ),
  );
}

function PreviewView({ preview }: { preview: JoinPreview }) {
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3">
        <Stat
          label="Version"
          value={preview.game ?? "Set by the pack"}
          sub={preview.loader ? loaderLabel[preview.loader] : undefined}
        />
        <ServerStats server={preview} />
      </dl>
      <p className="selectable rounded-lg bg-sunken p-4 font-mono text-sm break-all">
        {preview.pack}
      </p>
    </div>
  );
}

function ServerStats({ server }: { server: Pick<JoinInfo, "online" | "max" | "latency_ms"> }) {
  return (
    <>
      <Stat
        label="Players"
        value={`${server.online}/${server.max}`}
        icon={<Users className="size-3.5" />}
      />
      <Stat label="Ping" value={`${server.latency_ms} ms`} icon={<Wifi className="size-3.5" />} />
    </>
  );
}

/** What a server needs: its version, loader, players and the pack's files. */
export function JoinPlanView({ plan }: { plan: JoinInfo }) {
  const mods = plan.pack?.files ?? [];
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3">
        <Stat label="Version" value={`${plan.game}`} sub={loaderLabel[plan.loader]} />
        <ServerStats server={plan} />
      </dl>
      {plan.pack && (
        <div className="rounded-lg bg-sunken p-4">
          <p className="flex items-center gap-2 font-bold">
            <FileCode2 className="size-4 text-brand" /> {plan.pack.name}{" "}
            <span className="font-mono text-xs text-muted-foreground">{plan.pack.version}</span>
          </p>
          <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="mt-px size-3.5 shrink-0 text-warn" />
            Mods are programs that run on your computer. Only join servers you trust.
          </p>
          <ul className="mt-3 max-h-40 overflow-y-auto font-mono text-xs leading-5 text-muted-foreground selectable">
            {mods.map((f) => (
              <li key={f} className="truncate">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg bg-sunken p-3">
      <dt className="pixel-label flex items-center gap-1.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 truncate text-lg font-extrabold tabular-nums">{value}</dd>
      {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
    </div>
  );
}
