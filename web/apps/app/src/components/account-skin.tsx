// The player in 3D outside the Wardrobe: the popover on Home's account chip.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccountSwitch } from "@/components/account-switch";
import { SkinViewer } from "@/components/skin-viewer";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { usePlayer } from "@/lib/player";
import { settingsLink } from "@/lib/settings-link";
import { skinQueries } from "@/lib/skins";

/** Wraps the Home account chip: click it for your player in 3D and quick links. The button is
 * named by what the chip shows, plus `hint` for screen readers (so the spoken name starts with
 * the visible text, which voice control relies on). */
export function AccountPopover({ children, hint }: { children: ReactNode; hint: string }) {
  const [open, setOpen] = useState(false);
  // Stays in the page while it fades out.
  const [mounted, setMounted] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const account = useQuery({ ...skinQueries.account(), enabled: open });
  const { needsSignIn } = usePlayer();
  const a = account.data;

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), 150);
    return () => clearTimeout(t);
  }, [open]);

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
      {(open || mounted) && (
        <div
          role="dialog"
          inert={!open}
          data-player=""
          aria-label="Your player"
          className={cn(
            "chunky absolute top-[calc(100%+0.75rem)] right-0 z-40 w-72 origin-top-right overflow-hidden",
            "transition-[opacity,scale] duration-150 starting:opacity-0 motion-safe:starting:scale-95",
            !open && "opacity-0 motion-safe:scale-95",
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
                : needsSignIn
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
                {needsSignIn ? "Sign in" : "Account"}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
