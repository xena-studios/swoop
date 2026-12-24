import { describe, expect, it } from "vitest";
import { coverPictures } from "./art";
import {
  coverFor,
  familyOf,
  notesFromFeed,
  pictureFor,
  summarise,
  updateName,
  versionTitle,
} from "./covers";

describe("covers", () => {
  it("groups versions into families", () => {
    expect(familyOf("1.21.4")).toBe("1.21");
    expect(familyOf("1.21")).toBe("1.21");
    expect(familyOf("26.4.1")).toBe("26.4");
    expect(familyOf("1.8.9")).toBe("1.8");
    expect(familyOf("25w02a")).toBe("25w02a");
  });

  it("names updates and drops as plain text", () => {
    expect(updateName("1.21")).toBe("Tricky Trials");
    expect(updateName("1.21.4")).toBe("The Garden Awakens");
    expect(updateName("1.20.1")).toBe("Trails & Tales");
    expect(updateName("1.3.1")).toBeNull();
    expect(versionTitle("1.21")).toBe("1.21 · Tricky Trials");
    expect(versionTitle("1.3.1")).toBe("1.3.1");
  });

  it("has one bundled picture for every family from 1.0 to 26.4, and Snapshots", () => {
    const families = coverPictures.map((p) => p.family);
    const expected = [
      ...Array.from({ length: 22 }, (_, i) => `1.${i}`),
      "26.1",
      "26.2",
      "26.3",
      "26.4",
      "Snapshots",
    ];
    expect([...families].sort()).toEqual([...expected].sort());
    for (const p of coverPictures) {
      expect(p.src).toBeTruthy();
      expect(p.placeholder).toBeTruthy();
      expect(p.colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("gives each family its own picture, labelled with the version", () => {
    expect(coverFor("1.21.4").art?.family).toBe("1.21");
    expect(coverFor("1.21.4").title).toBe("1.21.4");
    expect(coverFor("1.8.9").art).toBe(coverFor("1.8").art);
    expect(coverFor("26.4.1").art?.family).toBe("26.4");
    expect(coverFor("Snapshots").art?.family).toBe("Snapshots");
    const all = new Set(Array.from({ length: 22 }, (_, i) => coverFor(`1.${i}`).art?.src));
    expect(all.size).toBe(22);
  });

  it("falls back to the nearest older family for families without a picture", () => {
    expect(pictureFor("26.9")?.family).toBe("26.4");
    expect(pictureFor("27.0")?.family).toBe("26.4");
    expect(pictureFor("1.22")?.family).toBe("1.21");
    // Older than every picture: the oldest one.
    expect(pictureFor("0.30")?.family).toBe("1.0");
    // Snapshot ids get the Snapshots picture; other ids without a number the oldest release's.
    expect(pictureFor("25w02a")?.family).toBe("Snapshots");
    expect(pictureFor("b1.7.3")?.family).toBe("1.0");
  });

  it("keeps one summary per family, preferring the family's own release", () => {
    const notes = notesFromFeed([
      { version: "1.21.4", type: "release", shortText: "x" },
      { version: "1.21", type: "release", shortText: "y" },
      { version: "1.21.1", type: "release", shortText: "z" },
      { version: "25w02a", type: "snapshot", shortText: "s" },
      { version: "26.4.1", type: "release", shortText: "d" },
      { version: "26.3", type: "release" },
    ]);
    expect(notes.get("1.21")).toBe("y");
    // No exact "26.4" entry: the newest of the family stands in.
    expect(notes.get("26.4")).toBe("d");
    expect(notes.has("25w02a")).toBe(false);
    expect(notes.has("26.3")).toBe(false);
  });

  it("decodes and trims feed summaries", () => {
    expect(summarise("Trails &#x26; Tales is here!\n\nChangelog\n- a")).toBe(
      "Trails & Tales is here!",
    );
    expect(summarise("Type &amp;lt;name&amp;gt; &lt;here&gt;")).toBe("Type &lt;name&gt; <here>");
  });
});
