// Errors say what happened and what to do, in one sentence, with a button when there's a fix
// (docs/ux-plan.md §4, rule 7). The launcher's messages are precise but technical; this maps the
// common ones to plain words and keeps the original underneath for anyone who wants it.

import { settingsHref } from "@/lib/settings-link";

export interface Explained {
  text: string;
  fix?: { label: string; to: string };
}

const RULES: { test: RegExp; text: string; fix?: Explained["fix"] }[] = [
  {
    test: /sign in first with the microsoft account/i,
    text: "Sign in with the Microsoft account that owns Minecraft first. After that you can play offline too.",
    fix: { label: "Sign in", to: settingsHref("account") },
  },
  {
    test: /not authenticated|invalid session|online[- ]mode|\b401\b|needs a (microsoft|premium) account/i,
    text: "This server needs a Microsoft account.",
    fix: { label: "Sign in", to: settingsHref("account") },
  },
  {
    test: /java.*(not found|couldn't run|failed to run|no such file)|no java/i,
    text: "Swoop couldn't run Java for this version.",
    fix: { label: "Open Java settings", to: settingsHref("java") },
  },
  {
    test: /dns|failed to lookup|timed out|connection (refused|reset)|network is unreachable|error sending request/i,
    text: "Swoop couldn't reach the internet to download what it needs. Check your connection and try again.",
  },
  {
    test: /no space left|disk (is )?full/i,
    text: "Your disk is full. Free some space and try again.",
  },
];

export function explain(message: string): Explained {
  for (const r of RULES) if (r.test.test(message)) return { text: r.text, fix: r.fix };
  return { text: message };
}

/** Why a Microsoft sign-in failed (crates/swoop-core msa.rs), as a heading and what to do. */
export function signInProblem(message: string): {
  title: string;
  hint: string;
  /** Swoop itself isn't allowed to sign anyone in yet: nothing the player does changes it. */
  waiting?: boolean;
} {
  const m = message.toLowerCase();
  if (/isn't configured|isn't approved|app review/.test(m))
    return {
      title: "Microsoft sign-in isn't available yet",
      hint: "Swoop is waiting for Mojang to approve it, so there's nothing to fix on your side. You can still look around and set up instances.",
      waiting: true,
    };
  if (/expired/.test(m))
    return { title: "The code expired", hint: "Sign in again to get a new code." };
  if (/declined/.test(m))
    return { title: "Sign-in was declined", hint: "Sign in again if that wasn't meant." };
  if (/doesn't own minecraft/.test(m))
    return {
      title: "This account doesn't own Minecraft",
      hint: "Sign in with the Microsoft account you bought Minecraft: Java Edition with.",
    };
  if (/rate-limited|\b429\b/.test(m))
    return { title: "Too many sign-ins", hint: "Wait a minute, then try again." };
  if (
    /dns|failed to lookup|timed out|connection (refused|reset)|network is unreachable|error sending request/.test(
      m,
    )
  )
    return {
      title: "Couldn't reach Microsoft",
      hint: "Check your internet connection and try again.",
    };
  return { title: "Couldn't sign in", hint: "Try again in a moment." };
}

/** A toast description: the plain sentence, a fix button, and the original in small print. */
export function ExplainedError({ message }: { message: string }) {
  const e = explain(message);
  return (
    <span className="flex flex-col gap-2">
      <span>{e.text}</span>
      {e.fix && (
        <a
          href={`#${e.fix.to}`}
          className="w-fit rounded-sm bg-primary px-2.5 py-1 text-xs font-extrabold text-primary-foreground shadow-[0_3px_0_var(--color-brand-edge)]"
        >
          {e.fix.label}
        </a>
      )}
      {e.text !== message && <span className="text-xs opacity-70 selectable">{message}</span>}
    </span>
  );
}
