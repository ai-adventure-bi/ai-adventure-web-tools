BEGIN;
CREATE TABLE IF NOT EXISTS studio.ml_datasets (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES studio.users(id),
  class_id text NOT NULL REFERENCES studio.classes(id),
  title text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('image','sound')),
  dataset text NOT NULL,
  created bigint NOT NULL,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','pending','shared','teacher'))
);
ALTER TABLE studio.ml_datasets ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';
CREATE UNIQUE INDEX IF NOT EXISTS ml_datasets_unique_id ON studio.ml_datasets(id);
CREATE INDEX IF NOT EXISTS ml_datasets_by_owner_class ON studio.ml_datasets(owner_id,class_id,created,id);
CREATE INDEX IF NOT EXISTS ml_datasets_class_visibility ON studio.ml_datasets(class_id,visibility,created);
ALTER TABLE studio.ml_datasets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.ml_datasets FROM public,anon,authenticated;
COMMIT;
