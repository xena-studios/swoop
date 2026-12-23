// The 3D player model, loaded only when one is first shown (three.js is large).
import { lazy, Suspense } from "react";
import { cn } from "@/lib/cn";
import type { SkinViewerProps } from "./skin-viewer-core";

export type { SkinViewerHandle, SkinViewerProps, ViewerAnimation } from "./skin-viewer-core";

const Core = lazy(() => import("./skin-viewer-core"));

export function SkinViewer(props: SkinViewerProps) {
  return (
    <Suspense
      fallback={
        <div className={cn("grid place-items-center", props.className)}>
          <div className="h-3/5 w-1/4 animate-pulse rounded-md bg-muted/60" />
        </div>
      }
    >
      <Core {...props} />
    </Suspense>
  );
}
