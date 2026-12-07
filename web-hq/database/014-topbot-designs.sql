BEGIN;
CREATE TABLE IF NOT EXISTS studio.topbot_designs (
  id text NOT NULL,
  owner_id text NOT NULL REFERENCES studio.users(id),
  class_id text NOT NULL REFERENCES studio.classes(id),
  title text NOT NULL,
  filament text NOT NULL CHECK (filament IN ('pastel','vivid','white')),
  recipe text NOT NULL,
  created bigint NOT NULL,
  PRIMARY KEY (owner_id, id)
);
CREATE INDEX IF NOT EXISTS topbot_designs_by_owner_class ON studio.topbot_designs(owner_id,class_id,created,id);
ALTER TABLE studio.topbot_designs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.topbot_designs FROM public,anon,authenticated;
COMMIT;
