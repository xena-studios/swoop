import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, LogIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { signInToSwoop } from "@/lib/cloud";
import { signInProblem } from "@/lib/errors";
import { queries } from "@/lib/queries";
import { call, type DeviceCode } from "@/lib/swoop";

/** Signing in with Microsoft: the button, then the code to enter on their page (Settings →
 *  Accounts, and setting up on the first start). `main` makes it the screen's main button. */
export function MicrosoftSignIn({
  main = false,
  onSignedIn,
}: {
  main?: boolean;
  /** Instead of the message that it worked. */
  onSignedIn?: () => void;
}) {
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
      // Saved by now, so it shows even if this screen was left meanwhile.
      const shown = client.invalidateQueries({ queryKey: queries.accounts().queryKey });
      // And in to Swoop, for friends and cosmetics. If Swoop can't be reached they still play,
      // and the Friends panel and the Wardrobe offer signing in again.
      void signInToSwoop(client, account.uuid).catch(() => {});
      if (mine !== attempt.current) return;
      setCode(null);
      await shown;
      if (onSignedIn) onSignedIn();
      else toast.success(`Signed in as ${account.name}`);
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
        <div
          key="code"
          className="flex animate-in flex-col gap-3 rounded-lg bg-sunken p-5 fade-in duration-300"
        >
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
        <div key="start">
          <Button
            variant={main ? "default" : "secondary"}
            onClick={() => void signIn()}
            disabled={starting}
          >
            <LogIn /> Sign in with Microsoft
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            You sign in on Microsoft's own page, and Swoop never sees your password. This also signs
            you in to Swoop, for friends and cosmetics.
          </p>
        </div>
      )}
      {problem && (
        <div
          role="alert"
          className="animate-in fade-in rounded-lg duration-300 bg-danger-wash p-4 text-sm"
        >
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
