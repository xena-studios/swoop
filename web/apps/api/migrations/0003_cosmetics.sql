-- Cosmetics (docs/swoop-api.md, "Cosmetics"): the items the service can grant, who owns
-- what and what each player wears. Ids are the catalog's (assets/cosmetics/catalog.json).
-- Nothing is bought here: an admin or Tebex's webhook grants ownership.

-- An item. kind is a slot (cape, wings, pet, body, hat, emote) or 'bundle'. asset_hash is the
-- SHA-256 of the texture as the Worker re-encoded it, in R2 at cosmetics/<hash>.png (the skins
-- bucket), or null. tebex_package is the Tebex package that grants it. A retired item can't be
-- granted any more; its owners keep it.
CREATE TABLE cosmetics (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('cape', 'wings', 'pet', 'body', 'hat', 'emote', 'bundle')),
  name TEXT NOT NULL,
  asset_hash TEXT,
  tebex_package INTEGER UNIQUE,
  retired INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX cosmetics_asset ON cosmetics(asset_hash);

-- What a bundle hands out.
CREATE TABLE cosmetic_bundle_items (
  bundle_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  PRIMARY KEY (bundle_id, item_id)
);

-- Who owns what. No reference to players: a purchase on the website can come before the
-- buyer ever signs in to Swoop. source: admin, event, plan or tebex. ref: the Tebex
-- transaction id (or an event's name), so a refund takes back exactly what it gave.
CREATE TABLE cosmetic_ownership (
  uuid TEXT NOT NULL,
  cosmetic_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  ref TEXT,
  granted_at INTEGER NOT NULL,
  PRIMARY KEY (uuid, cosmetic_id)
);
CREATE INDEX cosmetic_ownership_ref ON cosmetic_ownership(source, ref);

-- What a player wears: one item per slot.
CREATE TABLE cosmetic_equipped (
  uuid TEXT NOT NULL REFERENCES players(uuid) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('cape', 'wings', 'pet', 'body', 'hat', 'emote')),
  cosmetic_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  PRIMARY KEY (uuid, slot)
);

-- Whether other players' games may show this player as a Swoop user (the badge).
ALTER TABLE players ADD COLUMN show_badge INTEGER NOT NULL DEFAULT 1;

-- Tebex webhook ids already handled, kept 30 days (the hourly cleanup).
CREATE TABLE webhook_events (
  id TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
);
