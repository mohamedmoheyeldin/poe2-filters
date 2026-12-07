-- Community updates. The creator of a filter chooses who may update it:
--   owner   only the creator (the default, and what every filter published before this did)
--   review  other players suggest new versions; the creator accepts or declines each one
--   open    other players publish new versions straight away; the creator can restore any version
-- Every version records who made it, so the filter page shows a history of who changed what.
ALTER TABLE filters ADD COLUMN update_policy TEXT NOT NULL DEFAULT 'owner';

ALTER TABLE filter_versions ADD COLUMN author_uuid TEXT;          -- who made this version (NULL: the site, e.g. a NeverSink rebase)
ALTER TABLE filter_versions ADD COLUMN how TEXT NOT NULL DEFAULT 'publish'; -- publish | community | suggestion | restore | rebase
ALTER TABLE filter_versions ADD COLUMN recipe_json TEXT;          -- so the creator can restore it later
ALTER TABLE filter_versions ADD COLUMN changes_json TEXT;         -- what changed since the version before it (DiffLine[])
ALTER TABLE filter_versions ADD COLUMN restored_from TEXT;        -- for how = 'restore'

-- Earlier versions were all made by the creator; the current one can be restored.
UPDATE filter_versions SET author_uuid = (SELECT owner_uuid FROM filters f WHERE f.id = filter_versions.filter_id);
UPDATE filter_versions SET recipe_json = (SELECT recipe_json FROM filters f WHERE f.id = filter_versions.filter_id AND f.version = filter_versions.version);

-- Suggested versions waiting for the creator (update_policy 'review').
-- The filter text is kept in R2 at filters/{filter_id}/suggestions/{id}.filter.
CREATE TABLE filter_suggestions (
  id            TEXT PRIMARY KEY,                -- sug_xxxxxxxxxx
  filter_id     TEXT NOT NULL REFERENCES filters(id) ON DELETE CASCADE,
  author_uuid   TEXT NOT NULL,
  on_version    TEXT NOT NULL,                   -- the filter's version it was made from
  recipe_json   TEXT,
  content_hash  TEXT NOT NULL,
  changes_json  TEXT NOT NULL,                   -- what it changes compared with on_version
  note          TEXT NOT NULL DEFAULT '',        -- the suggester's "what's new"
  status        TEXT NOT NULL DEFAULT 'open',    -- open | accepted | declined | withdrawn
  version       TEXT,                            -- the version it became, once accepted
  reply         TEXT NOT NULL DEFAULT '',        -- the creator's answer when declining
  created_at    INTEGER NOT NULL,
  decided_at    INTEGER
);
CREATE INDEX idx_suggestions_filter ON filter_suggestions(filter_id, status, created_at DESC);
CREATE INDEX idx_suggestions_author ON filter_suggestions(author_uuid, created_at);

-- Players a creator has stopped from updating or suggesting on their filter.
CREATE TABLE filter_blocks (
  filter_id   TEXT NOT NULL REFERENCES filters(id) ON DELETE CASCADE,
  who         TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (filter_id, who)
);

-- A report can point at one version (e.g. a vandalised community update).
ALTER TABLE reports ADD COLUMN version TEXT;
