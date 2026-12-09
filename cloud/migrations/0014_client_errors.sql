-- Errors players hit in their browser (src/ops/client-errors.ts), listed on the admin page.
-- One row per distinct error; the same error again only raises its count.
CREATE TABLE client_errors (
  hash       TEXT PRIMARY KEY,
  app        TEXT NOT NULL,
  message    TEXT NOT NULL,
  stack      TEXT NOT NULL DEFAULT '',
  source     TEXT NOT NULL DEFAULT '',
  page       TEXT NOT NULL DEFAULT '',
  browser    TEXT NOT NULL DEFAULT '',
  count      INTEGER NOT NULL DEFAULT 1,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL
);
CREATE INDEX idx_client_errors_last ON client_errors(last_seen DESC);
