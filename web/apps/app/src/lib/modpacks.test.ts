import { describe, expect, it } from "vitest";
import {
  curseforgeProblem,
  defaultVersion,
  files,
  loaderOf,
  needsCurseforgeKey,
  PROVIDERS,
  type ProviderVersion,
  providerInfo,
} from "./modpacks";

const v = (id: string, stable: boolean): ProviderVersion => ({
  id,
  name: id,
  game: "1.20.1",
  loader: "forge",
  stable,
  released: null,
});

describe("modpack sites", () => {
  it("offers Modrinth first, then the others", () => {
    expect(PROVIDERS.map((p) => p.id)).toEqual([
      "modrinth",
      "curseforge",
      "ftb",
      "atlauncher",
      "technic",
    ]);
    expect(providerInfo("ftb").label).toBe("FTB");
  });

  it("picks the newest stable version first", () => {
    expect(defaultVersion([v("3-beta", false), v("2", true), v("1", true)])?.id).toBe("2");
    expect(defaultVersion([v("b", false)])?.id).toBe("b");
    expect(defaultVersion([])).toBeUndefined();
  });

  it("only offers another try when it's an outage", () => {
    const missing = new Error("CURSEFORGE_KEY: CurseForge isn't available in Swoop yet");
    expect(needsCurseforgeKey(missing)).toBe(true);
    expect(curseforgeProblem(missing)).toMatchObject({
      title: "CurseForge isn't available in Swoop yet",
      retry: false,
    });
    expect(
      curseforgeProblem(new Error("CURSEFORGE_KEY: CurseForge can't be reached right now")),
    ).toMatchObject({ title: "CurseForge can't be reached right now", retry: true });
  });

  it("knows the key error and loader names", () => {
    expect(
      needsCurseforgeKey(new Error("CURSEFORGE_KEY: CurseForge can't be reached right now")),
    ).toBe(true);
    expect(needsCurseforgeKey(new Error("CurseForge answered 500"))).toBe(false);
    expect(needsCurseforgeKey(null)).toBe(false);
    expect(loaderOf("NeoForge")).toBe("neoforge");
    expect(loaderOf("liteloader")).toBeNull();
    expect(loaderOf(null)).toBeNull();
    expect(files(1)).toBe("1 file");
    expect(files(3)).toBe("3 files");
  });
});
