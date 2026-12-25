-- Purchases go through PayNow (docs/swoop-api.md, "Buying"). Only adds, so the Worker that's
-- live keeps working while this is applied. cosmetics.tebex_package isn't read any more.

-- The PayNow product that sells an item (PayNow's ids are strings), or null: not for sale.
ALTER TABLE cosmetics ADD COLUMN paynow_product TEXT;
CREATE UNIQUE INDEX cosmetics_paynow_product ON cosmetics(paynow_product);

-- Checkouts this service opened, each for the signed-in player it's for and one item. PayNow
-- sends the id back with the order; an order without a row here grants nothing. order_id is set
-- once it's paid. Unpaid rows go after 30 days (the hourly cleanup).
CREATE TABLE purchases (
  id TEXT PRIMARY KEY,
  uuid TEXT NOT NULL,
  cosmetic_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  product TEXT NOT NULL,
  order_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX purchases_uuid ON purchases(uuid);
CREATE INDEX purchases_created ON purchases(created_at);
