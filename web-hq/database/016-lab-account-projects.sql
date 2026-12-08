BEGIN;
CREATE TABLE IF NOT EXISTS studio.lab_account_projects (
  owner_id text NOT NULL REFERENCES studio.users(id),
  id text NOT NULL,
  class_id text NOT NULL REFERENCES studio.classes(id),
  title text NOT NULL,
  packed text NOT NULL,
  created bigint NOT NULL,
  PRIMARY KEY (owner_id,id)
);
CREATE INDEX IF NOT EXISTS lab_account_projects_listing ON studio.lab_account_projects(owner_id,class_id,created,id);
ALTER TABLE studio.lab_account_projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.lab_account_projects FROM public,anon,authenticated;
COMMIT;
