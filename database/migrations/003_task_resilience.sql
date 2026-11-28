-- Migration 003: Task Resilience & Idempotency Columns
ALTER TABLE tasks ADD COLUMN idempotency_key VARCHAR(100);
ALTER TABLE tasks ADD COLUMN retry_count INTEGER DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_tasks_idempotency ON tasks(idempotency_key);
