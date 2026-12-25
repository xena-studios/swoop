-- Swoop Coins (docs/swoop-api.md, "Coins"): packs are bought through PayNow, and Coins buy
-- cosmetics. Only adds, so the Worker that's live keeps working while this is applied.

-- An item's price in Coins, or null: it can't be bought with them.
ALTER TABLE cosmetics ADD COLUMN coins INTEGER;

-- What's sold. coins is what the player gets, bonus included.
CREATE TABLE coin_packs (
  id TEXT PRIMARY KEY,
  coins INTEGER NOT NULL CHECK (coins > 0),
  paynow_product TEXT UNIQUE
);

-- Checkouts opened for a pack, like purchases (0005).
CREATE TABLE coin_purchases (
  id TEXT PRIMARY KEY,
  uuid TEXT NOT NULL,
  pack_id TEXT NOT NULL,
  coins INTEGER NOT NULL,
  product TEXT NOT NULL,
  order_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX coin_purchases_uuid ON coin_purchases(uuid);
CREATE INDEX coin_purchases_created ON coin_purchases(created_at);

-- Every change to a balance; the balance is their sum. reason and ref:
--   pack      a paid pack            the PayNow order
--   refund    that pack taken back   the PayNow order
--   item      an item bought         this row's own id (item names it)
--   returned  that item taken back   the item row's id
CREATE TABLE coin_ledger (
  id TEXT PRIMARY KEY,
  uuid TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('pack', 'refund', 'item', 'returned')),
  ref TEXT NOT NULL,
  item TEXT,
  at INTEGER NOT NULL,
  UNIQUE (reason, ref)
);
CREATE INDEX coin_ledger_uuid ON coin_ledger(uuid);
