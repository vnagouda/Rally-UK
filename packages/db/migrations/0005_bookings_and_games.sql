-- Migration 0005: Bookings and Games
-- Spec: Spec §6.2, §7.4, R-GAME-1, R-HOLD-2

CREATE TABLE IF NOT EXISTS "bookings" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID NOT NULL REFERENCES "facilities"("id") ON DELETE RESTRICT,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "status" booking_status NOT NULL DEFAULT 'pending_payment',
    "court_fee_pence" INT NOT NULL,
    "total_amount_pence" INT NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'GBP',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "bookings_facility_during_excl"
        EXCLUDE USING gist (facility_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
        WHERE (status IN ('pending_payment', 'confirmed'))
);

CREATE TABLE IF NOT EXISTS "games" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "booking_id" UUID NOT NULL UNIQUE REFERENCES "bookings"("id") ON DELETE CASCADE,
    "host_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "status" game_status NOT NULL DEFAULT 'open',
    "join_mode" join_mode NOT NULL DEFAULT 'open',
    "visibility" visibility NOT NULL DEFAULT 'public',
    "max_participants" INT NOT NULL DEFAULT 4,
    "min_level" INT NOT NULL DEFAULT 1,
    "max_level" INT NOT NULL DEFAULT 7,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "game_participants" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "game_id" UUID NOT NULL REFERENCES "games"("id") ON DELETE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "status" participant_status NOT NULL DEFAULT 'confirmed',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "game_participant_unique" UNIQUE ("game_id", "user_id")
);
