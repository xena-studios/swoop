// Server console lines with their colours: ANSI escapes (what servers print to a terminal)
// and Minecraft's own § codes (what plugins put in messages), turned into styled runs.

export interface Run {
  text: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

/** Minecraft's 16 chat colours, by code. */
export const MC_COLORS: Record<string, string> = {
  "0": "#000000",
  "1": "#0000AA",
  "2": "#00AA00",
  "3": "#00AAAA",
  "4": "#AA0000",
  "5": "#AA00AA",
  "6": "#FFAA00",
  "7": "#AAAAAA",
  "8": "#555555",
  "9": "#5555FF",
  a: "#55FF55",
  b: "#55FFFF",
  c: "#FF5555",
  d: "#FF55FF",
  e: "#FFFF55",
  f: "#FFFFFF",
};

/** ANSI's 8 colours (30–37) and their bright versions (90–97), in Minecraft's palette. */
const ANSI = ["0", "4", "2", "6", "1", "5", "3", "7"];
const ANSI_BRIGHT = ["8", "c", "a", "e", "9", "d", "b", "f"];

type Style = Omit<Run, "text">;

export function parseLine(line: string): Run[] {
  const runs: Run[] = [];
  let style: Style = {};
  let text = "";
  const flush = () => {
    if (text) runs.push({ text, ...style });
    text = "";
  };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    // ESC [ params m
    if (ch === "\u001b" && line[i + 1] === "[") {
      const end = line.slice(i + 2).search(/[A-Za-z]/);
      if (end === -1) break;
      const final = line[i + 2 + end];
      if (final === "m") {
        flush();
        style = applySgr(
          style,
          line
            .slice(i + 2, i + 2 + end)
            .split(";")
            .map((n) => Number(n || 0)),
        );
      }
      i += 2 + end;
      continue;
    }
    if (ch === "§" && i + 1 < line.length) {
      const code = line[i + 1]?.toLowerCase() ?? "";
      flush();
      if (code in MC_COLORS) style = { color: MC_COLORS[code] };
      else if (code === "l") style = { ...style, bold: true };
      else if (code === "o") style = { ...style, italic: true };
      else if (code === "n") style = { ...style, underline: true };
      else if (code === "m") style = { ...style, strike: true };
      else if (code === "r") style = {};
      i += 1;
      continue;
    }
    text += ch;
  }
  flush();
  return runs;
}

function applySgr(style: Style, codes: number[]): Style {
  let s = { ...style };
  for (let k = 0; k < codes.length; k++) {
    const c = codes[k] ?? 0;
    if (c === 0) s = {};
    else if (c === 1) s.bold = true;
    else if (c === 3) s.italic = true;
    else if (c === 4) s.underline = true;
    else if (c === 9) s.strike = true;
    else if (c === 22) s.bold = false;
    else if (c === 39) s.color = undefined;
    else if (c >= 30 && c <= 37) s.color = MC_COLORS[ANSI[c - 30] ?? "f"];
    else if (c >= 90 && c <= 97) s.color = MC_COLORS[ANSI_BRIGHT[c - 90] ?? "f"];
    else if (c === 38 && codes[k + 1] === 2) {
      const [r, g, b] = [codes[k + 2] ?? 0, codes[k + 3] ?? 0, codes[k + 4] ?? 0];
      s.color = `rgb(${r}, ${g}, ${b})`;
      k += 4;
    } else if (c === 38 && codes[k + 1] === 5) k += 2;
  }
  return s;
}
