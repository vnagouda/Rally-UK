-- 0012_app_state_and_indexes.sql
-- Adds durable JSONB state snapshot store for multi-replica API persistence
-- and Option A 18+ eligibility confirmation column on users (R-SAF-1).

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS age_confirmed_18_plus BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS rally_state_snapshots (
  namespace TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rally_state_snapshots_updated_at
  ON rally_state_snapshots (updated_at DESC);
