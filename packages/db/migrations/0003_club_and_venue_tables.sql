-- Migration 0003: Club, Venue, Facility and Policy Tables
-- Spec: Spec §7.4, ADR-0004

CREATE TABLE IF NOT EXISTS "clubs" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL UNIQUE,
    "stripe_account_id" VARCHAR(100),
    "stripe_account_type" stripe_account_type NOT NULL DEFAULT 'standard',
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Europe/London',
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "club_settings" (
    "club_id" UUID PRIMARY KEY REFERENCES "clubs"("id") ON DELETE CASCADE,
    "guest_booking_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "max_advance_booking_days" INT NOT NULL DEFAULT 14,
    "cancellation_grace_minutes" INT NOT NULL DEFAULT 15,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "club_staff" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "role" staff_role NOT NULL DEFAULT 'receptionist',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "club_staff_unique" UNIQUE ("club_id", "user_id")
);

CREATE TABLE IF NOT EXISTS "venues" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "name" VARCHAR(100) NOT NULL,
    "address_line1" VARCHAR(100) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "location" geography(Point, 4326) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "venues_location_gist" ON "venues" USING gist ("location");

CREATE TABLE IF NOT EXISTS "facilities" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "venue_id" UUID NOT NULL REFERENCES "venues"("id") ON DELETE CASCADE,
    "name" VARCHAR(64) NOT NULL,
    "sport_id" VARCHAR(32) NOT NULL REFERENCES "sports"("id"),
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "slot_templates" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID NOT NULL REFERENCES "facilities"("id") ON DELETE CASCADE,
    "day_of_week" INT NOT NULL, -- 0=Sun..6=Sat
    "start_time_local" TIME NOT NULL,
    "duration_minutes" INT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "membership_tiers" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "name" VARCHAR(64) NOT NULL,
    "monthly_fee_pence" INT NOT NULL,
    "annual_fee_pence" INT NOT NULL,
    "booking_window_days" INT NOT NULL DEFAULT 14,
    "daily_peak_booking_cap" INT NOT NULL DEFAULT 2,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "memberships" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "tier_id" UUID NOT NULL REFERENCES "membership_tiers"("id") ON DELETE RESTRICT,
    "status" membership_status NOT NULL DEFAULT 'active',
    "valid_from" TIMESTAMPTZ NOT NULL,
    "valid_until" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "price_rules" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "facility_id" UUID REFERENCES "facilities"("id") ON DELETE CASCADE,
    "tier_id" UUID REFERENCES "membership_tiers"("id") ON DELETE CASCADE,
    "is_peak" BOOLEAN NOT NULL DEFAULT FALSE,
    "hourly_rate_pence" INT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "booking_rules" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "name" VARCHAR(64) NOT NULL,
    "max_advance_days" INT NOT NULL DEFAULT 14,
    "release_time_local" TIME NOT NULL DEFAULT '07:00:00',
    "max_daily_peak_bookings" INT NOT NULL DEFAULT 2,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "cancellation_policies" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "hours_before_start" INT NOT NULL,
    "refund_percentage" INT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
