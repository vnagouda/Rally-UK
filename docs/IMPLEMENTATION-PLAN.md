# Rally — Complete Implementation Plan (S0 → S6)

> **Source of truth:** `Rally_ Multi-Club Badminton Booking and Matchmaking Platform Build Specification.md` (v1.0), `docs/spec/AMENDMENTS.md` (`A-001..005`, `G-01..19`), and `docs/adr/0001..0012`.

---

## 1. Architecture & Target Monorepo Tree

```
sportsapp-uk/
├── .nvmrc                              # v24.18.0 (or active LTS)
├── .env.example                        # All env vars documented
├── package.json                        # Root npm workspaces scripts
├── infra/
│   ├── docker-compose.yml              # PostGIS 16, Redis 7, Floci :4566, Mailpit, stripe-cli
│   └── init-floci.sh                   # Creates local S3 bucket (rally-media) & SES identities
├── packages/
│   ├── config/                         # Shared tsconfig.base.json, eslint, prettier
│   ├── ui-tokens/                      # Brand colors (#0F9D8F, #FF6F59), Barlow scale, radii, shadows
│   ├── shared/
│   │   ├── src/
│   │   │   ├── constants/              # Spec §6.1 constants + redis-keys.ts (G-08)
│   │   │   ├── enums/                  # Spec §7.3 enums (18 enums)
│   │   │   ├── errors/                 # Spec §8.2 error codes (24 typed error codes)
│   │   │   ├── contracts/              # Zod request/response schemas for all endpoints
│   │   │   ├── domain/
│   │   │   │   ├── money.ts            # Integer pence value object & arithmetic
│   │   │   │   ├── clock.ts            # Clock interface + SystemClock + FakeClock
│   │   │   │   ├── state-machines.ts   # Explicit transition tables + assertTransition()
│   │   │   │   ├── slots.ts            # DST-safe slot template expansion (R-TIME-1..4)
│   │   │   │   ├── pricing.ts          # Slot-unit pricing, guest fees, share floor rounding (R-PRICE-1..4)
│   │   │   │   ├── cancellation.ts     # Tiered refund calculator + grace period (R-CAN-1..7)
│   │   │   │   ├── rules-engine.ts     # Advance window, release time, daily/weekly/peak caps (R-RULE-1..7)
│   │   │   │   ├── ratings.ts          # Bayesian shrinkage, recency, trust, outlier, anti-clique (6.9.2)
│   │   │   │   ├── reliability.ts      # Last-20 attendance %, gates (<70%, <50%, 2 no-shows/30d) (R-REL-1..4)
│   │   │   │   ├── search-rank.ts      # Recommended score formula (0.35 level + 0.30 dist + 0.20 time + 0.15 social)
│   │   │   │   └── text-filter.ts      # Phone/email/URL/profanity regex filter (R-SAF-4)
│   │   │   └── index.ts
│   │   └── test/                       # 100% unit test suite named by Spec rule IDs
│   └── db/
│       ├── drizzle.config.ts
│       ├── migrations/                 # Sequential forward-only SQL migrations (0001..0008)
│       ├── src/
│       │   ├── custom-types.ts         # tstzrange, geography(Point, 4326), bytea, citext
│       │   ├── schema/                 # Drizzle table definitions matching migrations
│       │   ├── locks.ts                # pg_advisory_xact_lock helper for facility overlap (G-07)
│       │   ├── migrate.ts              # Programmatic migration runner
│       │   ├── seed-wrfc.ts            # Pilot club (WRFC 7 courts, tiers, rules, sport_levels)
│       │   └── index.ts
├── apps/
│   ├── api/                            # NestJS API + Worker
│   ├── mobile/                         # Expo React Native Player App (P01–P31)
│   └── admin/                          # Vite + React + Tailwind Club & Platform Dashboard (A01–A16)
```

---

## 2. Database Migration Plan (`packages/db/migrations`)

Every constraint that ORMs cannot express is written in clean, forward-only SQL migrations and tested against a real `postgis/postgis:16-3.4` container.

| Migration File | Contents | Key Constraints & Spec / Gap Refs |
|---|---|---|
| `0001_extensions_and_enums.sql` | `CREATE EXTENSION IF NOT EXISTS postgis, btree_gist, pgcrypto, citext;` + all 18 enums from Spec §7.3 + `updated_at` trigger function | Spec §7.1, §7.3 |
| `0002_identity_and_sports.sql` | `users`, `user_preferences` (`G-04`), `devices` (with `install_id`, `G-06`), `banned_devices` (`G-06`), `signup_blocks` (`G-05`), `refresh_tokens`, `staff_accounts` (`G-01`), `sports`, `sport_levels`, `user_sport_profiles` | Partial unique `users(phone_e164) WHERE phone_e164 IS NOT NULL` (`G-13`); 18+ DOB trigger (`G-16`); `UNIQUE(user_id, sport_id)` |
| `0003_clubs_venues_rules.sql` | `clubs`, `club_settings`, `club_staff` (`G-01`), `venues`, `facilities`, `slot_templates`, `membership_tiers`, `memberships`, `price_rules`, `booking_rules`, `cancellation_policies`, `platform_allocations`, `court_block_series` (`G-11`), `court_blocks` | `GIST(venues.location)`; `UNIQUE(venue_id, sport_id, number)`; `court_blocks EXCLUDE USING gist (facility_id WITH =, during WITH &&)` |
| `0004_bookings_and_games.sql` | `bookings`, `games`, `game_participants`, `game_waitlist`, `game_messages` (`G-03`) | `bookings EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment','confirmed'))` (`R-HOLD-2`); `CHECK (lower(during) < upper(during))`; `games.booking_id UNIQUE NOT NULL` (`R-GAME-1`); `GIST(games.location)` |
| `0005_payments_and_splits.sql` | `stripe_accounts`, `stripe_events`, `payments`, `refunds`, `booking_payment_splits`, `idempotency_keys` | `UNIQUE(stripe_payment_intent_id)`, `UNIQUE(idempotency_key)`, `UNIQUE(game_id, participant_id)` on splits |
| `0006_trust_and_moderation.sql` | `peer_ratings`, `no_show_flags`, `reports`, `user_blocks` | `UNIQUE(game_id, rater_id, ratee_id)`, `CHECK (rater_id <> ratee_id)`, `CHECK (level BETWEEN 1 AND 7)` (`R-RAT-2`) |
| `0007_ops_outbox_audit.sql` | `outbox_events` (`G-02`), `notifications`, `audit_log`, `support_tickets`, `platform_settings` | Revoke `UPDATE, DELETE` on `audit_log` from app role (Spec §7.4) |
| `0008_phase2_events.sql` | `events`, `event_registrations` (feature-flagged behind `events_enabled`) | Spec §7.4 |

---

## 3. Slice-by-Slice Implementation Plan

### Slice S0 — Foundations (Est. 2 weeks)
**Goal:** Monorepo hygiene, local Docker + Floci stack, complete pure domain library with unit tests, database schema & migrations, API core plumbing, and phone OTP auth (`P01`–`P06`).

#### Step S0.1 — Git Baseline & Workspace Hygiene
1. Commit current baseline state to `master` so history is preserved before removing legacy files.
2. Add `.nvmrc` (`24.18.0`), `.env.example`, and root `package.json` scripts (`build`, `lint`, `typecheck`, `test`, `db:migrate`, `db:seed`, `dev:api`, `dev:worker`, `dev:mobile`, `dev:admin`).
3. Create `packages/config` (shared strict `tsconfig.base.json` with `noUncheckedIndexedAccess: true`, ESLint flat config, Prettier).
4. Create `packages/ui-tokens` exporting brand colors (`teal-600: #0F9D8F`, `teal-700: #0B7F74`, `coral-500: #FF6F59`, slate scale, semantic status colors), Barlow typography scale, radii, and elevation tokens.
5. Delete legacy `apps/api/prisma/schema.prisma`.

#### Step S0.2 — Local Infrastructure (`infra/docker-compose.yml`)
1. Create `infra/docker-compose.yml` with pinned images:
   - `postgres`: `postgis/postgis:16-3.4` (port `5432`, healthcheck `pg_isready`)
   - `redis`: `redis:7.4-alpine` (port `6379`, healthcheck `redis-cli ping`)
   - `floci`: `floci/floci` pinned tag (port `4566`, S3 + SES + Secrets Manager)
   - `mailpit`: `axllent/mailpit:v1.21` (ports `1025`/`8025` for local email preview)
   - `stripe-cli`: optional profile forwarding to `http://host.docker.internal:3000/v1/webhooks/stripe/connect`
2. Add `infra/init-floci.sh` to create the `rally-media` S3 bucket and verify SES sender identity on startup.

#### Step S0.3 — `packages/shared` (Contracts, Constants & Pure Domain Engine)
1. **Constants (`src/constants/`):** All Spec §6.1 constants (`HOLD_TTL_MS`, `HOLD_EXTENSION_MS`, `JOIN_RESERVE_TTL_MS`, `APPROVAL_PAY_WINDOW_MS`, `WAITLIST_OFFER_WINDOW_MS`, `DROP_CUTOFF_HOURS_OPTIONS`, `LATE_JOIN_CUTOFF_MINS` (`G-17`), etc.) + `redis-keys.ts` (`G-08`).
2. **Enums & Errors (`src/enums/`, `src/errors/`):** All 18 enums (§7.3) and 24 error codes (§8.2) with HTTP status mappings.
3. **Pure Domain Functions (`src/domain/`):**
   - `money.ts`: integer pence assertions, pro-rata slot calculation, `calculateShare(courtFeePence, totalPlayers)` returning `{ sharePence, bookerRemainderPence }` (`R-PRICE-3`).
   - `slots.ts`: converts `slot_templates` local times in `Europe/London` to UTC `tstzrange` slots using Luxon/Temporal; skips spring-forward missing hour (`01:00–01:59` on `2027-03-28`) and emits both `01:00 BST` and `01:00 GMT` on autumn fallback (`2027-10-31`) (`R-TIME-1..4`).
   - `pricing.ts`: evaluates overlapping `price_rules` by priority across slot units (`R-PRICE-1`) and computes guest fees (`R-PRICE-2`).
   - `rules-engine.ts`: evaluates advance booking windows + release times (`R-RULE-1`), daily/weekly caps (`R-RULE-2`), first-hour peak release limit (`R-RULE-3`), and platform allocation carve-outs (`R-RULE-4`).
   - `cancellation.ts`: evaluates policy tiers + grace period (`R-CAN-1`, `R-CAN-6`).
   - `ratings.ts`: Bayesian-shrunk weighted mean `C = (k*S + sum(w_i * r_i)) / (k + sum(w_i))` with recency `0.5^(ageDays/120)`, rater trust (`0.5` vs `1.0`), outlier factor (`0.25` when `n>=5` and `|r_i - median| > 2`), anti-clique (`0.5`), and effective level (`6.9.2`).
   - `reliability.ts`: last-20 attendance calculator + gate evaluator (`R-REL-1..4`).
   - `state-machines.ts`: transition maps for `booking_status`, `game_status`, `participant_status`, `split_status`, `payment_status`, `waitlist_status`.
4. **Unit Tests (`packages/shared/test/`):** Jest/Vitest suite covering every `R-*` rule and DST fixture.

#### Step S0.4 — `packages/db` (Drizzle Schema, Migrations & WRFC Seed)
1. Write SQL migrations `0001`–`0008` and matching Drizzle table schemas in `packages/db/src/schema/`.
2. Write `locks.ts` with `acquireFacilityLock(tx, facilityId)` using `pg_advisory_xact_lock(hashtextextended(facility_id::text, 0))` (`G-07`).
3. Write `seed-wrfc.ts`: seeds `badminton` sport, 1–7 `sport_levels` (§6.9.1), default `platform_settings` (§6.1), and the pilot club **Wimbledon Racquets & Fitness Club** (7 courts, Full/Off-Peak/Junior tiers, assumed £10 member / £26 visitor pricing rules, 14-day 11:00 member window, same-day visitor window, 48h cancellation policy, sample `platform_allocations`).

#### Step S0.5 — `apps/api` Core Plumbing & Auth (`UF1`)
1. **Cross-cutting modules:**
   - `ConfigModule`: validates all env vars with zod at startup; blocks `fake` adapters when `NODE_ENV=production`.
   - `LoggerModule`: `nestjs-pino` with request ID correlation and PII redaction (`phone`, `authorization`, `code`).
   - `ClockModule`: global `CLOCK` provider (`SystemClock` in prod, `FakeClock` in tests).
   - `DatabaseModule` & `RedisModule`: Drizzle pool + `ioredis` connections + `/v1/health` and `/v1/ready` checks.
   - `GlobalExceptionFilter`: formats all errors into `{ error: { code, message, details } }` (§8.1).
   - `IdempotencyInterceptor`: enforces `Idempotency-Key` header on mutating POSTs using `idempotency_keys` table; returns `422 IDEMPOTENCY_MISMATCH` if body hash differs (§8.1).
   - `RateLimitGuard`: Redis token-bucket limiter (§8.1).
   - `PortsModule`: interfaces + `Fake*` and real adapters for `OtpPort` (Twilio Verify), `SmsPort` (Twilio), `PushPort` (Expo), `EmailPort` (SES/Floci), `ObjectStoragePort` (S3/Floci), `GeocodingPort` (postcodes.io + Redis cache), `PaymentsPort` (Stripe Connect).
2. **Player Auth & Profile Endpoints (§8.3):**
   - `POST /v1/auth/otp/send` (rate-limited 5/h per phone, 20/h per IP; checks `signup_blocks` & `banned_devices`).
   - `POST /v1/auth/otp/verify` (5 tries then 15m lockout; mints RS256 15m access JWT + 30d rotating refresh token in `refresh_tokens`; detects soft-deleted account within 30d grace for `G-19`).
   - `POST /v1/auth/refresh` (family token rotation + reuse revocation), `POST /v1/auth/logout`, `POST /v1/auth/restore` (`G-19`).
   - `GET /v1/config` (remote config: `min_supported_version`, `events_enabled`, `maintenance`).
   - `GET/PATCH /v1/me` (enforces 18+ DOB; if `<18`, writes `signup_blocks` for 30 days and returns `422 UNDERAGE`, `P04`).
   - `PUT /v1/me/sports/:sport/level` (enforces 14-day cooldown `R-RAT-11`).
   - `POST /v1/me/devices` (registers Expo push token + `install_id`).

#### Step S0.6 — Mobile Foundations & Onboarding (`P01`–`P06`)
1. Add `expo-dev-client`, `expo-secure-store`, `@tanstack/react-query`, `@react-native-community/netinfo`, `zod`; configure `eas.json` profiles (`development`, `preview`, `production`, ADR-0009).
2. Build `lib/api-client.ts` (typed fetch wrapper with silent JWT refresh, `Idempotency-Key` generator, and offline mutation guard per §5.0).
3. Build `<ClaySurface level={1|2|3}>` and universal state wrappers (`ScreenStateBoundary`, `OfflineBanner`, `ForcedUpdateModal`, `MaintenanceScreen`) in `components/ds/`.
4. Rewire screens:
   - `P01` (`app/index.tsx`): Splash, remote config fetch, forced update check, session bootstrap.
   - `P02` (`app/phone.tsx`): UK `+44` mobile validation, legal links, calls `POST /v1/auth/otp/send`, handles 30d restore prompt.
   - `P03` (`app/otp.tsx`): Replace fake 6-digit bypass with real `POST /v1/auth/otp/verify`, 30s resend timer, attempt counter.
   - `P04` (`app/onboarding/profile.tsx` — **new**): First/last name, DOB picker (18+ gate), optional avatar upload (via S3/Floci signed URL), email (optional), Terms checkbox.
   - `P05` (`app/onboarding/level.tsx` — **new**): 1–7 level cards with WRFC descriptors + Singles/Doubles/Both picker.
   - `P06` (`app/onboarding/permissions.tsx` — **new**): Location & notification permission primers.

---

### Slice S1 — Club Config & Availability (Est. 2.5 weeks)
**Goal:** Scaffold `apps/admin` (`A01`, `A06`–`A10`, `A15`), build the DST-safe availability & rules engines in the API, and wire read-only venue discovery and slot selection (`P07`–`P09`).

#### Step S1.1 — API: Club Config, Postcode Search & Availability Engine
1. **Staff Auth & Tenancy Guards (§9.2–9.3):**
   - Staff login (`POST /v1/club/auth/login` with email + argon2id password + TOTP for managers, or magic link for staff).
   - `ClubRoleGuard`: verifies JWT audience `club`, checks `club_staff` membership for `:clubId`, returns `404 NOT_FOUND` on cross-tenant access (BOLA protection).
2. **Club Config CRUD (`/v1/club/:clubId/...`, §8.4):**
   - `/facilities`, `/slot-templates`, `/price-rules` (with gap validation blocking publish), `/booking-rules`, `/cancellation-policies`, `/platform-allocations`, `/profile`.
3. **Player Discovery & Availability Endpoints (§8.3):**
   - `GET /v1/geo/postcode/:pc`: proxies `postcodes.io` with 30-day Redis cache + seeded outcode fallback (§9.8).
   - `GET /v1/venues`: PostGIS `ST_DWithin` radius search, returns distance in miles (`ST_Distance / 1609.344`), user-specific "from £X/hr", and next 3 available slot chips.
   - `GET /v1/venues/:id`: venue details, courts, user-specific prices, rules, cancellation policy tiers.
   - `GET /v1/venues/:id/availability`: generates slots from `slot_templates` in `Europe/London`, filters by `platform_allocations` (if `platform_inventory_only`), subtracts active `bookings` and `court_blocks`, applies `booking_rules` & `price_rules` for the caller's membership audience.

#### Step S1.2 — Club Dashboard (`apps/admin`: `A01`, `A06`–`A10`, `A15`)
1. Scaffold `apps/admin` with Vite + React + TypeScript + Tailwind (consuming `packages/ui-tokens`) + TanStack Query + React Router.
2. Implement screens:
   - `A01` Staff Login (email + password + TOTP).
   - `A06` Courts CRUD (blocks deactivation if future bookings exist).
   - `A07` Hours & Slot Templates editor.
   - `A08` Pricing Rules editor + interactive **Price Calendar Preview** (highlights any unpriced gaps).
   - `A09` Booking Rules editor (advance windows, release times, caps, `platform_inventory_only` + allocation editor).
   - `A10` Cancellation Policy tiers editor + preview calculator.
   - `A15` Club Profile & photo uploader (S3/Floci signed URLs, EXIF stripped).

#### Step S1.3 — Mobile Venue Search & Slot Selection (`P07`–`P09`)
1. Update bottom tabs in `apps/mobile/app/(main)/_layout.tsx` to the Spec's 5 tabs: **Book · Play · My Games · Inbox · Profile** (hide `events.tsx` behind `events_enabled`; remove `host.tsx`).
2. `P07` Book (`app/(main)/book.tsx`, replacing `discover.tsx`): postcode/area autocomplete, date/time/radius chips, list/map toggle, venue cards with next 3 available times.
3. `P08` Venue Detail (`app/venue/[id].tsx`): photos, courts, member vs visitor pricing, rules, cancellation policy, visitor same-day banner + "I'm a member" CTA (`P30`).
4. `P09` Slot Selection (`app/venue/[id]/slots.tsx`, replacing empty `slots/[facilityId].tsx`): date strip (disabled outside booking window with tooltip), court grid + "Any court" mode, 20-second polling (`refetchInterval: 20_000`), cell prices.

---

### Slice S2 — Book & Pay (Est. 3 weeks) — **Milestone M1 (Internal Alpha)**
**Goal:** Redis + GiST hold engine, Stripe Connect Standard direct charges, webhook pipeline, reconciler, refunds, player checkout/cancellation (`P10`–`P12`, `P17`–`P18`, `P20`), and club day sheet/blocks (`A03`–`A05`, `A12`).

#### Step S2.1 — Hold Engine (`R-HOLD-1..7`)
1. `POST /v1/holds`:
   - Checks user active holds `< 2` (`429 HOLD_LIMIT`, `R-HOLD-4`), time conflicts (`422 TIME_CONFLICT`, `R-RULE-7`), and club booking rules (`422 RULE_VIOLATION`, `R-RULE-1..5`).
   - Acquires Redis lock `hold:{facility}:{startUTC}:{endUTC}` + ascending `slotunit:{facility}:{unitStartUTC}` keys (`NX PX 600000`, §9.4). If Redis is down, logs alert and falls back to DB-only.
   - Inside DB transaction: acquires `pg_advisory_xact_lock` for `facility_id` (`G-07`), expires stale holds on that range (`R-HOLD-5`), checks `court_blocks` overlap, and inserts `bookings` row (`status = 'pending_payment'`, `hold_expires_at = now + 10 min`, snapshotted price breakdown, `R-PRICE-4`). If `game` options are passed in checkout (`UF3a`), inserts `games` row in `draft` status (`R-GAME-2`).
   - On any failure, releases Redis locks via Lua script and returns `409 SLOT_TAKEN`.
2. `POST /v1/holds/:bookingId/extend`: extends once by 5 min (max 15 min total) when 3DS is triggered (`R-HOLD-7`).
3. `DELETE /v1/holds/:bookingId`: releases hold and deletes draft game.
4. `hold-sweeper` BullMQ job (every 30s): marks expired `pending_payment` rows as `expired`, deletes draft games, and removes Redis keys (`R-HOLD-5`).

#### Step S2.2 — Stripe Connect Standard, Direct Charges & Webhooks (`R-PAY-1..5`, `R-CAN-1..7`)
1. **Club Onboarding (`F23`, `A12`):**
   - `POST /v1/club/:clubId/stripe/connect-link` & `GET /v1/club/:clubId/stripe/status`.
   - Handles `account.updated` and `account.application.deauthorized` webhooks; pauses bookings (`422 CLUB_PAYMENTS_DISABLED`) if `charges_enabled` becomes `false`.
2. **Booking PaymentIntent (`POST /v1/bookings/:id/pay`):**
   - Server computes amount from snapshotted booking total (`R-PAY-5`).
   - Creates Stripe PaymentIntent on `stripeAccount: club.stripeAccountId` with `idempotencyKey: pi:booking:{id}`, `automatic_payment_methods: { enabled: true }`, `application_fee_amount` (omitted when 0), and `metadata: { booking_id, club_id, purpose: 'booking' }`.
3. **Webhook Intake & Queue (`POST /v1/webhooks/stripe/connect`):**
   - Verifies Connect signature → `INSERT INTO stripe_events ... ON CONFLICT DO NOTHING` → enqueues `stripe-event-processor` → returns `200` within 2s (`R-PAY-2`).
   - Worker processes `payment_intent.succeeded`:
     - Normal path: transitions booking `pending_payment → confirmed`, transitions draft game `draft → open`, inserts host participant (`role='host'`, `status='confirmed'`), schedules `game-cutoff` job, writes `outbox_events` (`R-PAY-1`, `R-GAME-2`).
     - Late webhook path (`R-HOLD-6`): if booking is `expired`, attempts to reactivate (`expired → confirmed`) inside `acquireFacilityLock`. If the exclusion constraint or block check fails, transitions to `failed_slot_lost`, issues full Stripe refund (`refund:slot_lost:{bookingId}`), and sends push + SMS.
4. **Reconciler & Refunds:**
   - `payment-reconciler` job (every 10 min): queries `pending_payment` bookings older than 15 min, fetches PaymentIntent from Stripe, and applies state (`R-PAY-4`).
   - `GET /v1/bookings/:id/cancel-preview` & `POST /v1/bookings/:id/cancel`: calculates booker refund under snapshot policy + grace period (`R-CAN-1`, `R-CAN-6`), refunds 100% to all confirmed joiners, cancels game, notifies all.
   - `rebooked-slot-refund` job (`R-CAN-7`): when a newly confirmed booking matches a previously cancelled-without-refund slot at a club with `rebooked_slot_refund = true`, refunds the original booker's forfeited amount.

#### Step S2.3 — Mobile Checkout, Confirmation & Bookings (`P10`–`P12`, `P17`–`P18`, `P20`)
1. Integrate `@stripe/stripe-react-native` with dynamic `initStripe({ publishableKey, stripeAccountId })` per checkout.
2. `P10` Checkout (`app/booking-checkout.tsx`): `CountdownBar` hold timer, price breakdown, cancellation deadline, **"Open to players" toggle and form** (`Format`, `Players wanted`, `Min players`, `Level range` dual slider, `Cost split`, `Join mode`, `Drop-out cutoff`, `Note` with `R-SAF-4` validation, `Visibility`), PaymentSheet trigger, 3DS hold extension call.
3. `P11` Payment Processing (`app/booking-processing.tsx` — **new**): polls `GET /v1/bookings/:id` every 1.5s for up to 60s; handles `confirmed`, `failed`, `failed_slot_lost`, and 60s timeout.
4. `P12` Confirmation (`app/booking-confirmed.tsx`), `P17` My Games (`app/(main)/bookings.tsx`), `P18` Booking Detail (`app/booking/[id].tsx` — **new**), `P20` Cancel Booking modal (`app/booking/[id]/cancel.tsx` — **new**).

#### Step S2.4 — Club Dashboard Day Sheet, Bookings & Blocks (`A03`–`A05`, `A12`)
1. `A03` Day Sheet: courts × time grid with 30s polling, colour-coded bookings/open games/blocks/MyCourts blocks, DST dual-row rendering (`01:00 BST` / `01:00 GMT`).
2. `A04` Booking Detail slide-over: payment & refund timeline, cancel with 100% refund (`R-CAN-2`), move to another free court (`R-CAN-3`), mark attendance/no-show.
3. `A05` Blocks & Closures: single or recurring (`court_block_series`, `G-11`) blocks, `?preview=true` affected bookings preview, confirm triggers automatic 100% refunds + push + SMS (`R-CAN-2`).
4. `A12` Payments: Stripe connection status banner, OAuth/Account Link button, transaction & refund list.

---

### Slice S3 — Open to Players & Matchmaking (Est. 3 weeks)
**Goal:** Full matchmaking loop (`UF3`–`UF7`): opening an existing booking, browsing/ranking games, instant join, approval join with 2h pay window, waitlist offers, leaving, and automatic cutoff reimbursement (Model A).

#### Step S3.1 — Game Management, Browse & Ranking (`R-GAME-1..4`, §9.8)
1. `POST /v1/bookings/:id/game` (open confirmed booking later if `>= 2h` before start, `R-GAME-3`), `PATCH /v1/games/:id`, `POST /v1/games/:id/close`.
2. `GET /v1/games`: PostGIS `ST_DWithin` + filters (`fits_me`, level range, date/time window, format, club, max price, instant only) + Recommended sort score (`0.35*level_fit + 0.30*(1 - d/radius) + 0.20*time_score + 0.15*social_score`, §9.8); hides games involving blocked users (`R-SAF-5`).
3. `GET /v1/games/:id` and short-code resolver `GET /v1/g/:shortCode`.

#### Step S3.2 — Joining, Approval Window, Waitlist & Leaving (`R-JOIN-1..4`, `R-WAIT-1`, `R-LEAVE-1..3`)
1. **Instant Join (`POST /v1/games/:id/join`):**
   - Pre-payment eligibility checks: game `open`, effective level in range (`422 LEVEL_OUT_OF_RANGE`, `R-RAT-8`), reliability `>= 70%` (`422 RELIABILITY_RESTRICTED`, `R-REL-2`), no block with any participant (`422 BLOCKED_RELATIONSHIP`, `R-SAF-5`), no time conflict (`422 TIME_CONFLICT`, `R-RULE-7`), velocity `< 5 joins/24h` (`R-SAF-6`).
   - Reserves spot via Redis Lua script on `gamespots:{gameId}` + `gamespot:{gameId}:{userId}` (10m TTL, `R-JOIN-3`, `G-08`), inserts `pending_payment` participant + `booking_payment_splits` row (`share_pence` + `guest_fee_pence`), creates Stripe PaymentIntent (`idempotencyKey: pi:participant:{id}`).
   - Webhook confirms participant; if game filled while paying, issues automatic full refund (`reason = 'game_full_race'`).
2. **Request-to-Join (`POST /v1/games/:id/requests`):**
   - Host approves/declines (`POST /v1/games/:id/requests/:pid/approve` or `/decline`).
   - Approval reserves spot for `min(2h, cutoff_at - now)` and schedules `approval-expiry` job (`R-JOIN-2`).
   - Approved player pays via `POST /v1/games/:id/participants/:pid/pay`. Unpaid expiry releases spot (3 expiries in 30d counts as 1 late drop, `R-REL-3`).
3. **Waitlist (`POST/DELETE /v1/games/:id/waitlist`, `R-WAIT-1`):**
   - Max 10 waitlisters. When a spot frees: if `> 2h` to start, `waitlist-offer` job gives #1 an exclusive 15m window before advancing; if `<= 2h`, broadcasts to all waitlisters (first to pay wins).
4. **Leave & Remove (`POST /v1/games/:id/leave`, `DELETE /v1/games/:id/participants/:pid`):**
   - Leave before cutoff: 100% refund of share + guest fee (`R-LEAVE-1`).
   - Leave after cutoff: no refund, share still reimburses booker, counts as late drop (`R-LEAVE-2`).
   - Host remove before cutoff: 100% refund, no reliability penalty; `> 3` removals in 30d flags host for admin review (`R-LEAVE-3`).

#### Step S3.3 — Split Model A Reimbursement Engine (`R-SPLIT-1..5`)
1. `game-cutoff` BullMQ job at `cutoff_at` (+ 1-minute cron safety net for missed cutoffs, §9.5):
   - If confirmed players `< min_players` and not yet deferred: defers `cutoff_at` to `starts_at - 2h` and notifies joiners (`R-SPLIT-5`).
   - Otherwise, for each `paid` split row not yet reimbursed, creates a partial refund on the booker's original Booking PaymentIntent (`amount = split.share_pence`, `idempotencyKey: reimb:split:{splitId}`) and transitions split to `reimbursed_to_booker` (`R-SPLIT-1`). Guest fees stay with the club (`R-PRICE-2`).
2. Late joiners after cutoff (up to `starts_at - 30m`, `G-17`): webhook confirmation immediately triggers the booker reimbursement refund (`R-SPLIT-2`).
3. `game-lifecycle` job: transitions `open/full → in_progress` at `starts_at`, `→ completed` at `ends_at`, and enqueues rating prompt at `ends_at + 15m`.

#### Step S3.4 — Mobile Matchmaking Screens (`P13`–`P16`, `P19`, `P21`)
1. `P13` Play (`app/(main)/play.tsx`, replacing `games.tsx`): "Fits my level" toggle, filter badge, game cards with price, level pill, spots left, host reliability; list & map view.
2. `P14` Filters bottom sheet, `P15` Game Detail (`app/game/[id].tsx` — building out empty file with all CTA states), `P16` Join Payment flow, `P19` Open to Players sheet (from `P18`), `P21` Leave Game confirmation modal, deep links (`rally://game/:id`, `/g/:shortCode`).

---

### Slice S4 — Trust, Ratings, Reliability & Moderation (Est. 2 weeks) — **Milestone M2 (Closed Beta)**
**Goal:** Post-game anonymous peer ratings, majority no-show confirmation, reliability gates, user blocks/reports, and Platform Admin (`A16`, `P22`–`P29`).

#### Step S4.1 — Ratings, No-Shows & Reliability Engine (`R-RAT-1..11`, `R-NOSHOW-1..3`, `R-REL-1..4`)
1. `GET /v1/games/:id/rating-form` & `POST /v1/games/:id/ratings`:
   - Validates `R-RAT-1..2` (both confirmed, game completed, neither confirmed no-show, within 7 days, 1 edit within 3h).
   - Holds rating (`held = true`, weight 0) if either user reported or blocked the other (`R-RAT-4`).
2. `rating-aggregator` job (on rating write + nightly): recomputes `community_level` and `community_rater_count` on `user_sport_profiles`; triggers drift prompt if `|C - S| >= 1.5` with `>= 5` raters (`R-RAT-7`).
3. `abuse-detector` nightly job (`R-RAT-5`): detects reciprocal inflation pairs and 3+ player rings, sets `held = true`, and creates admin review items.
4. `no-show-finaliser` job (`ends_at + 48h`, `R-NOSHOW-1..2`): confirms no-show if strictly `> 50%` of other attendees flagged the player (or club staff marked them in `A04`), voids any ratings by them for that game, and recomputes `reliability_pct` and suspension gates (`R-REL-1..2`).

#### Step S4.2 — Safety, Blocks, Reports & Platform Admin (`R-SAF-1..6`, `R-BAN-1`, `R-REP-1`, `A16`)
1. `POST/DELETE /v1/users/:id/block` (`R-SAF-5`) and `POST /v1/reports` (`R-REP-1`: immediate SMS + email alert to admin if category is `underage_or_safeguarding`).
2. Platform Admin endpoints (`/v1/admin/...`, §8.5) with mandatory TOTP + append-only `audit_log` writes:
   - Approve/suspend clubs, update per-club `platform_fee_bps` and `platform_fee_fixed_pence`.
   - Warn, suspend (1–90d), or ban users (`R-BAN-1`: cancels future joins & bookings with 100% refunds, records `phone_hash` and `banned_devices`).
   - Void ratings (`R-RAT-10`), resolve moderation reports, toggle feature flags & remote config.
3. Build `A16` Platform Admin screens in `apps/admin` and mobile screens `P22` Rate Players, `P23` No-show toggle, `P25` Own Profile, `P26` Public Profile (first name + initial only, `R-SAF-3`), `P27` Edit Profile/Level, `P28` Settings, `P29` Report User.

---

### Slice S5 — Pilot Hardening, Notifications, Compliance & QA (Est. 2 weeks) — **Milestone M3 (Store Approval)**
**Goal:** Club memberships (`P30`, `A11`), full notifications pipeline with SMS fallback, account deletion & data export (`F19`), game message board (`P31`), help tickets (`F26`), and full k6/Maestro/Playwright verification.

1. **Club Memberships (`F22`, `P30`, `A11`):**
   - `POST /v1/memberships/link` (player submits membership number + surname) + club CSV import (`POST /v1/club/:clubId/memberships/import`) + approve/reject queue in `A11` + nightly `membership-expiry` job (`G-10`).
2. **Notifications Pipeline (§6.13, §9.6, `P24`):**
   - `outbox-relay` → `notifications` BullMQ worker → checks `user_preferences` and quiet hours (`22:00–07:00` local for non-critical, `R-NOT-3`) → dispatches via `PushPort` (Expo push + receipt polling to prune `DeviceNotRegistered`), `SmsPort` (Twilio SMS for club cancellations, `<2h` waitlist offers, safety actions, or push failure fallback `R-NOT-2`), and `EmailPort` (SES/Floci receipts).
   - Build `P24` Inbox screen.
3. **Game Message Board (`P31`, `F25`) & Support Tickets (`F26`):**
   - `GET/POST /v1/games/:id/messages` (participants only, 500 chars, regex filtered for contact details/links `R-SAF-4`, closes 24h after game end).
   - `POST /v1/support/tickets` (attaches booking context automatically, 48h SLA tracking).
4. **Account Deletion & GDPR Export (`F19`, `R-ACC-1..3`, `G-12`):**
   - `DELETE /v1/me`: blocks with `409 HAS_UPCOMING` if upcoming confirmed bookings/games exist; otherwise soft-deletes immediately and schedules `erasure` job at `+30 days` (wipes PII, keeps `phone_hash` for ban enforcement and pseudonymised payment records for 6 years).
   - `POST /v1/me/data-export` (`G-12`).
5. **Club Reports & Staff (`A13`, `A14`), Observability & Store Readiness:**
   - Build `A13` Utilisation/Revenue reports + CSV export and `A14` Staff management.
   - Wire Sentry (mobile, admin, API) and PostHog EU (pseudonymous, consent-gated, §9.9).
   - Configure Apple review demo account (`G-14`) and WCAG 2.2 AA accessibility pass (`V-UI-1..2`).

---

### Slice S6 — WRFC Pilot Launch (8 weeks) — **Milestones M4 & M5**
1. Execute verification checklist `V-PAY-1..5`, `V-DB-1..2`, `V-RULE-1`, `V-UI-1..2`, `V-STORE-1`, `V-LEGAL-1`, `V-OPS-1` (backup restore drill), and `V-UAT-1` (2 rounds with WRFC members, SUS ≥ 75).
2. Configure parallel-run carve-out (§15.4): load agreed court-hours into `platform_allocations`, verify recurring "Rally" blocks in MyCourts, train WRFC front desk (30-min session + one-pager), and go live.

---

## 4. Verification & Test Suite Matrix (Spec §14 & §16.4)

| Suite | Tooling | Key Test Cases (must pass in CI / staging) |
|---|---|---|
| **Domain Unit Tests** | Vitest / Jest (`packages/shared`) | `R-PRICE-1..4` (boundary pricing, guest fees, floor share rounding), `R-CAN-1..7` (policy tiers, 15m grace), `R-TIME-2` (2027-03-28 spring-forward & 2027-10-31 fallback), `6.9.2` (Bayesian shrinkage, outlier & clique discounting), `R-REL-1..4` |
| **API & DB Integration** | Jest + `@floci/testcontainers` + PostGIS & Redis Testcontainers | State machine transitions, `R-HOLD-6` late webhook both branches, `R-SPLIT-1..5` cutoff reimbursement & below-min deferral, `R-RAT-1..11` abuse scenarios (§14.4), S3 upload via Floci, SES email via Floci, BOLA cross-tenant `404` on every `/v1/club/:clubId/*` route |
| **Concurrency & Load** | k6 (`infra/k6/`) | `R-HOLD-2`: 200 VUs hold same court/time → 1 `201`, 199 `409 SLOT_TAKEN`, 0 `5xx`; `R-JOIN-3`: 50 VUs join last spot → 1 confirmed, others `GAME_FULL` or auto-refunded; 1,000 duplicate webhooks → each processed once; 300 VUs at 11:00 release rush → p95 < 800ms; Redis killed mid-test → DB constraint prevents double booking |
| **Stripe Scenarios** | Stripe Test Mode | All 13 scenarios in Spec §14.3 (success, 3DS required, 3DS abandoned, declined, insufficient funds, late webhook free/taken, duplicate, out-of-order failed-after-succeeded, connected refund, dispute, `charges_enabled=false`, Apple/Google Pay `V-PAY-3`) |
| **E2E UI** | Maestro (mobile) + Playwright (admin) | Mobile `UF1`–`UF9`; Admin `UF10`–`UF11` (day sheet, court block with auto-refund, pricing rule calendar preview, CSV member import) |

