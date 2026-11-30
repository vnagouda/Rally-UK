-- Migration 0006: Splits, Payments, and Idempotency Keys
-- Spec: Spec §6.5, §7.4, R-PAY-2, R-SPLIT-3

CREATE TABLE IF NOT EXISTS "booking_payment_splits" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "share_amount_pence" INT NOT NULL,
    "status" split_status NOT NULL DEFAULT 'pending',
    "payment_intent_id" VARCHAR(128),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "booking_split_user_unique" UNIQUE ("booking_id", "user_id")
);

CREATE TABLE IF NOT EXISTS "idempotency_keys" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "key_hash" VARCHAR(64) NOT NULL UNIQUE,
    "user_id" UUID REFERENCES "users"("id") ON DELETE CASCADE,
    "request_path" VARCHAR(255) NOT NULL,
    "request_payload_hash" VARCHAR(64) NOT NULL,
    "response_status" INT,
    "response_body" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "expires_at" TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS "payments" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "club_id" UUID NOT NULL REFERENCES "clubs"("id") ON DELETE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "booking_id" UUID REFERENCES "bookings"("id") ON DELETE SET NULL,
    "stripe_payment_intent_id" VARCHAR(128) NOT NULL UNIQUE,
    "amount_pence" INT NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'GBP',
    "status" payment_status NOT NULL DEFAULT 'processing',
    "purpose" payment_purpose NOT NULL DEFAULT 'booking_fee',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
