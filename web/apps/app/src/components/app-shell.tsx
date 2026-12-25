import { useQueryClient } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { PackageOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { CrashNotices } from "@/components/crash-notice";
import { FriendsPanel } from "@/components/friends/friends-panel";
import { JoinLinks } from "@/components/join-links";
import { FirstStart } from "@/components/onboarding";
import { PowerOverlays } from "@/components/power-overlays";
import { Rail } from "@/components/rail";
import { TitleBar } from "@/components/title-bar";
import { UpdateBanner } from "@/components/update-banner";
import { describeDrop, dropFor, dropTarget } from "@/lib/drop-target";
import { useSetupOver } from "@/lib/first-setup";
import { useConsoleOnLaunch, useMenuCommands } from "@/lib/menu";
import { handoffWhenReady } from "@/lib/splash";
import { inDesktop } from "@/lib/swoop";

/** The window: setting up the first time (components/onboarding.tsx), the app after that. */
export function AppShell() {
  const client = useQueryClient();
  const over = useSetupOver();

  // The splash bird flies to the logo once the first screen is ready (lib/splash.ts).
  useEffect(() => handoffWhenReady(() => client.isFetching()), [client]);

  if (over) return <Shell />;
  return (
    <div className="relative flex h-full">
      <TitleBar />
      <FirstStart />
    </div>
  );
}

/** The rail and the screen beside it, under the title bar. Dropping a .mrpack anywhere on
 *  the window opens the creator's import with it. */
function Shell() {
  const [dragging, setDragging] = useState<string[] | null>(null);
  useMenuCommands();
  useConsoleOnLaunch();

  useEffect(() => {
    if (!inDesktop) return;
    let stop: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent((e) => {
        const p = e.payload;
        // "enter" carries the paths; "over" only moves, so keep what "enter" said.
        if (p.type === "enter") setDragging(p.paths);
        else if (p.type === "over") setDragging((d) => d ?? []);
        else if (p.type === "leave") setDragging(null);
        else if (p.type === "drop") {
          setDragging(null);
          dropFor(p.paths)?.drop(p.paths);
        }
      })
      .then((u) => {
        stop = u;
      });
    return () => stop?.();
  }, []);

  return (
    <div className="relative flex h-full">
      <TitleBar />
      <Rail />
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden [view-transition-name:screen]">
        <Outlet />
        <UpdateBanner />
      </main>
      <JoinLinks />
      <CrashNotices />
      <FriendsPanel />
      <PowerOverlays />
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-50 grid place-items-center rounded-xl border-2 border-dashed border-brand bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-center">
            <PackageOpen className="size-10 text-brand" />
            <p className="display text-2xl">
              {dragging.length ? describeDrop(dragging) : dropTarget().label}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
