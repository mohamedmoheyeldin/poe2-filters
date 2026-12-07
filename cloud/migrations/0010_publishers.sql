-- Publisher keys (master plan section 2, Phase A): no accounts. Whoever publishes picks a display
-- name and an avatar and gets a random key; only its hash is stored here. Each publisher is also a
-- `users` row (account_uuid = publishers.id, status 'publisher'), so filters, ratings and reports
-- keep one owner column for both publishers and the parked pathofexile.com accounts.

CREATE TABLE publishers (
  id             TEXT PRIMARY KEY REFERENCES users(account_uuid) ON DELETE CASCADE, -- pub_xxxxxxxxxx
  display_name   TEXT NOT NULL,            -- not unique: shown with the tag, "Ziggy #4f2a"
  tag            TEXT NOT NULL,            -- 4 hex characters
  avatar         TEXT NOT NULL,            -- 'ident' (generated) or 'class:<Class>'
  key_hash       TEXT NOT NULL UNIQUE,     -- SHA-256(pepper:key); the key itself is never stored
  poe_account_id TEXT,                     -- future (plan section 0.6): claimed with GGG sign-in
  verified       INTEGER NOT NULL DEFAULT 0,
  created_ip     TEXT NOT NULL,            -- hashed, for the per-IP daily limit
  created_at     INTEGER NOT NULL,
  last_used_at   INTEGER
);
CREATE INDEX idx_publishers_ip ON publishers(created_ip, created_at);

-- Ratings no longer need an account: the rater is a publisher, a signed-in account, or a hashed IP.
CREATE TABLE ratings_new (
  filter_id  TEXT NOT NULL REFERENCES filters(id) ON DELETE CASCADE,
  rater      TEXT NOT NULL,
  stars      INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (filter_id, rater)
);
INSERT INTO ratings_new (filter_id, rater, stars, updated_at) SELECT filter_id, account_uuid, stars, updated_at FROM ratings;
DROP TABLE ratings;
ALTER TABLE ratings_new RENAME TO ratings;

ALTER TABLE reports RENAME COLUMN account_uuid TO reporter;
