-- Reports and feedback sent from /report (src/reports.ts). Every report is kept here first, so
-- nothing is lost if the GitHub issue or the email can't be made. `contact` is private: it is
-- never put in a public issue. `ip` is a keyed hash, used only for the daily limit.
CREATE TABLE site_reports (
  id         TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  ip         TEXT NOT NULL,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  contact    TEXT NOT NULL DEFAULT '',
  delivered  TEXT NOT NULL DEFAULT '',
  issue_url  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_site_reports_created ON site_reports(created_at DESC);
CREATE INDEX idx_site_reports_ip ON site_reports(ip, created_at);
