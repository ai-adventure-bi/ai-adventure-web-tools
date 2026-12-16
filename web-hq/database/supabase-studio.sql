-- Future Vercel setup. New tables; existing Sundial data is untouched.
begin;
create schema if not exists studio;
revoke all on schema studio from public, anon, authenticated;
create table if not exists studio.classes (id text primary key,name text not null,slug text not null unique,teacher text not null,created bigint not null);
create table if not exists studio.users (id text primary key,username text not null unique,name text not null,password text not null,role text not null,class_id text,permanent_id text not null unique,vault_id text not null,key_saved integer not null default 0,disabled integer not null default 0);
drop index if exists studio.studio_one_bootstrap_admin;
create table if not exists studio.sessions (token text primary key,user_id text not null,expires bigint not null);
create table if not exists studio.projects (id text primary key,owner text not null,class_id text not null,slug text not null,title text not null,description text not null default '',source text not null,css text not null default '',kind text not null default 'jsx',revision integer not null default 0,updated bigint not null,published_id text,colour text not null default 'lavender',unique(class_id,slug));
create table if not exists studio.versions (id text primary key,project_id text not null,source text not null,css text not null,kind text not null,title text not null,description text not null,revision integer not null,created bigint not null,label text not null,published integer not null default 0);
create table if not exists studio.limits (key text primary key,count integer not null,expires bigint not null);
alter table studio.classes enable row level security;
alter table studio.users enable row level security;
alter table studio.sessions enable row level security;
alter table studio.projects enable row level security;
alter table studio.versions enable row level security;
alter table studio.limits enable row level security;
revoke all on all tables in schema studio from public, anon, authenticated;
create table if not exists studio.media (id text primary key,project_id text not null,name text not null,mime text not null,size integer not null,data_url text not null,created bigint not null);
alter table studio.media enable row level security;
revoke all on studio.media from public, anon, authenticated;

drop index if exists studio.studio_one_bootstrap_admin;
create table if not exists studio.schools (id text primary key,name text not null,slug text not null unique,description text not null default '',shared integer not null default 0,created bigint not null);
alter table studio.classes add column if not exists school_id text;
alter table studio.schools enable row level security;
revoke all on studio.schools from public, anon, authenticated;



create table if not exists studio.class_teachers (class_id text not null,user_id text not null,unique(class_id,user_id));
insert into studio.class_teachers(class_id,user_id) select id,teacher from studio.classes on conflict do nothing;
alter table studio.class_teachers enable row level security;
revoke all on studio.class_teachers from public, anon, authenticated;



create table if not exists studio.addresses (class_id text not null,slug text not null,project_id text not null,unique(class_id,slug));
create table if not exists studio.boards (project_id text primary key,enabled integer not null default 0);
create table if not exists studio.scores (id text primary key,project_id text not null,name text not null,score bigint not null,created bigint not null);
insert into studio.addresses(class_id,slug,project_id) select class_id,slug,id from studio.projects on conflict do nothing;
alter table studio.addresses enable row level security;
alter table studio.boards enable row level security;
alter table studio.scores enable row level security;
revoke all on studio.addresses,studio.boards,studio.scores from public,anon,authenticated;



alter table studio.versions add column if not exists origin text not null default '';
alter table studio.versions add column if not exists before_source text not null default '';
alter table studio.versions add column if not exists teaching text not null default '[]';
alter table studio.versions add column if not exists request text not null default '';
create table if not exists studio.questions (id text primary key,project_id text not null,question text not null,answer text not null,created bigint not null);
alter table studio.questions enable row level security;
revoke all on studio.questions from public,anon,authenticated;


alter table studio.projects add column if not exists trashed integer not null default 0;


do $$
begin
 if not exists(select 1 from information_schema.columns where table_schema='studio' and table_name='classes' and column_name='shared') then
  alter table studio.classes add column shared integer not null default 0;
  update studio.classes c set shared=coalesce((select s.shared from studio.schools s where s.id=c.school_id),0);
 end if;
 if not exists(select 1 from information_schema.columns where table_schema='studio' and table_name='classes' and column_name='description') then
  alter table studio.classes add column description text not null default '';
  update studio.classes c set description=coalesce((select s.description from studio.schools s where s.id=c.school_id),'');
 end if;
end $$;

DO $$ BEGIN
 IF EXISTS(SELECT lower(permanent_id) FROM studio.users WHERE role='student' GROUP BY lower(permanent_id) HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM studio.users s JOIN studio.users t ON lower(s.permanent_id)=lower(t.username) WHERE s.role='student' AND t.role<>'student') THEN
  RAISE EXCEPTION 'Student permanent IDs collide with another login. Resolve the collision before migrating.';
 END IF;
END $$;
UPDATE studio.users SET username='~student-login~'||id WHERE role='student';
UPDATE studio.users SET username=lower(permanent_id) WHERE role='student';

ALTER TABLE studio.versions ADD COLUMN IF NOT EXISTS thumbnail text NOT NULL DEFAULT '';
commit;

-- Cross-school access requires explicit site selection.
ALTER TABLE studio.projects ADD COLUMN IF NOT EXISTS share_external integer NOT NULL DEFAULT 0;

BEGIN;
CREATE TABLE IF NOT EXISTS studio.game_saves (project_id text NOT NULL,user_id text NOT NULL,state text NOT NULL,revision integer NOT NULL DEFAULT 1,updated bigint NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS game_save_player ON studio.game_saves(project_id,user_id);
ALTER TABLE studio.game_saves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.game_saves FROM public,anon,authenticated;
COMMIT;

BEGIN;
ALTER TABLE studio.projects ADD COLUMN IF NOT EXISTS pending_review_id text;
ALTER TABLE studio.projects ADD COLUMN IF NOT EXISTS media_revision integer NOT NULL DEFAULT 0;
ALTER TABLE studio.media ADD COLUMN IF NOT EXISTS approved integer NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS studio.publish_reviews (id text PRIMARY KEY NOT NULL,project_id text NOT NULL,version_id text NOT NULL,requested_by text NOT NULL,created bigint NOT NULL,status text NOT NULL DEFAULT 'pending',reviewed_by text,reviewed_at bigint,note text NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS publish_review_queue ON studio.publish_reviews(status,created);
ALTER TABLE studio.publish_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON studio.publish_reviews FROM public,anon,authenticated;
COMMIT;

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

BEGIN;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS queued_at bigint;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS printed_at bigint;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS printed_by text;
CREATE INDEX IF NOT EXISTS topbot_designs_by_class_queue ON studio.topbot_designs(class_id,queued_at,owner_id,id);
COMMIT;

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

BEGIN;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS queued_at bigint;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS printed_at bigint;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS printed_by text REFERENCES studio.users(id);
CREATE INDEX IF NOT EXISTS lab_account_projects_queue ON studio.lab_account_projects(class_id,queued_at,owner_id,id);
COMMIT;
