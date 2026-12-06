-- Initial schema (spec §5). One extra column: users.sync_requested_at, for the
-- "Sync now" limit of once per 10 minutes per user.

CREATE TABLE users (
  account_uuid      TEXT PRIMARY KEY,               -- from GET /profile
  account_name      TEXT NOT NULL,
  auto_update       INTEGER NOT NULL DEFAULT 1,     -- "Keep my account updated"
  status            TEXT NOT NULL DEFAULT 'active', -- active | expiring | needs_reconnect | disabled
  signin_expires_at INTEGER NOT NULL,               -- refresh-token expiry (unix s)
  created_at        INTEGER NOT NULL,
  last_seen_at      INTEGER,
  last_sync_at      INTEGER,
  last_sync_result  TEXT,
  sync_requested_at INTEGER                         -- last "Sync now" (unix s)
);

CREATE TABLE tokens (
  account_uuid       TEXT PRIMARY KEY REFERENCES users(account_uuid) ON DELETE CASCADE,
  access_sealed      BLOB NOT NULL,                 -- AES-GCM(iv||ciphertext)
  access_expires_at  INTEGER NOT NULL,
  refresh_sealed     BLOB NOT NULL,
  refresh_expires_at INTEGER NOT NULL,
  key_version        INTEGER NOT NULL,              -- for key rotation
  updated_at         INTEGER NOT NULL
);

CREATE TABLE selections (
  account_uuid   TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  filter_key     TEXT NOT NULL,                     -- e.g. '2-SEMI-STRICT|DARKMODE'
  display_name   TEXT NOT NULL,                     -- e.g. 'NS 2-SEMI-STRICT DARKMODE'
  ggg_filter_id  TEXT,                              -- null until created/adopted
  uploaded_sha   TEXT,
  uploaded_at    INTEGER,
  last_error     TEXT,
  PRIMARY KEY (account_uuid, filter_key)
);

CREATE TABLE sessions (                             -- web cookies + desktop device tokens
  id_hash      TEXT PRIMARY KEY,                    -- SHA-256 of the random token; raw token never stored
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  kind         TEXT NOT NULL,                       -- web | desktop
  label        TEXT,
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE oauth_states (
  state         TEXT PRIMARY KEY,
  verifier      TEXT NOT NULL,                      -- PKCE verifier (short-lived)
  flow          TEXT NOT NULL,                      -- web | desktop
  desktop_port  INTEGER,
  desktop_nonce TEXT,
  created_at    INTEGER NOT NULL                    -- purged after 10 min
);

CREATE TABLE device_codes (                         -- one-time codes handed to the desktop loopback
  code_hash    TEXT PRIMARY KEY,
  account_uuid TEXT NOT NULL,
  nonce        TEXT NOT NULL,
  created_at   INTEGER NOT NULL                     -- valid 60 s, single use
);

CREATE TABLE releases (
  sha          TEXT PRIMARY KEY,
  detected_at  INTEGER NOT NULL,
  catalog_json TEXT NOT NULL                        -- filter entries + R2 object keys
);

CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);     -- latest_sha, github_etag, ggg_backoff_until, account_filter_cap, rate-limit state

CREATE INDEX idx_sel_pending ON selections(uploaded_sha);
CREATE INDEX idx_users_expiry ON users(signin_expires_at);
CREATE INDEX idx_sessions_account ON sessions(account_uuid);
