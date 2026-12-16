CREATE TABLE quake_case_progress (
 user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 case_id text NOT NULL,
 points integer NOT NULL CHECK (points BETWEEN 0 AND 1000),
 created integer NOT NULL,
 PRIMARY KEY (user_id,case_id)
);
