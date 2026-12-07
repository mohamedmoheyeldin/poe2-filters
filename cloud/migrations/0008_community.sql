-- Community filters (spec: "Validation", "Community", "Storage"). Every published filter is public.
-- Files live in R2 (filters/{id}/versions/{version}/filter.filter + manifest.json, latest.json);
-- D1 holds what's searched, ranked and counted. Replaces the earlier shared_filters table (never
-- in production): skins are community filters with kind = 'skin'.
DROP TABLE IF EXISTS shared_filters;

CREATE TABLE filters (
  id            TEXT PRIMARY KEY,                 -- flt_xxxxxxxxxx
  slug          TEXT NOT NULL,                    -- class-build-purpose-strictness (not unique)
  kind          TEXT NOT NULL DEFAULT 'filter',   -- filter | skin
  owner_uuid    TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  description   TEXT NOT NULL,
  purpose       TEXT NOT NULL,                    -- ",leveling,mapping," (commas around, for LIKE)
  classes       TEXT NOT NULL,
  ascendancies  TEXT NOT NULL,
  build_tags    TEXT NOT NULL,
  strictness    TEXT NOT NULL,
  game_version  TEXT NOT NULL,
  base_key      TEXT NOT NULL,                    -- NeverSink catalog key, e.g. '3-STRICT|NORMAL'
  base_version  TEXT,
  fork_of       TEXT,                             -- community filter this was forked from (credit)
  version       TEXT NOT NULL,
  content_hash  TEXT NOT NULL,
  block_hashes  TEXT NOT NULL,                    -- JSON array, for near-duplicate checks
  diff_json     TEXT NOT NULL,                    -- diffSummary
  recipe_json   TEXT,                             -- editor filters: re-applied on new NeverSink releases
  status        TEXT NOT NULL DEFAULT 'live',     -- live | attention | removed
  attention     TEXT,                             -- what needs the owner's attention after a rebase
  downloads     INTEGER NOT NULL DEFAULT 0,
  downloads_week INTEGER NOT NULL DEFAULT 0,
  rating_sum    INTEGER NOT NULL DEFAULT 0,
  rating_count  INTEGER NOT NULL DEFAULT 0,
  score         REAL NOT NULL DEFAULT 0,          -- ranking score, recomputed by the cron
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_filters_owner_name ON filters(owner_uuid, name);
CREATE INDEX idx_filters_score ON filters(status, score DESC);
CREATE INDEX idx_filters_updated ON filters(status, updated_at DESC);
CREATE INDEX idx_filters_base ON filters(base_key, status);

CREATE TABLE filter_versions (
  filter_id    TEXT NOT NULL REFERENCES filters(id) ON DELETE CASCADE,
  version      TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  changelog    TEXT NOT NULL DEFAULT '',
  base_version TEXT,
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (filter_id, version)
);

-- Every published content hash -> its filter: exact duplicates are refused with a link.
CREATE TABLE content_hashes (
  hash      TEXT PRIMARY KEY,
  filter_id TEXT NOT NULL
);

-- One download per person (hashed IP, or account) per filter per day.
CREATE TABLE download_days (
  filter_id TEXT NOT NULL,
  who       TEXT NOT NULL,
  day       INTEGER NOT NULL,
  PRIMARY KEY (filter_id, who, day)
);

CREATE TABLE ratings (
  filter_id    TEXT NOT NULL REFERENCES filters(id) ON DELETE CASCADE,
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  stars        INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (filter_id, account_uuid)
);

CREATE TABLE reports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  filter_id    TEXT NOT NULL,
  account_uuid TEXT,
  reason       TEXT NOT NULL,                     -- broken | copied | abusive | other
  note         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'open',      -- open | dismissed | actioned
  created_at   INTEGER NOT NULL
);

-- Cached charts (top lists), rebuilt by the cron about every hour.
CREATE TABLE charts (
  key        TEXT PRIMARY KEY,
  json       TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
