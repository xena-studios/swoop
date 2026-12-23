import { Upload } from "lucide-react";
import { useRef } from "react";
import { InstanceIcon } from "@/components/pixel";
import { cn } from "@/lib/cn";
import { ICON_IDS, ICONS } from "@/lib/icons";

/** An instance's icon: one of Swoop's pixel icons, or an image of the player's own (shrunk to
 *  a 64×64 PNG). Used by the creator and Edit instance. */
export function IconPicker({
  icon,
  onIcon,
  size = "md",
}: {
  icon: string;
  onIcon: (icon: string) => void;
  size?: "sm" | "md";
}) {
  const upload = useRef<HTMLInputElement>(null);
  const tile = size === "sm" ? "size-11" : "size-14";
  const art = size === "sm" ? "size-6" : "size-8";
  const own = icon.startsWith("data:");
  return (
    <div className="flex flex-wrap gap-2.5">
      {ICON_IDS.map((id) => (
        <button
          key={id}
          type="button"
          aria-label={ICONS[id]?.label}
          aria-pressed={icon === id}
          onClick={() => onIcon(id)}
          className={cn(
            tile,
            "grid place-items-center rounded-md outline-none transition-[background-color,translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none",
            icon === id
              ? "bg-primary shadow-[0_4px_0_var(--color-brand-edge)]"
              : "bg-sunken shadow-[0_4px_0_var(--color-edge)] hover:bg-muted",
          )}
        >
          <InstanceIcon icon={id} className={art} />
        </button>
      ))}
      <button
        type="button"
        aria-label="Upload an icon"
        aria-pressed={own}
        onClick={() => upload.current?.click()}
        className={cn(
          tile,
          "grid place-items-center rounded-md outline-none transition-[background-color] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45",
          own
            ? "bg-primary shadow-[0_4px_0_var(--color-brand-edge)]"
            : "bg-sunken shadow-[0_4px_0_var(--color-edge)] hover:bg-muted",
        )}
      >
        {own ? (
          <InstanceIcon icon={icon} className={size === "sm" ? "size-7" : "size-9"} />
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
export async function toIcon(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "grass";
  ctx.imageSmoothingEnabled = bitmap.width > 64;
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
