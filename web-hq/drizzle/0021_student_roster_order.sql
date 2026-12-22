ALTER TABLE users ADD COLUMN roster_position integer;
-- The local runtime may not have enabled hosted Teach-A-Machine.
CREATE TABLE IF NOT EXISTS ml_datasets (
 id text PRIMARY KEY, owner_id text NOT NULL, class_id text NOT NULL,
 title text NOT NULL, mode text NOT NULL, dataset text NOT NULL,
 created integer NOT NULL, visibility text NOT NULL DEFAULT 'private'
);
