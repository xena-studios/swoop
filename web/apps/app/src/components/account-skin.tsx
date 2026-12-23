// The player in 3D outside the Wardrobe: a card in Settings, and the popover on Home's
// account chip.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Shirt } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccountSwitch } from "@/components/account-switch";
import { Card } from "@/components/card";
import { SkinViewer } from "@/components/skin-viewer";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { queries } from "@/lib/queries";
import { settingsLink } from "@/lib/settings-link";
import { skinQueries } from "@/lib/skins";

/** Settings → Your skin. */
export function SkinCard() {
  const account = useQuery(skinQueries.account());
  const a = account.data;
  return (
    <Card
      title="Your skin"
      subtitle={
        a?.kind === "msa"
          ? "The skin on your Microsoft account."
          : "Offline skins are only visible to you."
      }
      actions={
        <Link to="/wardrobe" className={buttonVariants({ variant: "secondary" })}>
          <Shirt /> Open Wardrobe
        </Link>
      }
      bodyClassName="p-0"
    >
      <div className="grid sm:grid-cols-[14rem_1fr]">
        <SkinViewer
          skin={a?.skin ?? null}
          variant={a?.variant}
          cape={a?.capes.find((c) => c.active)?.image ?? null}
          className="aspect-[4/5] w-full bg-[radial-gradient(60%_50%_at_50%_45%,var(--color-muted),transparent)]"
          zoom={0.85}
        />
        <dl className="grid content-center gap-4 p-6 text-sm">
          <div>
            <dt className="pixel-label text-xs">Player</dt>
            <dd className="mt-1 font-extrabold">{a?.name ?? "…"}</dd>
          </div>
          <div>
            <dt className="pixel-label text-xs">Model</dt>
            <dd className="mt-1 font-extrabold">
              {a?.variant === "slim" ? "Slim arms" : "Classic arms"}
            </dd>
          </div>
          {a?.error && (
            <div>
              <dt className="pixel-label text-xs">Couldn't load your skin</dt>
              <dd className="mt-1 text-muted-foreground">{a.error}</dd>
            </div>
          )}
        </dl>
      </div>
    </Card>
  );
}

/** Wraps the Home account chip: click it for your player in 3D and quick links. The button is
 * named by what the chip shows, plus `hint` for screen readers (so the spoken name starts with
 * the visible text, which voice control relies on). */
export function AccountPopover({ children, hint }: { children: ReactNode; hint: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const account = useQuery({ ...skinQueries.account(), enabled: open });
  const accounts = useQuery(queries.accounts());
  const a = account.data;

  useEffect(() => {
    if (!open) return;
    // A menu or dialog opened from inside it (an account's right-click menu) is part of it.
    const fromChild = (t: EventTarget | null) =>
      t instanceof Element && Boolean(t.closest("[role=menu],[role=dialog]:not([data-player])"));
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !fromChild(e.target)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || fromChild(e.target)) return;
      setOpen(false);
      // Back to the chip, so keyboard users aren't dropped at the top of the page.
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className="block rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        {children}
        <span className="sr-only">{hint}</span>
      </button>
      {open && (
        <div
          role="dialog"
          data-player=""
          aria-label="Your player"
          className={cn(
            "chunky absolute top-[calc(100%+0.75rem)] right-0 z-40 w-72 origin-top-right overflow-hidden",
            "animate-[popover-in_180ms_var(--ease-out)_both] motion-reduce:animate-none",
          )}
        >
          <SkinViewer
            skin={a?.skin ?? null}
            variant={a?.variant}
            cape={a?.capes.find((c) => c.active)?.image ?? null}
            autoRotate
            className="aspect-square w-full bg-[radial-gradient(60%_55%_at_50%_45%,var(--color-muted),var(--color-raised))]"
            zoom={0.8}
          />
          <div className="flex flex-col gap-2 p-4">
            <AccountSwitch />
            <p className="text-sm text-muted-foreground">
              {a?.kind === "msa"
                ? "Signed in with Microsoft."
                : accounts.data?.can_play_offline === false
                  ? "Sign in with the Microsoft account that owns Minecraft to play."
                  : "Playing offline: only you see your skin."}
            </p>
            <div className="flex gap-2">
              <Link
                to="/wardrobe"
                onClick={() => setOpen(false)}
                className={cn(buttonVariants({ size: "sm" }), "flex-1")}
              >
                Wardrobe
              </Link>
              <Link
                {...settingsLink("account")}
                onClick={() => setOpen(false)}
                className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "flex-1")}
              >
                Account
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
