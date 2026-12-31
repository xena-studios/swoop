// What stands behind your player in the Wardrobe: one of Swoop's scenes (lib/art.ts), or none.
// A button with the current one opens all of them, grouped by where they are. The choice is
// kept for next time.
import { Popover } from "@base-ui/react/popover";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { type RefObject, useId, useState } from "react";
import { Tip } from "@/components/ui/tooltip";
import { type Background, backgrounds, type Place } from "@/lib/art";
import { cn } from "@/lib/cn";

const KEY = "swoop.wardrobe-scene";
const NONE = "none";

const PLACES: { id: Place; label: string }[] = [
  { id: "day", label: "Daytime" },
  { id: "evening", label: "Dawn, dusk and night" },
  { id: "below", label: "Underground and underwater" },
  { id: "beyond", label: "Nether and End" },
];

function saved(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/** The chosen scene; null for none. */
export function useScene(): [Background | null, (id: string) => void] {
  const [id, setId] = useState(saved);
  const scene = id === NONE ? null : (backgrounds.find((b) => b.id === id) ?? backgrounds[0]);
  return [
    scene ?? null,
    (next) => {
      setId(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Storage off: it lasts until the app closes.
      }
    },
  ];
}

export function ScenePicker({
  value,
  onChange,
  beside,
}: {
  value: Background | null;
  onChange: (id: string) => void;
  /** What it opens next to, so the player stays in view while you try scenes. */
  beside: RefObject<HTMLElement | null>;
}) {
  const heading = useId();
  return (
    <Popover.Root>
      <Tip label="Background">
        <Popover.Trigger className="press size-9 rounded-md p-1 shadow-[0_4px_0_var(--color-edge)] outline-none transition-[translate,box-shadow] duration-100 bg-sunken focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none">
          <Picture scene={value} className="size-full rounded-sm" />
          <span className="sr-only">Background: {value?.name ?? "None"}</span>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Positioner
          anchor={beside}
          side="right"
          align="start"
          sideOffset={14}
          className="z-50"
        >
          <Popover.Popup
            aria-labelledby={heading}
            className="max-h-[min(34rem,var(--available-height))] w-[25rem] max-w-[calc(100vw-2rem)] origin-[var(--transform-origin)] overflow-y-auto rounded-lg bg-raised p-4 shadow-[0_6px_0_var(--color-edge),0_20px_50px_rgb(0_0_0/0.5)] outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
          >
            <h2 id={heading} className="sr-only">
              Background
            </h2>
            <RadioGroup
              aria-labelledby={heading}
              value={value?.id ?? NONE}
              onValueChange={(v) => onChange(v as string)}
              className="flex flex-col gap-4"
            >
              <Choice scene={null} />
              {PLACES.map((p) => (
                <div key={p.id}>
                  <p className="pixel-label mb-2 text-xs">{p.label}</p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {backgrounds
                      .filter((b) => b.place === p.id)
                      .map((b) => (
                        <Choice key={b.id} scene={b} />
                      ))}
                  </div>
                </div>
              ))}
            </RadioGroup>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Choice({ scene }: { scene: Background | null }) {
  const name = scene?.name ?? "None";
  return (
    <Radio.Root
      value={scene?.id ?? NONE}
      aria-label={name}
      className={cn(
        "group flex cursor-default rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
        scene ? "flex-col gap-1.5" : "items-center gap-3",
      )}
    >
      <Picture
        scene={scene}
        className={cn(
          "rounded-md ring-offset-2 ring-offset-raised transition-[scale] duration-100 group-active:scale-97 group-data-checked:ring-2 group-data-checked:ring-primary",
          scene ? "aspect-video w-full" : "h-10 w-16",
        )}
      />
      <span className="text-left text-xs leading-tight font-bold text-muted-foreground group-data-checked:text-foreground">
        {name}
      </span>
    </Radio.Root>
  );
}

function Picture({ scene, className }: { scene: Background | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block shrink-0 overflow-hidden bg-sunken", className)}
      style={scene ? { background: `center / cover url(${scene.placeholder})` } : undefined}
    >
      {scene && (
        <img
          src={scene.src}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      )}
    </span>
  );
}
