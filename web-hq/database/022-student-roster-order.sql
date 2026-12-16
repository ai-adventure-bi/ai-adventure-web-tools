BEGIN;
ALTER TABLE studio.users ADD COLUMN IF NOT EXISTS roster_position integer;
COMMIT;
