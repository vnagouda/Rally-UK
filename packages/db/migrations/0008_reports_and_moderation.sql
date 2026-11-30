-- Migration 0008: Reports, Moderation Actions, and Audit Logs
-- Spec: Spec §7.4, R-SAF-1..4

CREATE TABLE IF NOT EXISTS "user_reports" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "reporter_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "reported_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "game_id" UUID REFERENCES "games"("id") ON DELETE SET NULL,
    "category" report_category NOT NULL,
    "status" report_status NOT NULL DEFAULT 'pending',
    "details" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "moderation_actions" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "report_id" UUID REFERENCES "user_reports"("id") ON DELETE SET NULL,
    "target_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "action_type" VARCHAR(32) NOT NULL, -- 'warning', 'suspension', 'ban'
    "reason" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ,
    "staff_account_id" UUID REFERENCES "staff_accounts"("id") ON DELETE SET NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "actor_type" VARCHAR(32) NOT NULL, -- 'user', 'staff', 'system'
    "action" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(64) NOT NULL,
    "entity_id" UUID,
    "diff" JSONB,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
