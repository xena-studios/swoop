// Reads a _headers file and works out the headers a path gets, the way Cloudflare's static
// assets do it: every matching rule in file order; a rule's `! Name` lines remove the header
// first, then its values are set, and a header an earlier rule already set gets the new value
// joined on with a comma (for a CSP, that's two policies, both enforced).
import { readFileSync } from "node:fs";

export interface Rule {
  pattern: string;
  set: [string, string][];
  unset: string[];
}

export function parseHeaders(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      rules.push({ pattern: line.trim(), set: [], unset: [] });
      continue;
    }
    const rule = rules.at(-1);
    if (!rule) throw new Error(`_headers: "${line}" comes before any path`);
    const body = line.trim();
    if (body.startsWith("!")) {
      rule.unset.push(body.slice(1).trim().toLowerCase());
    } else {
      const colon = body.indexOf(":");
      if (colon < 1) throw new Error(`_headers: "${line}" isn't "Name: value"`);
      rule.set.push([body.slice(0, colon).trim().toLowerCase(), body.slice(colon + 1).trim()]);
    }
  }
  return rules;
}

function matches(pattern: string, path: string): boolean {
  const re = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:[a-z]\w*/gi, "[^/]+"))
    .join(".*");
  return new RegExp(`^${re}$`).test(path);
}

export function headersFor(rules: Rule[], path: string): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<string>();
  for (const rule of rules) {
    if (!matches(rule.pattern, path)) continue;
    for (const name of rule.unset) out.delete(name);
    for (const [name, value] of rule.set) {
      const before = out.get(name);
      out.set(name, seen.has(name) && before !== undefined ? `${before}, ${value}` : value);
      seen.add(name);
    }
  }
  return out;
}

/** The built site's rules (dist/_headers, placeholders filled in by scripts/postbuild.mjs). */
export function builtRules(): Rule[] {
  return parseHeaders(readFileSync(new URL("../dist/_headers", import.meta.url), "utf8"));
}

/** One CSP's directives, by name. */
export function directives(policy: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const d of policy.split(";")) {
    const [name, ...values] = d.trim().split(/\s+/);
    if (name) out.set(name.toLowerCase(), values);
  }
  return out;
}
