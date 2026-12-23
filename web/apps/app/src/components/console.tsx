// The game's live output on the dark terminal surface. Follows new lines until you scroll
// up (or press Pause), then waits with "Jump to latest". Search highlights every match and
// steps through them; the level buttons filter; Wrap, Copy and Clear do what they say.
// Only the lines on screen are drawn, so the 100,000 the console keeps stay fast. With
// wrapping on, line heights vary, so it draws the newest WRAP_ROWS (or those around the
// current match) and says how many it left out.
import {
  ArrowDown,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  Pause,
  Play,
  Search,
  WrapText,
} from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  LEVELS,
  type Level,
  levelAt,
  matches,
  splitMatches,
  visible,
  windowed,
} from "@/lib/console";
import { clearLog } from "@/lib/live";

const ROW = 20; // px: text-xs with leading-5
const WRAP_ROWS = 3000;
const WRAP_KEY = "swoop.console.wrap";

const LEVEL_LABEL: Record<Level, string> = {
  info: "Info",
  warn: "Warnings",
  error: "Errors",
  debug: "Debug",
};

const LEVEL_CLASS: Record<Level, string> = {
  info: "",
  warn: "text-warn-text",
  error: "text-danger-text",
  debug: "text-terminal-dim",
};

function savedWrap(): boolean {
  try {
    return localStorage.getItem(WRAP_KEY) === "on";
  } catch {
    return false;
  }
}

export function Console({
  instance,
  lines,
  received = lines.length,
  className,
}: {
  /** Whose output this is (for Clear). */
  instance: string;
  lines: string[];
  /** Lines received in all (they keep counting once old ones drop off), for "N new". */
  received?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const [follow, setFollow] = useState(true);
  /** Lines when following stopped, to say how many arrived since. */
  const [pausedAt, setPausedAt] = useState(0);
  const ours = useRef(false); // the next scroll event is one we made
  const [wrap, setWrapState] = useState(savedWrap);
  const [shown, setShown] = useState<Set<Level>>(() => new Set(LEVELS));
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());
  const [current, setCurrent] = useState(0);
  const [hasSelection, setHasSelection] = useState(false);
  const [view, setView] = useState({ top: 0, height: 400 });

  const setWrap = (on: boolean) => {
    setWrapState(on);
    try {
      localStorage.setItem(WRAP_KEY, on ? "on" : "off");
    } catch {}
  };

  const rows = useMemo(() => visible(lines, shown), [lines, shown]);
  const hits = useMemo(() => matches(lines, rows, deferredQuery), [lines, rows, deferredQuery]);
  const currentHit = hits.length ? Math.min(current, hits.length - 1) : -1;
  const target = currentHit >= 0 ? (hits[currentHit] as number) : null;

  // Wrapped: a slice of rows, the newest, or the ones around the match being looked at.
  const slice = useMemo(() => {
    if (!wrap || rows.length <= WRAP_ROWS) return { from: 0, to: rows.length };
    if (target !== null && !follow && target < rows.length - WRAP_ROWS) {
      const from = Math.max(0, target - WRAP_ROWS / 2);
      return { from, to: Math.min(rows.length, from + WRAP_ROWS) };
    }
    return { from: rows.length - WRAP_ROWS, to: rows.length };
  }, [wrap, rows.length, target, follow]);

  const range = wrap
    ? { start: slice.from, end: slice.to }
    : windowed(rows.length, ROW, view.top, view.height);

  /** Scroll the box ourselves (so onScroll doesn't read it as the reader leaving the end). */
  const scrollBox = useCallback((top: number) => {
    const el = box.current;
    if (!el) return;
    const to = Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight));
    if (Math.abs(el.scrollTop - to) < 1) return;
    ours.current = true;
    el.scrollTop = to;
    // Draw the rows there before the browser paints, not after its scroll event.
    setView({ top: el.scrollTop, height: el.clientHeight });
  }, []);
  const scrollToEnd = useCallback(() => scrollBox(Number.MAX_SAFE_INTEGER), [scrollBox]);

  // Follow new output.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the rows change
  useLayoutEffect(() => {
    if (follow) scrollToEnd();
  }, [rows, follow, wrap, scrollToEnd]);

  // Bring the current match into view.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || target === null) return;
    if (wrap) {
      // Not scrollIntoView: that scrolls the page too.
      const row = el.querySelector<HTMLElement>(`[data-row="${target}"]`);
      if (row) scrollBox(row.offsetTop - el.clientHeight / 2);
    } else {
      const top = target * ROW;
      if (top < el.scrollTop || top + ROW > el.scrollTop + el.clientHeight)
        scrollBox(top - el.clientHeight / 2);
    }
  }, [target, wrap, scrollBox]);

  // Track the visible window and whether the reader left the bottom.
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    setView({ top: el.scrollTop, height: el.clientHeight });
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < ROW;
    if (ours.current) {
      ours.current = false;
      return;
    }
    if (atEnd && !follow) setFollow(true);
    else if (!atEnd && follow) {
      setFollow(false);
      setPausedAt(received);
    }
  };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView({ top: el.scrollTop, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // "Copy selection" when text in the console is selected.
  useEffect(() => {
    const check = () => {
      const s = document.getSelection();
      setHasSelection(
        Boolean(s && !s.isCollapsed && box.current?.contains(s.anchorNode) && s.toString().trim()),
      );
    };
    document.addEventListener("selectionchange", check);
    return () => document.removeEventListener("selectionchange", check);
  }, []);

  const pause = () => {
    setFollow(false);
    setPausedAt(received);
  };
  const jump = () => {
    setFollow(true);
    setCurrent(0);
    scrollToEnd();
  };
  const step = (by: number) => {
    if (!hits.length) return;
    setFollow(false);
    setPausedAt(received);
    setCurrent((c) => (Math.min(c, hits.length - 1) + by + hits.length) % hits.length);
  };
  const copy = async () => {
    const text = hasSelection
      ? (document.getSelection()?.toString() ?? "")
      : rows.map((r) => lines[r]).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success(hasSelection ? "Copied the selection" : `Copied ${rows.length} lines`);
    } catch {
      toast.error("Couldn't copy");
    }
  };
  const toggleLevel = (l: Level) => {
    const next = new Set(shown);
    if (next.has(l)) next.delete(l);
    else next.add(l);
    setShown(next);
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation();
      setQuery("");
    }
  };
  const onBoxKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      searchBox.current?.focus();
    } else if (e.key === "End" && !e.shiftKey) {
      e.preventDefault();
      jump();
    }
  };

  const newSince = Math.max(0, received - pausedAt);
  const hiddenBefore = wrap ? slice.from : 0;
  const hiddenAfter = wrap ? rows.length - slice.to : 0;

  const drawn: ReactNode[] = [];
  for (let r = range.start; r < range.end; r++) {
    const i = rows[r] as number;
    const line = lines[i] as string;
    const isCurrent = r === target;
    drawn.push(
      <div
        key={i}
        data-row={r}
        className={cn(
          wrap ? "break-all whitespace-pre-wrap" : "h-5 whitespace-pre",
          LEVEL_CLASS[levelAt(lines, i)],
          isCurrent && "bg-terminal-rule",
        )}
      >
        {deferredQuery
          ? splitMatches(line, deferredQuery).map(([text, hit], k) =>
              hit ? (
                <mark
                  // biome-ignore lint/suspicious/noArrayIndexKey: parts of one line, in order
                  key={k}
                  className={cn(
                    "rounded-[2px] text-inherit",
                    isCurrent ? "bg-warn text-terminal" : "bg-warn/35",
                  )}
                >
                  {text}
                </mark>
              ) : (
                text
              ),
            )
          : line || " "}
      </div>,
    );
  }

  return (
    <div className={cn("flex min-h-0 flex-col gap-2.5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchBox}
            aria-label="Search the console"
            placeholder="Search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCurrent(0);
            }}
            onKeyDown={onSearchKey}
            className="h-9 pr-24 pl-9"
          />
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5">
            <span
              aria-live="polite"
              className="px-1 font-mono text-[0.6875rem] text-muted-foreground tabular-nums"
            >
              {deferredQuery ? (hits.length ? `${currentHit + 1}/${hits.length}` : "0/0") : ""}
            </span>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-7"
              aria-label="Previous match"
              disabled={!hits.length}
              onClick={() => step(-1)}
            >
              <ChevronUp />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-7"
              aria-label="Next match"
              disabled={!hits.length}
              onClick={() => step(1)}
            >
              <ChevronDown />
            </Button>
          </div>
        </div>
        <fieldset className="flex gap-1 rounded-md bg-sunken p-1">
          <legend className="sr-only">Show levels</legend>
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={shown.has(l)}
              onClick={() => toggleLevel(l)}
              className={cn(
                "rounded-sm px-2.5 py-1 text-xs font-bold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
                shown.has(l)
                  ? "bg-brand text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {LEVEL_LABEL[l]}
            </button>
          ))}
        </fieldset>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={!follow}
            onClick={() => (follow ? pause() : jump())}
          >
            {follow ? <Pause /> : <Play />} {follow ? "Pause" : "Resume"}
          </Button>
          <Button size="sm" variant="secondary" aria-pressed={wrap} onClick={() => setWrap(!wrap)}>
            <WrapText /> Wrap
          </Button>
          <Button size="sm" variant="secondary" onClick={copy} disabled={!rows.length}>
            <Copy /> {hasSelection ? "Copy selection" : "Copy all"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clearLog(instance);
              setQuery("");
              jump();
            }}
            disabled={!lines.length}
          >
            <Eraser /> Clear
          </Button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={box}
          role="log"
          aria-label="Game output"
          aria-live="off"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the keyboard can scroll it
          tabIndex={0}
          onScroll={onScroll}
          onKeyDown={onBoxKey}
          className="selectable relative h-full overflow-auto rounded-lg bg-terminal p-4 font-mono text-xs leading-5 text-terminal-text outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          {lines.length === 0 ? (
            <p className="text-terminal-dim">The game's log shows here once it starts.</p>
          ) : rows.length === 0 ? (
            <p className="text-terminal-dim">No lines at the levels you picked.</p>
          ) : wrap ? (
            <>
              {hiddenBefore > 0 && (
                <p className="mb-2 text-terminal-dim">
                  {hiddenBefore.toLocaleString()} older lines hidden. Turn off Wrap to scroll
                  through all of them.
                </p>
              )}
              {drawn}
              {hiddenAfter > 0 && (
                <p className="mt-2 text-terminal-dim">
                  {hiddenAfter.toLocaleString()} newer lines hidden.
                </p>
              )}
            </>
          ) : (
            <div className="relative w-max min-w-full" style={{ height: rows.length * ROW }}>
              <div className="absolute inset-x-0" style={{ top: range.start * ROW }}>
                {drawn}
              </div>
            </div>
          )}
        </div>
        {!follow && lines.length > 0 && (
          <Button
            size="sm"
            onClick={jump}
            className="absolute right-4 bottom-4 shadow-[0_4px_0_var(--color-brand-edge)]"
          >
            <ArrowDown /> Jump to latest
            {newSince > 0 ? ` (${newSince.toLocaleString()} new)` : ""}
          </Button>
        )}
      </div>
    </div>
  );
}

/** A saved log on the same terminal surface, drawn like the console: one row per line and
 *  only the rows on screen, so a log of any length scrolls smoothly. Lines are coloured by
 *  level the same way. */
export function LogLines({
  lines,
  label,
  empty,
  className,
}: {
  lines: readonly string[];
  label: string;
  /** Said when there are no lines. */
  empty: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 384 });
  const measure = useCallback(() => {
    const el = box.current;
    if (el) setView({ top: el.scrollTop, height: el.clientHeight });
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  const range = windowed(lines.length, ROW, view.top, view.height);
  const drawn: ReactNode[] = [];
  for (let i = range.start; i < range.end; i++) {
    const line = lines[i] as string;
    drawn.push(
      <div key={i} className={cn("h-5 whitespace-pre", LEVEL_CLASS[levelAt(lines, i)])}>
        {line || " "}
      </div>,
    );
  }
  return (
    <div
      ref={box}
      role="log"
      aria-live="off"
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the keyboard can scroll it
      tabIndex={0}
      onScroll={measure}
      className={cn(
        "selectable h-96 overflow-auto rounded-lg bg-terminal p-3 font-mono text-xs leading-5 text-terminal-text outline-none focus-visible:ring-3 focus-visible:ring-ring/45",
        className,
      )}
    >
      {lines.length === 0 ? (
        <p className="text-terminal-dim">{empty}</p>
      ) : (
        <div className="relative w-max min-w-full" style={{ height: lines.length * ROW }}>
          <div className="absolute inset-x-0" style={{ top: range.start * ROW }}>
            {drawn}
          </div>
        </div>
      )}
    </div>
  );
}
