# Rally — Architecture

Technical intent for the platform. Derived from the **Spec v1.0** (§7–§13) plus accepted ADRs.
Where this doc and code disagree, this doc is the intent. Where this doc and the Spec disagree,
the Spec wins unless an ADR / `docs/spec/AMENDMENTS.md` entry says otherwise.

> Superseded: the pre-Spec version of this file (platform-as-merchant, Firebase auth, Prisma, materialised
> slots, SOCIAL_FREE/OPEN_PAID games, recurring host games) was replaced on 2026-11-10. See ADR-0002…0007.

---

## 1. System context

```mermaid
flowchart LR
  P["Player app (Expo)"] -->|HTTPS /v1| API["NestJS API"]
  A["Club & platform dashboard (Vite React)"] -->|HTTPS /v1/club, /v1/admin| API
  API --> PG[("Postgres 16 + PostGIS")]
  API --> R[("Redis")]
  W["Worker (BullMQ jobs)"] --> PG
  W --> R
  API -->|enqueue| R
  Stripe["Stripe Connect (club accounts)"] -->|webhooks| API
  API -->|PaymentIntents, refunds| Stripe
  API --> Twilio["Twilio Verify / SMS"]
  W --> Expo["Expo Push"]
  W --> Mail["Transactional email"]
  API --> S3["S3-compatible storage"]
  API --> PC["postcodes.io"]
```

- **One codebase, two runtime processes:** `api` (HTTP) and `worker` (BullMQ consumers + schedulers), both from `apps/api`, so they scale independently but share modules.
- **Modular monolith.** NestJS modules per bounded context (Spec §9.1). Modules talk via services/domain events, never by reaching into each other's tables.

## 2. Key decisions (index)
| # | Decision | ADR |
|---|---|---|
| 1 | Spec v1.0 is the source of truth; deviations only via ADR + AMENDMENTS | 0001 |
| 2 | Badminton-first, 18+, multi-club; game requires confirmed booking | 0002 |
| 3 | Stripe Connect Standard + direct charges; split Model A (booker pays all, auto-reimbursed) | 0003 |
| 4 | Redis hold + Postgres exclusion constraint; slot templates (no materialised slots) | 0004 |
| 5 | Drizzle ORM + hand-written SQL migrations; Prisma removed | 0005 |
| 6 | npm workspaces (Spec said pnpm) | 0006 |
| 7 | Twilio Verify OTP + own JWT | 0007 |
| 8 | Admin = Vite + React + Tailwind | 0008 |
| 9 | Expo dev-client builds (lifts the Expo Go SDK pin) | 0009 |
| 10 | Ports & adapters for every vendor; local emulation (incl. Floci) | 0010 |
| 11 | API & schema evolution / backward-compatibility policy | 0011 |
| 12 | Hosting (proposed, open) | 0012 |

## 3. Repository layout (target)

```
apps/
  mobile/          Expo app (dev client), Expo Router, NativeWind, TanStack Query
  api/             NestJS — src/main.ts (HTTP) and src/worker.ts (jobs)
  admin/           Vite + React + Tailwind — club dashboard (A01–A15) + platform admin (A16)
packages/
  shared/          zod contracts, TS types, enums, error codes, constants (Spec §6.1),
                   pure domain functions: pricing, share rounding, refund policy, rating aggregation,
                   reliability, DST slot generation  (no I/O, 100% unit-testable)
  db/              Drizzle schema (TS), SQL migrations, seeds (WRFC fixture), migration runner
  ui-tokens/       design tokens (colours, type scale, radii, shadows) consumed by NativeWind + Tailwind
  config/          shared tsconfig, eslint, prettier presets
infra/
  docker-compose.yml   local stack (see docs/LOCAL-DEV.md)
  (terraform/ later, once hosting is chosen — ADR-0012)
docs/
  spec/            Spec amendments & gaps (the Spec itself currently lives at repo root)
  adr/             Architecture Decision Records
  runbooks/        operational procedures (webhook backlog, refund failure, Stripe disconnected…)
```

Dependency direction (enforced by lint rules later): `apps/* → packages/*`; `packages/db → packages/shared`;
`packages/shared` depends on nothing but zod (+ a tz library). Mobile/admin never import `packages/db`.

## 4. API module map (Spec §9.1)
`auth, users, sports, clubs (settings, staff), venues (search), facilities, availability, pricing, rules,
holds, bookings, games, participants, waitlist, payments (Stripe service, webhooks, reconciliation),
refunds, ratings, reliability, moderation (reports, blocks, bans), notifications, memberships, admin,
audit, analytics, support` + cross-cutting `idempotency`, `outbox`, `clock`, `config`.

Each module: `controller` (HTTP, DTO = zod schema from shared) → `service` (orchestration, transactions) →
`repository` (Drizzle; requires `clubId` for club data) → pure functions from `packages/shared/domain`.
External services are injected **ports** (interfaces) with adapters (ADR-0010).

## 5. Data architecture (Spec §7)
- Postgres 16; extensions `postgis`, `btree_gist`, `pgcrypto`, `citext`.
- `uuid` PKs (`gen_random_uuid()`), `created_at`/`updated_at` everywhere, soft delete where noted.
- Money: `integer` pence + `currency char(3) DEFAULT 'GBP'`.
- **Drizzle** models the tables for typed queries. **Exclusion constraints, PostGIS `geography`, `tstzrange`,
  triggers, partial indexes and grants live in hand-written SQL migrations** (Drizzle `customType` for
  `geography`/`tstzrange` columns in the TS schema). Forward-only; never edit an applied migration;
  `drizzle-kit push` is banned outside a throwaway local DB.
- Tables: see Spec §7.4 plus the gap tables in `docs/spec/AMENDMENTS.md` (staff accounts, outbox,
  game messages, notification preferences, signup blocks, block series…).
- Critical constraints:
  - `bookings`: `EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment','confirmed'))`
  - `court_blocks`: same exclusion within blocks; **bookings↔blocks cross-check** serialised with a
    per-facility advisory lock in both write paths (gap G-07).
  - `games.booking_id UNIQUE NOT NULL`; `game_participants UNIQUE (game_id, user_id)`;
    `peer_ratings UNIQUE (game_id, rater_id, ratee_id)`; `stripe_events.id` PK (dedupe).
  - `audit_log` append-only (no UPDATE/DELETE grants to the app role).
- Row-level security on club tables: Phase 2 (Should).

## 6. Core flows

### 6.1 Book (UF2) and confirm
```mermaid
sequenceDiagram
  participant App
  participant API
  participant Redis
  participant DB
  participant Stripe
  participant Worker
  App->>API: POST /holds (Idempotency-Key)
  API->>Redis: SET hold + slot-unit keys NX PX 600000
  API->>DB: INSERT booking pending_payment (exclusion constraint)
  API-->>App: booking_id, hold_expires_at, price_breakdown
  App->>API: POST /bookings/{id}/pay
  API->>Stripe: PaymentIntent on club account (idempotent)
  API-->>App: client_secret, stripe_account_id
  App->>Stripe: PaymentSheet (card / Apple Pay / Google Pay / 3DS)
  Stripe->>API: webhook payment_intent.succeeded
  API->>DB: INSERT stripe_events (ON CONFLICT DO NOTHING)
  API->>Redis: enqueue stripe-event-processor
  Worker->>DB: booking confirmed (+ game draft→open) + outbox event
  App->>API: poll GET /bookings/{id} (1.5 s, ≤60 s)
```
Late webhook after hold expiry → reactivate if free, else `failed_slot_lost` + full refund (R-HOLD-6).
Lost webhook → reconciler every 10 min (R-PAY-4).

### 6.2 Open to players / join / reimburse (UF3–UF7, Model A)
- Game created as `draft` with the pending booking, becomes `open` in the confirming transaction (R-GAME-2), or later from Booking detail (≥2 h before start, R-GAME-3).
- Join: eligibility checks (level, reliability, blocks, time conflict, age) **before** any payment → reserve spot (Redis counter + `pending_payment` participant, 10 min) → PaymentIntent → webhook confirms. Race lost → automatic full refund (R-JOIN-3).
- `game-cutoff` delayed job at `cutoff_at`: one idempotent refund per paid split row against the booker's PaymentIntent (`reimb:split:{id}`), R-SPLIT-1. Below minimum → cutoff deferred to start−2 h (R-SPLIT-5). Minute cron re-enqueues missed cutoffs.

### 6.3 State machines
Booking, game, participant, waitlist, split and payment statuses are the enums in Spec §7.3. Each lives as an
explicit transition table in `packages/shared/domain/state-machines` and every status write goes through
`assertTransition(from, to)`. Out-of-order webhooks are therefore harmless (R-PAY-3).

## 7. Payments (Spec §10, ADR-0003)
- Stripe Connect **Standard** accounts, **direct charges** (`stripeAccount` header = club). Club is merchant of record, pays Stripe fees, handles disputes.
- `application_fee_amount = round(amount × bps / 10000) + fixed_pence`, omitted when 0; per-club, admin-only, audited.
- Idempotency keys: `pi:booking:{id}`, `pi:participant:{id}`, `refund:split:{id}`, `reimb:split:{id}`, `refund:booking:{id}:{reason}`.
- Webhook endpoints: `/v1/webhooks/stripe/connect`, `/v1/webhooks/stripe/platform`, `/v1/webhooks/twilio/status`. Verify signature → store → enqueue → 200 within 2 s.
- Mobile: `initStripe({ publishableKey, stripeAccountId })` per checkout; PaymentSheet with Apple Pay / Google Pay. V-PAY-3 must pass before pilot.

## 8. Auth & RBAC (Spec §9.2–9.3, ADR-0007)
- Players: Twilio Verify OTP → access JWT (RS256, 15 min, `sub/role/ver`) + opaque refresh (30 d, rotating, hashed, family reuse detection). Tokens in Expo SecureStore.
- Staff: separate audience `club`; email + argon2id password + TOTP for managers; magic link optional for staff; 12 h sessions. Platform admin: staff auth with mandatory TOTP.
- Guards check role + `club_staff` membership for `clubId`. BOLA integration tests on every club endpoint.

## 9. Jobs (BullMQ, Spec §9.5)
stripe-event-processor · hold-sweeper (30 s) · payment-reconciler (10 min) · game-cutoff (delayed) ·
waitlist-offer · approval-expiry · game-lifecycle · no-show-finaliser · rating-aggregator · abuse-detector (nightly) ·
notifications · erasure (daily) · rebooked-slot-refund · membership-expiry (nightly, gap G-10) · outbox-relay.
All jobs are **idempotent and re-derivable from DB state** (Redis loss must not lose work).

## 10. Notifications (Spec §6.13, §9.6)
Domain event written to `outbox_events` in the same transaction → relay → notification job → preferences + quiet hours (22:00–07:00) → channel adapters (Expo push with receipts, Twilio SMS fallback for critical events, email receipts).

## 11. Search (Spec §9.8)
PostGIS `ST_DWithin` on `games.location` / `venues.location` with GIST indexes; miles in UI; recommended score
`0.35 level_fit + 0.30 distance + 0.20 time + 0.15 social`. postcodes.io lookups cached in Redis 30 days with seeded outcode fallback.

## 12. API conventions (Spec §8, ADR-0011)
`/v1` base; JSON; cursor pagination `{data, next_cursor}`; `Idempotency-Key` required on holds/pay/join/cancel/leave/refunds;
error envelope `{error:{code,message,details[]}}` with the codes in Spec §8.2; ISO 8601 with offset + `local` strings.
Contracts are zod schemas in `packages/shared`; OpenAPI is generated from them for docs and contract tests.

## 13. Mobile architecture
- Expo Router; 5 tabs **Book · Play · My Games · Inbox · Profile** (Spec §4.1). Events behind `events_enabled` (Phase 2).
- Server state: TanStack Query (persisted cache for offline reads; **no offline mutations**).
- API client generated/typed from shared zod contracts; auth interceptor with silent refresh.
- Universal screen states (Spec §5.0): skeleton ≥300 ms, empty, partial, offline banner, session expired, 429, maintenance, forced update via `min_supported_version`.
- Design system: `packages/ui-tokens` + `components/ds` incl. `<ClaySurface level>` (Spec §13). Never set shadows directly in screens.
- Dev-client builds through EAS (ADR-0009); OTA via EAS Update with `runtimeVersion` fingerprint policy.

## 14. Observability & ops (Spec §9.10–9.11, §12)
pino JSON logs (request id, PII masked) · Sentry (mobile, admin, API) · PostHog EU (pseudonymous, consent-gated) ·
health `/health` + `/ready` · alerts: webhook backlog >50 or >5 min, reconciler mismatch, any `failed_slot_lost`,
refund API failures, Redis down, error rate >2% · PITR ≥7 d + nightly logical dump + restore drill.
Environments: local (docker compose) → staging (Stripe test, Twilio test) → production. No prod data in staging.

## 15. Recommendations beyond the Spec (adopted unless rejected)
1. **Ports & adapters for every vendor** + fakes + local emulators (Floci for S3/SES-shaped services) — ADR-0010.
2. **Injectable Clock** in all domain/services; time-travel in tests for holds, cutoffs, rating windows.
3. **Explicit state-machine tables** with `assertTransition` (above).
4. **Outbox pattern** for all side effects (notifications, analytics), not just notifications.
5. **Contract-first API** from zod → OpenAPI → typed clients; contract tests in CI.
6. **Expand/contract migrations** and N-1 mobile compatibility — ADR-0011.
7. **Rule-ID-named tests** so every Spec rule is traceable to a test.
8. **Runbooks** in `docs/runbooks/` for each alert.
9. **Kill switches** (feature flags) for payments, joins, new bookings per club.
10. **Renovate** for dependency updates; scheduled Expo SDK upgrades — `docs/ENGINEERING-STANDARDS.md`.
