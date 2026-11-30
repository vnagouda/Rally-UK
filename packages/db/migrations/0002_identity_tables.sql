-- Migration 0002: Identity and Authentication Tables
-- Spec: Spec §7.4, G-13, ADR-0007

CREATE TABLE IF NOT EXISTS "users" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "phone_e164" CITEXT NOT NULL,
    "first_name" VARCHAR(50) NOT NULL,
    "last_name" VARCHAR(50) NOT NULL,
    "email" CITEXT,
    "date_of_birth" DATE NOT NULL,
    "status" user_status NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- G-13: Partial unique index on phone_e164 for active users
CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_e164_active_idx" ON "users" ("phone_e164") WHERE status != 'deleted';

CREATE TABLE IF NOT EXISTS "user_preferences" (
    "user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
    "push_notifications_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "sms_notifications_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "email_notifications_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "devices" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "device_install_id" VARCHAR(128) NOT NULL,
    "platform" VARCHAR(16) NOT NULL,
    "push_token" TEXT,
    "last_active_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "banned_devices" (
    "device_install_id" VARCHAR(128) PRIMARY KEY,
    "reason" TEXT NOT NULL,
    "banned_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "signup_blocks" (
    "phone_hash" VARCHAR(64) PRIMARY KEY,
    "blocked_until" TIMESTAMPTZ NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "family_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL UNIQUE,
    "is_revoked" BOOLEAN NOT NULL DEFAULT FALSE,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "staff_accounts" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "email" CITEXT NOT NULL UNIQUE,
    "password_hash" VARCHAR(255) NOT NULL,
    "first_name" VARCHAR(50) NOT NULL,
    "last_name" VARCHAR(50) NOT NULL,
    "platform_role" platform_role,
    "status" user_status NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "sports" (
    "id" VARCHAR(32) PRIMARY KEY,
    "name" VARCHAR(64) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS "sport_levels" (
    "id" VARCHAR(32) PRIMARY KEY,
    "sport_id" VARCHAR(32) NOT NULL REFERENCES "sports"("id"),
    "level_number" INT NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "description" TEXT
);

CREATE TABLE IF NOT EXISTS "user_sport_profiles" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "sport_id" VARCHAR(32) NOT NULL REFERENCES "sports"("id"),
    "self_assessed_level" INT NOT NULL,
    "verified_level" INT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "user_sport_profile_unique" UNIQUE ("user_id", "sport_id")
);
