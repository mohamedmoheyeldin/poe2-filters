-- Publishing was retired on 2026-12-10 (docs/RETIRED-PUBLISHING.md): every filter on the site is
-- now made by poe2filters.com itself. Nothing is deleted here, so the feature could come back:
--   * players' filters, skins and modules (source 'community') are taken off the site. They are
--     marked 'removed' like a filter its author took down, with a note saying why, so every list,
--     page, download and rebuild already leaves them out. The desktop app keeps the last copy it
--     installed and stops updating it.
--   * open suggestions are closed and open reports dismissed (nobody can act on them any more).
--   * publisher profiles, ratings, reports, versions and the files in R2 stay as they are, unused.
--     A later migration can drop them once it's certain the feature isn't coming back.
--   * the old top lists (charts) are cleared: nothing reads them any more.
UPDATE filters
   SET status = 'removed', attention = 'retired 2026-12-10: publishing was removed from poe2filters.com'
 WHERE source = 'community' AND status != 'removed';
UPDATE filter_suggestions SET status = 'withdrawn', decided_at = CAST(strftime('%s', 'now') AS INTEGER) WHERE status = 'open';
UPDATE reports SET status = 'dismissed' WHERE status = 'open';
DELETE FROM charts;
