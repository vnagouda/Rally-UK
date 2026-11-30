# Spec Amendments, Gaps & Clarifications

Companion to `Rally_ Multi-Club Badminton Booking and Matchmaking Platform Build Specification.md` (v1.0).
The Spec is immutable; this file is the **only** place where it is changed or completed. Each entry links an ADR when one exists.

- **A-xxx** = amendment (we deliberately do something different from the Spec)
- **G-xx** = gap or inconsistency found in the Spec, with a proposed resolution (status: Proposed / Accepted / Needs club / Needs founder)

---

## Amendments

| ID | Spec ref | Spec says | We do | Why | ADR |
|---|---|---|---|---|---|
| A-001 | §9.1 | pnpm workspaces + Turborepo | npm workspaces; Turborepo optional later | Already installed; Expo/RN friction with pnpm; reversible | 0006 |
| A-002 | §9.1 | Monorepo: mobile, api, admin, shared, ui-tokens | Adds `packages/db` (Drizzle schema, SQL migrations, seeds) and `packages/config` (lint/ts presets) | Keeps DB code reusable by api, worker and scripts; Spec silent on location | — |
| A-003 | §7.1 | node-pg-migrate *or* Drizzle with custom SQL | Drizzle with custom SQL (the Spec's own alternative) | Founder choice | 0005 |
| A-004 | §9.1 | Admin: Vite or Next.js | Vite + React + Tailwind | Static SPA, simplest | 0008 |
| A-005 | §9 | (not specified) | Separate `worker` process entrypoint for BullMQ in `apps/api` | Independent scaling; webhooks stay fast | — |
| A-006 | §5.1 P10, P19 | Doubles fixed at 4 players (1 host + 3 joiners) | Doubles total capacity configurable from 2 to 8 players (1 to 7 joiners, default 4 total) via interactive stepper | Supports custom social sessions, drills and rotating mixers | 0013 |
| A-007 | §13, §5.1 | Teal (#0F9D8F) / Coral (#FF6F59), Barlow/Barlow Condensed, Claymorphism inset shadows, 5-tab bar with Profile tab | Warm Apricot Mesh (#EA580C/#F27438) + Pure Alabaster (#F5F5F7/#FFFFFF) + Glossy Obsidian (#18181B), bundled Manrope, soft ambient diffused shadows, 4-tab bottom bar + top-right Profile avatar (preserving admin teal/slate preset) | Eliminates three-way token drift and clay/wireframe noise across mobile while keeping admin unchanged | 0014 |
| A-008 | §9.2, F1, P02–P03 | Phone OTP (Twilio Verify) as the sole player sign-in method (no Sign in with Apple) | Multi-provider player auth: Google OAuth 2.0, Apple Sign In (OIDC/JWKS verified in NestJS), and Twilio Verify UK Phone OTP, all minting unified RS256 Rally JWTs + 30-day rotating refresh tokens, backed by `user_identities` (`0011_auth_identities.sql`) and dual-mode persistence (PostgreSQL 16 + local disk snapshot when Docker is offline) | Reduces onboarding friction, satisfies Apple App Store Guideline 4.8 when offering Google Sign-In, avoids third-party Auth SaaS lock-in, and preserves local dev state across restarts | 0015 |

## Gaps & inconsistencies (proposed resolutions)

| ID | Where | Issue | Proposed resolution | Status |
|---|---|---|---|---|
| G-01 | §9.2, §9.3, §7.4 | Staff log in with email + password + TOTP, but §7.4 has no staff account table and `club_staff` columns are undefined. `platform_role` sits on `users` (players) while admins use staff auth. | `staff_accounts` (id, email citext UNIQUE, password_hash, totp_secret_enc, platform_role, status, last_login_at) + `club_staff` (club_id, staff_account_id, role staff_role, UNIQUE pair). Remove `platform_role` from `users` (or keep for future player-side support roles only). | Proposed |
| G-02 | §9.6 | Outbox table referenced but not defined. | `outbox_events` (id bigserial, type, version, aggregate_type, aggregate_id, payload jsonb, created_at, published_at NULL, attempts, last_error). | Proposed |
| G-03 | P31, F25 | Game message board has no table. | `game_messages` (id, game_id, user_id, text varchar(500), created_at, deleted_at, reported_count). | Proposed |
| G-04 | P28, R-NOT-3 | Notification category preferences and privacy settings have no storage. | `user_preferences` (user_id PK, notif_game_activity, notif_ratings, notif_marketing default false, show_photo, games_visibility). | Proposed |
| G-05 | P04, R-SAF-1 | Under-18 attempt stores "hashed phone + blocked-until" — no table. | `signup_blocks` (phone_hash PK, reason, blocked_until). | Proposed |
| G-06 | R-BAN-1, §12 | Bans block re-registration by device id; `devices` is keyed by push token and has no device id. | Add `devices.install_id` (app-generated UUID in SecureStore) + `banned_devices`. Avoid invasive fingerprinting (privacy). | Proposed |
| G-07 | §6.2 R-HOLD-2, §7.4 | Exclusion constraints can't span `bookings` and `court_blocks`; "checked by trigger" is racy under concurrency. | Both write paths take `pg_advisory_xact_lock(hashtextextended(facility_id::text, 0))` before checking/inserting; trigger re-checks overlap inside the lock. | Proposed |
| G-08 | R-JOIN-3 vs §9.4 | Redis key names differ (`gamespot:{game_id}` vs `gamespots:{game}` + `gamespot:{game}:{user}`). | Single source in `packages/shared/constants/redis-keys.ts`: `gamespots:{gameId}` (counter), `gamespot:{gameId}:{userId}` (reservation). | Proposed |
| G-09 | A16, P01 | Feature flags and remote config (`min_supported_version`, `events_enabled`, maintenance) storage undefined. | Store in `platform_settings` (key/value jsonb) with per-club overrides in `club_settings.flags jsonb`; served by `GET /v1/config`. | Proposed |
| G-10 | §7.4 memberships | `expires_on` exists but no job downgrades expired members to visitor audience. | Nightly `membership-expiry` job + check expiry at pricing time. | Proposed |
| G-11 | A05, §7.4 court_blocks | Weekly recurring blocks use `recurring_rule text`, but the exclusion constraint needs concrete ranges. | `court_block_series` (rule) + materialised `court_blocks` rows for a rolling 12-week window (job extends nightly). | Proposed |
| G-12 | F19, §8.3 | Data export is required but has no endpoint. | `POST /v1/me/data-export` → async job → emailed link / in-app download within 30 days. | Proposed |
| G-13 | §7.4 users | `phone_e164 … UNIQUE NOT NULL (nullable after deletion)` is self-contradictory. | Column nullable + partial unique index `WHERE phone_e164 IS NOT NULL`. | Proposed |
| G-14 | §11 Apple review | "Demo account with OTP bypass number" on production. | Single allow-listed reviewer number (config, rotated), bound to a hidden test club whose Stripe account is in test mode or uses a £0.50 refundable flow; audited. Needs founder decision. | Needs founder |
| G-15 | A03/A04 | Walk-in / desk-created bookings (`source='admin'`): payment method undefined (card terminal, cash, MyCourts). | Pilot: desk bookings are "external" blocks only; no Rally payment. Revisit post-pilot. | Needs club |
| G-16 | §7.4 users.dob | CHECK uses non-immutable `current_date`. | Enforce 18+ in the service + insert trigger; no CHECK constraint. | Accepted (Spec already notes this) |
| G-17 | §6.6 R-SPLIT-2 | Late joiners allowed until start−30 min, but no constant in §6.1. | Add `LATE_JOIN_CUTOFF = 30 min` to constants. | Proposed |
| G-18 | §8.6 | Twilio status webhook signature verification not stated. | Verify `X-Twilio-Signature` on all Twilio webhooks. | Proposed |
| G-19 | §5.1 P02 | "Restore your account?" during 30-day deletion grace — no endpoint. | `POST /v1/auth/restore` after OTP verify when account is soft-deleted. | Proposed |

## Questions still open with the pilot club
See Spec §16.1 (Q1–Q15). Track answers here as they arrive:

| Q | Answer | Date | Encoded where |
|---|---|---|---|
| — | — | — | — |

