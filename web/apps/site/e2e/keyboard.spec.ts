// Keyboard and motion on the site: the skip link works, focus is always visible, and with
// reduced motion nothing animates on its own.
import { expect, test } from "@playwright/test";

test("the first Tab reaches 'Skip to content', which moves focus to the page", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  // The next Tab starts inside the main content, not back in the header.
  await page.keyboard.press("Tab");
  const inMain = await page.evaluate(() => Boolean(document.activeElement?.closest("#main, main")));
  expect(inMain).toBe(true);
});

for (const path of ["/", "/download/", "/news/", "/docs/"]) {
  test(`${path}: every focus stop is visible`, async ({ page }) => {
    await page.goto(path);
    const missing: string[] = [];
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const visible = await page.evaluate(async () => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return true;
        const look = () => {
          const cs = getComputedStyle(el);
          return [cs.boxShadow, cs.outlineStyle, cs.outlineWidth, cs.backgroundColor].join("|");
        };
        const focused = look();
        el.blur();
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        const blurred = look();
        el.focus();
        return focused !== blurred;
      });
      if (!visible) {
        missing.push(
          await page.evaluate(() => {
            const el = document.activeElement as HTMLElement;
            return `${el.tagName.toLowerCase()} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? ""}`;
          }),
        );
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  test(`${path}: nothing moves with reduced motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await page.waitForTimeout(500);
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .filter((a) => {
          const t = a.effect?.getTiming();
          return t?.iterations === Number.POSITIVE_INFINITY || Number(t?.duration ?? 0) > 50;
        })
        .map((a) => (a as CSSAnimation).animationName ?? "transition"),
    );
    expect(moving).toEqual([]);
  });
}
