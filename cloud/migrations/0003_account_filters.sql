-- What's on each player's account (PoE2 filters), as seen by the last sync. Shown on the
-- dashboard; refreshed only by syncs, so viewing it never calls GGG.
CREATE TABLE account_filters (
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  id           TEXT NOT NULL,
  filter_name  TEXT NOT NULL,
  version      TEXT,
  seen_at      INTEGER NOT NULL,
  PRIMARY KEY (account_uuid, id)
);
