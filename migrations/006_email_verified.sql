-- Email ownership proof for safe OAuth account linking.
-- Password signups stay unverified until a future verification flow.
-- Verified OAuth providers may set email_verified = TRUE.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

-- Existing OAuth-created accounts with a real provider email already proved ownership.
UPDATE users
SET email_verified = TRUE
WHERE COALESCE(auth_provider, 'email') IN ('google', 'apple')
  AND email NOT LIKE '%@oauth.local'
  AND email_verified = FALSE;
