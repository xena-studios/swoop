// prefers-reduced-motion: nothing moves on its own (background pans, staggers, shimmer) and
// screen changes don't slide.
import { expect, test } from "@playwright/test";
import { settle } from "./helpers";

for (const [label, path] of [
  ["Play", "/#/"],
  ["first run", "/?empty#/"],
  ["Library", "/#/instances/"],
  ["New instance", "/#/instances/new?step=version"],
  ["Discover", "/#/mods"],
  ["Wardrobe", "/#/wardrobe"],
  ["Host", "/#/host"],
] as const) {
  test(`${label}: no motion with reduced motion on`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await settle(page);
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        // Fades stay (styles.css, --calm-properties): a picture may still be fading in.
        .filter((a) => (a as CSSTransition).transitionProperty !== "opacity")
        .map((a) => {
          const t = a.effect?.getTiming();
          const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
          return {
            name: (a as CSSAnimation).animationName ?? a.constructor.name,
            duration: Number(t?.duration ?? 0),
            iterations: t?.iterations,
            target: target
              ? `${target.tagName.toLowerCase()}.${String(target.className).slice(0, 40)}`
              : "",
          };
        })
        // Anything that lasts or repeats; a 1 ms fade-out left by a library is not motion.
        .filter((a) => a.iterations === Number.POSITIVE_INFINITY || a.duration > 50),
    );
    expect(moving).toEqual([]);
  });
}
