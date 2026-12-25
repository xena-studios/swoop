import { Upload } from "lucide-react";
import { useRef } from "react";
import { InstanceIcon } from "@/components/pixel";
import { cn } from "@/lib/cn";
import { ICON_IDS, ICONS } from "@/lib/icons";
import { call, type Instance } from "@/lib/swoop";

/** An instance's icon: what it is (its modpack's, Swoop's or its loader's), one of Swoop's pixel
 *  icons, or an image of the player's own (shrunk to a 64×64 PNG). Used by the creator and Edit
 *  instance. */
export function IconPicker({
  inst,
  own,
  icon,
  onIcon,
  size = "md",
}: {
  inst: Instance;
  /** The modpack's own icon, when it has one. */
  own?: string | null;
  /** Null: the instance's own. */
  icon: string | null;
  onIcon: (icon: string | null) => void;
  size?: "sm" | "md";
}) {
  const upload = useRef<HTMLInputElement>(null);
  const tile = size === "sm" ? "size-11" : "size-14";
  const art = size === "sm" ? "size-6" : "size-8";
  const auto = own ?? null;
  const uploaded = Boolean(icon?.startsWith("data:")) && icon !== auto;
  const choices = [
    { id: auto, label: "Its own icon" },
    ...ICON_IDS.map((id) => ({ id, label: ICONS[id]?.label })),
  ];
  return (
    <div className="flex flex-wrap gap-2.5">
      {choices.map(({ id, label }) => (
        <button
          key={id === auto ? "own" : id}
          type="button"
          aria-label={label}
          aria-pressed={icon === id}
          onClick={() => onIcon(id)}
          className={cn(
            tile,
            "press grid place-items-center rounded-md outline-none transition-[background-color,translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none",
            icon === id
              ? "bg-primary shadow-[0_4px_0_var(--color-brand-edge)]"
              : "bg-sunken shadow-[0_4px_0_var(--color-edge)] hover:bg-muted",
          )}
        >
          <InstanceIcon inst={{ ...inst, icon: id }} className={art} />
        </button>
      ))}
      <button
        type="button"
        aria-label="Upload an icon"
        aria-pressed={uploaded}
        onClick={() => upload.current?.click()}
        className={cn(
          tile,
          "grid place-items-center rounded-md outline-none transition-[background-color] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45",
          uploaded
            ? "bg-primary shadow-[0_4px_0_var(--color-brand-edge)]"
            : "bg-sunken shadow-[0_4px_0_var(--color-edge)] hover:bg-muted",
        )}
      >
        {uploaded ? (
          <InstanceIcon inst={{ ...inst, icon }} className={size === "sm" ? "size-7" : "size-9"} />
        ) : (
          <Upload className="size-5 text-muted-foreground" />
        )}
      </button>
      <input
        ref={upload}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onIcon(await toIcon(f));
        }}
      />
    </div>
  );
}

/** Shrinks a picked image to a 64×64 PNG (pixel art stays crisp). */
export async function toIcon(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas to draw the icon on");
  ctx.imageSmoothingEnabled = bitmap.width > 64;
  ctx.imageSmoothingQuality = "high";
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    64,
    64,
  );
  return canvas.toDataURL("image/png");
}

const PACK_ICON_MS = 6000;

/** A modpack's icon, kept with the instance so it shows offline too. Null when it can't be had:
 *  an icon is never worth stopping an install for. */
export async function packIcon(url: string): Promise<string | null> {
  const load = async () => {
    const bytes = await call("pack_icon", { url });
    return toIcon(new Blob([bytes]));
  };
  const late = new Promise<null>((r) => setTimeout(() => r(null), PACK_ICON_MS));
  return Promise.race([load().catch(() => null), late]);
}
