-- Rebuilds cosmetics without a column nothing reads. Dropping the old table empties the tables
-- that refer to it (ON DELETE CASCADE), so their rows are set aside first and put back.
CREATE TABLE cosmetics_new (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('cape', 'wings', 'pet', 'body', 'hat', 'emote', 'bundle')),
  name TEXT NOT NULL,
  asset_hash TEXT,
  retired INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  paynow_product TEXT,
  coins INTEGER
);
INSERT INTO cosmetics_new (id, kind, name, asset_hash, retired, updated_at, paynow_product, coins)
  SELECT id, kind, name, asset_hash, retired, updated_at, paynow_product, coins FROM cosmetics;

CREATE TABLE keep_bundle_items AS SELECT * FROM cosmetic_bundle_items;
CREATE TABLE keep_ownership AS SELECT * FROM cosmetic_ownership;
CREATE TABLE keep_equipped AS SELECT * FROM cosmetic_equipped;
CREATE TABLE keep_purchases AS SELECT * FROM purchases;

DROP TABLE cosmetics;
ALTER TABLE cosmetics_new RENAME TO cosmetics;
CREATE INDEX cosmetics_asset ON cosmetics(asset_hash);
CREATE UNIQUE INDEX cosmetics_paynow_product ON cosmetics(paynow_product);

INSERT OR IGNORE INTO cosmetic_bundle_items SELECT * FROM keep_bundle_items;
INSERT OR IGNORE INTO cosmetic_ownership SELECT * FROM keep_ownership;
INSERT OR IGNORE INTO cosmetic_equipped SELECT * FROM keep_equipped;
INSERT OR IGNORE INTO purchases SELECT * FROM keep_purchases;

DROP TABLE keep_bundle_items;
DROP TABLE keep_ownership;
DROP TABLE keep_equipped;
DROP TABLE keep_purchases;
