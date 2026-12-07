-- When each NeverSink filter file last changed, for the "Updated" tags on the style and
-- strictness tiles (website and app). Kept up to date at every release; dates of files we
-- haven't seen change yet are looked up once from the repo's commit history.
CREATE TABLE file_changes (
  key        TEXT PRIMARY KEY,   -- catalog key, e.g. '3-STRICT|DARKMODE'
  path       TEXT NOT NULL,      -- file path in the repo
  blob       TEXT NOT NULL,      -- git blob hash we last saw
  changed_at INTEGER,            -- commit date of the last change (NULL = still to look up)
  version    TEXT                -- NeverSink version that changed it, when known
);
