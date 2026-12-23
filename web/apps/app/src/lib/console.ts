// The live console's reading of game output: each line's level, which lines a filter keeps
// and where a search matches. Plain functions over string arrays, so they stay fast at the
// console's 100,000 lines and are tested on their own (console.test.ts).

export type Level = "info" | "warn" | "error" | "debug";
export const LEVELS: Level[] = ["info", "warn", "error", "debug"];

const TAGGED = /[[/](INFO|WARN|WARNING|ERROR|FATAL|SEVERE|DEBUG|TRACE)\]/;
/** Lines that carry on the one before: stack frames, "Caused by", "... 12 more". */
const CONTINUATION = /^(\s+at |\s*\.\.\. \d+ more|Caused by: |\s*Suppressed: |\t)/;
const EXCEPTION = /^[\w$.]+(Exception|Error)(: |$)/;

/** A line's own level, or null when it doesn't say (a continuation or plain output). */
export function ownLevel(line: string): Level | null {
  const m = TAGGED.exec(line);
  if (m) {
    switch (m[1]) {
      case "WARN":
      case "WARNING":
        return "warn";
      case "ERROR":
      case "FATAL":
      case "SEVERE":
        return "error";
      case "DEBUG":
      case "TRACE":
        return "debug";
      default:
        return "info";
    }
  }
  return null;
}

/** Every line's level. Untagged lines (stack traces, plain prints) take the level of the
 *  line above, so a stack trace stays with its error; leading ones are info. */
export function levels(lines: readonly string[]): Level[] {
  const out = new Array<Level>(lines.length);
  let last: Level = "info";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const own = ownLevel(line);
    if (own) last = own;
    else if (EXCEPTION.test(line) && !CONTINUATION.test(line)) last = "error";
    out[i] = last;
  }
  return out;
}

/** One line's level as `levels` would give it, looking back at most `reach` lines: for
 *  colouring the few lines on screen without reading all of them. */
export function levelAt(lines: readonly string[], i: number, reach = 400): Level {
  for (let j = i; j >= 0 && j > i - reach; j--) {
    const line = lines[j] as string;
    const own = ownLevel(line);
    if (own) return own;
    if (EXCEPTION.test(line) && !CONTINUATION.test(line)) return "error";
  }
  return "info";
}

/** Indexes of the lines whose level is shown (all of them when every level is). */
export function visible(lines: readonly string[], shown: ReadonlySet<Level>): number[] {
  if (LEVELS.every((l) => shown.has(l))) return lines.map((_, i) => i);
  const lv = levels(lines);
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) if (shown.has(lv[i] as Level)) out.push(i);
  return out;
}

/** Positions (in `rows`) of the rows containing `query`, ignoring case. */
export function matches(
  lines: readonly string[],
  rows: readonly number[],
  query: string,
): number[] {
  const q = query.toLowerCase();
  if (!q) return [];
  const out: number[] = [];
  for (let r = 0; r < rows.length; r++)
    if ((lines[rows[r] as number] as string).toLowerCase().includes(q)) out.push(r);
  return out;
}

/** A line cut where `query` appears, for highlighting: [text, isMatch][]. */
export function splitMatches(line: string, query: string): [string, boolean][] {
  if (!query) return [[line, false]];
  const lower = line.toLowerCase();
  const q = query.toLowerCase();
  const out: [string, boolean][] = [];
  let at = 0;
  for (let i = lower.indexOf(q); i !== -1; i = lower.indexOf(q, at)) {
    if (i > at) out.push([line.slice(at, i), false]);
    out.push([line.slice(i, i + q.length), true]);
    at = i + q.length;
  }
  if (at < line.length) out.push([line.slice(at), false]);
  return out.length ? out : [[line, false]];
}

/** The rows a scrolled list draws: what's on screen plus a margin. */
export function windowed(
  count: number,
  rowHeight: number,
  scrollTop: number,
  viewHeight: number,
  overscan = 20,
): { start: number; end: number } {
  const first = Math.floor(scrollTop / rowHeight);
  const shown = Math.ceil(viewHeight / rowHeight);
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(count, first + shown + overscan),
  };
}
