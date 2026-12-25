import { useEffect, useRef, useState } from "react";
import { type Background, rotation } from "@/lib/art";
import { cn } from "@/lib/cn";
import { prefersCalm } from "@/lib/motion";
import { useAccent, useTheme } from "@/lib/theme";

const HOLD_MS = 12000;

const currentMode = (): "dark" | "light" =>
  typeof document !== "undefined" && document.documentElement.dataset.theme === "light"
    ? "light"
    : "dark";

/** Full-bleed scenery behind a screen: a slow push-in on each picture, crossfading to the
 *  next, under scrims that keep text readable. The scenes suit the accent and the light or
 *  dark mode (lib/art.ts `rotation`), and change with them.
 *  `pick` pins one picture (the creator ties it to the chosen version). Reduced motion: one
 *  still picture. */
export function Backdrop(props: { pick?: number; className?: string }) {
  const accent = useAccent();
  useTheme();
  const mode = currentMode();
  return <Scenes key={`${mode} ${accent}`} list={rotation(mode, accent)} {...props} />;
}

function Scenes({
  list,
  pick,
  className,
}: {
  list: Background[];
  pick?: number;
  className?: string;
}) {
  const [backgrounds] = useState(list);
  // A pinned picture shows at once on mount; only later changes cross-fade.
  const first = pick !== undefined && backgrounds.length ? pick % backgrounds.length : 0;
  const [index, setIndex] = useState(first);
  const [previous, setPrevious] = useState<number | null>(null);
  const shownRef = useRef(first);

  // Cycle the pictures: wait while the window is hidden, and only switch once the next
  // picture has loaded, so the blurred placeholder never flashes up mid-fade.
  useEffect(() => {
    if (pick !== undefined || backgrounds.length < 2 || prefersCalm()) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(advance, HOLD_MS);
    };
    const advance = () => {
      if (cancelled) return;
      if (document.hidden) {
        document.addEventListener("visibilitychange", schedule, { once: true });
        return;
      }
      const i = shownRef.current;
      const next = (i + 1) % backgrounds.length;
      const img = new Image();
      const go = () => {
        if (cancelled) return;
        shownRef.current = next;
        setPrevious(i);
        setIndex(next);
        schedule();
      };
      img.onload = go;
      img.onerror = go;
      img.src = backgrounds[next]?.src ?? "";
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [pick, backgrounds]);

  // Pinned pictures crossfade too.
  useEffect(() => {
    if (pick === undefined || !backgrounds.length) return;
    const i = shownRef.current;
    const next = pick % backgrounds.length;
    if (next === i) return;
    shownRef.current = next;
    setPrevious(i);
    setIndex(next);
  }, [pick, backgrounds]);

  const current = backgrounds[index];
  const before = previous !== null && previous !== index ? backgrounds[previous] : undefined;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden bg-background",
        className,
      )}
    >
      {!current ? (
        <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--swoop-raised),var(--swoop-bg))]" />
      ) : (
        <>
          {before && <Layer key={before.id} bg={before} drift={previous ?? 0} />}
          <Layer key={current.id} bg={current} drift={index} entering={before !== undefined} />
        </>
      )}
      {/* The scrims that keep text readable: up from the bottom, and in from the left. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--swoop-bg)_0%,color-mix(in_oklab,var(--swoop-bg)_78%,transparent)_32%,color-mix(in_oklab,var(--swoop-bg)_25%,transparent)_70%,color-mix(in_oklab,var(--swoop-bg)_45%,transparent)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklab,var(--swoop-bg)_80%,transparent)_0%,transparent_60%)]" />
    </div>
  );
}

/** One picture: its placeholder blurred at once, the full image fading in over it. */
const DRIFTS = ["ken-burns", "ken-burns-b", "ken-burns-c"];

function Layer({ bg, entering, drift }: { bg: Background; entering?: boolean; drift: number }) {
  const [loaded, setLoaded] = useState(false);
  const push = `${DRIFTS[drift % DRIFTS.length]} 26s cubic-bezier(0.33, 0, 0.2, 1) both`;
  return (
    <div
      className="absolute inset-0 will-change-transform"
      style={{
        // The slow push-in, plus (when it replaces another picture) a long, soft fade.
        animation: entering
          ? `${push}, backdrop-in 1800ms cubic-bezier(0.45, 0, 0.2, 1) both`
          : push,
      }}
    >
      <img
        src={bg.placeholder}
        alt=""
        className="absolute inset-0 size-full scale-110 object-cover blur-xl"
      />
      <img
        src={bg.src}
        alt=""
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={cn(
          "absolute inset-0 size-full object-cover transition-opacity duration-700 ease-out",
          loaded ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}
