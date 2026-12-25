// The last step: what Swoop sets up, its name, and "Create and play".
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Gauge, LayoutDashboard, Sparkles, Sun } from "lucide-react";
import { type ReactNode, useState } from "react";
import { CancelInstall } from "@/components/cancel-install";
import { Card } from "@/components/card";
import { EssentialsBlurb } from "@/components/carry-parts";
import type { Kind } from "@/components/creator/choices";
import { IconPicker } from "@/components/icon-picker";
import { MEMORY_STEPS, MemorySlider } from "@/components/memory-slider";
import { SettingUp } from "@/components/start-chooser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { loaderLabel, memory } from "@/lib/format";
import { packQueries } from "@/lib/pack";
import type { Instance, LoaderId } from "@/lib/swoop";

/** `legacy` is Legacy Fabric (before 1.14), where the modern performance and shader mods don't exist. */
export const EXTRAS: {
  id: string;
  title: string;
  body: (legacy: boolean) => string;
  /** Why the extra can't be used on this version, if it can't. */
  unavailable?: (legacy: boolean) => string | null;
  icon: ReactNode;
}[] = [
  {
    id: "essentials",
    title: "Performance mods",
    body: () => "More FPS, less memory.",
    icon: <Gauge />,
  },
  {
    id: "shaders",
    title: "Shaders",
    body: () => "Iris, so you can load shader packs.",
    unavailable: (legacy) => (legacy ? "Iris needs Minecraft 1.14 or newer." : null),
    icon: <Sun />,
  },
  {
    id: "hud",
    title: "HUD mods",
    body: () => "FPS, keystrokes, CPS and armour on screen, from Swoop's own mod.",
    icon: <LayoutDashboard />,
  },
];

/** What gets made, one button to make it and play, and everything else under "Change". */
export function SummaryStep({
  kind,
  preview,
  name,
  suggested,
  onName,
  packIcon,
  icon,
  onIcon,
  features,
  vanilla,
  legacy,
  game,
  loaderId,
  onFeatures,
  memoryStep,
  onMemory,
  recommended,
  core,
  onCore,
  onCreate,
  creating,
  needsSignIn,
}: {
  kind: Kind;
  preview: Instance;
  name: string;
  suggested: string;
  onName: (n: string) => void;
  /** The chosen modpack's own icon. */
  packIcon: string | null;
  icon: string | null;
  onIcon: (i: string | null) => void;
  features: string[];
  vanilla: boolean;
  legacy: boolean;
  game: string;
  loaderId: LoaderId;
  onFeatures: (f: string[]) => void;
  memoryStep: number;
  onMemory: (s: number) => void;
  recommended: number;
  core: boolean;
  onCore: (on: boolean) => void;
  onCreate: () => void;
  creating: boolean;
  needsSignIn: boolean;
}) {
  const [changing, setChanging] = useState(false);
  const toggle = (id: string) =>
    onFeatures(features.includes(id) ? features.filter((f) => f !== id) : [...features, id]);
  // Extras are a Custom thing; a Swoop instance is the Swoop modpack as it is.
  const pickExtras = kind === "custom" && !vanilla;
  const avail = useQuery({
    ...packQueries.availability(game, loaderId),
    enabled: Boolean(game) && !vanilla,
  });
  const coreSwitch = kind === "modrinth" && Boolean(avail.data?.core);
  const mb = MEMORY_STEPS[memoryStep] ?? recommended;

  const rows: { label: string; value: ReactNode }[] = [
    {
      label: "Minecraft",
      value: (
        <>
          {game}
          {!vanilla && (
            <span className="ml-2 rounded-sm bg-sunken px-1.5 py-0.5 font-pixel text-xs text-muted-foreground">
              {loaderLabel[loaderId]}
            </span>
          )}
        </>
      ),
    },
    {
      label: kind === "modrinth" || kind === "import" ? "Modpack" : "Mods",
      value: preview.pack
        ? preview.pack
        : vanilla
          ? "None: plain Minecraft"
          : kind === "swoop"
            ? "The Swoop modpack: Swoop, its resource pack and performance mods"
            : features.length
              ? features.map((f) => EXTRAS.find((x) => x.id === f)?.title ?? f).join(", ")
              : "None yet: add mods after it's made",
    },
  ];
  if (kind === "swoop" && !vanilla)
    rows.push({
      label: "Performance",
      value: <EssentialsBlurb game={game} loader={loaderId} />,
    });
  rows.push({ label: "Memory", value: `${memory(mb)}${mb === recommended ? " (suggested)" : ""}` });

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Card title="Name" bodyClassName="flex flex-col gap-2 p-6">
        <Input
          id="instance-name"
          aria-label="Name"
          value={name}
          placeholder={suggested}
          maxLength={64}
          onChange={(e) => onName(e.target.value)}
          className="h-12 text-base"
        />
      </Card>

      <Card title="What Swoop sets up" bodyClassName="p-0">
        <dl className="divide-y">
          {rows.map((r) => (
            <div key={r.label} className="flex items-baseline gap-6 px-6 py-3.5">
              <dt className="pixel-label w-28 shrink-0">{r.label}</dt>
              <dd className="min-w-0 flex-1 text-sm font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
        {coreSwitch && (
          <button
            type="button"
            role="switch"
            aria-checked={core}
            onClick={() => onCore(!core)}
            className="flex w-full items-center gap-4 border-t px-6 py-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Add Swoop Core</span>
              <span className="text-sm text-muted-foreground">
                Swoop's settings, server features and skins alongside the pack. It doesn't change
                gameplay or how the pack looks.
              </span>
            </span>
            <Switch on={core} />
          </button>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-4">
        <Button size="play" onClick={onCreate} disabled={creating || !name.trim()}>
          <Sparkles />{" "}
          {creating ? (
            <SettingUp name={name.trim()} />
          ) : needsSignIn ? (
            "Create instance"
          ) : (
            "Create and play"
          )}
        </Button>
        {creating && <CancelInstall name={name.trim()} />}
        <button
          type="button"
          aria-expanded={changing}
          onClick={() => setChanging((o) => !o)}
          className="flex items-center gap-1 rounded-sm px-1 font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          Change
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-200 ease-[var(--ease-out)]",
              changing && "rotate-180",
            )}
          />
        </button>
        {needsSignIn && (
          <p className="w-full text-sm text-muted-foreground">
            You can set it up now. To play it, sign in with the Microsoft account that owns
            Minecraft.
          </p>
        )}
      </div>

      {changing && (
        <div className="flex animate-[reveal_200ms_var(--ease-out)_both] flex-col gap-6 motion-reduce:animate-none">
          {pickExtras && (
            <div className="grid gap-4 sm:grid-cols-3">
              {EXTRAS.map((x) => {
                const unavailable =
                  x.unavailable?.(legacy) ??
                  (x.id === "hud" && avail.data && !avail.data.full
                    ? `${avail.data.note || "Swoop's HUD isn't available here yet"}.`
                    : null);
                const off = vanilla || unavailable !== null;
                const on = features.includes(x.id) && !off;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    disabled={off}
                    onClick={() => toggle(x.id)}
                    className={cn(
                      "press flex flex-col items-start gap-3 rounded-xl p-5 text-left outline-none transition-[background-color,translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[6px] active:shadow-none disabled:opacity-45 [&_svg]:size-6",
                      on
                        ? "bg-brand-wash shadow-[0_6px_0_var(--color-brand-edge)] ring-2 ring-brand"
                        : "bg-raised shadow-[0_6px_0_var(--color-edge)]",
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span className={on ? "text-brand" : "text-muted-foreground"}>{x.icon}</span>
                      <Switch on={on} />
                    </span>
                    <span className="font-extrabold">{x.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {unavailable ??
                        (x.id === "essentials" ? (
                          <EssentialsBlurb game={game} loader={loaderId} />
                        ) : (
                          x.body(legacy)
                        ))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <Card title="Icon" bodyClassName="p-6">
            <IconPicker
              inst={preview}
              own={packIcon}
              icon={icon ?? packIcon}
              onIcon={(i) => onIcon(i === packIcon ? null : i)}
            />
          </Card>

          <Card title="Memory" bodyClassName="p-6">
            <MemorySlider
              steps={MEMORY_STEPS}
              step={memoryStep}
              onStep={onMemory}
              recommended={recommended}
            />
          </Card>
        </div>
      )}
    </div>
  );
}

function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-sm transition-colors duration-200",
        on ? "bg-primary" : "bg-sunken",
      )}
    >
      <span
        className={cn(
          "absolute top-1 left-1 size-4 rounded-[2px] transition-[translate,background-color] duration-200",
          on ? "translate-x-5 bg-primary-foreground" : "translate-x-0 bg-foreground",
        )}
      />
    </span>
  );
}
