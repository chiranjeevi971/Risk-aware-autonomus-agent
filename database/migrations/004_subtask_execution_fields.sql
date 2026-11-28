-- Migration 004: Subtask Execution Fields
ALTER TABLE subtasks ADD COLUMN execution_result_json TEXT;
