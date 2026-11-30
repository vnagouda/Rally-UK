-- Migration 0011: Multi-Provider Auth Identities & Nullable Phone
-- Spec: Spec §7.4, §9.2, G-13, ADR-0015, Amendment A-008

-- Allow OAuth-first (Google / Apple) users without an initial phone number (G-13)
ALTER TABLE "users" ALTER COLUMN "phone_e164" DROP NOT NULL;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone_hash" VARCHAR(64);
ALTER TABLE "users" ALTER COLUMN "phone_hash" DROP NOT NULL;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email" CITEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "auth_provider" VARCHAR(20) NOT NULL DEFAULT 'phone';

-- Replace active-only phone index with nullable-safe partial unique indexes
DROP INDEX IF EXISTS "users_phone_e164_active_idx";

CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_e164_unique_idx"
    ON "users" ("phone_e164")
    WHERE "phone_e164" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_hash_unique_idx"
    ON "users" ("phone_hash")
    WHERE "phone_hash" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique_idx"
    ON "users" ("email")
    WHERE "email" IS NOT NULL;

-- Federated / multi-provider identity links (phone, google, apple)
CREATE TABLE IF NOT EXISTS "user_identities" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "provider" VARCHAR(20) NOT NULL,
    "provider_subject" VARCHAR(255) NOT NULL,
    "email" CITEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "last_sign_in_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "user_identities_provider_subject_unique" UNIQUE ("provider", "provider_subject")
);

CREATE INDEX IF NOT EXISTS "user_identities_user_id_idx"
    ON "user_identities" ("user_id");

CREATE INDEX IF NOT EXISTS "user_identities_email_idx"
    ON "user_identities" ("email")
    WHERE "email" IS NOT NULL;
