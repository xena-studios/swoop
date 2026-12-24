import { InstanceCover } from "@/components/cover";
import { InstanceIcon } from "@/components/pixel";
import { loaderLabel, memory } from "@/lib/format";
import { useMemoryOf } from "@/lib/power";
import type { Instance } from "@/lib/swoop";

/** An instance as it will sit in the library: the creator's live preview. */
export function InstanceCard({ inst }: { inst: Instance }) {
  const mem = useMemoryOf(inst);
  const tags = [
    inst.pack,
    inst.server,
    ...(inst.features ?? []).map(
      (f) => ({ essentials: "Performance mods", shaders: "Shaders", hud: "HUD" })[f] ?? f,
    ),
  ].filter(Boolean) as string[];

  return (
    <article className="chunky relative flex flex-col overflow-hidden">
      <div className="relative flex h-36 items-end overflow-hidden p-5">
        <InstanceCover inst={inst} className="absolute inset-0" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgb(0_0_0/0.55))]" />
        <div className="relative grid size-16 place-items-center rounded-md bg-sunken shadow-[0_4px_0_var(--color-edge)]">
          <InstanceIcon icon={inst.icon} className="size-10" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t p-5">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-extrabold">{inst.name || "Untitled"}</h2>
          <p className="pixel-label mt-1">
            {inst.game_version} · {loaderLabel[inst.loader]} · {memory(mem)}
          </p>
        </div>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <li
                key={t}
                className="rounded-sm bg-sunken px-2 py-1 text-xs font-semibold text-muted-foreground"
              >
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
