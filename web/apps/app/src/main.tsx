import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ToastProvider } from "@/components/ui/toast";
import { TipProvider } from "@/components/ui/tooltip";
import { startLive } from "@/lib/live";
import { startNativeMenus } from "@/lib/native-menu";
import { queryClient } from "@/lib/queries";
import { booted } from "@/lib/splash";
import { startTheme } from "@/lib/theme";
import { preloadScreens, router } from "@/router";
import "./styles.css";

startTheme();
startLive();
startNativeMenus();
// Dev builds: a handle for the desktop app's SWOOP_DEV_EVAL checks (crates/swoop-desktop).
if (import.meta.env.DEV) Object.assign(window, { __swoop: { queryClient, router } });

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

const draw = () =>
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <TipProvider>
            <RouterProvider router={router} />
          </TipProvider>
        </ToastProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
// The dev server adds the stylesheet from script, just before this. WebKit resolves colours
// given through var() wrongly until it has drawn a frame with it, so in dev mode the app
// waits a frame. Built apps link the stylesheet in the page and draw at once.
if (import.meta.env.DEV) requestAnimationFrame(() => requestAnimationFrame(draw));
else draw();
// Once the first screen is up and its entrance has played.
void booted.then(() => setTimeout(() => void preloadScreens(), 1000));
