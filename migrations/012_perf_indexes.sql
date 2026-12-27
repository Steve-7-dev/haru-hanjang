-- Feed/calendar lookups and media ownership scans.
CREATE INDEX IF NOT EXISTS posts_day_key_idx ON posts(day_key);
CREATE INDEX IF NOT EXISTS posts_media_id_idx ON posts(media_id);
CREATE INDEX IF NOT EXISTS media_owner_id_idx ON media(owner_id);
