-- isshereal.com app database (D1: isshereal-app)
-- Accounts, sessions, one-time email tokens, persistent reports with
-- snapshot history, saved checks, watchlist and simple rate limiting.

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name              TEXT,
  password_hash     TEXT,
  email_verified_at INTEGER,
  google_sub        TEXT UNIQUE,
  avatar_url        TEXT,
  alert_emails      INTEGER NOT NULL DEFAULT 1,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,           -- SHA-256 of the cookie token, never the token
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  user_agent  TEXT,
  ip          TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS email_tokens (
  id          TEXT PRIMARY KEY,           -- SHA-256 of the emailed token
  user_id     TEXT REFERENCES users(id) ON DELETE CASCADE,
  email       TEXT NOT NULL COLLATE NOCASE,
  purpose     TEXT NOT NULL CHECK (purpose IN ('verify', 'reset', 'magic')),
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER
);
CREATE INDEX IF NOT EXISTS email_tokens_email ON email_tokens(email, purpose);

-- One row per profile ever checked; data is the latest full report JSON.
CREATE TABLE IF NOT EXISTS reports (
  id           TEXT PRIMARY KEY,          -- e.g. instagram_natgeo
  platform     TEXT NOT NULL,
  handle       TEXT NOT NULL,
  data         TEXT NOT NULL,
  score        INTEGER NOT NULL,
  fake_pct     INTEGER NOT NULL,
  followers    INTEGER NOT NULL,
  source       TEXT NOT NULL,             -- live | curated | manual
  check_count  INTEGER NOT NULL DEFAULT 1,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_fake ON reports(fake_pct);
CREATE INDEX IF NOT EXISTS reports_updated ON reports(updated_at);

-- Time series of public numbers, at most one row per report per 6 hours.
CREATE TABLE IF NOT EXISTS snapshots (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id   TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  followers   INTEGER NOT NULL,
  following   INTEGER,
  posts       INTEGER,
  score       INTEGER NOT NULL,
  fake_pct    INTEGER NOT NULL,
  taken_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_report ON snapshots(report_id, taken_at);

CREATE TABLE IF NOT EXISTS saved_checks (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_id  TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  saved_at   INTEGER NOT NULL,
  PRIMARY KEY (user_id, report_id)
);
CREATE INDEX IF NOT EXISTS saved_checks_user ON saved_checks(user_id, saved_at);

CREATE TABLE IF NOT EXISTS watchlist (
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_id           TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  added_at            INTEGER NOT NULL,
  baseline_followers  INTEGER NOT NULL,
  baseline_fake_pct   INTEGER NOT NULL,
  note                TEXT,
  alerts              INTEGER NOT NULL DEFAULT 1,
  last_alert_at       INTEGER,
  PRIMARY KEY (user_id, report_id)
);
CREATE INDEX IF NOT EXISTS watchlist_report ON watchlist(report_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key       TEXT PRIMARY KEY,
  count     INTEGER NOT NULL,
  reset_at  INTEGER NOT NULL
);
