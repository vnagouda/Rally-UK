# Rally — Build Plan & Live Progress Tracker

This file is your master tracker showing every **Slice (`S0` → `S6`)**, every **Sub-step (`S0.1`..`S6.2`)**, how the Teamwork run's milestones map to them, and where we stand right now.

For deep technical details on any step, see [docs/IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md).

## Status Legend
- ✅ **Done & Verified**
- 🟨 **In Progress (Active Right Now)**
- ⬜ **Not Started (Queued)**
- ⛔ **Blocked on External Input (WRFC / Legal / Accounts)**

---

## Master Slice & Sub-Step Tracker (`S0` → `S6`)

### Slice S0 — Foundations (Current Teamwork Run)
*Goal: Monorepo setup, pure domain math & rules engine, database migrations + WRFC seed, NestJS OTP auth API, and Mobile onboarding (`P01`–`P06`).*

| Step | Teamwork Milestone | Scope | Status |
|---|---|---|---|
| **S0.1** | **S0-M1** | **Git Baseline & Monorepo Config:** Delete legacy Prisma, root `package.json` scripts, `.nvmrc`, `packages/config` (strict TS/ESLint/Prettier), `packages/ui-tokens` (brand colours `#0F9D8F`, `#FF6F59`, radii, clay shadows) | ✅ **Done & Verified** |
| **S0.2** | **S0-M1** | **Local Cloud & Test Harness:** `infra/docker-compose.yml` (PostGIS 16, Redis 7, Floci S3/SES, Mailpit) + 106-test E2E harness (`tests/e2e/`) | ✅ **Done & Verified** |
| **S0.3** | **S0-M2** | **Shared Domain Engine (`packages/shared`):** Integer pence `Money`, injectable `Clock`, state machines, DST slot calculator (Mar/Oct 2027), pro-rata pricing & share rounding (`R-PRICE-*`), cancellation refund tiers (`R-CAN-*`), booking rules (`R-RULE-*`), Bayesian rating shrinkage, reliability gates, PII regex filter (`R-SAF-4`), Zod contracts + 12 unit test suites | 🟨 **In Progress (Gate Review)** |
| **S0.4** | **S0-M3** | **Database Schema, Migrations & WRFC Seed (`packages/db`):** Drizzle ORM + 8 forward-only SQL migrations (`postgis`, `btree_gist`, 18 enums, identity/club/venue/booking tables, GiST exclusion constraints) + WRFC 7-court seed runner | ⬜ **Queued Next** |
| **S0.5** | **S0-M4** | **API Core & Phone OTP Auth (`apps/api`):** NestJS `main.ts` + `worker.ts`, Zod env validation, Pino logger, error envelope, `Idempotency-Key` middleware, vendor ports + `FakeOtpAdapter` / Twilio Verify, RS256 15m JWT + 30d rotating refresh tokens, `/v1/auth/*` & `/v1/me` | ⬜ **Queued** |
| **S0.6** | **S0-M5** | **Mobile Dev-Client & Onboarding (`apps/mobile`):** `expo-dev-client` + EAS profiles, TanStack Query + SecureStore API client, `<ClaySurface>`, screens `P01` (Splash), `P02` (Phone), `P03` (OTP), `P04` (Profile + 18+ DOB gate), `P05` (1–7 Skill Level), `P06` (Permissions primer) | ⬜ **Queued** |
| **S0.7** | **S0-M6** | **CI Pipeline & S0 Sign-off:** GitHub Actions workflow (`typecheck`, `lint`, `test`, PostGIS migration dry-run) + update `LOG.md`, `MEMORY.md`, `PRD.md` | ⬜ **Queued** |

---

### Slice S1 — Club Config & Court Availability
*Goal: Club staff can configure courts, hours, pricing, and rules on the web dashboard; players can search by UK postcode (`SW19`) and see real available court slots on mobile.*

| Step | Scope | Screens | Status |
|---|---|---|---|
| **S1.1** | **API Availability & Rules Engine:** Staff auth (`argon2id` + TOTP), BOLA tenant guard (`ClubRoleGuard`), CRUD for facilities/slot-templates/price-rules/booking-rules/cancellation-policies/platform-allocations, `postcodes.io` proxy + Redis cache, PostGIS venue search (`GET /v1/venues`), DST-safe availability endpoint (`GET /v1/venues/:id/availability`) | — | ⬜ Not Started |
| **S1.2** | **Club Web Dashboard (`apps/admin` scaffold + config):** Vite + React + Tailwind app; Staff login, Courts CRUD, Hours & Slot Templates, Pricing Rules + interactive **Price Calendar Preview**, Booking Rules, Cancellation Policy, Club Profile + S3/Floci photo upload | `A01`, `A06`–`A10`, `A15` | ⬜ Not Started |
| **S1.3** | **Mobile Venue Search & Slot Grid:** 5-tab layout (`Book · Play · My Games · Inbox · Profile`), postcode/GPS search with distance in miles, venue details & rules, interactive slot grid with 20s polling | `P07`, `P08`, `P09` | ⬜ Not Started |

---

### Slice S2 — Book & Pay (Release Milestone M1: Internal Alpha)
*Goal: 10-minute Redis + Postgres GiST court holds, Stripe Connect Standard direct charges into the club's account, webhook confirmation, cancellations/refunds, and front-desk Day Sheet.*

| Step | Scope | Screens | Status |
|---|---|---|---|
| **S2.1** | **10-Minute Hold Engine:** `POST /v1/holds` (Redis `SET NX PX` + `pg_advisory_xact_lock` + Postgres `EXCLUDE USING gist`), 5m 3DS hold extension (`R-HOLD-7`), 30s `hold-sweeper` job (`R-HOLD-5`) | — | ⬜ Not Started |
| **S2.2** | **Stripe Connect Direct Charges & Webhooks:** Club Stripe OAuth/onboarding, `POST /v1/bookings/:id/pay` (server-side price calculation), `/v1/webhooks/stripe/connect` → `stripe_events` → BullMQ worker (`R-PAY-1..3`), late-webhook slot-lost auto-refund (`R-HOLD-6`), 10m `payment-reconciler` (`R-PAY-4`), policy cancellation & re-booked slot refund (`R-CAN-1..7`) | — | ⬜ Not Started |
| **S2.3** | **Mobile Checkout, Payment & Bookings:** Hold countdown bar, price breakdown, "Open to players" checkout toggle, Stripe `PaymentSheet` (Apple Pay / Google Pay / Card / 3DS), 1.5s webhook polling screen, confirmation, My Games list, booking detail & cancel modal | `P10`–`P12`, `P17`–`P18`, `P20` | ⬜ Not Started |
| **S2.4** | **Club Day Sheet, Blocks & Payments:** Live courts × time grid (30s polling, DST dual-row display), booking slide-over (cancel with 100% refund, move court, mark attendance), court blocks (single & recurring with affected-booking preview & auto-refunds), Stripe status & payouts view | `A03`–`A05`, `A12` | ⬜ Not Started |

---

### Slice S3 — Open to Players & Matchmaking (Split Model A)
*Goal: Open a paid court booking to other players, browse/filter/rank games, instant join or host-approval join (2h pay window), waitlist offers, and automatic cutoff reimbursement to the booker.*

| Step | Scope | Screens | Status |
|---|---|---|---|
| **S3.1** | **Game Creation, Search & Ranking API:** Open existing booking (`>= 2h` before start, `R-GAME-3`), edit/close game, PostGIS game discovery (`GET /v1/games`) with Recommended ranking formula (`0.35 level + 0.30 dist + 0.20 time + 0.15 social`), short-code links (`/g/:shortCode`) | — | ⬜ Not Started |
| **S3.2** | **Joining, Approval Window, Waitlist & Leaving:** Pre-payment eligibility checks (level range, reliability `>= 70%`, blocks, time conflicts), 10m join spot lock (`R-JOIN-3`), request-to-join + host approval + `approval-expiry` job (`R-JOIN-2`), `waitlist-offer` job (15m exclusive >2h, broadcast <=2h, `R-WAIT-1`), leave before/after cutoff (`R-LEAVE-1..3`) | — | ⬜ Not Started |
| **S3.3** | **Split Model A Reimbursement Worker:** `game-cutoff` BullMQ job at `cutoff_at` (idempotent partial refunds `reimb:split:{id}` to booker's PaymentIntent, `R-SPLIT-1`), below-min player deferral to `start - 2h` (`R-SPLIT-5`), late-joiner immediate reimbursement (`R-SPLIT-2`), `game-lifecycle` job | — | ⬜ Not Started |
| **S3.4** | **Mobile Matchmaking Screens:** Play tab (game feed + map), filters sheet, Game Detail (all CTA states), Join Payment flow, Open-to-Players sheet, Leave Game modal, universal deep links | `P13`–`P16`, `P19`, `P21` | ⬜ Not Started |

---

### Slice S4 — Trust, Ratings, Reliability & Moderation (Release Milestone M2: Closed Beta)
*Goal: Post-game anonymous peer ratings (1–7), majority-confirmed no-shows, reliability score & gates, user blocks/reports, and Platform Admin console.*

| Step | Scope | Screens | Status |
|---|---|---|---|
| **S4.1** | **Ratings, No-Show & Reliability Jobs:** `POST /v1/games/:id/ratings` (7d window, 3h edit, revenge hold `R-RAT-1..4`), `rating-aggregator` (Bayesian shrink, ≥3 raters), nightly `abuse-detector` (inflation pairs/rings `R-RAT-5`), `no-show-finaliser` at `end + 48h` (majority flag or club mark `R-NOSHOW-1..2`), reliability gates (`<70%` request-only, `<50%` suspended `R-REL-1..2`) | — | ⬜ Not Started |
| **S4.2** | **Safety, Blocks, Reports & Platform Admin:** User block/unblock (`R-SAF-5`), reports with immediate SMS/email page on safeguarding (`R-REP-1`), Platform Admin API & UI (club approvals, per-club `platform_fee_bps`, user warn/suspend/ban with auto-refunds `R-BAN-1`, void ratings, append-only `audit_log`, feature flags) | `P22`–`P23`, `P25`–`P29`, `A16` | ⬜ Not Started |

---

### Slice S5 — Pilot Hardening, Notifications, Compliance & QA (Release Milestone M3: Store Approval)
*Goal: WRFC member verification & CSV import, multi-channel notifications with SMS fallback, GDPR account deletion/export, message board, and k6/Maestro/Playwright verification.*

| Step | Scope | Screens | Status |
|---|---|---|---|
| **S5.1** | **Club Memberships (`F22`):** Player membership link request + club CSV member import + approval/rejection queue + nightly `membership-expiry` job (`G-10`) | `P30`, `A11` | ⬜ Not Started |
| **S5.2** | **Notifications Pipeline:** Transactional `outbox-relay` → BullMQ `notifications` worker → `user_preferences` & quiet hours (`22:00–07:00`) → Expo Push (with receipt pruning), Twilio SMS fallback for critical events (`R-NOT-2`), and SES/Floci email receipts | `P24` | ⬜ Not Started |
| **S5.3** | **Game Message Board & Support Tickets:** Participants-only message board (`P31`, 500 chars, regex contact filter `R-SAF-4`, closes +24h) + in-app help tickets (`F26`, 48h human SLA) | `P31` | ⬜ Not Started |
| **S5.4** | **Account Deletion, GDPR Export & Club Reports:** `DELETE /v1/me` (blocks if upcoming bookings exist, soft-deletes, `erasure` job wipes PII at +30d while keeping 6y pseudonymised payment records `R-ACC-1..3`), data export (`G-12`), club utilisation/revenue reports & staff management | `A13`, `A14` | ⬜ Not Started |
| **S5.5** | **Store Readiness & Load/E2E Verification:** Sentry, PostHog EU (consent-gated), WCAG 2.2 AA audit, k6 concurrency suite (200 concurrent holds, 50 last-spot joins, 1,000 duplicate webhooks), Maestro mobile E2E (`UF1`–`UF9`), Playwright admin E2E | — | ⬜ Not Started |

---

### Slice S6 — WRFC Pilot Launch (Release Milestones M4 & M5)
*Goal: UAT with real club members and 8-week live parallel run at Wimbledon Racquets & Fitness Club.*

| Step | Scope | Status |
|---|---|---|
| **S6.1** | **Pre-Launch Verification Gates (`V-PAY-1..5`, `V-DB-1..2`, `V-RULE-1`, `V-OPS-1`, `V-UAT-1`):** £1 live-mode end-to-end charge & refund on WRFC Stripe account, backup restore drill, 2 UAT rounds with WRFC members (SUS ≥ 75) | ⬜ Not Started |
| **S6.2** | **8-Week Carve-Out Go-Live:** Load agreed WRFC court-hours into `platform_allocations`, create matching recurring "Rally" blocks in MyCourts, 30-min front-desk training, track weekly adoption metrics (Spec §15.6) | ⛔ Needs WRFC Q1–Q15 |

---

## Screen Inventory — Existing Prototype → Spec Mapping

Current prototype tabs: `Discover · Games · Events · Bookings · Profile` → **Target Spec tabs: `Book · Play · My Games · Inbox · Profile`**.

| Existing File | Spec Screen | Slice | Action |
|---|---|---|---|
| `app/index.tsx` | `P01` Splash | **S0.6** | Rework: remote config, session check, forced update |
| `app/phone.tsx` | `P02` Phone entry | **S0.6** | UK `+44` validation, E.164, real API |
| `app/otp.tsx` | `P03` OTP | **S0.6** | Replace fake bypass with real API verify, resend timer, lockout |
| *(new)* | `P04` Create profile + DOB | **S0.6** | New: first/last name, 18+ DOB gate, Terms |
| *(new)* | `P05` Level 1–7 | **S0.6** | New: 1–7 self-assessment cards + format |
| *(new)* | `P06` Permissions primer | **S0.6** | New: location & notification primers |
| `app/(main)/discover.tsx` | `P07` Book | **S1.3** | Rebuild: postcode/GPS search, chips, list/map |
| `app/venue.tsx` | `P08` Venue detail | **S1.3** | Rewire to API; rules, policy, member banner |
| `app/slots/[facilityId].tsx` *(empty)* | `P09` Slot selection | **S1.3** | Build: date strip, court grid, 20s polling |
| `app/booking-checkout.tsx` | `P10` Checkout | **S2.3** | Rebuild: hold countdown, Stripe PaymentSheet, **Open to players** toggle |
| *(new)* | `P11` Payment processing | **S2.3** | New: 1.5s webhook status polling |
| `app/booking-confirmed.tsx` | `P12` Confirmation | **S2.3** | Rework: calendar, share link, open-to-players CTA |
| `app/(main)/games.tsx` | `P13` Play | **S3.4** | Rebuild: price, level pill, reliability, ranking |
| *(new)* | `P14` Filters sheet | **S3.4** | New: level, radius, date/time, club, max price |
| `app/game/[id].tsx` *(empty)* | `P15` Game detail | **S3.4** | Build with all CTA states |
| *(new)* | `P16` Join payment | **S3.4** | New: 10m spot reservation + PaymentSheet |
| `app/(main)/bookings.tsx` | `P17` My Games | **S2.3** | Rework: Upcoming/Past, status chips |
| *(new)* | `P18` Booking detail | **S2.3** | New: reimbursements, requests, cancel, open to players |
| `app/host.tsx` | ~~Host a game~~ → `P19` sheet | **S0.6 / S3.4** | **Retire standalone screen** (Spec C5); fields move to `P10` & `P19` |
| *(new)* | `P20` Cancel, `P21` Leave | **S2.3 / S3.4** | New modals showing exact server-computed refund |
| *(new)* | `P22` Rate, `P23` No-show | **S4.2** | New post-game anonymous rating & no-show form |
| *(new)* | `P24` Inbox | **S5.2** | New notifications list |
| `app/(main)/profile.tsx` | `P25` Own Profile | **S4.2** | Rework: self + community level, reliability |
| *(new)* | `P26` Public profile, `P27` Edit, `P28` Settings, `P29` Report | **S4.2** | New trust, privacy, settings & account deletion screens |
| *(new)* | `P30` Membership link, `P31` Message board | **S5.1 / S5.3** | New member link & game chat screens |
| `app/(main)/events.tsx`, `app/event/*` | `P32`–`P33` Events | **Phase 2** | Hide behind `events_enabled` feature flag |
