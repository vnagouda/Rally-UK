# LOG — Rally (sportsapp-uk)

Append-only. Newest at bottom. Format: `## YYYY-MM-DD — title` then bullets (done / decisions / next).

---

## 2026-11-10 — Spec review & project baseline
**Done**
- Read the full Rally Build Specification v1.0 (§1–§16; §17 traceability skimmed) and audited the repo.
- Created `PRD.md` (scope, rules, requirements, architecture, gap analysis), `MEMORY.md` (quick recall), `LOG.md` (this file).

**Findings**
- Repo is an early prototype: Expo mock-data UI (~13 screens, 4 empty routes), blank NestJS scaffold, un-migrated Prisma schema, old shared enums, no admin app, no infra, no commits. ≈3–5% of Spec.
- Existing docs (`CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/BUILD-PLAN.md`) predate the Spec and conflict on: sport scope, game↔booking coupling, payment model, auth provider, ORM, slot model, skill scale, tenancy.
- Core of the project = booker-pays-full + joiner-share + auto-reimbursement at cutoff, Stripe Connect Standard direct charges, hold + exclusion-constraint double-booking protection, per-club rules engine, pilot at WRFC alongside MyCourts.

**Decisions recorded (provisional — Spec treated as source of truth)**
- Spec overrides old docs.

**Open / next**
- Get user answers to PRD §12 (Prisma vs SQL-first, pnpm vs npm, admin stack, hosting, scope confirmation, update stale docs).
- Then S0: monorepo tooling, docker-compose (postgis+redis), SQL migrations (extensions, enums, core tables, exclusion constraints), shared constants/zod/pure functions with tests, Twilio OTP + JWT, rewrite shared types.
- Send WRFC question list (Spec §16.1 Q1–Q15).

---

## 2026-11-10 — Architecture decisions, long-term standards, Floci evaluation & full doc alignment
**Decisions locked by user**
- **Spec v1.0 wins** over all earlier docs/code.
- **Data layer:** Drizzle ORM + hand-written SQL migrations (Prisma to be removed in S0).
- **Monorepo:** stay on npm workspaces (amends Spec §9.1).
- **Admin app:** Vite + React + Tailwind (`apps/admin`).
- **Scope for this session:** docs only, no code changes yet.
- **Local cloud testing:** evaluated **Floci** (https://floci.io — MIT-licensed local AWS/Azure/GCP/OCI emulator, Quarkus Native, port 4566, `@floci/testcontainers`). Adopted for S3 (object storage, R2/S3 parity) and SES (email, if chosen), plus Secrets Manager/IaC if hosting lands on AWS; real PostGIS + Redis containers for DB/cache; Stripe test mode + CLI for Connect webhooks; fake adapters behind ports for Twilio, Expo push and postcodes.io.

**Done**
- Created root `AGENTS.md` (canonical agent/contributor rules + session protocol) and updated `CLAUDE.md` to import it; updated `apps/mobile/AGENTS.md`.
- Rewrote `docs/ARCHITECTURE.md` and `docs/BUILD-PLAN.md` to match Spec v1.0 (replacing pre-Spec Prisma/Firebase/platform-as-merchant/SOCIAL_FREE content).
- Created ADR suite `docs/adr/README.md` + `0001` through `0012` (Spec as truth, scope, Connect direct charges + Model A, holds + exclusion constraint, Drizzle + SQL migrations, npm workspaces, Twilio OTP + JWT, Vite React admin, Expo dev-client, vendor ports & Floci emulation, API/schema evolution, hosting options).
- Audited the Spec for internal gaps/contradictions and recorded 5 amendments (`A-001..005`) and 19 gaps with proposed resolutions (`G-01..19`, e.g. missing `staff_accounts`, `outbox_events`, `game_messages`, `user_preferences`, `signup_blocks`, advisory lock for bookings↔court_blocks, recurring block series, nullable `phone_e164` after deletion) in `docs/spec/AMENDMENTS.md`.
- Created `docs/ENGINEERING-STANDARDS.md` (boundaries, state machines, injectable Clock, outbox, Renovate + Expo/Node/Stripe upgrade cadence, test pyramid with rule-ID naming, release/accessibility/security rules) and `docs/LOCAL-DEV.md` (Floci + Docker Compose + adapter config).
- Created `docs/IMPLEMENTATION-PLAN.md` (step-by-step engineering blueprint across S0–S6: workspace structure, 8 sequential SQL migrations, pure domain engine, NestJS modules/ports/jobs, mobile screens P01–P31, admin screens A01–A16, and test/verification matrix).
- Updated `PRD.md` and `MEMORY.md`.

**Next**
- Start **S0 Foundations** when ready to write code (see `docs/BUILD-PLAN.md`).
- Decide hosting (ADR-0012) before S2 and reviewer bypass (G-14) before S5; get WRFC answers Q1–Q15.


---

## 2026-11-11 — S0 Foundations Implementation & End-to-End Verification Gate

**Done**
- **Git Baseline & Workspace Clean-Up (S0.1):** Purged legacy `host.tsx` prototype screen per Spec §2 (No standalone "Host a game"). Replaced obsolete navigation in `apps/mobile/app/(main)/games.tsx` with court booking flow.
- **Shared Domain Engine & Contracts (S0.3):** Verified all pure domain modules (`money/`, `clock/`, `state-machines/`, `slots/`, `pricing/`, `cancellation/`, `booking-rules/`, `rating/`, `recommendation/`, `reliability/`, `pii/`), 18 PostgreSQL-aligned enums, 24 typed error codes, and Zod contracts compiled in `packages/shared/dist/`.
- **Database Layer & Migrations (S0.4):**
  - Implemented `packages/db/src/custom-types.ts` (`tstzrange`, `geography(Point, 4326)`, `citext`, `bytea`).
  - Implemented `packages/db/src/locks.ts` (`acquireFacilityLockSql`, `acquireFacilityLock` using `pg_advisory_xact_lock` for `facility_id` concurrency serialization per `G-07`).
  - Implemented `packages/db/src/migrate.ts` (programmatic sequential migration runner tracking `schema_migrations`).
  - Implemented `packages/db/src/seed-wrfc.ts` (WRFC pilot seed: 7 badminton courts, 3 membership tiers, £10 member / £26 visitor pricing, 14-day 11:00 advance window, 48h cancellation policy).
  - Built `@sportsapp/db` to `dist/`, verified unit tests and strict TypeScript typechecking.
- **API Core Plumbing & Auth (S0.5):**
  - Implemented `apps/api/src/config/env.ts` with Zod validation, blocking `fake` adapters in production.
  - Implemented `apps/api/src/common/` (`ClockService`, `StructuredLogger` with PII redaction of phone/authorization/tokens, `ApiException`, `GlobalExceptionFilter` with Spec §8.2 envelope, `IdempotencyInterceptor` with body hash collision checks).
  - Implemented `apps/api/src/ports/` with `OtpPort`, `PushPort`, `EmailPort`, `PaymentsPort` and in-memory fake adapters (`FakeOtpAdapter`, etc.).
  - Implemented `apps/api/src/auth/` (`JwtService` issuing RS256 15m JWTs via `node:crypto`, `TokenFamilyService` with 30d rotating refresh tokens and reuse detection, `AuthService`, `AuthController` with `/v1/auth/otp/send`, `/v1/auth/otp/verify`, `/v1/auth/refresh`, `/v1/auth/logout`, `/v1/auth/me`).
  - Implemented `apps/api/src/player/player.controller.ts` (`/v1/me`, `/v1/me/sports/:sport/level` with 14-day cooldown `R-RAT-11`, `/v1/me/devices` push registration `G-06`, and 18+ DOB safeguarding gate `R-SAF-1` writing 30-day `signup_blocks`).
  - Implemented `apps/api/src/config-endpoint/config.controller.ts` (`/v1/config`, `/v1/health`, `/v1/ready`).
  - Implemented `apps/api/src/worker.ts` background worker entrypoint.
  - Verified NestJS build (`npm run build --workspace=api`) and typecheck with 0 errors.
- **Mobile Foundations & Onboarding (S0.6):**
  - Verified `apps/mobile/eas.json` (developmentClient, preview, production).
  - Implemented `apps/mobile/components/ds/ClaySurface.tsx` (claymorphism elevations 1–3, card radii) and `ScreenStates.tsx` (`OfflineBanner`, `MaintenanceScreen`, `ForcedUpdateModal`).
  - Implemented `apps/mobile/lib/tokenStorage.ts` (SecureStore token manager) and `apiClient.ts` (typed fetch client, silent 401 refresh, idempotency generator).
  - Implemented `apps/mobile/lib/onboardingStore.ts` wizard store.
  - Rewired screens: `P01` Welcome (`app/index.tsx`), `P02` UK Phone entry (`app/phone.tsx`), `P03` real OTP verify (`app/otp.tsx`), `P04` Profile creation with 18+ DOB gate (`app/onboarding/profile.tsx`), `P05` 1–7 Badminton level selection (`app/onboarding/level.tsx`), `P06` Permissions primer (`app/onboarding/permissions.tsx`).
  - Verified mobile TypeScript compilation with 0 errors.
- **CI & Full Verification Gate (S0.7):**
  - Created `.github/workflows/ci.yml`.
  - Ran comprehensive E2E suite (`node --no-warnings --experimental-strip-types tests/e2e/runner.ts`): **106 passed out of 106 tests** across all 16 test suites.
  - Ran root `npm run typecheck`: **0 errors** across all monorepo workspaces.

**Next**
- Ready to proceed to **Slice S1 — Club Config & Availability** (`docs/BUILD-PLAN.md` §2):
  - Step S1.1: API Club Config, Postcode Search (`postcodes.io` proxy) & Availability Engine.
  - Step S1.2: Club Dashboard (`apps/admin`: `A01`, `A06`–`A10`, `A15` with Vite + React + Tailwind).
  - Step S1.3: Mobile Venue Search & Slot Selection (`P07`–`P09`).

---

## 2026-11-16 — Slice S1 Complete (Club Config & Availability) & Brand Package Integration

**Done**
- **S1.1 — API: Staff Auth, Tenancy Guards, Club Config CRUD & Availability Engine (`apps/api`, `packages/db`, `packages/shared`):**
  - Staff authentication with RS256 club-scoped JWTs (`aud: 'club'`) and RFC 6238 HMAC-SHA1 TOTP enforcement for club managers (`POST /v1/club/auth/login`).
  - `ClubRoleGuard`: enforces club tenancy isolation, returning `404 NOT_FOUND` on cross-tenant or unscoped-club requests (BOLA protection).
  - Club Config CRUD endpoints (`/v1/club/:clubId/facilities`, `slot-templates`, `price-rules` with `validatePriceRuleGaps` unpriced-gap rejection, `booking-rules`, `cancellation-policies`, `platform-allocations`, `profile`), plus upcoming-booking guard (`409 HAS_UPCOMING_BOOKINGS`) on facility deactivation.
  - Player Discovery & Availability endpoints (`GET /v1/geo/postcode/:pc`, `GET /v1/venues`, `GET /v1/venues/:id`, `GET /v1/venues/:id/availability`) with DST-safe `Europe/London` slot expansion, bookings/court-block subtraction, `platform_inventory_only` filtering, and member/visitor pricing.
- **S1.2 — Club Dashboard Web App (`apps/admin`):**
  - Scaffolded Vite + React + TypeScript + Tailwind + TanStack Query + React Router in `apps/admin`.
  - Implemented `A01StaffLogin`, `A06Courts`, `A07HoursSlots`, `A08PricingRules` (with Price Calendar Preview), `A09BookingRules`, `A10CancellationPolicy`, and `A15ClubProfile`.
  - Added `vite-env.d.ts`, installed workspace dependencies, and verified clean production build (`tsc && vite build`).
- **S1.3 — Mobile Venue Search & Slot Selection (`apps/mobile`):**
  - Updated bottom tabs in `apps/mobile/app/(main)/_layout.tsx` to **Book · Play · My Games · Inbox · Profile** (gating events behind `events_enabled`).
  - Wired `P07` Book, `P08` Venue Detail, and `P09` Slot Selection grid (7-day strip, advance window gating, 20s polling, 409 conflict handling).
  - Updated `apps/mobile/lib/apiClient.ts` to auto-resolve local LAN IP via `Constants.expoConfig.hostUri` for physical device testing, and bound `apps/api/src/main.ts` to `0.0.0.0`.
- **Brand & Asset Package Integration (`rally-brand-package`):**
  - Copied `apps/mobile/assets` (icons, `icons-ui`, `illustrations`, `animations` Lottie/SVG, `brand`, `splash`) and `apps/mobile/src` (`animations`, `components`, `theme`) into `apps/mobile/`.
  - Merged `app.brand.json` into `apps/mobile/app.json` (preserving `expo-router` & `typedRoutes`).
  - Copied web favicons and animations into `apps/admin/public/` and updated `apps/admin/index.html`.
- **Verification:**
  - `npm.cmd run typecheck`: **0 errors** across all 6 workspaces (`admin`, `api`, `mobile`, `@sportsapp/db`, `@sportsapp/shared`, `@sportsapp/ui-tokens`).
  - `node --no-warnings --experimental-strip-types tests/e2e/runner.ts`: **130/130 tests passed** across 21 suites.

**Next**
- **Slice S2 — Book & Pay (Milestone M1 Internal Alpha):** Redis + GiST hold engine (`R-HOLD-1..7`), Stripe Connect Standard direct charges, webhook pipeline, reconciler, refunds, player checkout/cancellation (`P10`–`P12`, `P17`–`P18`, `P20`), and club day sheet/blocks (`A03`–`A05`, `A12`).

---

## 2026-11-16 — Slice S2 Complete (Book & Pay — Milestone M1: Internal Alpha)

**Done**
- **S2.1 — Database, Shared Contracts & Hold Engine (`packages/db`, `packages/shared`, `apps/api`):**
  - Migration `0010_slice_s2_book_and_pay.sql` and Drizzle models (`stripe_events`, `refunds`, `court_block_series`, `payments`, `bookings` extensions).
  - Canonical Redis key helpers (`G-08` in `packages/shared/src/constants/redis-keys.ts`) and Zod contracts (`booking.ts`, `stripe.ts`, `court-blocks.ts`, `day-sheet.ts`).
  - Court hold endpoints (`POST /v1/holds`, `POST /v1/holds/:bookingId/extend`, `DELETE /v1/holds/:bookingId`) with `< 2` active-hold limit (`429 HOLD_LIMIT`), time-conflict check (`422 TIME_CONFLICT`), booking rules window/peak quota (`422 RULE_VIOLATION`), Redis lock + DB fallback, facility mutex lock (`G-07`), and `sweepExpiredHolds` (`R-HOLD-5`).
- **S2.2 — Stripe Connect Standard, Direct Charges, Webhooks & Refunds (`apps/api`):**
  - Club Stripe Connect endpoints (`POST /v1/club/:clubId/stripe/connect-link`, `GET /v1/club/:clubId/stripe/status`) and `account.updated` / `account.application.deauthorized` webhook handling.
  - Direct-charge payment endpoint (`POST /v1/bookings/:id/pay`) with server-computed price (`R-PAY-5`) and domain idempotency key `pi:booking:{id}`.
  - Connect webhook intake (`POST /v1/webhooks/stripe/connect`) with timestamp/signature validation, idempotent `stripe_events` storage, `payment_intent.succeeded` booking & draft-game confirmation, and late-webhook recovery (`R-HOLD-6`: reactivates free slot or marks `failed_slot_lost` with automatic 100% refund).
  - Cancellation preview & execution (`GET /v1/bookings/:id/cancel-preview`, `POST /v1/bookings/:id/cancel`) with snapshot policy tiers, 15m grace period (`R-CAN-6`), 100% joiner refunds, and `triggerRebookedSlotRefund` (`R-CAN-7`).
- **S2.3 — Mobile Checkout, Processing & Bookings (`apps/mobile`):**
  - Resilient `@stripe/stripe-react-native` adapter (`apps/mobile/lib/stripe.ts`).
  - `P10` Checkout (`app/booking-checkout.tsx` with `CountdownBar`, price breakdown, cancellation deadline, "Open to players" toggle/form, PaymentSheet, and 3DS hold extension).
  - `P11` Payment Processing (`app/booking-processing.tsx` with 1.5s polling), `P12` Confirmation (`app/booking-confirmed.tsx`), `P17` My Games (`app/(main)/bookings.tsx`), `P18` Booking Detail (`app/booking/[id].tsx`), and `P20` Cancel Booking modal (`app/booking/[id]/cancel.tsx`).
- **S2.4 — Club Dashboard Day Sheet, Bookings & Blocks (`apps/admin`):**
  - `A03DaySheet.tsx` (courts × time grid, 30s polling, colour-coded bookings/games/blocks, DST dual-row support).
  - `A04BookingDetailSlideOver.tsx` (payment/refund timeline, 100% club cancellation, court moves, attendance tracking).
  - `A05BlocksClosures.tsx` (single & recurring `court_block_series` blocks, affected-bookings preview, automated 100% refunds).
  - `A12Payments.tsx` (Stripe Connect status banner, onboarding link, transaction & refund ledger).
- **Verification:**
  - `npm.cmd run typecheck`: **0 errors** across all 6 workspaces (`admin`, `api`, `mobile`, `@sportsapp/db`, `@sportsapp/shared`, `@sportsapp/ui-tokens`).
  - `npm.cmd test`: **297 / 297 unit tests passed** (`api`: 19/19, `@sportsapp/db`: 5/5, `@sportsapp/shared`: 273/273, `@sportsapp/ui-tokens`: 6/6 — 303 total).
  - `node --no-warnings --experimental-strip-types tests/e2e/runner.ts`: **239 / 239 E2E tests passed** across 42 suites (130 S0/S1 + 109 S2 tests).

**Next**
- **Slice S3 — Open to Players & Matchmaking:** Opening existing confirmed bookings (`POST /v1/bookings/:id/game`), game browse/ranking (`GET /v1/games`), instant join, request-to-join approval window (`R-JOIN-2`), waitlist offers (`R-WAIT-1`), leaving/removing (`R-LEAVE-1..3`), and Model A cutoff reimbursement engine (`R-SPLIT-1..5`).

---

## 2026-11-16 — Slice S3 Complete (Open to Players & Matchmaking)

**Done**
- **S3.1 — Game Management, Browse & Ranking (`packages/shared`, `apps/api/src/games/`):**
  - Added `UpdateGameSchema` and `BrowseGamesQuerySchema` in `packages/shared/src/contracts/game.ts`.
  - Implemented `POST /v1/bookings/:id/game` (`R-GAME-1..3`: confirmed booking only, 1 game per booking, `>= 2h` before start, `R-SAF-4` PII filter on notes, Split Model A share calculation).
  - Implemented `PATCH /v1/games/:id`, `POST /v1/games/:id/close`, `GET /v1/games` (Spec §9.8 Recommended score `0.35*level_fit + 0.30*dist + 0.20*time + 0.15*social`, `fitsMe` filter, excludes `link_only` and blocked users `R-SAF-5`), `GET /v1/games/:id`, and `GET /v1/g/:shortCode`.
- **S3.2 — Joining, Approval Window, Waitlist & Leaving (`apps/api/src/games/`):**
  - Implemented pre-join eligibility checks (`G-17` 30m late-join cutoff, suspension check, `R-SAF-5` block check, `G-16` host-removal block, `5 / 10 min` velocity limit, `R-JOIN-1` skill range check with `±0.5` tolerance on request, `R-JOIN-4` `< 70%` reliability requires request).
  - Implemented `POST /v1/games/:id/join` (instant join + PaymentIntent creation), `POST /v1/games/:id/requests`, `POST /v1/games/:id/requests/:pid/approve` (30m payment window `R-JOIN-2`), `POST /v1/games/:id/requests/:pid/decline`, `POST /v1/games/:id/participants/:pid/pay`, and webhook participant confirmation (`R-JOIN-3` with automatic refund if game filled while payment was in flight).
  - Implemented `POST / DELETE /v1/games/:id/waitlist` (`R-WAIT-1` FIFO 15m exclusive claim window), `POST /v1/games/:id/leave` (`R-LEAVE-1/2` 100% refund before cutoff vs forfeited share + `-15%` reliability penalty after cutoff), and `DELETE /v1/games/:id/participants/:pid` (`R-LEAVE-3` host removal before cutoff with 100% refund).
- **S3.3 — Split Model A Reimbursement Engine (`apps/api/src/games/`):**
  - Implemented `processGameCutoffs` (`R-SPLIT-1..5`: reimburses booker's original PaymentIntent per paid split, caps total reimbursement at `court_fee - booker_remainder`, defers cutoff once to `startsAt - 2h` if `< minPlayersToPlay`), `sweepExpiredApprovals`, `advanceWaitlistOffers`, and `processGameLifecycles` (`in_progress`, `completed`, and `+15m` rating prompt trigger).
- **S3.4 — Mobile Matchmaking Screens (`apps/mobile`):**
  - Updated `apps/mobile/app/(main)/games.tsx` (`P13` Play screen + `P14` Filters bottom sheet modal + List/Map toggle + "Fits my level" chip).
  - Updated `apps/mobile/app/game/[id].tsx` (`P15` Game Detail + `P16` Join PaymentSheet + `P21` Leave Game confirmation modal + approval request & waitlist flows).
  - Created `apps/mobile/app/g/[shortCode].tsx` deep-link resolver.
  - Added `P19` "Open to Players" modal bottom sheet in `apps/mobile/app/booking/[id].tsx`.
- **Verification:**
  - `npm.cmd run typecheck`: **0 errors** across all 6 workspaces.
  - `npm.cmd test`: **307 / 307 unit tests passed** across workspaces (`api`: 23/23, `@sportsapp/db`: 5/5, `@sportsapp/shared`: 273/273, `@sportsapp/ui-tokens`: 6/6).
  - `node --no-warnings --experimental-strip-types tests/e2e/runner.ts`: **244 / 244 E2E tests passed** across 43 suites (including `tests/e2e/s3-matchmaking.e2e.ts`).

**Next**
- **Slice S4 — Trust, Ratings, Reliability & Moderation (Milestone M2: Closed Beta):** Post-game peer skill ratings & Bayesian shrinkage (`R-RAT-1..5`), no-show reporting & majority confirmation (`R-REL-1..2`), game chat (`G-03`), user blocks & safeguarding reports (`R-SAF-1..5`, `P22`–`P27`, `A16`).

---

## 2026-11-16 — Slice S4 Complete (Trust, Ratings, Reliability & Moderation — Milestone M2: Closed Beta)

**Done**
- **S4.1 — Ratings, No-Shows & Reliability Engine (`apps/api/src/trust/`, `apps/api/src/games/`):**
  - Implemented `GET /v1/games/:id/rating-form` & `POST /v1/games/:id/ratings` validating `R-RAT-1..2` (completed game, confirmed participants, 7-day window, 1 edit within 3h), `R-RAT-4` automatic rating holds on blocked/reported pairs, and `R-NOSHOW-1` no-show flagging.
  - Implemented Bayesian skill recomputation (`recomputePlayerRating` & `runNightlyRatingAggregation`) using `@sportsapp/shared`'s `updateBayesianRating` (`R-RAT-3`: `communityLevel` activates at `>= 3` raters) and `R-RAT-7` drift prompt at `>= 5` raters with `>= 1.5` divergence.
  - Implemented `runAbuseDetector()` (`R-RAT-5` reciprocal inflation detection) and `finaliseNoShows()` (`endsAt + 48h`, strictly `> 50%` majority confirmation `R-NOSHOW-1..2`, voids confirmed no-show's ratings, recomputes 20-game reliability & suspension gates `R-REL-1..2`).
- **S4.2 — Safety, Blocks, Public Profiles, Reports & Platform Admin (`apps/api/src/trust/`, `apps/api/src/club/auth/`, `apps/api/src/ports/`):**
  - Added `SmsPort` / `SMS_PORT` / `FakeSmsAdapter` to `apps/api/src/ports/` for vendor-isolated SMS alerting.
  - Seeded `admin@rally.uk` (`platform_admin` with mandatory TOTP `JBSWY3DPEHPK3PXP`) in `ClubAuthService`.
  - Implemented `POST/DELETE /v1/users/:id/block`, `GET /v1/me/blocks` (`R-SAF-5`), `GET /v1/users/:id/profile` (`R-SAF-3`: `First L.` public identity only), and `POST /v1/reports` (`R-REP-1`: immediate SMS + Email safeguarding priority alerts + audit event on `underage_or_safeguarding`).
  - Implemented Platform Admin endpoints (`/v1/admin/clubs`, `/v1/admin/clubs/:clubId`, `/v1/admin/reports`, `/v1/admin/reports/:reportId/resolve`, `/v1/admin/users/:userId/sanction`, `/v1/admin/ratings/:ratingId/void`, `/v1/admin/audit-logs`, `/v1/admin/config`) with `R-BAN-1` 100% refund cascade on future bookings/games, `phoneHash`/`bannedDevices`, and immutable `auditLogs`.
- **S4.3 — Admin & Mobile UI (`apps/admin`, `apps/mobile`):**
  - Built `A16PlatformAdmin.tsx` and wired `A03DaySheet`, `A05BlocksClosures`, `A12Payments`, and `A16PlatformAdmin` into `App.tsx` and `AdminLayout.tsx`.
  - Built mobile screens `P22`/`P23` (`app/game/[id]/rate.tsx`), `P25` (`app/(main)/profile.tsx` with Self vs. Community skill level & reliability badge), `P26` (`app/player/[id].tsx`), `P27` (`app/profile/edit.tsx`), `P28` (`app/settings.tsx`), and `P29` (`app/report.tsx`), and linked player cards + rating CTA from `app/game/[id].tsx`.
- **Verification:**
  - `npm.cmd run typecheck`: **0 errors** across all 6 workspaces.
  - `npm.cmd test`: **310 / 310 unit tests passed** (`api`: 26/26 across 5 suites incl. `trust.spec.ts`, `@sportsapp/db`: 5/5, `@sportsapp/shared`: 273/273, `@sportsapp/ui-tokens`: 6/6).
  - `node --no-warnings --experimental-strip-types tests/e2e/runner.ts`: **249 / 249 E2E tests passed** across 44 suites (including `tests/e2e/s4-trust-moderation.e2e.ts`).

**Next**
- **Slice S5 — Pilot Hardening, Notifications, Compliance & QA (Milestone M3: Store Approval):** Club memberships (`P30`, `A11`), outbox & push/SMS/email notification pipeline (`P24`), game message board (`P31`), support tickets (`F26`), account deletion & GDPR export (`F19`), club reports & staff (`A13`–`A14`).

---

## 2026-11-16 — Slice S5 Complete (Pilot Hardening, Notifications, Compliance & QA — Milestone M3: Store Approval)

**Done**
- **S5.1 — Backend Operations Module (`apps/api/src/ops/`):**
  - **Club Memberships (`F22`, `G-10`):** Implemented `POST /v1/memberships/link`, `GET /v1/me/memberships`, `POST /v1/club/:clubId/memberships/import` (CSV roster upload with automatic pending-link approval), `GET /v1/club/:clubId/memberships`, `approve`/`reject`, and `sweepExpiredMemberships()`.
  - **Notifications Pipeline & Quiet Hours (`§6.13`, `§9.6`, `R-NOT-2..3`):** Implemented `GET/PATCH /v1/me/preferences`, `enqueueNotification()` with `22:00–07:00` UK quiet-hours deferral for non-critical messages, push receipt pruning (`DeviceNotRegistered`), critical/failure SMS fallback (`SmsPort`), `GET /v1/me/notifications`, `POST /v1/me/notifications/:id/read`, and `POST /v1/me/notifications/read-all`.
  - **Game Message Board (`P31`, `F25`) & Support Tickets (`F26`):** Implemented `GET/POST /v1/games/:id/messages` (participants-only gate, `500`-char limit, `R-SAF-4` PII filter, closes at `endsAt + 24h`) and `POST /v1/support/tickets` + `GET /v1/me/tickets` (48h SLA + booking context snapshot).
  - **Account Deletion & GDPR Export (`F19`, `R-ACC-1..3`, `G-12`):** Implemented `DELETE /v1/me` (blocks `409 HAS_UPCOMING` if upcoming confirmed bookings or games exist; soft-deletes & schedules 30-day PII erasure while preserving pseudonymised ledgers & `phoneHash`), `processAccountErasures()`, and `POST /v1/me/data-export`.
  - **Club Reports & Staff (`A13`, `A14`):** Implemented `GET /v1/club/:clubId/reports/summary`, `GET /v1/club/:clubId/reports/csv`, and `GET/POST/DELETE /v1/club/:clubId/staff` (`club_manager` gated for mutations).
- **S5.2 — Admin & Mobile UI (`apps/admin`, `apps/mobile`):**
  - Built [A11Memberships.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/admin/src/pages/A11Memberships.tsx), [A13Reports.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/admin/src/pages/A13Reports.tsx), and [A14Staff.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/admin/src/pages/A14Staff.tsx), wired into `App.tsx`, `AdminLayout.tsx`, and `lib/api.ts`.
  - Built mobile screens `P24` (`app/notifications.tsx`), `P30` (`app/membership.tsx`), `P31` (`app/game/[id]/chat.tsx`), and `support.tsx`, and connected them with GDPR Export & Account Deletion inside `app/(main)/profile.tsx`, `app/settings.tsx`, and `app/game/[id].tsx`.
- **Verification:**
  - `npm.cmd run typecheck`: **0 errors** across all 6 workspaces (`admin`, `api`, `mobile`, `@sportsapp/db`, `@sportsapp/shared`, `@sportsapp/ui-tokens`).
  - `npm.cmd test`: **314 / 314 unit tests passed** (`api`: 30/30 across 6 suites incl. `ops.spec.ts`, `@sportsapp/db`: 5/5, `@sportsapp/shared`: 273/273, `@sportsapp/ui-tokens`: 6/6).
  - `node --no-warnings --experimental-strip-types tests/e2e/runner.ts`: **254 / 254 E2E tests passed** across 45 suites (including `tests/e2e/s5-hardening-compliance.e2e.ts`).
  - `npm.cmd run build --workspace=admin ; npm.cmd run build --workspace=api`: Clean production builds.

**Next**
- **Slice S6 — WRFC Pilot Launch (Milestones M4 & M5):** Execute pilot rehearsal & verification checklist (`V-PAY-1..5`, `V-DB-1..2`, `V-RULE-1`, `V-UI-1..2`, `V-STORE-1`, `V-LEGAL-1`, `V-OPS-1`, `V-UAT-1`), MyCourts recurring block carve-out, and WRFC front-desk training.

---

## 2026-11-16 — Brand & Asset Package Full UI Integration

**Done**
- **Animated Splash & Brand Logos:** Wired `<AnimatedSplash />` into [\_layout.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/_layout.tsx), rendered `logos['logo-stacked-color-light']` and onboarding illustrations in [index.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/index.tsx), added primary header lockup in [phone.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/phone.tsx), and wired admin logo PNGs into `apps/admin/public/brand/`, [AdminLayout.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/admin/src/components/AdminLayout.tsx), and [A01StaffLogin.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/admin/src/pages/A01StaffLogin.tsx).
- **Custom Animations & Court Visuals:** Wired `<LoadingAnimation />` into [index.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/index.tsx) and [bookings.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/bookings.tsx) alongside existing checkout/confirmed animations, and added `<JoinedGameAnimation />` + `court-top-down.png` to [game/\[id\].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/game/%5Bid%5D.tsx).
- **Empty State Illustrations, Badges, Avatars & Tab Bar Icons:** Added `illustrations` (`empty-no-games-nearby`, `empty-no-bookings`, `empty-no-notifications`), `pins['pin-club-selected']`, `<SkillBadgeImage />`, `<ReliabilityBadgeImage />`, and `<BrandAvatar />` ([BrandWidgets.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BrandWidgets.tsx)), and upgraded [BottomTabBar.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BottomTabBar.tsx) with `tabIconsFilled` and `<Icon name="tab-..." />`.
- **Verification:** `npm.cmd run typecheck` (`0` errors), `npm.cmd run build --workspace=admin` (`0` errors), `node --no-warnings --experimental-strip-types tests/e2e/runner.ts` (`254/254` passing across 45 suites).


---

## 2026-11-24 — Expo SDK 58 Upgrade, Floci S3/SES Adapters, Full Cross-Page Memory & 22/22 Live Browser QA

**Done**
- **Expo SDK 54 → SDK 58 Upgrade & Expo Skills:** Installed all 25 official skills from `expo/skills` into `.agents/skills/`, upgraded `apps/mobile` to Expo SDK 58 (`expo@58.0.26`, `expo-router@~58.0.32`, `react@19.3.0`, `react-native@0.88.1`, `react-native-css-interop@^0.2.7`), aligned React 19.3.0 overrides across workspaces, migrated `BottomTabBar` to `expo-router/js-tabs` (`navigateToTab`) and `otp.tsx` to `ComponentRef<typeof TextInput>`. `npx expo-doctor`: `20/20` passed.
- **Floci (`floci.io`) AWS S3 & SES Cloud Emulator Adapters (`ADR-0010`):** Added `StoragePort`, `FlociS3StorageAdapter`, and `FlociSesEmailAdapter` ([floci-adapters.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/ports/floci-adapters.ts)) using AWS Signature V4 REST requests targeting `AWS_ENDPOINT=http://localhost:4566` (`rally-media`, `eu-west-2`) or AWS S3/SES in production, with automatic in-memory fallback when Docker/Floci is offline, live storage status in `/v1/health` & `/v1/ready`, and `POST /v1/me/avatar`.
- **Full Cross-Page Memory & API Interconnectivity Fixes:**
  - Fixed skill-level mismatch root cause: `PUT /v1/me/sports/:sport/level` now syncs `selfLevel` & `effectiveLevel` directly into `MatchmakingService.playerProfiles` and supports idempotent same-level saves while preserving `R-RAT-11` 14-day change cooldown; `GET/PATCH /v1/me` returns enriched `selfLevel`, `effectiveLevel`, `preferredFormat`, `bio`, `avatarUrl`.
  - Wired persistent `profileStore` + `tokenStorage` (`localStorage` on Web), startup hydration in `index.tsx` & `otp.tsx` (including `/v1/me/memberships`), `GET /v1/me/games` merged into My Games (`(main)/bookings.tsx`), live notifications in `(main)/inbox.tsx`, and `payBooking` support for `openToPlayers` + `game` config toggled after hold creation.
  - Eliminated Expo Go errors/warnings: guarded `@stripe/stripe-react-native` behind `NativeModules?.StripeSdk` check in [stripe.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/lib/stripe.ts) + `completeSimulatedStripeWebhook` for `pi_fake_*` dev intents; eliminated duplicate `/venue/[id]/slots` param warning; replaced Web-broken `Alert.alert` callbacks with inline feedback banners & modals; switched `useNativeDriver: Platform.OS !== 'web'` in `AnimatedSplash`, `ClaySurface`, and `SkeletonCard`.
  - Replaced `undici` dependency in `tests/e2e/harness/named-pipe-client.ts` with Node 24 built-in `node:http` (`socketPath` + keep-alive `http.Agent`).
- **Live Chrome CDP Browser & Visual QA (`22/22` passed, `0` unexpected console/network errors, `0` warnings):**
  - Caught & fixed 7 real runtime/visual bugs discovered during live mobile-viewport (`390x844`) testing:
    1. `apps/mobile/src/components/Icon.tsx`: stopped passing `accessible={false}` to `<Svg>` on Web (fixed React 19 DOM error + Expo LogBox banner blocking the bottom tab bar).
    2. `apps/mobile/app/(main)/book.tsx`: eliminated nested `<Pressable>` (`<button>` inside `<button>`) on venue cards and fixed active radius pill styling (`bg-primary-subtle`).
    3. `apps/mobile/app/(main)/games.tsx`: fixed Play header layout clipping on `390px` viewports and stacked right-aligned per-player pricing.
    4. `apps/mobile/app/venue/[id].tsx`: fixed `WRFC Member Rate Active` banner overflow on `390px` screens.
    5. `apps/mobile/app/venue/[id]/slots.tsx`: added `flex-wrap` to Duration + Court Grid/Any Court controls so `Any Court` never clips.
    6. `apps/mobile/app/booking-checkout.tsx` & `game/[id].tsx`: added `flex-wrap` to Cost Split / Join Mode / Visibility chip rows, cleaned `(R-SAF-4)` copy, and updated `Min X players` badge to `Up to X players`.
    7. `apps/mobile/app/player/[id].tsx` & `settings.tsx`: upgraded `Block player` to `secondary` button, fixed GDPR export singular/plural grammar, and styled `Delete my account` in destructive red.
- **Verification:** `npm.cmd run typecheck` (`0` errors across all 6 workspaces), `npm.cmd run test` (`316/316` unit tests passing), `npm.cmd run test:e2e` (`254/254` E2E tests passing across 45 suites), Chrome CDP E2E walkthrough (`22/22` passed).


---

## 2026-11-24 (Update) — Mobile Keyboard-Aware Input Handling Across All Forms, Chat & Modals

**Done**
- Set `"softwareKeyboardLayoutMode": "resize"` under `expo.android` in [apps/mobile/app.json](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app.json).
- Created Expo Go–compatible [KeyboardAwareScroll.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/KeyboardAwareScroll.tsx) exporting `useKeyboardHeight`, `KeyboardAwareScroll`, `KeyboardSafeModalView`, and `triggerKeyboardScrollIntoView` (compensates for Android edge-to-edge / Expo Go keyboard height without double-padding on `adjustResize`, uses iOS `KeyboardAvoidingView`, auto-scrolls the currently focused `TextInput` above the keyboard + optional docked footer, and resets cleanly on dismiss).
- Rolled out across all 12 mobile input screens & modal sheets: [booking-checkout.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/booking-checkout.tsx) (converted sticky `absolute bottom-0` Pay CTA into non-overlapping flex footer), [game/[id]/chat.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/game/%5Bid%5D/chat.tsx) (docked composer rises above keyboard + auto-scrolls to newest messages), [booking/[id].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/booking/%5Bid%5D.tsx) (Open-to-Players bottom sheet wrapped in `KeyboardSafeModalView`), [game/[id].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/game/%5Bid%5D.tsx), [onboarding/profile.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/onboarding/profile.tsx), [profile/edit.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/profile/edit.tsx), [support.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/support.tsx), [report.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/report.tsx), [booking/[id]/cancel.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/booking/%5Bid%5D/cancel.tsx), [membership.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/membership.tsx), [phone.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/phone.tsx), [otp.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/otp.tsx), and [(main)/book.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/book.tsx) (added `keyboardShouldPersistTaps="handled"` + `returnKeyType` Next chaining on multi-field forms).


---

## 2026-11-27 — Apricot-Obsidian Design System, 4-Tab Navigation & `<SilkWaveHero />` Motion Redesign (`ADR-0014` / `A-007`)

**Done**
- **R1 — Brand Palette & Design System Governance (`DESIGN.md`, `ADR-0014`, `A-007`):**
  - Replaced oatmeal/sage mobile tokens across `packages/ui-tokens`, `apps/mobile/tailwind.config.js`, `apps/mobile/src/theme/tokens.ts`, and `apps/mobile/components/ds/shadows.ts` with **Warm Apricot Mesh (`#D94E1F` → `#F27438` → `#F9B487` → `#ECEEF2`) + Pure Alabaster (`#FFFFFF` on `#F5F5F7`) + Glossy Obsidian (`#18181B`)** and ambient diffused shadows (`0 12px 32px -12px rgba(17,17,19,0.08)`), eliminating `1px` grey wireframe borders while preserving `teal`/`slate` scales on `sportsappTailwindPreset` so `apps/admin` remains untouched.
  - Documented canonical tokens and anti-slop rules in [DESIGN.md](file:///d:/VireshDColon/Projects/sportsapp-uk/DESIGN.md), [0014-apricot-obsidian-ui-redesign.md](file:///d:/VireshDColon/Projects/sportsapp-uk/docs/adr/0014-apricot-obsidian-ui-redesign.md), and [AMENDMENTS.md](file:///d:/VireshDColon/Projects/sportsapp-uk/docs/spec/AMENDMENTS.md) (`A-007`), and updated `packages/ui-tokens` & `TC-T1-MONO-05` tests.
- **R2 — Navigation Restructure (4-Tab Bottom Bar + Top-Bar Profile):**
  - Updated [\_layout.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/_layout.tsx) and [BottomTabBar.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BottomTabBar.tsx) to **4 tabs** (`Home`, `Book`, `My Games`, `Inbox`) with `animation: "none"` and solid `#18181B` active state.
  - Moved Profile out of `(main)` to [profile/index.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/profile/index.tsx) (`/profile`), accessible from `<TopBarAvatar />` ([TopBarAvatar.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/TopBarAvatar.tsx)) across top-level screens with circular elevated `←` back buttons on sub-screens.
- **R3–R5 — Post-Onboarding Home Screen, `<SilkWaveHero />` Liquid Motion & App-Wide Polish:**
  - Built GPU-only [SilkWaveHero.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/SilkWaveHero.tsx) animating pre-rendered oversized SVG wave layers via `transform` + `opacity` on prime-staggered `9s`/`13s`/`17s` sinusoidal loops, pausing on blur/background and freezing on `useReducedMotion()`.
  - Redesigned Home ([games.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/games.tsx)) with `"Welcome Back"` + player name, frosted glass status pill, overlapping white Next Court / Book WRFC Court hero card (`zIndex: 10`), 2-row vector Quick Actions pill grid, solid obsidian filter pills, Match Cards, and horizontal WRFC Digital Member e-Card (`WRFC-DEMO` / `"Visitor Tier"`).
  - Added architectural [CourtBanner.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/CourtBanner.tsx) (replacing `PhotoPlaceholder`), [PressableScale.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/PressableScale.tsx) (`0.97` / `120ms`), Web-compatible inner `<View>` NativeWind wrappers inside `Button`, `Chip`, and `IconButton`, recolored `src/animations/scenes/*.ts`, removed unused legacy `gamesStore.ts`, and preserved `KeyboardAwareScroll` across all 12 input/modal screens.
- **Verification:** `npm.cmd run typecheck` (`0` errors across `6/6` workspaces), `npm.cmd run test` (`316/316` passed), `npm.cmd run test:e2e` (`254/254` passed across 45 suites), `npx.cmd expo export -p android` & `-p web` (`0` errors), `npm.cmd run build --workspace=admin` (`0` errors, `apps/admin` untouched), and `19` live `390×844` Chrome visual/motion audit screenshots (`0` console/runtime errors).


---

## 2026-11-30 — Expo Go Android Native Runtime Alignment (`Worklets 0.13.0` / `Reanimated 4.7.1` / `GestureHandler ~3.3.0` / `Expo ~58.1.0`)

**Done**
- Aligned [apps/mobile/package.json](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/package.json) and root [package.json](file:///d:/VireshDColon/Projects/sportsapp-uk/package.json) `overrides` (`npm dedupe`) to the exact Expo SDK `~58.1.0` native binary versions expected by Android Expo Go:
  - `expo`: `~58.1.0` (`58.1.0`), `expo-router`: `~58.0.33`, `expo-notifications`: `~58.1.10`, `expo-splash-screen`: `~58.0.15`
  - `react-native-worklets`: `0.13.0` (fixes `[Worklets] Mismatch between JavaScript part and native part of Worklets (0.14.0 vs 0.13.0)` and the cascading `missing the required default export` route-evaluation errors)
  - `react-native-reanimated`: `4.7.1`
  - `react-native-gesture-handler`: `~3.3.0` (`3.3.0` — fixes `RNGestureHandlerModule.getModuleId is not a function`)
  - `react-native-web`: `~0.21.4`
- Added `LogBox.ignoreLogs(["ImageBackground is deprecated"])` in [_layout.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/_layout.tsx) for upstream `react-native-css-interop` and restored canonical `/// <reference types="expo/types" />` in [expo-env.d.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/expo-env.d.ts).
- **Verification:** `expo install --check` (`Dependencies are up to date`), `expo-doctor` (`20/20 checks passed`), `npm ls` (`0` duplicate/invalid native packages), `npm.cmd run typecheck` (`0` errors across `6/6` workspaces), `npm.cmd run test:e2e` (`254/254` passed), and clean Android Hermes export (`expo export -p android --clear`).


---

## 2026-11-30 (Update) — Onboarding Scrollable DOB Wheel/Calendar, Unconstrained Name Inputs, Apricot-Obsidian Google Maps & Sticky Top App Bar

**Done**
- **Scrollable Date of Birth Wheel & Calendar Picker ([DateOfBirthPicker.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/DateOfBirthPicker.tsx), [onboarding/profile.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/onboarding/profile.tsx)):**
  - Replaced manual `YYYY-MM-DD` typing in onboarding with `<DateOfBirthPicker />` featuring a 3-column snap-to-item scrollable wheel (`Day`, `Month`, `Year` with quick decade jump pills and native haptic feedback via `expo-haptics`) plus an interactive `Calendar` month/year grid tab.
- **Unconstrained Name Inputs in Onboarding & Edit Profile ([onboarding/profile.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/onboarding/profile.tsx), [profile/edit.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/profile/edit.tsx)):**
  - Removed the `>= 2` character minimum constraint on `firstName` and `lastName` so players can type any name of any character length and continue without friction.
- **Apricot-Obsidian Branded Google Maps ([BrandedMapStyle.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BrandedMapStyle.ts), [BrandedMapView.native.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BrandedMapView.native.tsx), [BrandedMapView.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/BrandedMapView.tsx)):**
  - Installed `react-native-maps@1.29.11` (SDK 58 bundled version) and configured `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in [.env.example](file:///d:/VireshDColon/Projects/sportsapp-uk/.env.example) and [app.json](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app.json).
  - Created `RALLY_GOOGLE_MAP_STYLE` custom Google Maps JSON styling in Warm Apricot (`#EA580C`/`#F27438`/`#FDE8DC`), Pure Alabaster (`#F5F5F7`/`#FFFFFF`), and Glossy Obsidian (`#18181B`), wired into Home ([games.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/games.tsx)), Book ([book.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/book.tsx)), and Venue Detail ([venue/[id].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/venue/%5Bid%5D.tsx)) with interactive price pins, zoom controls, floating venue/game preview card, and one-tap Google Maps directions.
- **Sticky Top App Bar with UI-Thread Scroll Backdrop ([games.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/games.tsx), [book.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/book.tsx), [bookings.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/bookings.tsx), [inbox.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/inbox.tsx), [venue/[id].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/venue/%5Bid%5D.tsx)):**
  - Pinned the top app bar (`Rally` pill + `Inbox Bell` + `Profile Avatar Lvl X.X`) at the top of the screen while content scrolls up smoothly underneath, using Reanimated `useAnimatedScrollHandler` + `useAnimatedStyle` on Home to smoothly crossfade the `#F5F5F7` alabaster header backdrop as content scrolls past `<SilkWaveHero />`.
- **Verification:** `npm.cmd run typecheck` (`0` errors across `6/6` workspaces) and `npm.cmd run test:e2e` (`254/254` passed).
- **Hovering Sticky Back Button & Top App Bar Across All Screens ([HoveringTopBar.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/HoveringTopBar.tsx), [KeyboardAwareScroll.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/KeyboardAwareScroll.tsx)):**
  - Created `<HoveringTopBar />` (`position: "absolute", top: 0, left: 0, right: 0, zIndex: 50, pointerEvents: "box-none"` with a soft alabaster `LinearGradient` top fade and no harsh border line) and added `header?: ReactNode` support to `KeyboardAwareScroll`.
  - Rolled out across all 22 back-button and top-bar screens (`profile/index.tsx`, `profile/edit.tsx`, `venue/[id].tsx`, `venue/[id]/slots.tsx`, `booking/[id].tsx`, `booking/[id]/cancel.tsx`, `booking-checkout.tsx`, `game/[id].tsx`, `game/[id]/chat.tsx`, `game/[id]/rate.tsx`, `event/[id].tsx`, `event-register/[id].tsx`, `membership.tsx`, `notifications.tsx`, `player/[id].tsx`, `report.tsx`, `settings.tsx`, `support.tsx`, `onboarding/profile.tsx`, `onboarding/level.tsx`, `onboarding/permissions.tsx`, `phone.tsx`, `otp.tsx`, and `(main)` tabs) so the circular elevated `←` back button and top-bar pills hover at the top and stick in place while content scrolls underneath.


---

## 2026-11-30 (Update 2) — Multi-Provider Cloud Auth (Google + Apple + Phone OTP), End-to-End Persistence & Production Dockerfile (`ADR-0015` / `A-008`)

**Done**
- **Governance, Shared Contracts & DB Migration 0011:**
  - Added [0015-multi-provider-cloud-auth.md](file:///d:/VireshDColon/Projects/sportsapp-uk/docs/adr/0015-multi-provider-cloud-auth.md) and Amendment `A-008` in [AMENDMENTS.md](file:///d:/VireshDColon/Projects/sportsapp-uk/docs/spec/AMENDMENTS.md).
  - Added [auth.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/packages/shared/src/contracts/auth.ts) Zod OAuth contracts, [0011_auth_identities.sql](file:///d:/VireshDColon/Projects/sportsapp-uk/packages/db/migrations/0011_auth_identities.sql) (`user_identities` table, nullable `phone_e164`/`phone_hash`, `email`, `auth_provider`), updated [users.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/packages/db/src/schema/users.ts), and added multi-stage production [Dockerfile](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/Dockerfile).
- **Backend OAuth JWKS, Unified User Store & Disk-Backed Restart Persistence (`apps/api`):**
  - Added `OAuthPort` (`OAUTH_PORT`) with [live-oauth.adapter.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/ports/live-oauth.adapter.ts) (Node 24 `node:crypto` JWKS verification for Google & Apple) and `FakeOAuthAdapter` in [fake-adapters.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/ports/fake-adapters.ts).
  - Built [local-state-persistence.service.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/common/persistence/local-state-persistence.service.ts) (`apps/api/.data/local-state.json`, bypassed in test runs) and unified [user-identity.store.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/auth/user-identity.store.ts), hooked into `AuthService`, `PlayerController`, `BookAndPayService`, `MatchmakingService`, and `OpsService`.
  - Added `POST /v1/auth/oauth/google` and `POST /v1/auth/oauth/apple` with verified-email account linking, `onboardingRequired` detection, 30-day underage signup block (`R-SAF-1`), and App Store reviewer demo bypass (`+447700900999`/`123456`, `G-14`).
- **Mobile Native Persistence, Multi-Provider Onboarding & Cross-Page Focus Sync (`apps/mobile`):**
  - Upgraded [tokenStorage.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/lib/tokenStorage.ts) (native `ExpoSecureStore` on iOS/Android, `localStorage` on Web) and [onboardingStore.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/lib/onboardingStore.ts) for cross-restart persistence.
  - Built [oauth.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/lib/oauth.ts) and [AuthProviderButtons.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/AuthProviderButtons.tsx) (Apple Guideline 4.8 Obsidian Apple + Alabaster 4-color Google + Apricot Phone capsules) on [index.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/index.tsx), [phone.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/phone.tsx), and [onboarding/profile.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/onboarding/profile.tsx) (OAuth auto-prefill + badge).
  - Upgraded [book.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/%28main%29/book.tsx), [venue/[id].tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/venue/%5Bid%5D.tsx), and [venue/[id]/slots.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/venue/%5Bid%5D/slots.tsx) to `useFocusEffect` for live slot & WRFC rate refresh on back navigation.
- **Verification:** `npm.cmd run typecheck` (`0` errors across `6/6` workspaces), `npm.cmd run test` (`325/325` unit tests passed), `npm.cmd run test:e2e` (`258/258` E2E tests passed across 46 suites), `npm.cmd run build --workspace=api` & `--workspace=admin` (`0` errors).


---

## 2026-11-30 (Update 3) — OAuth 18+ Eligibility Gate & Auto-Skip Flow + App Store / Play Store Readiness Hardening

**Done**
- **Phase 1 — Option A 18+ Eligibility Gate, Optional DOB & Auto-Skip for Google/Apple Users:**
  - Updated [auth.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/packages/shared/src/contracts/auth.ts), [user-identity.store.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/auth/user-identity.store.ts), [auth.controller.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/auth/auth.controller.ts), [auth.service.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/auth/auth.service.ts), and [player.controller.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/api/src/player/player.controller.ts) so OAuth sign-in accepts optional `dateOfBirth` and `ageConfirmed18Plus`, rejects under-18 attempts (`403 UNDERAGE_NOT_ELIGIBLE`: `"Not eligible — Rally is for players aged 18 and over."`) with a 30-day lockout (`R-SAF-1`), and returns `profileComplete: true` when Name + 18+ are verified.
  - Updated [AuthProviderButtons.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/components/ds/AuthProviderButtons.tsx), [oauth.ts](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/lib/oauth.ts), [index.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/index.tsx), [phone.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/phone.tsx), and [onboarding/profile.tsx](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app/onboarding/profile.tsx) so verified Google/Apple users skip `/phone`, `/otp`, and `/onboarding/profile` straight to `/onboarding/level` (or `/(main)/games` if returning), while keeping DOB optional with mandatory 18+ confirmation and full editability in `/profile/edit`.
- **Phase 2 — App Store & Google Play Store Readiness Hardening:**
  - Enabled `"android": { "buildType": "apk" }` on the `preview` profile in [eas.json](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/eas.json) for direct-install Android APK builds.
  - Added `runtimeVersion.policy: "appVersion"`, iOS `infoPlist` declarations (`ITSAppUsesNonExemptEncryption: false`, Location/Camera/Photo usage descriptions), and Apple `privacyManifests` (`CA92.1`, `C617.1`) to [app.json](file:///d:/VireshDColon/Projects/sportsapp-uk/apps/mobile/app.json).
  - Created [STORE-READINESS.md](file:///d:/VireshDColon/Projects/sportsapp-uk/docs/STORE-READINESS.md) production launch & submission runbook.

### Update 4 — Live PostgreSQL + Redis Persistence & Locking Layer Wired (`apps/api`, `packages/db`)
- **Database Migration (`packages/db/migrations/0012_app_state_and_indexes.sql`) & CLI (`apps/api/scripts/db-migrate.mjs`):** Added `users.age_confirmed_18_plus` (Option A `R-SAF-1`) and `rally_state_snapshots` JSONB table for durable cross-restart & multi-replica PostgreSQL state persistence, plus executable `npm run db:migrate` applying `0001`–`0012` idempotently.
- **PostgreSQL & Redis Services (`apps/api/src/common/persistence/postgres.service.ts`, `redis.service.ts`, `persistence.module.ts`):**
  - `PostgresService` (`pg.Pool`): auto-connects to `DATABASE_URL` in dev/prod (with clean local fallback in tests/offline dev), hydrates & upserts all service state namespaces via `LocalStatePersistenceService` hydration hooks, records cross-replica Stripe webhook idempotency (`stripe_events` `ON CONFLICT DO NOTHING`, `R-PAY-2/3`), and detects SQLSTATE `23P01` GiST exclusion violations (`R-HOLD-2`).
  - `RedisService` (`ioredis`): atomic slot hold `SET NX EX` (`R-HOLD-1/2`), Lua compare-and-delete release & compare-and-extend TTL, JSON HTTP `Idempotency-Key` caching (`IdempotencyInterceptor`), and sliding rate-limit counters (`R-AUTH-1`), with automatic in-memory fallback when offline.
- **Health Checks & Worker (`apps/api/src/config-endpoint/config.controller.ts`, `apps/api/src/worker.ts`, `apps/api/src/config/env.ts`):** `/v1/health` and `/v1/ready` now execute live Postgres & Redis health checks (returning `503` in `production` if either is down); `worker.ts` connects & health-checks both pools with graceful `SIGTERM`/`SIGINT` teardown.
- **Verification:** `apps/api` typecheck `0` errors, `nest build` clean, `45/45` API unit tests passing (including 7 new tests in `postgres-redis.spec.ts` verifying 200 concurrent Redis slot holds → 1 succeeds), and `258/258` E2E tests passing (`46/46` suites).
