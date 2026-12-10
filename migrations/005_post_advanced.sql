-- Instagram-like advanced share settings (per post)
ALTER TABLE posts ADD COLUMN IF NOT EXISTS hide_like_count BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS comments_disabled BOOLEAN NOT NULL DEFAULT FALSE;
