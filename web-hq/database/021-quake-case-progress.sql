BEGIN;
CREATE TABLE IF NOT EXISTS studio.quake_case_progress (
 user_id text NOT NULL REFERENCES studio.users(id) ON DELETE CASCADE,
 case_id text NOT NULL,
 points integer NOT NULL CHECK (points BETWEEN 0 AND 1000),
 created bigint NOT NULL,
 PRIMARY KEY (user_id,case_id)
);
ALTER TABLE studio.quake_case_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.quake_case_progress FROM public,anon,authenticated;
COMMIT;
