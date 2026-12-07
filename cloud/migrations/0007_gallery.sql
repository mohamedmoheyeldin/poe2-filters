-- Shared filters and skins (skins only change looks). Anyone on the site can browse and use them;
-- only signed-in players can publish. Followers fetch the newest version when they open the editor.
CREATE TABLE shared_filters (
  id           TEXT PRIMARY KEY,         -- random share id (in share links)
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  author       TEXT,                     -- account name if the author chose to show it, else NULL
  kind         TEXT NOT NULL,            -- filter | skin
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  recipe_json  TEXT NOT NULL,
  version      INTEGER NOT NULL DEFAULT 1,
  imports      INTEGER NOT NULL DEFAULT 0,
  featured     INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_shared_kind_updated ON shared_filters(kind, updated_at);
CREATE INDEX idx_shared_account ON shared_filters(account_uuid);
