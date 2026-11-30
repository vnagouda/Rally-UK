# Rally — Product Requirements Document (PRD)

> Source of truth: `Rally_ Multi-Club Badminton Booking and Matchmaking Platform Build Specification.md` (v1.0, "the Spec").
> This PRD distils the Spec and records **gap status vs. the current repo**. Section refs (§) point to the Spec.
> Last updated: 2026-11-10. See `MEMORY.md` for quick recall and `LOG.md` for history.

---

## 1. Scope in one paragraph

Rally is a **UK, multi-club, badminton-only (config-ready for other sports), 18+** app + club dashboard. A player books a court at a club, pays the **full court fee** at checkout, and can **open the booking to other players** in the same checkout. The booking/game is **confirmed only after Stripe's webhook**. Joiners pay their own share in-app; the booker is **automatically refunded those shares at a drop-out cutoff**. Money goes via **Stripe Connect Standard accounts, direct charges** into each club's own Stripe account; platform fee defaults to 0 (per-club bps + pence). The pilot is **Wimbledon Racquets & Fitness Club (WRFC)**, run in parallel with MyCourts using a carved-out court block.

### In scope (MVP / pilot, Phases 1)
Player mobile app (P01–P31), club web dashboard (A01–A16), NestJS API, Postgres/PostGIS, Redis holds, Stripe Connect, Twilio OTP/SMS, Expo push, ratings/reliability/moderation, membership link, account deletion, legal/store compliance.

### Out of scope (explicit)
- Phase 2: events/tournaments (F28, behind `events_enabled`), self-serve club onboarding (F29), Express accounts (F30), friends/invite (F31), message-board upgrade.
- Phase 3: Glicko-2 (F32), badges/leaderboards (F33), junior/parent accounts (F34).
- Won't: loyalty/Karma (F35), wallet/stored credit (F36), other sports at launch (F37), WebSockets, offline mutations, saved cards (MVP), Sign in with Apple (not needed with OTP-only), booker reschedule (R-CAN-5).

## 2. Users
Player/joiner · Booker/host · Club front desk (staff) · Club manager · Platform admin/support (RBAC §9.3).

## 3. Non-negotiable rules (the "core loop")
1. **A game cannot exist without a confirmed booking** (`games.booking_id NOT NULL UNIQUE`). No standalone "Host a game".
2. **Confirmation only via `payment_intent.succeeded` webhook** (amount + metadata match). Client success never confirms. (R-PAY-1)
3. **Double-booking impossible**: Redis `SET NX` hold (fast path) + Postgres `EXCLUDE USING gist` on `bookings` and `court_blocks` (source of truth). Half-open ranges. (R-HOLD-*)
4. **Server computes all prices**; client never sends amounts. Prices snapshotted. (R-PAY-5, R-PRICE-4)
5. **A spot only exists when paid** — no debts, no "joined but unpaid". (R-SPLIT-4)
6. **Refunds are automatic & rule-driven**; club cancellation = 100% refund to all. (R-CAN-*)
7. **Idempotency** on every Stripe mutation and key POSTs; webhooks stored first (`stripe_events`), processed by queue.
8. **All money integer pence GBP; all times `timestamptz`, club tz Europe/London**, DST-safe slot templates.
9. Tenant scoping: every club table has `club_id`; cross-tenant access returns 404.
10. 18+ only; public profile = first name + initial only; no contact details in free text.

## 4. Functional requirements (MoSCoW from §3)

| ID | Feature | Pri | Ph |
|---|---|---|---|
| F1 | Phone OTP signup/login (Twilio Verify), JWT RS256 15m + rotating 30d refresh | Must | 1 |
| F2 | Profile, DOB 18+ gate | Must | 1 |
| F3 | Self level 1–7 w/ descriptors | Must | 1 |
| F4 | Venue search (GPS / UK postcode via postcodes.io / map) | Must | 1 |
| F5 | Venue detail (courts, rules, prices) | Must | 1 |
| F6 | Slot selection, polling availability (20 s) | Must | 1 |
| F7 | Checkout: Stripe PaymentSheet, Apple/Google Pay, 3DS | Must | 1 |
| F8 | "Open to players" in checkout | Must | 1 |
| F9 | Open confirmed booking later (≥2 h before start) | Must | 1 |
| F10 | Browse/filter games (PostGIS, level, distance, date, club) | Must | 1 |
| F11 | Instant join + request-to-join (approval, 2 h pay window) | Must | 1 |
| F12 | Joiner pays share; auto-reimburse booker at cutoff | Must | 1 |
| F13 | Waitlist (max 10; exclusive 15-min offers) | Should | 1 |
| F14 | Leave / cancel / automatic refunds | Must | 1 |
| F15 | Peer rating + no-show marking | Must | 1 |
| F16 | Reliability score, gates, penalties | Must | 1 |
| F17 | Report & block | Must | 1 |
| F18 | Notifications: push, SMS (critical), email receipts; quiet hours | Must | 1 |
| F19 | In-app account deletion; data export | Must | 1 |
| F20 | Club dashboard: day sheet, booking detail, cancel/refund, block court | Must | 1 |
| F21 | Club config: courts, hours, slots, pricing, rules, cancellation policy | Must | 1 |
| F22 | Club membership link (P30/A11, CSV import) | Must | 1 |
| F23 | Stripe Connect Standard onboarding (OAuth/account link) | Must | 1 |
| F24 | Platform admin: clubs, platform fee, moderation, audit log | Must | 1 |
| F25 | Per-game message board | Should | 1 |
| F26 | In-app help ticket (human reply ≤48 h) | Should | 1 |
| F27 | Re-booked slot refund (R-CAN-7) | Should | 1 |
| F28–F34 | Events, self-serve onboarding, Express, friends, Glicko-2, badges, juniors | Should/Could | 2–3 |

## 5. Key business rules (condensed — full text in Spec §6)
- **Constants (§6.1):** HOLD_TTL 10 min (+5 once for 3DS, max 15), JOIN_RESERVE_TTL 10 min, APPROVAL_PAY_WINDOW 2 h/cutoff, WAITLIST_OFFER 15 min, DROP_CUTOFF {2,6,12,24,48}h default 24h, MIN_GAME_OPEN_LEAD 2 h, RATING_WINDOW 7 d, RATING_EDIT 3 h, NO_SHOW_WINDOW 48 h, MIN_RATERS 3, RELIABILITY_MIN_GAMES 3, LEVEL_CHANGE_COOLDOWN 14 d, PLATFORM_FEE 0.
- **Holds:** max 2 active/user; sweeper every 30 s; late webhook reactivates if free else `failed_slot_lost` + full refund (R-HOLD-6).
- **Rules engine per club:** advance windows per audience w/ release time, daily/weekly caps, first-hour peak limit, platform-inventory-only, member-only, time-conflict check.
- **Pricing:** price rule by priority per slot unit; guest fees; `share = floor(fee / players)`, booker absorbs remainder.
- **Games:** capacity from sport config; instant vs approval; full → waitlist; leave before cutoff = full refund, after = forfeited (late drop).
- **Reimbursement (Model A):** at `cutoff_at`, one idempotent refund per split row on booker's PI; late joiners (until start−30 m) reimburse immediately; below-min defers cutoff to start−2 h; never auto-cancel.
- **Cancel:** booker refund per policy tiers (+grace minutes); joiners 100%; club cancel/block 100% + app-fee refund; move court = no charge.
- **Ratings:** community = Bayesian-shrunk weighted mean (k=2, recency 0.5^(age/120d), rater trust, outlier factor, anti-clique); shown after 3 raters; effective level drives filters. Anti-abuse R-RAT-1…11.
- **Reliability:** attended/(attended+no-shows+late drops) over last 20; <70% request-only; <50% or 2 no-shows/30d suspended.
- **Safety:** velocity limits (5 joins/24h, 3 hosted, 10 reports/day), text filter, block semantics.
- **Account deletion:** blocked with upcoming bookings; soft-delete then erase after 30 d; financial records kept 6 y pseudonymised.
- **Notifications matrix (R-NOT-1) + SMS fallback + quiet hours 22–07.**

## 6. Architecture (target, §7–§9)
- **Monorepo (`npm workspaces`, ADR-0006):** `apps/mobile` (Expo dev-client, ADR-0009), `apps/api` (NestJS, `main.ts` + `worker.ts`), `apps/admin` (**new**, Vite + React + Tailwind, ADR-0008), `packages/shared` (types, zod, constants, state machines, pure pricing/policy/rating/DST fns), `packages/db` (Drizzle schema, SQL migrations, seeds), `packages/ui-tokens`, `packages/config`.
- **Data (ADR-0005):** Postgres 16 + postgis, btree_gist, pgcrypto, citext; **Drizzle ORM** for typed queries + **hand-written SQL migrations** for exclusion constraints, PostGIS, triggers and grants; uuid PKs; pence ints.
- **External services behind ports & adapters (ADR-0010):** Stripe, Twilio, Expo push, email, S3 storage, postcodes.io; local emulation via Docker (PostGIS, Redis, **Floci** for S3/SES, Stripe CLI) + fake adapters — see `docs/LOCAL-DEV.md`.
- **Core tables:** users, devices, refresh_tokens, sports, sport_levels, user_sport_profiles, clubs, club_settings, venues, facilities, slot_templates, membership_tiers, memberships, price_rules, booking_rules, cancellation_policies, platform_allocations, court_blocks, bookings, games, game_participants, game_waitlist, payments, refunds, booking_payment_splits, peer_ratings, no_show_flags, reports, user_blocks, notifications, stripe_accounts, stripe_events, idempotency_keys, audit_log, support_tickets, platform_settings, club_staff (+ events tables in Ph 2).
- **API:** `/v1` player, `/v1/club/{clubId}/…`, `/v1/admin/…`, webhooks (`stripe/connect`, `stripe/platform`, `twilio/status`); cursor pagination; Idempotency-Key; standard error codes (§8.2).
- **Jobs (BullMQ):** stripe-event-processor, hold-sweeper, payment-reconciler (10 min), game-cutoff, waitlist-offer, approval-expiry, game-lifecycle, no-show-finaliser, rating-aggregator, abuse-detector, notifications, erasure, rebooked-slot-refund; cron re-enqueue guard.
- **Notifications:** outbox → relay → prefs/quiet hours → Expo push / Twilio / email.
- **Search:** PostGIS ST_DWithin + recommended-score formula (§9.8). **Storage:** R2 w/ EXIF strip.
- **Ops:** pino logs (no PII), Sentry, PostHog EU, GH Actions CI, EAS Build/Submit/Update, UK/EU hosting, PITR backups.

## 7. NFRs (§12)
API p95 <300 ms reads / <800 ms holds+payments; 99.5% pilot availability; WCAG 2.2 AA, 44 pt targets, 200% dynamic type; en-GB, 24 h time, miles; OWASP Mobile/API mapping; PITR ≥7 d + restore drill; location foreground only.

## 8. Design system (§13)
Teal `#0F9D8F` / coral `#FF6F59` / slate neutrals; Barlow + Barlow Condensed; claymorphism via `<ClaySurface level>`; admin = flat Tailwind with same tokens.

## 9. Success metrics (pilot, 8 wks, §1.4)
0 double bookings · 0 unrefunded orphan payments >1 h · ≥50% platform court-hours booked wks 5–8 · ≥25% bookings opened · ≥50% open games ≥1 joiner · no-show <5% · issues resolved ≤48 h · desk <10 min/day. UAT SUS ≥75.

## 10. Delivery plan & Slice / Sub-Step Tracker (§15) — ~14.5 wks + 30% contingency

Live status tracker is maintained in [docs/BUILD-PLAN.md](./docs/BUILD-PLAN.md) and detailed in [docs/IMPLEMENTATION-PLAN.md](./docs/IMPLEMENTATION-PLAN.md):

| Slice | Sub-Steps (`S#.#`) | Teamwork Mapping | Summary | Status |
|---|---|---|---|---|
| **S0 Foundations** (2 wks) | `S0.1` Workspace & UI Tokens<br>`S0.2` Docker/Floci & E2E Harness<br>`S0.3` `packages/shared` Domain Engine<br>`S0.4` `packages/db` Migrations & WRFC Seed<br>`S0.5` `apps/api` Core & Phone OTP Auth<br>`S0.6` `apps/mobile` Dev-Client & `P01`–`P06`<br>`S0.7` GitHub Actions CI & Docs | `S0-M1` (`S0.1`–`S0.2`) ✅<br>`S0-M2` (`S0.3`) 🟨<br>`S0-M3` (`S0.4`) ⬜<br>`S0-M4` (`S0.5`) ⬜<br>`S0-M5` (`S0.6`) ⬜<br>`S0-M6` (`S0.7`) ⬜ | Monorepo, pure math/rules engine, PostGIS/Drizzle migrations, OTP/JWT auth, mobile onboarding | 🟨 **In Progress** |
| **S1 Club Config & Availability** (2.5 wks) | `S1.1` Availability, Postcode & Rules API<br>`S1.2` Admin (`A01`, `A06`–`A10`, `A15`)<br>`S1.3` Mobile Search & Slots (`P07`–`P09`) | Next Run | Club courts/hours/pricing/rules config + postcode venue search & 20s polling slot grid | ⬜ Queued |
| **S2 Book & Pay** (3 wks — **Alpha**) | `S2.1` 10m Hold Engine (Redis + GiST)<br>`S2.2` Stripe Connect Direct Charges & Webhooks<br>`S2.3` Mobile Checkout (`P10`–`P12`, `P17`–`P18`, `P20`)<br>`S2.4` Club Day Sheet & Blocks (`A03`–`A05`, `A12`) | Queued | Court holds, PaymentSheet, webhook confirmation, policy refunds, front-desk Day Sheet | ⬜ Queued |
| **S3 Open to Players** (3 wks) | `S3.1` Game Creation, Search & Ranking<br>`S3.2` Join, Approval, Waitlist & Leave<br>`S3.3` Split Model A Cutoff Reimbursement<br>`S3.4` Mobile Matchmaking (`P13`–`P16`, `P19`, `P21`) | Queued | Open booking to players, instant/approval join, waitlist, automatic booker share refund at cutoff | ⬜ Queued |
| **S4 Trust & Moderation** (2 wks — **Beta**) | `S4.1` Peer Ratings, No-Shows & Reliability<br>`S4.2` Blocks, Reports & Platform Admin (`P22`–`P29`, `A16`) | Queued | Bayesian 1–7 ratings, majority no-shows, reliability gates, bans, Platform Admin | ⬜ Queued |
| **S5 Pilot Hardening** (2 wks — **Store**) | `S5.1` Club Memberships (`P30`, `A11`)<br>`S5.2` Outbox Notifications & SMS Fallback (`P24`)<br>`S5.3` Game Message Board & Tickets (`P31`)<br>`S5.4` Account Deletion, GDPR & Reports (`A13`–`A14`)<br>`S5.5` Sentry, PostHog, WCAG & k6/Maestro/Playwright | Queued | Member verification, push/SMS/email, GDPR erasure, load & E2E verification | ⬜ Queued |
| **S6 WRFC Pilot** (8 wks — **Live**) | `S6.1` Pre-Launch Gates (`V-PAY-*`, `V-UAT-1`)<br>`S6.2` 8-Week Parallel Carve-Out at WRFC | Queued | UAT with WRFC members (SUS ≥ 75) + live pilot alongside MyCourts | ⬜ Queued |

---

## 11. GAP ANALYSIS — what exists vs. what's needed

### 11.1 What exists (audit 2026-11-10)
| Area | State |
|---|---|
| Git | Branch `master`, **zero commits** |
| `apps/mobile` | Expo 54 + expo-router + NativeWind. ~13 prototype screens (phone, otp, discover, games, events, bookings, profile, venue, host, booking-checkout, booking-confirmed…) on **mock data** (`lib/venueData.ts`, `gamesStore.ts`, `eventsData.ts`). 4 route files (`event/[id]`, `event-register/[id]`, `game/[id]`, `slots/[facilityId]`) are **empty (0 lines)**. Design-system primitives in `components/ds` (Badge, Button, Chip, Switch, tab bar, shadows). **No** Stripe, no API client, no query lib, no secure storage. OTP **auto-accepts any 6 digits**. |
| `apps/api` | **Untouched NestJS scaffold** ("Hello World"). No modules, no deps beyond Nest core. |
| `apps/api/prisma/schema.prisma` | ~493 lines, 20 models. Designed for the **old** model (see 11.2). Not migrated, no Prisma dep installed. |
| `packages/shared` | Old enums (SkillLevel BEGINNER..PRO, GameType SOCIAL_FREE/OPEN_PAID, old statuses). Needs rewrite. |
| `apps/admin` | **Does not exist.** |
| Infra | No Postgres/Redis/docker-compose, no CI, no env config, no tests of substance. |
| Docs | `AGENTS.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/BUILD-PLAN.md`, `docs/ENGINEERING-STANDARDS.md`, `docs/LOCAL-DEV.md`, `docs/spec/AMENDMENTS.md`, `docs/adr/0001..0012` — **aligned to Spec v1.0 on 2026-11-10.** |

Rough completion vs. Spec: **~3–5%** (UI prototype shell only; zero backend, zero payments).

### 11.2 Conflicts: old decisions → Spec decision (Spec wins unless user overrules)
| Old (CLAUDE.md / BUILD-PLAN / Prisma) | Spec | Action |
|---|---|---|
| Multi-sport Playo-style (venue booking + matchmaking + events) | **Badminton-first**, sport config-ready; events Phase 2 | Narrow scope; hide Events tab behind flag |
| "GAMES independent of BOOKINGS; don't couple" | **Game requires confirmed booking** (NOT NULL UNIQUE) | Reverse; remove `host` standalone flow |
| Platform-as-merchant; Connect only for host payouts | **Connect Standard direct charges into club account**, fee 0 | Rewrite payments design |
| Game types SOCIAL_FREE / OPEN_PAID | Single model: booker pays all, joiners pay share, reimbursed at cutoff | Drop SOCIAL_FREE |
| Firebase phone auth (BUILD-PLAN) vs Twilio (CLAUDE.md) | **Twilio Verify** + own JWT | Use Twilio |
| Prisma ORM | **Plain SQL migrations** (exclusion constraints, PostGIS) | Decide: drop Prisma or Prisma + raw SQL only (see Open Decisions) |
| Materialised `SLOTS` table; partial unique index | `slot_templates` + computed availability + gist exclusion on `during tstzrange` | Replace |
| Skill = BEGINNER/INTERMEDIATE/ADVANCED/PRO | **1–7 club scale**, self + community, effective level | Replace |
| VENUES as top-level tenant | **CLUBS (tenant) → VENUES → FACILITIES** | Add clubs layer |
| npm workspaces | pnpm + Turborepo | Migrate (low priority; confirm) |
| Railway Postgres + Upstash Redis, Overpass-seeded venues | UK/EU managed PostGIS+Redis; seed = **WRFC real data**, not OSM venues | Revisit |
| Ratings: two-way blind | Anonymous peer rating, ≥3 raters, shrinkage, anti-abuse | Replace |
| "Host" tab/screen | Removed; "Open to players" in checkout (P10) & P19 | Rework UI |

### 11.3 Status & Progress — by workstream
- **Foundation (Slice S0):** ✅ **DONE** — monorepo tooling, docker-compose (`postgis`, `redis`, `floci`, `mailpit`, `stripe-cli`), `.github/workflows/ci.yml`, env mgmt, `packages/ui-tokens` (colors, Barlow typography, radii, clay elevations), `packages/shared` Zod contracts + constants (§6.1) + pure domain engine (pricing, share floor rounding, tiered cancellation refund, Bayesian rating shrinkage, reliability calculator, DST slot generation, PII regex) with 100% unit tests.
- **DB (Slice S0):** ✅ **DONE** — full SQL migration set (`0001`..`0008`) including extensions (`postgis`, `btree_gist`, `pgcrypto`, `citext`), 18 canonical enums, GiST exclusion constraints (`bookings`, `court_blocks`), advisory lock helper (`G-07`), programmatic migration runner, and WRFC pilot seed (`seed-wrfc.ts`).
- **Auth/Users (Slice S0):** ✅ **DONE** — Phone OTP auth (`/v1/auth/otp/send`, `/v1/auth/otp/verify`), 5 req/h rate limits, lockout after 5 failed tries, RS256 15m JWT issuance, rotating refresh tokens with family reuse revocation, device push registration (`/v1/me/devices`, `G-06`), 18+ DOB gate with 30-day `signup_blocks` (`R-SAF-1`), 14-day skill update cooldown (`R-RAT-11`).
- **Mobile Foundations (Slice S0):** ✅ **DONE** — EAS dev-client profiles (`eas.json`), SecureStore token storage, typed `apiClient.ts` with silent refresh, `<ClaySurface>`, `ScreenStates`, onboarding flow (`P01` Welcome, `P02` UK Phone, `P03` OTP verify, `P04` 18+ Profile creation, `P05` 1–7 Badminton level selection, `P06` Permissions primer), legacy `host.tsx` purged.
- **Clubs/Admin API (Slice S1):** ✅ **DONE** — clubs/settings/staff, courts, slot templates + DST engine, price rules (with unpriced-gap validation), booking rules engine, cancellation policies, platform allocations, staff auth (TOTP) & `ClubRoleGuard` (404 BOLA isolation), postcode proxy, venue search & availability endpoints.
- **Club dashboard (`apps/admin`, Slice S1 & S2):** ✅ **DONE** — Vite + React + Tailwind (`A01`, `A03`–`A10`, `A12`, `A15`), builds cleanly.
- **Booking/Payments (Slice S2 — Milestone M1: Internal Alpha):** ✅ **DONE** — Redis + GiST hold engine (`R-HOLD-1..7`), Stripe Connect direct charges (`R-PAY-1..5`), webhook intake & late recovery (`R-HOLD-6`), reconciler, policy + grace-period refunds (`R-CAN-1..7`), mobile checkout/processing/confirmation/detail/cancel (`P10`–`P12`, `P17`–`P18`, `P20`), and club day sheet/blocks/payments (`A03`–`A05`, `A12`).
- **Games & Matchmaking (Slice S3):** ✅ **COMPLETE & VERIFIED** — Games linked to bookings (`R-GAME-1`), browse/ranking (`GET /v1/games`, Spec §9.8 Recommended score), short-link resolution (`/v1/g/:shortCode`), instant/approval join (`R-JOIN-1..4`), waitlist (`R-WAIT-1`), leave/remove (`R-LEAVE-1..3`), Model A cutoff reimbursement job (`R-SPLIT-1..5`), and mobile screens (`P13`–`P16`, `P19`, `P21`).
- **Trust & Moderation (Slice S4 — Milestone M2: Closed Beta):** ✅ **COMPLETE & VERIFIED** — Post-game peer ratings & Bayesian shrinkage (`R-RAT-1..10`), abuse detector (`R-RAT-5`), majority no-show confirmation (`R-NOSHOW-1..3`), reliability gating (`R-REL-1..4`), privacy-safe public profiles (`R-SAF-3`), user blocks (`R-SAF-5`), instant SMS+Email safeguarding alerts (`R-REP-1`), Platform Admin (`Spec §8.5`, `R-BAN-1` cascade refunds, `A16`), and mobile screens (`P22`–`P29`).
- **Notifications, Memberships & Compliance (Slice S5 — Milestone M3: Store Approval):** ✅ **COMPLETE & VERIFIED** — Club memberships & CSV import (`P30`, `A11`, `G-10`), notification outbox/inbox with UK quiet hours & SMS fallback (`P24`, `R-NOT-2..3`), game message board (`P31`, `R-SAF-4`), support tickets (`F26`), GDPR data export (`G-12`) & account deletion/erasure (`F19`, `R-ACC-1..3`), and club reports/staff (`A13`–`A14`).
- **Pilot Polish & Launch (Slice S6):** 🚀 **NEXT** — WRFC rehearsal, verification gates `V-*`, MyCourts carve-out, store submission.

### 11.4 Pilot-blocking external dependencies (not code)
WRFC answers Q1–Q15 (§16.1, esp. Q1 non-member advance booking, Q2 prices, Q3 cancellation, Q9 Stripe account ownership, Q10 court allocation); club signs agreement; MyCourts recurring "Rally" blocks; accountant on VAT; solicitor on terms; Apple/Google/Twilio/Stripe accounts.

## 12. Decisions (locked 2026-11-10 — see `docs/adr/`)
1. **Data layer:** ✅ **Drizzle ORM + hand-written SQL migrations** (`packages/db`); Prisma to be removed in S0 (ADR-0005).
2. **Package manager:** ✅ **npm workspaces** (Turborepo optional later; amends Spec §9.1 — ADR-0006, A-001).
3. **Scope & conflicts:** ✅ **Spec v1.0 wins** over all pre-existing docs/code; deviations only via ADR + `docs/spec/AMENDMENTS.md` (ADR-0001, 0002).
4. **Admin stack:** ✅ **Vite + React + Tailwind** (`apps/admin`, ADR-0008).
5. **Mobile builds:** ✅ **Expo dev-client via EAS** in S0 (lifts the Expo Go SDK pin, ADR-0009).
6. **Vendor abstraction & local cloud testing:** ✅ **Ports & adapters** for every external service; **Floci** (floci.io) for S3/SES emulation locally & in CI alongside real PostGIS/Redis containers, Stripe CLI and fake adapters (ADR-0010, `docs/LOCAL-DEV.md`).
7. **API & schema evolution:** ✅ Additive `/v1`, N-1 app compatibility ≥90 d, expand/contract migrations (ADR-0011).
8. **Stale docs:** ✅ Rewritten to match Spec.
9. **Still open:** Hosting choice — AWS London vs UK/EU PaaS (ADR-0012, decide before S2); Apple reviewer bypass mechanism (AMENDMENTS G-14); WRFC Q1–Q15.

## 13. Verification gates before pilot (§16.4)
V-PAY-1…5, V-DB-1/2, V-RULE-1, V-UI-1/2, V-STORE-1, V-LEGAL-1, V-OPS-1, V-UAT-1; k6 scenarios (§14.2); Stripe test scenarios (§14.3); rating abuse scenarios (§14.4).

