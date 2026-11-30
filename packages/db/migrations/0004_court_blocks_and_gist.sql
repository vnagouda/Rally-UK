-- Migration 0004: Court Blocks and GiST Exclusion Constraints
-- Spec: Spec §7.4, R-HOLD-2, ADR-0004

CREATE TABLE IF NOT EXISTS "court_block_series" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID NOT NULL REFERENCES "facilities"("id") ON DELETE CASCADE,
    "recurrence_rule" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "court_blocks" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID NOT NULL REFERENCES "facilities"("id") ON DELETE CASCADE,
    "series_id" UUID REFERENCES "court_block_series"("id") ON DELETE SET NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "reason" block_reason NOT NULL DEFAULT 'maintenance',
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "court_blocks_facility_during_excl"
        EXCLUDE USING gist (facility_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
);
