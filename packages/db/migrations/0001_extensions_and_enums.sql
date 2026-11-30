-- Migration 0001: Core PostgreSQL Extensions and Canonical Enums
-- Spec: ADR-0004, Spec §7.1, §7.3

CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

-- 18 Canonical Enums per Spec §7.3
CREATE TYPE "user_status" AS ENUM ('active', 'suspended', 'banned', 'deleted');
CREATE TYPE "staff_role" AS ENUM ('admin', 'manager', 'receptionist');
CREATE TYPE "platform_role" AS ENUM ('superadmin', 'support', 'auditor');
CREATE TYPE "booking_status" AS ENUM ('pending_payment', 'confirmed', 'expired', 'failed_slot_lost', 'cancelled_by_user', 'cancelled_by_club', 'completed');
CREATE TYPE "game_status" AS ENUM ('open', 'full', 'in_progress', 'completed', 'cancelled');
CREATE TYPE "join_mode" AS ENUM ('open', 'request', 'invite_only');
CREATE TYPE "visibility" AS ENUM ('public', 'unlisted', 'club_only');
CREATE TYPE "participant_status" AS ENUM ('invited', 'requested', 'confirmed', 'declined', 'cancelled', 'no_show');
CREATE TYPE "split_mode" AS ENUM ('model_a', 'model_b');
CREATE TYPE "split_status" AS ENUM ('pending', 'paid', 'refunded', 'waived');
CREATE TYPE "payment_status" AS ENUM ('requires_payment_method', 'requires_confirmation', 'processing', 'succeeded', 'failed', 'cancelled', 'refunded', 'partially_refunded');
CREATE TYPE "payment_purpose" AS ENUM ('booking_fee', 'split_share', 'membership_subscription', 'court_light_fee');
CREATE TYPE "refund_reason" AS ENUM ('user_cancellation', 'club_cancellation', 'slot_lost', 'dispute_resolved', 'admin_override');
CREATE TYPE "block_reason" AS ENUM ('maintenance', 'club_event', 'tournament', 'coaching', 'weather', 'renovation');
CREATE TYPE "membership_status" AS ENUM ('active', 'past_due', 'cancelled', 'expired');
CREATE TYPE "report_category" AS ENUM ('no_show', 'late_cancellation', 'inappropriate_behavior', 'contact_exchange_bypass', 'harassment', 'other');
CREATE TYPE "report_status" AS ENUM ('pending', 'under_review', 'resolved_action_taken', 'dismissed');
CREATE TYPE "stripe_account_type" AS ENUM ('standard', 'express', 'custom');
