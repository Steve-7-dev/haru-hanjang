-- Profile photo lives in media and is pointed at from the user row.
-- No foreign key: account deletion already removes media before the user row,
-- and this file is re-run on every local database start.

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_media_id TEXT;
