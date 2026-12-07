-- What changed in each NeverSink release, straight from the repo, for the dashboard.
ALTER TABLE releases ADD COLUMN committed_at INTEGER;  -- when NeverSink published the commit (unix s)
ALTER TABLE releases ADD COLUMN version TEXT;          -- newest "VERSION x" in CHANGELOG.md
ALTER TABLE releases ADD COLUMN changelog_json TEXT;   -- newest sections of CHANGELOG.md
-- Per selected filter: the NeverSink version last uploaded to the account.
ALTER TABLE selections ADD COLUMN uploaded_version TEXT;
