BEGIN;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS queued_at bigint;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS printed_at bigint;
ALTER TABLE studio.topbot_designs ADD COLUMN IF NOT EXISTS printed_by text;
CREATE INDEX IF NOT EXISTS topbot_designs_by_class_queue ON studio.topbot_designs(class_id,queued_at,owner_id,id);
COMMIT;
