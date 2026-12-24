// Settings → Accounts: the control behind each setting there (components/settings/registry.tsx). Each
// one reads and saves its own value; its row (components/settings/parts.tsx) gives it its name.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, KeyRound, LogIn, Plus, Trash2, WifiOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { RemoveAccountDialog } from "@/components/account-switch";
import { PlayerHead } from "@/components/pixel";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { signInProblem } from "@/lib/errors";
import { power, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { call, type DeviceCode } from "@/lib/swoop";

type Mode = "offline" | "microsoft";

/** Who you play as: an offline name, or one of your Microsoft accounts. */
export function AccountControl() {
  const client = useQueryClient();
  const accounts = useQuery(queries.accounts());
  const view = accounts.data;
  const [mode, setMode] = useState<Mode>("offline");
  const [name, setName] = useState("");
  useEffect(() => {
    if (!view) return;
    setMode(view.active_account || !view.can_play_offline ? "microsoft" : "offline");
    setName(view.offline_name);
  }, [view]);
  const refresh = () => client.invalidateQueries({ queryKey: queries.accounts().queryKey });
  const choose = useMutation({
    mutationFn: (args: { offlineName: string; activeAccount: string | null }) =>
      call("set_player", args),
    onSuccess: () => refresh(),
    onError: (e) => toast.error("Couldn't change the player", e.message),
  });
  const [removing, setRemoving] = useState<string | null>(null);
  if (!view) return null;

  return (
    <div className="flex flex-col gap-5">
      {view.can_play_offline ? (
        <Segmented<Mode>
          label="Account type"
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === "offline" && view.active_account)
              choose.mutate({ offlineName: view.offline_name, activeAccount: null });
          }}
          options={[
            { value: "offline", label: "Offline", icon: <WifiOff /> },
            { value: "microsoft", label: "Microsoft", icon: <KeyRound /> },
          ]}
        />
      ) : (
        <p className="text-sm">
          Sign in with the Microsoft account that owns Minecraft. After that you can play offline
          too.
        </p>
      )}
      {mode === "offline" && view.can_play_offline ? (
        <div className="flex items-center gap-4">
          <PlayerHead className="size-12 shadow-[0_4px_0_var(--color-edge)]" />
          <form
            className="flex w-full max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              choose.mutate({ offlineName: name, activeAccount: null });
            }}
          >
            <Input
              aria-label="Offline name"
              value={name}
              onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16))}
              placeholder="Your username"
              spellCheck={false}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={
                !name || choose.isPending || (name === view.offline_name && !view.active_account)
              }
            >
              {name === view.offline_name && !view.active_account ? "Saved" : "Save"}
            </Button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {view.accounts.map((a) => {
            const on = view.active_account?.toLowerCase() === a.name.toLowerCase();
            return (
              <div
                key={a.uuid}
                className={cn(
                  "flex items-center gap-3 rounded-lg p-3",
                  on ? "bg-brand-wash" : "bg-sunken",
                )}
              >
                <PlayerHead uuid={a.uuid} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{a.name}</span>
                  <span className="pixel-label text-[0.6875rem]">
                    {on ? "Playing as" : "Saved"}
                  </span>
                </span>
                {!on && (
                  <Button
                    size="sm"
                    onClick={() =>
                      choose.mutate({ offlineName: view.offline_name, activeAccount: a.name })
                    }
                  >
                    Use
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => setRemoving(a.name)}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          {removing && (
            <RemoveAccountDialog name={removing} open onClose={() => setRemoving(null)} />
          )}
          <MicrosoftSignIn />
        </div>
      )}
    </div>
  );
}

function MicrosoftSignIn() {
  const client = useQueryClient();
  const [code, setCode] = useState<DeviceCode | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Each sign-in counts up; Cancel moves on, so a sign-in that ends later is ignored.
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );

  async function signIn() {
    const mine = ++attempt.current;
    setError(null);
    setStarting(true);
    try {
      const c = await call("msa_start");
      if (mine !== attempt.current) return;
      setCode(c);
      setStarting(false);
      const account = await call("msa_finish");
      if (mine !== attempt.current) return;
      setCode(null);
      await client.invalidateQueries({ queryKey: queries.accounts().queryKey });
      toast.success(`Signed in as ${account.name}`);
    } catch (e) {
      if (mine !== attempt.current) return;
      setCode(null);
      setStarting(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function cancel() {
    attempt.current++;
    setCode(null);
    setStarting(false);
  }
  const problem = error ? signInProblem(error) : null;

  return (
    <div className="flex flex-col gap-3">
      {code ? (
        <div className="flex flex-col gap-3 rounded-lg bg-sunken p-5">
          <p className="text-sm">Open Microsoft's sign-in page and enter this code:</p>
          <p className="font-mono text-4xl font-medium tracking-[0.12em] text-brand selectable">
            {code.user_code}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() =>
                void call("open_url", { url: code.verification_uri }).catch((e: Error) =>
                  toast.error(
                    "Couldn't open your browser",
                    `Go to ${code.verification_uri} yourself. (${e.message})`,
                  ),
                )
              }
            >
              <ExternalLink /> Open {new URL(code.verification_uri).host}
            </Button>
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            <span className="text-xs text-muted-foreground">Waiting for you to sign in…</span>
          </div>
        </div>
      ) : (
        <div>
          <Button variant="secondary" onClick={() => void signIn()} disabled={starting}>
            <LogIn /> Sign in with Microsoft
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            You sign in on Microsoft's own page. Swoop never sees your password.
          </p>
        </div>
      )}
      {problem && (
        <div role="alert" className="rounded-lg bg-danger-wash p-4 text-sm">
          <p className="font-bold text-danger-text">{problem.title}</p>
          <p className="mt-1">{problem.hint}</p>
          {!problem.waiting && (
            <p className="mt-1 text-xs text-muted-foreground selectable">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Offline names to switch between from the player chip on Play. */
export function OfflineNamesControl() {
  const qc = useQueryClient();
  const names = useQuery(powerQueries.offline());
  const [adding, setAdding] = useState("");
  const save = useMutation({
    mutationFn: (list: string[]) => power("offline_profiles_set", { names: list }),
    onSuccess: () => {
      setAdding("");
      void qc.invalidateQueries({ queryKey: powerQueries.offline().queryKey });
    },
    onError: (e) => toast.error("Couldn't save", e.message),
  });
  const list = names.data ?? [];
  const valid = /^[A-Za-z0-9_]{1,16}$/.test(adding.trim());
  return (
    <div className="flex flex-col gap-3">
      {list.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {list.map((n) => (
            <li
              key={n}
              className="flex items-center gap-1 rounded-md bg-sunken py-1 pr-1 pl-3 text-sm font-semibold"
            >
              {n}
              <button
                type="button"
                aria-label={`Remove ${n}`}
                onClick={() => save.mutate(list.filter((x) => x !== n))}
                className="grid size-6 place-items-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save.mutate([...list, adding.trim()]);
        }}
      >
        <Input
          aria-label="New offline name"
          placeholder="Add a name"
          maxLength={16}
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          className={cn("max-w-56", adding && !valid && "ring-3 ring-destructive/40")}
        />
        <Button type="submit" variant="secondary" disabled={!valid || save.isPending}>
          <Plus /> Add
        </Button>
      </form>
    </div>
  );
}

/** Skins live in the Wardrobe; Settings only points there. */
export function SkinControl() {
  const navigate = useNavigate();
  return (
    <Button variant="secondary" onClick={() => void navigate({ to: "/wardrobe" })}>
      Open the Wardrobe <ArrowRight />
    </Button>
  );
}
