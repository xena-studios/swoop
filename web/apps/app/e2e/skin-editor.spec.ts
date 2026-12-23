// The skin editor's first save, on the fake backend: ⌘S held down saves a new skin once, and
// moving to the saved skin's page keeps the editor (and its undo history) as it was.
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

test("⌘S saves a new skin once and keeps the editor open", async ({ page }) => {
  await page.goto("/#/wardrobe/new");
  await settle(page);
  await page.getByRole("button", { name: /Blank/ }).click();
  const layout = page.getByLabel(/Skin layout/);
  const box = await layout.first().boundingBox();
  if (!box) throw new Error("no skin layout");
  // The head's front: pixels 8 to 15 across and down.
  await page.mouse.click(box.x + (box.width * 10.5) / 64, box.y + (box.height * 10.5) / 64);
  const undo = page.getByRole("button", { name: "Undo" });
  await expect(undo).toBeEnabled();
  await undo.evaluate((el) => el.setAttribute("data-mark", ""));

  // A held key repeats; the first save is still on its way when the next ones come.
  await page.keyboard.down("ControlOrMeta");
  await page.keyboard.press("s");
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++)
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "s", metaKey: true, ctrlKey: true, repeat: true }),
      );
  });
  await page.keyboard.press("s");
  await page.keyboard.up("ControlOrMeta");

  await expect(page).toHaveURL(/#\/wardrobe\/edit\//);
  // The same editor: the Undo button marked before saving is still there.
  await expect(page.locator("[data-mark]")).toHaveCount(1);
  await expect(undo).toBeEnabled();
  const saved = await page.evaluate(async () => {
    const { skinsFake } = await import("/src/lib/skins-fake.ts");
    const library = (await skinsFake("skins_list", {})) as { skins: { source: string }[] };
    return library.skins.filter((s) => s.source === "editor").length;
  });
  expect(saved).toBe(1);
});
