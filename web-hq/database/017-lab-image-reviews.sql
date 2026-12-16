BEGIN;
CREATE TABLE IF NOT EXISTS studio.lab_image_reviews (
  id text PRIMARY KEY NOT NULL,
  owner_id text NOT NULL REFERENCES studio.users(id),
  class_id text NOT NULL REFERENCES studio.classes(id),
  title text NOT NULL,
  mime text NOT NULL,
  data_url text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','approved','rejected')),
  created bigint NOT NULL,
  reviewed_at bigint,
  reviewed_by text REFERENCES studio.users(id)
);
CREATE INDEX IF NOT EXISTS lab_image_reviews_by_class ON studio.lab_image_reviews(class_id,created,id);
CREATE INDEX IF NOT EXISTS lab_image_reviews_by_owner ON studio.lab_image_reviews(owner_id,class_id,created,id);
ALTER TABLE studio.lab_image_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.lab_image_reviews FROM public,anon,authenticated;
COMMIT;
