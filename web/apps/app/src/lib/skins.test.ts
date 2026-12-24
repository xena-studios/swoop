import { describe, expect, it } from "vitest";
import { skinsFake } from "./fake/skins";
import { isValidUsername, nameFromFile } from "./skins";

describe("skins helpers", () => {
  it("names skins from file names", () => {
    expect(nameFromFile("cool_skin (1).png")).toBe("cool skin");
    expect(nameFromFile("Steve-Remix.PNG")).toBe("Steve Remix");
    expect(nameFromFile(".png")).toBe("Skin");
    expect(nameFromFile(`${"a".repeat(80)}.png`)).toHaveLength(48);
  });

  it("checks Minecraft usernames", () => {
    expect(isValidUsername("Notch")).toBe(true);
    expect(isValidUsername("a_b_9")).toBe(true);
    expect(isValidUsername("")).toBe(false);
    expect(isValidUsername("way_too_long_name_x")).toBe(false);
    expect(isValidUsername("bad name")).toBe(false);
  });
});

describe("fake wardrobe", () => {
  it("adds, renames, selects and deletes", async () => {
    const lib0 = (await skinsFake("skins_list", {})) as { skins: { id: string }[] };
    const added = (await skinsFake("skins_add_username", { username: "Someone" })) as {
      id: string;
      name: string;
    };
    expect(added.name).toBe("Someone");
    const renamed = (await skinsFake("skins_update", { id: added.id, name: "  New  " })) as {
      name: string;
    };
    expect(renamed.name).toBe("New");
    await skinsFake("skins_select", { id: added.id });
    const lib1 = (await skinsFake("skins_list", {})) as { skins: unknown[]; selected: string };
    expect(lib1.skins).toHaveLength(lib0.skins.length + 1);
    expect(lib1.selected).toBe(added.id);
    await skinsFake("skins_delete", { id: added.id });
    const lib2 = (await skinsFake("skins_list", {})) as { selected: string | null };
    expect(lib2.selected).toBeNull();
    await expect(skinsFake("skins_add_username", { username: "nobody" })).rejects.toThrow(
      /No Minecraft player/,
    );
  });
});
