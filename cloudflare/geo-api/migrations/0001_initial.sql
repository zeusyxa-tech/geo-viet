-- GEO Viet API schema.
-- OAuth implementation will be added in a later, separately reviewed step.
-- Never store plaintext OAuth tokens in this database.

CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY,
  code_verifier_ciphertext TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expires_at
  ON oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS google_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  refresh_token_ciphertext TEXT NOT NULL,
  token_key_version TEXT NOT NULL,
  scopes TEXT NOT NULL,
  connected_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_google_connections_user
  ON google_connections(user_id);
