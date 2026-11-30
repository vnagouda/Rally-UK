-- Migration 0010: Slice S2 Book & Pay Core Primitives
-- Spec: Spec §6.1, §6.2, §6.5, §7.3, §7.4, R-HOLD-1..7, R-PAY-1..5, R-CAN-1..7

-- 1. Extend Canonical Enums
ALTER TYPE "game_status" ADD VALUE IF NOT EXISTS 'draft' BEFORE 'open';
ALTER TYPE "game_status" ADD VALUE IF NOT EXISTS 'closed';
ALTER TYPE "game_status" ADD VALUE IF NOT EXISTS 'locked';

ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'user_cancellation_policy';
ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'joiner_leave';
ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'reimbursement';
ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'game_full_race';
ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'rebooked_slot';
ALTER TYPE "refund_reason" ADD VALUE IF NOT EXISTS 'admin_goodwill';

ALTER TYPE "block_reason" ADD VALUE IF NOT EXISTS 'weather_or_leak';
ALTER TYPE "block_reason" ADD VALUE IF NOT EXISTS 'external_system';
ALTER TYPE "block_reason" ADD VALUE IF NOT EXISTS 'other';

-- 2. Alter Bookings Table for Holds, Pricing & Cancellations
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "hold_expires_at" TIMESTAMPTZ;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "price_breakdown" JSONB;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "hold_extended" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "stripe_payment_intent_id" VARCHAR(128);
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMPTZ;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancellation_reason" TEXT;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "refund_amount_pence" INT NOT NULL DEFAULT 0;

-- Partial Index for Hold Sweeper Job (R-HOLD-5)
CREATE INDEX IF NOT EXISTS "bookings_hold_expires_at_idx"
    ON "bookings" ("hold_expires_at")
    WHERE "status" = 'pending_payment';

CREATE INDEX IF NOT EXISTS "bookings_stripe_pi_idx"
    ON "bookings" ("stripe_payment_intent_id")
    WHERE "stripe_payment_intent_id" IS NOT NULL;

-- 3. Webhook Intake Table for Stripe Events (R-PAY-2)
CREATE TABLE IF NOT EXISTS "stripe_events" (
    "id" VARCHAR(128) PRIMARY KEY,
    "type" VARCHAR(100) NOT NULL,
    "account" VARCHAR(100),
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "processed_at" TIMESTAMPTZ,
    "error" TEXT
);

CREATE INDEX IF NOT EXISTS "stripe_events_type_idx" ON "stripe_events" ("type");
CREATE INDEX IF NOT EXISTS "stripe_events_processed_at_idx" ON "stripe_events" ("processed_at") WHERE "processed_at" IS NULL;

-- 4. Refunds Tracking Table (R-CAN-1..7, R-PAY-1)
CREATE TABLE IF NOT EXISTS "refunds" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "payment_id" UUID REFERENCES "payments"("id") ON DELETE SET NULL,
    "booking_id" UUID REFERENCES "bookings"("id") ON DELETE SET NULL,
    "stripe_refund_id" VARCHAR(128) NOT NULL UNIQUE,
    "amount_pence" INT NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'GBP',
    "reason" refund_reason NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'succeeded',
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "refunds_booking_id_idx" ON "refunds" ("booking_id");
CREATE INDEX IF NOT EXISTS "refunds_payment_id_idx" ON "refunds" ("payment_id");

-- 5. Alter Clubs Table for Stripe Connect Capabilities (F23, A12)
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "stripe_charges_enabled" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "stripe_payouts_enabled" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "clubs" ADD COLUMN IF NOT EXISTS "stripe_details_submitted" BOOLEAN NOT NULL DEFAULT FALSE;

-- 6. Alter Club Settings Table for Rebooked Slot Policy & Parity (R-CAN-7)
ALTER TABLE "club_settings" ADD COLUMN IF NOT EXISTS "rebooked_slot_refund" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "club_settings" ADD COLUMN IF NOT EXISTS "platform_inventory_only" BOOLEAN NOT NULL DEFAULT FALSE;

-- 7. Synchronize Existing Table Columns
ALTER TABLE "court_blocks" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE "booking_payment_splits" ADD COLUMN IF NOT EXISTS "stripe_payment_intent_id" VARCHAR(128);
