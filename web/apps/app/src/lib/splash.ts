// From the splash to the launcher (index.html's #splash). Once the first screen has drawn, the
// bird dips and flies out to the right, and swoops in from the left edge onto the rail's logo
// while the app fades in behind it; where it lands it hands over to the real logo.
// Reduced motion: a short crossfade. Nothing waits on the animation: it starts as soon as the
// app is ready, and runs quicker when the app was ready at once.

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const FLIGHT_MS = 760;
const QUICK_MS = 560;
const CALM_MS = 180;
/** Ready this soon after the page started counts as at once. */
const AT_ONCE_MS = 350;

let started = false;
let resolveBooted: () => void = () => {};
/** Resolves when the app is on screen: entrances (lib/motion.ts) start their clocks then. */
export const booted = new Promise<void>((r) => {
  resolveBooted = r;
});

function done() {
  document.documentElement.classList.remove("booting");
  resolveBooted();
}

/** The angle (degrees) and vertical offset (px) an element's 2D transform puts it at. */
function current(el: Element): { angle: number; y: number } {
  const t = getComputedStyle(el).transform;
  if (!t || t === "none") return { angle: 0, y: 0 };
  const m = new DOMMatrixReadOnly(t);
  return { angle: (Math.atan2(m.b, m.a) * 180) / Math.PI, y: m.f };
}

/** Where in the flight the bird leaves on the right and comes back in on the left. */
const TURN = 0.4;

/** The flight as keyframes. The bird only ever flies the way it faces, to the right, and the
 *  logo is on the left: so it dips, climbs out over the right edge (`out` px away), and swoops
 *  in from the left edge (`edge` px from the logo) to land level on (x, y). */
function flight(
  from: { angle: number; y: number },
  to: { x: number; y: number; scale: number },
  out: number,
  edge: number,
): Keyframe[] {
  const at = (x: number, y: number, angle: number, scale: number) =>
    `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`;
  const size = to.scale;
  return [
    {
      offset: 0,
      transform: at(0, from.y, from.angle, 1),
      easing: "cubic-bezier(0.5, 0, 0.9, 0.6)",
    },
    { offset: 0.14, transform: at(out * 0.08, from.y + 26, 12, 1), easing: "ease-in" },
    { offset: TURN, transform: at(out, from.y - out * 0.3, -20, 1) },
    { offset: TURN, transform: at(to.x - edge, to.y - 40, 26, size), easing: "ease-out" },
    { offset: 0.72, transform: at(to.x - edge * 0.25, to.y + 7, -10, size), easing: "ease-out" },
    { offset: 1, transform: at(to.x, to.y, 0, size) },
  ];
}

/** Hand the splash over to the app. Safe to call more than once. */
export function handoffSplash() {
  if (started) return;
  started = true;
  const splash = document.getElementById("splash");
  const root = document.getElementById("root");
  const mark = splash?.querySelector<SVGSVGElement>("svg");
  if (!splash || !root || !mark || typeof root.animate !== "function") {
    splash?.remove();
    done();
    return;
  }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const quick = performance.now() < AT_ONCE_MS;

  // The rail's logo, if this screen has it on show.
  const slot = document.querySelector<HTMLElement>("[data-splash-target]");
  const logo = slot?.querySelector("svg");
  const to = logo?.getBoundingClientRect();

  if (calm || !slot || !logo || !to || to.width === 0) {
    const ms = calm ? CALM_MS : QUICK_MS;
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: EASE });
    done();
    splash
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: EASE, fill: "forwards" })
      .finished.then(
        () => splash.remove(),
        () => splash.remove(),
      );
    return;
  }

  // Stop the glide where it is, and fly from there.
  const from = current(mark);
  const size = mark.getBoundingClientRect();
  mark.style.animation = "none";
  const box = splash.getBoundingClientRect();
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const dx = to.left + to.width / 2 - cx;
  const dy = to.top + to.height / 2 - cy;
  // The splash mark is a fixed size (index.html); the rail's is smaller.
  const width = Number.parseFloat(getComputedStyle(mark).width) || size.width;
  const scale = to.width / width;
  const ms = quick ? QUICK_MS : FLIGHT_MS;
  slot.style.visibility = "hidden";
  root.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: ms * 0.7,
    easing: EASE,
  });
  done();
  const out = box.width / 2 + width;
  const edge = to.left + to.width * 1.5;
  const flown = mark.animate(flight(from, { x: dx, y: dy, scale }, out, edge), {
    duration: ms,
    fill: "forwards",
  });
  const land = () => {
    slot.style.visibility = "";
    splash.remove();
  };
  flown.finished.then(land, land);
}

/** Ready: the fonts are in and the first screen's data has come back (it shows filled in,
 *  not as skeletons), or a short while has passed, whichever is first. */
export function handoffWhenReady(isFetching: () => number, cap = 450) {
  if (started) return;
  const until = performance.now() + cap;
  let fontsIn = !document.fonts;
  void document.fonts?.ready.then(() => {
    fontsIn = true;
  });
  const check = () => {
    if (started) return;
    if ((fontsIn && isFetching() === 0) || performance.now() >= until) handoffSplash();
    else requestAnimationFrame(check);
  };
  // Give the first screen a frame to start its queries.
  requestAnimationFrame(() => requestAnimationFrame(check));
}
