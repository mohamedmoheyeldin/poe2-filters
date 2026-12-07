-- Trusted filter sources, managed in the admin panel (spec "Filter sources and admin panel").
CREATE TABLE sources (
  id              TEXT PRIMARY KEY,              -- 'neversink', or src_xxxxxxxx
  name            TEXT NOT NULL,                 -- "NeverSink's PoE2 filters"
  author          TEXT NOT NULL,
  type            TEXT NOT NULL,                 -- github | url | ladder
  location        TEXT NOT NULL,                 -- "owner/repo" (+ path) or a URL
  variants        TEXT NOT NULL DEFAULT '',      -- what to import (strictness, styles...)
  interval_hours  INTEGER NOT NULL DEFAULT 1,    -- 1-4
  license         TEXT NOT NULL DEFAULT '',
  credit          TEXT NOT NULL DEFAULT '',      -- shown on every filter built from it
  permission      TEXT NOT NULL DEFAULT '',      -- how sharing/modifying is allowed (licence or author's OK)
  allow_forks     INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'active',-- active | paused | failed
  last_checked_at INTEGER,
  last_version    TEXT,                          -- version or content hash of the last good import
  last_error      TEXT,
  created_at      INTEGER NOT NULL
);

CREATE TABLE source_imports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id  TEXT NOT NULL,
  at         INTEGER NOT NULL,
  result     TEXT NOT NULL,                      -- updated | unchanged | failed
  version    TEXT,
  detail     TEXT
);
CREATE INDEX idx_source_imports ON source_imports(source_id, at DESC);

INSERT INTO sources (id, name, author, type, location, variants, interval_hours, license, credit, permission, status, created_at)
VALUES ('neversink', 'NeverSink''s PoE2 filters', 'NeverSink', 'github', 'NeverSinkDev/NeverSink-Filter-for-PoE2',
        'All strictness levels (0-6), all styles', 1, 'See the repository''s LICENSE',
        'Based on NeverSink''s filter. All credit for the base goes to NeverSink.',
        'Public repository; another tool and other sites build on it. Owner to confirm with NeverSink before public launch.',
        'active', strftime('%s','now'));
