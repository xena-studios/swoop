-- Friends (docs/swoop-api.md, "Friends"). Presence, messages and party invites live in the
-- PlayerPresence Durable Object, one per player; D1 holds who is friends with whom and each
-- player's privacy settings.

-- One row per pair of players, stored in UUID order (a_uuid < b_uuid), so a pair can't have
-- two rows. state:
--   pending  - actor asked the other to be friends;
--   accepted - friends since `since`;
--   blocked  - actor blocked the other ('both' when each blocked the other). A block replaces
--              any friendship or request between them.
CREATE TABLE friendships (
  a_uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  b_uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('pending', 'accepted', 'blocked')),
  actor TEXT NOT NULL,
  since INTEGER NOT NULL,
  PRIMARY KEY (a_uuid, b_uuid),
  CHECK (a_uuid < b_uuid)
);
CREATE INDEX friendships_b ON friendships(b_uuid, state);
CREATE INDEX friendships_a ON friendships(a_uuid, state);

-- Privacy settings; a player without a row has the defaults.
--   allow_requests: who may send a friend request: 'everyone', 'friends_of_friends' (someone
--                   who shares a friend with you) or 'none';
--   show_server:    friends see the server you're on (1) or only the version (0);
--   appear_offline: friends see you as offline, and you can still see them.
CREATE TABLE friend_settings (
  uuid TEXT PRIMARY KEY REFERENCES players(uuid) ON DELETE CASCADE,
  allow_requests TEXT NOT NULL DEFAULT 'everyone'
    CHECK (allow_requests IN ('everyone', 'friends_of_friends', 'none')),
  show_server INTEGER NOT NULL DEFAULT 1,
  appear_offline INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
