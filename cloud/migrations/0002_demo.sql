-- Demo mode (GGG_DEMO = "on", staging): the simulated GGG API's own data.
-- Unused when demo mode is off. Codes and tokens are stored hashed, like real sessions.

CREATE TABLE demo_codes (
  code_hash    TEXT PRIMARY KEY,
  challenge    TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  uuid         TEXT NOT NULL,
  name         TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);

CREATE TABLE demo_tokens (
  token_hash TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,            -- access | refresh
  uuid       TEXT NOT NULL,
  name       TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE demo_filters (
  id          TEXT PRIMARY KEY,
  uuid        TEXT NOT NULL,
  filter_name TEXT NOT NULL,
  realm       TEXT NOT NULL,
  description TEXT,
  version     TEXT,
  type        TEXT NOT NULL,
  size        INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_demo_filters_uuid ON demo_filters(uuid);
