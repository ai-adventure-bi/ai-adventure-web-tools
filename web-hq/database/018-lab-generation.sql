BEGIN;
CREATE TABLE IF NOT EXISTS studio.lab_generation_credits (
  owner_id text NOT NULL REFERENCES studio.users(id),
  class_id text NOT NULL REFERENCES studio.classes(id),
  remaining integer NOT NULL CHECK (remaining>=0),
  last_claim text,
  updated_by text REFERENCES studio.users(id),
  updated_at bigint,
  PRIMARY KEY(owner_id,class_id)
);
CREATE TABLE IF NOT EXISTS studio.lab_generation_jobs (
  image_id text PRIMARY KEY NOT NULL REFERENCES studio.lab_image_reviews(id),
  owner_id text NOT NULL REFERENCES studio.users(id),
  class_id text NOT NULL REFERENCES studio.classes(id),
  claim text NOT NULL,
  state text NOT NULL,
  created bigint NOT NULL,
  task_id text,
  released_at bigint,
  released_by text REFERENCES studio.users(id)
);
ALTER TABLE studio.lab_generation_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio.lab_generation_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.lab_generation_credits,studio.lab_generation_jobs FROM public,anon,authenticated;
COMMIT;
