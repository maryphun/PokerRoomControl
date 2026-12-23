CREATE TABLE staff_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
) STRICT;

CREATE INDEX staff_sessions_expiry ON staff_sessions(expires_at);
