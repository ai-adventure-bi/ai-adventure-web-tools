BEGIN;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS queued_at bigint;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS printed_at bigint;
ALTER TABLE studio.lab_account_projects ADD COLUMN IF NOT EXISTS printed_by text REFERENCES studio.users(id);
CREATE INDEX IF NOT EXISTS lab_account_projects_queue ON studio.lab_account_projects(class_id,queued_at,owner_id,id);
COMMIT;
