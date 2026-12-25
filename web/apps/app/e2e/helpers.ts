import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** Wait for a screen to be ready to check. */
export async function settle(page: Page) {
  // Not "networkidle": Vite's dev server keeps a socket open.
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  // The splash has handed over to the app (lib/splash.ts).
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 15_000 });
  // The fake backend answers after a short delay; then entrance animations and skeletons.
  await page.waitForTimeout(1200);
}

/** An accessibility check of the page as it looks once nothing is moving: a dialog that's still
 *  fading in fails on contrast. Animations that never end (a spinner) don't count. */
export async function axe(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => null)),
    ),
  );
  return new AxeBuilder({ page });
}

/** Whether focusing the current element changes how it (or its nearest wrappers) looks: a ring,
 * an outline or a fill. Compared against the same element blurred. */
export async function focusIsVisible(page: Page) {
  return page.evaluate(async () => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return true; // past the last stop
    const chain = [el, el.parentElement, el.parentElement?.parentElement].filter(
      (x): x is HTMLElement => Boolean(x),
    );
    const look = () =>
      chain.map((x) => {
        const cs = getComputedStyle(x);
        return [
          cs.boxShadow,
          cs.outlineStyle,
          cs.outlineWidth,
          cs.backgroundColor,
          cs.borderColor,
        ].join("|");
      });
    const focused = look();
    el.blur();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const blurred = look();
    el.focus();
    return focused.some((v, i) => v !== blurred[i]);
  });
}
