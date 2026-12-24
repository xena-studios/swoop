-- The badge becomes a choice, bans outlive an account, and refunds stay refunded. Only adds
-- tables and a column, so the Worker that's live keeps working while this is applied.

-- Whether other players' games may show this player as a Swoop user: off until they turn it
-- on. Takes the place of show_badge (on by default, so nobody had chosen it), which nothing
-- reads any more.
ALTER TABLE players ADD COLUMN badge INTEGER NOT NULL DEFAULT 0;

-- Accounts a moderator banned: from sharing skins (uploads), from friend requests, messages
-- and invites (friends), or both. No reference to players: deleting an account and signing in
-- again doesn't lift a ban. Takes the place of players.upload_banned.
CREATE TABLE bans (
  uuid TEXT PRIMARY KEY,
  uploads INTEGER NOT NULL DEFAULT 0,
  friends INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);
INSERT INTO bans (uuid, uploads, friends, at)
  SELECT uuid, 1, 0, unixepoch() FROM players WHERE upload_banned = 1;

-- Blocks against a player who deleted their account, put back in friendships if they sign in
-- again. They go when the player who blocked them deletes their own account.
CREATE TABLE kept_blocks (
  blocked TEXT NOT NULL,
  blocker TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  since INTEGER NOT NULL,
  PRIMARY KEY (blocked, blocker)
);
CREATE INDEX kept_blocks_blocker ON kept_blocks(blocker);

-- Payments that were refunded or lost to a dispute (Tebex transaction ids). Tebex's webhooks
-- can arrive in any order; a payment listed here never grants anything.
CREATE TABLE refunded_payments (
  ref TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
