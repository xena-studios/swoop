// The hourly cleanup, kept out of index.ts: the Worker's entry module may only export its
// handler (workerd treats every export there as an entrypoint and refuses constants).
import type { Env } from "./env.ts";
import { bucketsByWindow, LONGEST_WINDOW, now } from "./util.ts";

/** Audit rows are kept this many days. */
export const AUDIT_DAYS = 90;
/** Handled PayNow webhook ids, and checkouts nobody paid for, are kept this many days. */
export const WEBHOOK_DAYS = 30;

/** Hourly: drop expired challenges and sessions, finished rate-limit windows, audit rows
 *  past 90 days, handled webhook ids and unpaid checkouts past 30. Each step on its own, so one failing (logged
 *  as `cleanup failed`) doesn't stop the rest; it throws at the end if any did. */
export async function cleanup(env: Env): Promise<void> {
  const t = now();
  const db = env.DB;
  const steps: [string, D1PreparedStatement[]][] = [
    ["challenges", [db.prepare("DELETE FROM challenges WHERE expires_at < ?").bind(t)]],
    ["sessions", [db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t)]],
    ["audit", [db.prepare("DELETE FROM audit WHERE at < ?").bind(t - AUDIT_DAYS * 86400)]],
    [
      "webhook events",
      [
        db
          .prepare("DELETE FROM webhook_events WHERE received_at < ?")
          .bind(t - WEBHOOK_DAYS * 86400),
      ],
    ],
    [
      "unpaid checkouts",
      [
        db
          .prepare("DELETE FROM purchases WHERE order_id IS NULL AND created_at < ?")
          .bind(t - WEBHOOK_DAYS * 86400),
        db
          .prepare("DELETE FROM coin_purchases WHERE order_id IS NULL AND created_at < ?")
          .bind(t - WEBHOOK_DAYS * 86400),
      ],
    ],
    ["rate limits", rateLimitCleanup(db, t)],
  ];
  let failed = 0;
  for (const [what, statements] of steps) {
    try {
      await db.batch(statements);
    } catch (e) {
      failed++;
      console.error(`cleanup failed (${what}): ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (failed) throw new Error(`cleanup failed: ${failed} step(s)`);
}

/** Rate-limit rows go once their window has ended; buckets no limit names any more go after
 *  the longest window. */
function rateLimitCleanup(db: D1Database, t: number): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (const [length, buckets] of bucketsByWindow()) {
    out.push(
      db
        .prepare(
          `DELETE FROM rate_limits WHERE window <= ? AND substr(key, 1, instr(key, ':') - 1) IN (${buckets.map(() => "?").join(", ")})`,
        )
        .bind(t - length, ...buckets),
    );
  }
  out.push(db.prepare("DELETE FROM rate_limits WHERE window <= ?").bind(t - LONGEST_WINDOW));
  return out;
}
