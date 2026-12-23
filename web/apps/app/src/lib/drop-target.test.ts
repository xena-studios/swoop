import { describe, expect, it, vi } from "vitest";
import { claimDrops, describeDrop, dropFor, dropTarget, importTarget } from "./drop-target";

describe("files dropped on the window", () => {
  it("import modpacks when no screen claims them", () => {
    expect(dropFor(["/a/pack.mrpack"])).toBe(importTarget);
    expect(dropFor(["/a/Pack.ZIP"])).toBe(importTarget);
    expect(dropFor(["/a/skin.png"])).toBeNull();
    expect(describeDrop(["/a/pack.mrpack"])).toBe("Drop to import this Modrinth pack");
    expect(describeDrop(["/a/pack.zip"])).toMatch(/CurseForge, Prism or MultiMC/);
    expect(describeDrop(["/a/skin.png"])).toBe("Swoop can't open these files here");
  });

  it("go to the screen that claims them first, and to the import when it doesn't want them", () => {
    const drop = vi.fn();
    const release = claimDrops({
      label: "Drop .jar files to add them",
      accepts: (p) => p.some((x) => x.endsWith(".jar")),
      drop,
    });
    const target = dropTarget();
    expect(target.label).toBe("Drop .jar files to add them");
    expect(target.accepts(["/m/sodium.jar"])).toBe(true);
    target.drop(["/m/sodium.jar"]);
    expect(drop).toHaveBeenCalledWith(["/m/sodium.jar"]);
    expect(dropFor(["/a/pack.mrpack"])).toBe(importTarget);
    expect(target.accepts(["/a/notes.txt"])).toBe(false);
    release();
    expect(dropTarget().label).toBe(importTarget.label);
  });

  it("hand drops back to the screen when a part of it lets go", () => {
    const zip = (p: string[]) => p.some((x) => x.endsWith(".zip"));
    const releaseWorlds = claimDrops({ label: "worlds", accepts: zip, drop: () => {} });
    const releasePacks = claimDrops({ label: "data packs", accepts: zip, drop: () => {} });
    expect(dropTarget().label).toBe("data packs");
    releasePacks();
    expect(dropTarget().label).toBe("worlds");
    releaseWorlds();
    expect(dropTarget().label).toBe(importTarget.label);
  });
});
