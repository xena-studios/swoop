-- Swoop's API schema for 0.1. Times are unix seconds; ids are opaque strings (a short prefix
-- and 24 base32 characters). Players are their Minecraft UUID (32 lowercase hex characters,
-- no dashes), proven through Mojang's session handshake (docs/swoop-api.md, "Signing in").

-- Players -----------------------------------------------------------------------------------

-- Everyone who has signed in. name is their Minecraft name as Mojang last reported it.
-- upload_banned stops uploads (an admin's call); browsing and likes still work.
CREATE TABLE players (
  uuid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  upload_banned INTEGER NOT NULL DEFAULT 0
);

-- A sign-in in progress: the serverId the launcher passes to Mojang's join, stored by its
-- hash, single use, two minutes.
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

-- Signed-in launchers. id is the SHA-256 of the bearer token (never the token itself).
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX sessions_uuid ON sessions(uuid);

-- Skins -------------------------------------------------------------------------------------

-- A shared skin. hash is the SHA-256 of the PNG as the Worker re-encoded it, and its R2 key
-- (skins/<hash>.png); one skin per picture. hidden: 0 listed, 1 hidden by reports until an
-- admin looks. reviewed: an admin restored it, so the reports that came before don't count.
CREATE TABLE skins (
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  owner_uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  model TEXT NOT NULL CHECK (model IN ('classic', 'slim')),
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  reports INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX skins_newest ON skins(hidden, created_at DESC, id DESC);
CREATE INDEX skins_popular ON skins(hidden, likes DESC, created_at DESC, id DESC);
CREATE INDEX skins_owner ON skins(owner_uuid, created_at DESC);

-- Up to five tags a skin, lowercase letters, digits and dashes.
CREATE TABLE skin_tags (
  skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  PRIMARY KEY (skin_id, tag)
);
CREATE INDEX skin_tags_tag ON skin_tags(tag, skin_id);

CREATE TABLE likes (
  skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
  uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  PRIMARY KEY (skin_id, uuid)
);
CREATE INDEX likes_recent ON likes(at, skin_id);

-- One report per player per skin, since the last review.
CREATE TABLE reports (
  skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
  uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (skin_id, uuid)
);

-- Housekeeping ------------------------------------------------------------------------------

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window)
);

-- The audit log, kept 90 days. ip holds a prefix (IPv4 /24, IPv6 /64), never a full address.
CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  uuid TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  ip TEXT
);
CREATE INDEX audit_uuid ON audit(uuid, at);
CREATE INDEX audit_at ON audit(at);
