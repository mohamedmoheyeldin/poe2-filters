-- Filters listed by the site itself, next to community filters (/filters):
--   source 'poe2filters' starter filters made by poe2filters.com (a recipe per class and purpose,
--                        rebuilt like any editor filter when the site's item tiers change)
--   source 'community'   filters players publish (the default)
-- Each source owner is a `users` row, like publishers, with status 'listed' so no sync ever runs for it.
ALTER TABLE filters ADD COLUMN source TEXT NOT NULL DEFAULT 'community';
ALTER TABLE filters ADD COLUMN text_key TEXT;
CREATE INDEX idx_filters_source ON filters(source, status);

INSERT OR IGNORE INTO users (account_uuid, account_name, auto_update, status, signin_expires_at, created_at)
VALUES ('src_poe2filters', 'PoE2 Filters', 0, 'listed', 0, 0);
