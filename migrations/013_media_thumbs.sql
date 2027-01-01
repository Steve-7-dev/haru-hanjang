-- Persistent resized thumbs so a cold process does not re-read full originals
-- and re-encode WebP on every first view. Safe additive table; originals stay.
CREATE TABLE IF NOT EXISTS media_thumbs (
  media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  width INTEGER NOT NULL,
  source_len INTEGER NOT NULL,
  content_type TEXT NOT NULL,
  bytes BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (media_id, width)
);
