CREATE TABLE IF NOT EXISTS studio.studio_policy_history (
  scope text NOT NULL,
  class_id text REFERENCES studio.classes(id),
  revision integer NOT NULL CHECK (revision > 0),
  actor_id text NOT NULL,
  created bigint NOT NULL,
  settings text NOT NULL,
  PRIMARY KEY (scope, revision)
);
ALTER TABLE studio.studio_policy_history ENABLE ROW LEVEL SECURITY;
