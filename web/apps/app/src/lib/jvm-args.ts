// Custom JVM arguments for an instance (Settings → Advanced): typed as one line, stored as
// a list (Instance.jvm_args), added after Swoop's own when the game starts.

/** Splits a line like a shell would: spaces separate, quotes keep spaces in. */
export function parseJvmArgs(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let has = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

/** The list back as one line, quoting arguments that have spaces. */
export function formatJvmArgs(args: string[]): string {
  return args.map((a) => (/\s/.test(a) || a === "" ? `"${a}"` : a)).join(" ");
}

export interface ArgCheck {
  /** Stops it saving: the game wouldn't start. */
  errors: string[];
  /** Saves, but worth knowing. */
  warnings: string[];
}

const GC = /^-XX:\+Use(\w+)GC$/;

export function checkJvmArgs(args: string[]): ArgCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notFlags = args.filter((a) => !a.startsWith("-"));
  if (notFlags.length)
    errors.push(`Each argument starts with "-". Check: ${notFlags.slice(0, 3).join(", ")}.`);
  const gcs = [...new Set(args.map((a) => a.match(GC)?.[1]).filter((g): g is string => !!g))];
  if (gcs.length > 1)
    errors.push(`Only one garbage collector can be on. These pick ${gcs.join(" and ")}.`);
  else if (gcs.length === 1)
    warnings.push(`Swoop leaves out its own garbage collector settings so ${gcs[0]}GC is used.`);
  if (args.some((a) => /^-Xmx/i.test(a))) warnings.push("-Xmx here replaces the memory slider.");
  if (args.some((a) => a === "-cp" || a === "-classpath" || a.startsWith("-Djava.library.path")))
    errors.push("Swoop sets the classpath and natives itself; these would break the launch.");
  return { errors, warnings };
}
