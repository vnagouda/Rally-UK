-- Migration 0007: Ratings and Reliability History
-- Spec: Spec §6.9, §6.10, §7.4, R-REL-1..4

CREATE TABLE IF NOT EXISTS "user_ratings" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "sport_id" VARCHAR(32) NOT NULL REFERENCES "sports"("id"),
    "mu" NUMERIC(6, 3) NOT NULL DEFAULT 25.000,
    "sigma" NUMERIC(6, 3) NOT NULL DEFAULT 8.333,
    "games_played" INT NOT NULL DEFAULT 0,
    "reliability_score" NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "user_rating_sport_unique" UNIQUE ("user_id", "sport_id")
);

CREATE TABLE IF NOT EXISTS "rating_history" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "game_id" UUID REFERENCES "games"("id") ON DELETE SET NULL,
    "mu_before" NUMERIC(6, 3) NOT NULL,
    "mu_after" NUMERIC(6, 3) NOT NULL,
    "sigma_before" NUMERIC(6, 3) NOT NULL,
    "sigma_after" NUMERIC(6, 3) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "reliability_history" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "event_type" VARCHAR(32) NOT NULL, -- 'attended', 'late_drop', 'no_show'
    "score_before" NUMERIC(5, 2) NOT NULL,
    "score_after" NUMERIC(5, 2) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
