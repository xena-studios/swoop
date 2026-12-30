// The Wardrobe's left side: your player standing in a scene, what they have on, and how you
// look at them.
import { Camera, RotateCcw } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ScenePicker, useScene } from "@/components/scene-picker";
import { Segmented } from "@/components/segmented";
import { SkinViewer, type SkinViewerHandle, type ViewerAnimation } from "@/components/skin-viewer";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { usePlayer } from "@/lib/player";
import { type AccountSkin, skinCall, type Variant } from "@/lib/skins";
import { inDesktop } from "@/lib/swoop";

/** One thing the player has on (or could): a tile under them that opens where it's changed. */
export interface OutfitPart {
  key: string;
  label: string;
  /** What's worn; null for nothing. */
  name: string | null;
  art: ReactNode;
  onClick: () => void;
}

export function WardrobeStage({
  account,
  trying,
  skin,
  variant,
  cape,
  wings,
  facing,
  outfit,
}: {
  account: AccountSkin | undefined;
  /** The name of a skin that's shown but not worn. */
  trying: string | null;
  skin: string | null;
  variant: Variant;
  cape: string | null;
  wings: string | null;
  facing: "front" | "back";
  outfit: OutfitPart[];
}) {
  const [animation, setAnimation] = useState<ViewerAnimation>("idle");
  const [scene, setScene] = useScene();
  const viewer = useRef<SkinViewerHandle>(null);
  const stage = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // The player stands above the panel, however tall it wraps.
  const [inset, setInset] = useState({ top: 76, bottom: 0 });
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const measure = new ResizeObserver(() => {
      const bottom = el.offsetHeight + 20;
      setInset((i) => (i.bottom === bottom ? i : { ...i, bottom }));
    });
    measure.observe(el);
    return () => measure.disconnect();
  }, []);

  async function savePicture() {
    const blob = await viewer.current?.screenshot();
    if (!blob) return;
    if (inDesktop) {
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      const path = await skinCall("skins_save_picture", { bytes }).catch((e: Error) => {
        toast.error("Couldn't save the picture", e.message);
        return null;
      });
      if (path) toast.success("Picture saved", path);
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "swoop-player.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <section
      ref={stage}
      aria-label="Your player"
      className="relative h-[30rem] shrink-0 overflow-hidden bg-sunken split:h-auto split:w-[42%] split:max-w-[46rem]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_40%,color-mix(in_oklab,var(--color-primary)_14%,transparent),transparent)]"
      />
      <SkinViewer
        ref={viewer}
        skin={skin}
        variant={variant}
        cape={cape}
        wings={wings}
        animation={animation}
        background={scene?.src ?? null}
        facing={facing}
        inset={inset}
        grounded
        zoom={0.86}
        className="absolute inset-0"
      />
      {/* The window can be dragged by the top edge, as on every other screen. */}
      <div data-tauri-drag-region="deep" className="absolute inset-x-0 top-0 h-8" />
      <NameTag account={account} trying={trying} />
      <div
        ref={panel}
        className="chunky absolute inset-x-3 bottom-5 mx-auto flex max-w-[27rem] flex-col gap-3 p-3"
      >
        <ul className="flex gap-2" aria-label="What you're wearing">
          {outfit.map((o) => (
            <li key={o.key} className="min-w-0 flex-1">
              <Tip label={o.name ?? "Nothing"}>
                <button
                  type="button"
                  aria-label={`${o.label}: ${o.name ?? "nothing"}`}
                  onClick={o.onClick}
                  className="group flex w-full flex-col items-center gap-1.5 rounded-md pb-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
                >
                  <span
                    className={cn(
                      "grid h-14 w-full place-items-center overflow-hidden rounded-md bg-sunken p-1.5 text-muted-foreground transition-[background-color] duration-100 group-hover:bg-muted [&_svg]:size-5",
                      !o.name && "[&_svg]:opacity-60",
                    )}
                  >
                    {o.art}
                  </span>
                  <span className="pixel-label max-w-full truncate text-[0.6875rem]">
                    {o.label}
                  </span>
                </button>
              </Tip>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1">
          <Segmented<ViewerAnimation>
            label="Animation"
            size="xs"
            value={animation}
            onChange={setAnimation}
            options={[
              { value: "idle", label: "Idle" },
              { value: "walk", label: "Walk" },
              { value: "run", label: "Run" },
              { value: "wave", label: "Wave" },
            ]}
          />
          <div className="flex items-center gap-0.5">
            <ScenePicker beside={stage} value={scene} onChange={setScene} />
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Reset view"
              onClick={() => viewer.current?.resetPose()}
            >
              <RotateCcw />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Save picture"
              onClick={() => void savePicture()}
            >
              <Camera />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Who this is, or which skin they're trying on. */
function NameTag({ account, trying }: { account: AccountSkin | undefined; trying: string | null }) {
  const { player, needsSignIn } = usePlayer();
  if (!account) return null;
  const who = needsSignIn ? player : null;
  return (
    <div className="pointer-events-none absolute inset-x-4 top-9 flex justify-center">
      <p className="flex max-w-full items-center gap-2 rounded-md bg-raised px-3 py-1.5 text-sm shadow-[0_3px_0_var(--color-edge)]">
        <span className="truncate font-extrabold">{trying ?? who?.name ?? account.name}</span>
        <span className="pixel-label shrink-0 text-[0.6875rem]">
          {trying
            ? "Trying on"
            : (who?.label ?? (account.kind === "msa" ? "Microsoft" : "Offline"))}
        </span>
      </p>
    </div>
  );
}
