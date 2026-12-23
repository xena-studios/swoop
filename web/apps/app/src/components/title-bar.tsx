import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X } from "lucide-react";
import { isMac } from "@/lib/platform";
import { inDesktop } from "@/lib/swoop";

/** The window's own title bar: a transparent strip that moves the window. macOS draws its
 *  buttons over it (titleBarStyle Overlay); elsewhere these are the window buttons. */
export function TitleBar() {
  const win = inDesktop ? getCurrentWindow() : null;
  const button =
    "grid h-9 w-11 place-items-center text-muted-foreground transition-colors duration-100 hover:bg-muted hover:text-foreground";
  return (
    <div
      data-tauri-drag-region="deep"
      className="absolute inset-x-0 top-0 z-40 flex h-9 justify-end"
    >
      {!isMac && win && (
        <div className="flex">
          <button
            type="button"
            aria-label="Minimise"
            className={button}
            onClick={() => void win.minimize()}
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Maximise"
            className={button}
            onClick={() => void win.toggleMaximize()}
          >
            <Square className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close"
            className={`${button} hover:bg-danger hover:text-white`}
            onClick={() => void win.close()}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
