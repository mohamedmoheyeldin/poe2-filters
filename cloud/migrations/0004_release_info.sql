-- What changed in every new version of the rules, straight from the repo, for the dashboard.
ALTER TABLE releases ADD COLUMN committed_at INTEGER;  -- when the commit was published (unix s)
ALTER TABLE releases ADD COLUMN version TEXT;          -- newest "VERSION x" in CHANGELOG.md
ALTER TABLE releases ADD COLUMN changelog_json TEXT;   -- newest sections of CHANGELOG.md
-- Per selected filter: the version last uploaded to the account.
ALTER TABLE selections ADD COLUMN uploaded_version TEXT;
