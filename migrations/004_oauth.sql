-- OAuth / OIDC identities (Google, Apple).
-- Safe on live: existing email/password rows keep password_hash; auth_provider
-- defaults to 'email'. Only OAuth-created users may have NULL password_hash.

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email';

-- Backfill for any row that somehow lacks a provider label (idempotent).
UPDATE users SET auth_provider = 'email' WHERE auth_provider IS NULL OR auth_provider = '';

CREATE TABLE IF NOT EXISTS oauth_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  subject TEXT NOT NULL,
  email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, subject)
);

CREATE INDEX IF NOT EXISTS oauth_identities_user_id_idx ON oauth_identities(user_id);
CREATE INDEX IF NOT EXISTS oauth_identities_email_idx ON oauth_identities(email);
