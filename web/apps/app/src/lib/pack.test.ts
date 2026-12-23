import { describe, expect, it } from "vitest";
import {
  coreSwitchable,
  type SwoopAvailability,
  sourceOf,
  swoopAvailability,
  swoopLayerOf,
  swoopMissingNote,
} from "./pack";
import type { Instance } from "./swoop";

const base: Instance = {
  name: "x",
  game_version: "1.21.4",
  loader: "fabric",
  memory_mb: 2048,
  created: 0,
};

describe("sourceOf", () => {
  it("uses the stored source", () => {
    expect(sourceOf({ ...base, source: "import" })).toBe("import");
  });
  it("works it out for older instances", () => {
    expect(sourceOf({ ...base, pack: "FO 1.0" })).toBe("modrinth");
    expect(sourceOf({ ...base, loader: "vanilla" })).toBe("vanilla");
    expect(sourceOf({ ...base, features: ["essentials", "hud"] })).toBe("swoop");
    expect(sourceOf(base)).toBe("custom");
  });
});

describe("swoopLayerOf", () => {
  it("follows docs/instances.md defaults", () => {
    expect(swoopLayerOf({ ...base, source: "swoop" })).toBe("full");
    expect(swoopLayerOf({ ...base, source: "modrinth" })).toBe("core");
    expect(swoopLayerOf({ ...base, source: "custom" })).toBe("full");
    expect(swoopLayerOf({ ...base, loader: "vanilla" })).toBe("off");
    expect(swoopLayerOf({ ...base, loader: "neoforge", source: "modrinth" })).toBe("core");
    expect(swoopLayerOf({ ...base, loader: "forge", source: "custom" })).toBe("full");
  });
  it("keeps what the player set", () => {
    expect(swoopLayerOf({ ...base, source: "modrinth", swoop: "off" })).toBe("off");
  });
});

const yes: SwoopAvailability = { core: true, full: true, note: null };
const no: SwoopAvailability = {
  core: false,
  full: false,
  note: "Swoop isn't available for NeoForge 1.21.1 yet",
};

describe("coreSwitchable", () => {
  it("is offered on modpacks and custom instances wherever Core exists", () => {
    expect(coreSwitchable({ ...base, source: "modrinth" }, yes)).toBe(true);
    expect(coreSwitchable({ ...base, source: "custom", loader: "quilt" }, yes)).toBe(true);
    expect(coreSwitchable({ ...base, source: "modrinth", loader: "forge" }, yes)).toBe(true);
    expect(coreSwitchable({ ...base, source: "import", loader: "neoforge" }, yes)).toBe(true);
  });
  it("isn't offered where Core doesn't exist or isn't known yet", () => {
    expect(coreSwitchable({ ...base, source: "modrinth", loader: "neoforge" }, no)).toBe(false);
    expect(coreSwitchable({ ...base, source: "modrinth" }, null)).toBe(false);
    expect(coreSwitchable({ ...base, source: "modrinth" }, undefined)).toBe(false);
  });
  it("isn't offered on Swoop or vanilla instances", () => {
    expect(coreSwitchable({ ...base, source: "swoop" }, yes)).toBe(false);
    expect(coreSwitchable({ ...base, source: "vanilla", loader: "vanilla" }, yes)).toBe(false);
  });
});

describe("swoopMissingNote", () => {
  it("is silent where Swoop exists, on vanilla, and while unknown", () => {
    expect(swoopMissingNote({ game_version: "1.20.1", loader: "forge" }, yes)).toBeNull();
    expect(swoopMissingNote({ game_version: "1.20.1", loader: "vanilla" }, no)).toBeNull();
    expect(swoopMissingNote({ game_version: "1.21.1", loader: "neoforge" }, null)).toBeNull();
  });
  it("uses the launcher's note, else names the loader and version", () => {
    expect(swoopMissingNote({ game_version: "1.21.1", loader: "neoforge" }, no)).toBe(
      "Swoop isn't available for NeoForge 1.21.1 yet",
    );
    expect(
      swoopMissingNote({ game_version: "1.21.4", loader: "fabric" }, { core: false, full: false }),
    ).toBe("Swoop isn't available for Fabric 1.21.4 yet");
  });
});

describe("swoopAvailability (browser preview)", () => {
  it("has Swoop where the launcher ships it, Forge-style loaders included", async () => {
    for (const [game, loader] of [
      ["1.8.9", "legacy-fabric"],
      ["1.8.9", "forge"],
      ["1.20.1", "fabric"],
      ["1.20.1", "quilt"],
      ["1.20.1", "forge"],
      ["26.4", "neoforge"],
      ["26.4.1", "fabric"],
    ] as const) {
      expect(await swoopAvailability(game, loader)).toMatchObject({ core: true, full: true });
    }
  });
  it("explains where it doesn't", async () => {
    expect(await swoopAvailability("1.21.1", "neoforge")).toMatchObject({
      core: false,
      note: "Swoop isn't available for NeoForge 1.21.1 yet",
    });
    expect((await swoopAvailability("1.20.1", "vanilla"))?.core).toBe(false);
  });
});
