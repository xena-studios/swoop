import { PlayerHead } from "@/components/pixel";
import { cn } from "@/lib/cn";
import type { PresenceState } from "@/lib/friends";

/** A friend's face with a small square for their state (the words beside it say the same,
 *  so it's never colour alone). From a skin texture when there is one (the stand-in),
 *  otherwise their real skin by UUID. */
export function FriendHead({
  uuid,
  skin,
  state,
  size = 40,
  ringClass = "ring-raised",
}: {
  uuid: string;
  skin?: string;
  state?: PresenceState;
  size?: number;
  /** The surface behind, so the square's ring cuts it out cleanly. */
  ringClass?: string;
}) {
  return (
    <span
      className="relative inline-block shrink-0 rounded-sm shadow-[0_3px_0_var(--color-edge)]"
      style={{ width: size, height: size }}
    >
      {skin ? (
        <span
          aria-hidden="true"
          className="block size-full overflow-hidden rounded-sm [image-rendering:pixelated]"
          style={{
            // The face (8,8) and the hat layer over it (40,8) of a 64×64 skin.
            backgroundImage: `url("${skin}"), url("${skin}")`,
            backgroundSize: `${size * 8}px ${size * 8}px`,
            backgroundPosition: `${-size * 5}px ${-size}px, ${-size}px ${-size}px`,
          }}
        />
      ) : (
        <PlayerHead uuid={uuid} className="size-full" />
      )}
      {state && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute -right-1 -bottom-1 size-3.5 rounded-[3px] ring-[3px]",
            ringClass,
            state === "in_game"
              ? "bg-primary"
              : state === "online"
                ? "bg-ok"
                : "bg-muted-foreground/45",
          )}
        />
      )}
    </span>
  );
}
