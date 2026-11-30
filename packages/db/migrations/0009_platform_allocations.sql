-- Migration 0009: Platform Allocations for Parallel Pilot Carve-Outs
-- Spec: Spec §6.4 (R-RULE-4), §7.4, §8.4, §15.4

CREATE TABLE IF NOT EXISTS "platform_allocations" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID NOT NULL REFERENCES "facilities"("id") ON DELETE CASCADE,
    "platform_name" VARCHAR(64) NOT NULL DEFAULT 'rally',
    "day_of_week" INT NOT NULL, -- 0=Sun..6=Sat
    "start_time" TIME NOT NULL,
    "end_time" TIME NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "platform_allocations_lookup" ON "platform_allocations" ("club_id", "facility_id", "day_of_week");
