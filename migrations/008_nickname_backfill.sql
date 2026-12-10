-- Non-destructive: fill empty display names from the unique handle.
-- Existing custom display names are left alone so old accounts keep working.
UPDATE users
SET display_name = username
WHERE display_name IS NULL OR btrim(display_name) = '';
