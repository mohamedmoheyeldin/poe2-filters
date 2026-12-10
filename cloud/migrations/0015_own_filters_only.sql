-- Only the site's own filters and players' filters are offered. Rows left by older versions for
-- another author's filters are retired or removed: the listed copies, their owner row's name,
-- the built-in filter source with its import history, and the per-file change dates.
-- (The stored copies of the files themselves are deleted by the daily job.)
UPDATE filters SET status = 'removed' WHERE source = 'neversink';
DELETE FROM filter_versions WHERE filter_id IN (SELECT id FROM filters WHERE source = 'neversink');
UPDATE filters SET name = 'Removed filter ' || id, description = 'No longer offered.', build_tags = ',,' WHERE source = 'neversink';
UPDATE users SET account_name = 'Removed' WHERE account_uuid = 'src_neversink';
DELETE FROM source_imports WHERE source_id = 'neversink';
DELETE FROM sources WHERE id = 'neversink';
DELETE FROM file_changes;
DELETE FROM meta WHERE k IN ('latest_sha', 'github_checked_at', 'release_kick_at', 'info_kick_at');
