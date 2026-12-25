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
    const moving = await page.evaluate(() => {
      // Colours and fades still ease (styles.css, --calm-properties); they aren't motion.
      const calm = getComputedStyle(document.documentElement)
        .getPropertyValue("--calm-properties")
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const isCalm = (property?: string) =>
        !!property &&
        calm.some(
          (c) => property === c || (c === "border-color" && /^border-.+-color$/.test(property)),
        );
      return (
        document
          .getAnimations()
          .filter((a) => a.playState === "running")
          .filter((a) => !isCalm((a as CSSTransition).transitionProperty))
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
          .filter((a) => a.iterations === Number.POSITIVE_INFINITY || a.duration > 50)
      );
    });
    expect(moving).toEqual([]);
  });
}
