// Files dropped on the window (app-shell.tsx listens for Tauri's drag-drop events). A screen
// can claim drops while it's open, like an instance's Content tab taking .jar files or the
// Wardrobe taking skin .png files, and say so in the drop overlay. What no screen takes and
// is a modpack goes to the existing import flows:
//   - a .mrpack opens the creator's Import step with it,
//   - a CurseForge, Prism or MultiMC .zip opens the Library's import dialog with its path.
export interface DropTarget {
  /** Shown in the overlay while files are dragged over the window. */
  label: string;
  /** Whether this target wants these paths. */
  accepts: (paths: string[]) => boolean;
  drop: (paths: string[]) => void;
}

// Claims stack up: a part of a screen (a world's data packs) can claim drops over the screen
// (its Worlds tab), and when it lets go the screen has them again.
let claims: DropTarget[] = [];
let current: DropTarget | null = null;

/** Claim drops until the returned function is called. */
export function claimDrops(target: DropTarget): () => void {
  claims = [...claims, target];
  current = target;
  return () => {
    claims = claims.filter((c) => c !== target);
    current = claims.at(-1) ?? null;
  };
}

const ext = (p: string) => p.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

/** Modpacks, imported wherever the window is. */
export const importTarget: DropTarget = {
  label: "Drop a modpack to import it",
  accepts: (paths) => paths.some((p) => ext(p) === "mrpack" || ext(p) === "zip"),
  drop: (paths) => {
    const mrpack = paths.find((p) => ext(p) === "mrpack");
    const zip = paths.find((p) => ext(p) === "zip");
    // The router imports screens that import this file: load it when it's needed.
    void import("@/router").then(({ router }) => {
      if (mrpack)
        void router.navigate({ to: "/instances/new", search: { step: "import", file: mrpack } });
      else if (zip) void router.navigate({ to: "/instances", search: { import: zip } });
    });
  },
};

/** What a drop of `paths` does, if anything: the screen's claim first, then importing. */
export function dropFor(paths: string[]): DropTarget | null {
  if (current?.accepts(paths)) return current;
  if (importTarget.accepts(paths)) return importTarget;
  return null;
}

/** The overlay's line for files being dragged: what will happen to them. */
export function describeDrop(paths: string[]): string {
  const target = dropFor(paths);
  if (target) return target === importTarget ? importLabel(paths) : target.label;
  return current ? current.label : "Swoop can't open these files here";
}

function importLabel(paths: string[]): string {
  if (paths.some((p) => ext(p) === "mrpack")) return "Drop to import this Modrinth pack";
  return "Drop to import this CurseForge, Prism or MultiMC pack";
}

/** The target the window's drop overlay uses: the screen's claim, else the import flows. The
 *  label is the screen's when it has one. */
export function dropTarget(): DropTarget {
  return {
    label: current?.label ?? importTarget.label,
    accepts: (paths) => dropFor(paths) !== null,
    drop: (paths) => dropFor(paths)?.drop(paths),
  };
}
