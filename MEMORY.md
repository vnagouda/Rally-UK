# MEMORY — Rally (sportsapp-uk)

Quick-recall file. Read this first in any new session.
Details: `PRD.md` · Rules: `AGENTS.md` · Architecture: `docs/ARCHITECTURE.md` · ADRs: `docs/adr/` · Spec gaps/amendments: `docs/spec/AMENDMENTS.md` · History: `LOG.md` · Full spec: `Rally_ Multi-Club Badminton Booking and Matchmaking Platform Build Specification.md`.

## What the project is
UK multi-club **badminton** booking + matchmaking app ("Rally" = placeholder name). Player app (Expo) + club/platform dashboard (web) + NestJS API. Pilot club: **WRFC** (Wimbledon Racquets & Fitness Club, 7 courts, MyCourts today).

## The one rule set
- Booker pays **100% of court fee** at checkout → confirmed **only on Stripe webhook** (R-PAY-1).
- Booker may "Open to players" (at checkout or later, ≥2 h before start). **No game without a confirmed booking** (R-GAME-1). No standalone "Host a game".
- Joiners pay their **own share** in-app (spot = payment, no debts). Booker **auto-refunded joiner shares at drop-out cutoff** (host-chosen 2/6/12/24/48 h, default 24).
- **Stripe Connect Standard, direct charges** to each club's account; platform fee per club (bps + pence) default **0** (ADR-0003).
- Double-booking prevention = Redis hold (10 min) **+ Postgres exclusion constraint** (source of truth, ADR-0004).
- Money = int pence GBP. Times = timestamptz, Europe/London, DST-safe slot templates (not materialised slots); injectable `Clock`.
- 18+ only. Phone OTP (Twilio Verify, ADR-0007). No Sign in with Apple needed.
- Skill: self 1–7 + community (≥3 raters, Bayesian shrink). Reliability separate (no-shows majority-confirmed).
- Club cancels → 100% refund to all. Server computes all prices.

## Locked stack & governance (ADR-0001…0015)
- **Spec v1.0 wins** over all pre-2026-11-10 code/docs. Any deviation → ADR + `docs/spec/AMENDMENTS.md`.
- **DB/ORM:** Postgres 16 + PostGIS + btree_gist; **Drizzle ORM + hand-written SQL migrations** (`packages/db`, `0001`–`0012`, executable via `npm run db:migrate`). Prisma is legacy (removed).
- **Monorepo:** **npm workspaces** (`apps/{mobile,api,admin}`, `packages/{shared,db,ui-tokens,config}`).
- **Mobile:** Expo + Expo Router + NativeWind + TanStack Query; **dev-client via EAS** (ADR-0009); **Warm Apricot Mesh + Pure Alabaster + Glossy Obsidian** design system (`DESIGN.md`, ADR-0014, `A-007`).
- **API:** NestJS modular monolith (`main.ts` + `worker.ts` for BullMQ + production `Dockerfile`); ports & adapters for every vendor (ADR-0010); multi-provider Google + Apple + UK Phone OTP auth (`ADR-0015`, `A-008`) minting RS256 JWTs + 30d rotating refresh tokens; dual-mode Postgres + local disk-snapshot persistence (`apps/api/.data/local-state.json`).
- **Admin:** **Vite + React + Tailwind** (`apps/admin`, ADR-0008).
- **Local/CI emulation (`docs/LOCAL-DEV.md`):** Docker Compose with real PostGIS + Redis, **Floci** (floci.io) for S3/SES, Stripe CLI for Connect webhooks, fake adapters for Twilio/OAuth/Expo/postcodes.
- **Longevity (`docs/ENGINEERING-STANDARDS.md`, ADR-0011):** additive `/v1` API, N-1 mobile compatibility ≥90 d, expand/contract migrations, outbox, explicit state machines, rule-ID-named tests.

## Current repo state (2026-11-30) — Multi-Provider Cloud Auth (Google + Apple + Phone) & Full Cross-Restart Persistence Verified
- **Git / Monorepo:** npm workspaces (`apps/{mobile,api,admin}`, `packages/{shared,db,ui-tokens,config}`, `infra/`).
- **All 258 E2E Tests Passing:** 46 suites covering S0–S5 plus `s6-auth-persistence.e2e.ts` (Google/Apple OAuth, verified-email account linking, `R-SAF-1` underage block, `G-14` reviewer bypass, and cross-restart disk persistence).
- **Strict TypeScript, Unit Tests & Bundles:** 0 errors across all 6 workspaces (`npm run typecheck`); `325/325` unit tests passing (`api` 38, `db` 5, `shared` 276, `ui-tokens` 6); `admin`, `api`, and `shared` builds passing; `npx expo-doctor` `20/20` passing.
- **Apricot-Obsidian UI, 4-Tab Navigation & `<SilkWaveHero />` Motion Redesign (`DESIGN.md`, `ADR-0014`, `A-007`):**
  - Replaced oatmeal/sage mobile palette across `packages/ui-tokens` and `apps/mobile` with **Warm Apricot Mesh (`#D94E1F`→`#F27438`→`#F9B487`) + Pure Alabaster (`#FFFFFF` on `#F5F5F7`) + Glossy Obsidian (`#18181B`)** and ambient diffused shadows (`apps/admin` untouched via backward-compatible `teal`/`slate` preset aliases).
  - Restructured navigation to a **4-tab bottom bar** (`Home`, `Book`, `My Games`, `Inbox`) with `animation: "none"` and moved Profile into the top-right `<TopBarAvatar />` (`app/profile/index.tsx` `/profile`).
  - Built GPU-only `<SilkWaveHero />` (`9s`/`13s`/`17s` sinusoidal drift, focus/background pause, `useReducedMotion()` support), overlapping white Next Court / Book WRFC Court hero card, Quick Actions pill grid, horizontal WRFC Digital Member e-Card, architectural `<CourtBanner />`, `<PressableScale />` (`0.97` / `120ms`), and `KeyboardAwareScroll` across all 12 input/modal screens. Verified across 19 live `390×844` Chrome screenshots (`0` console/runtime errors).
- **Packages & Apps:**
  - `packages/shared`: Pure domain engine, 18 enums, 24 error codes, Redis key helpers (`G-08`), Zod contracts, compiled to `dist/` (274/274 unit tests).
  - `packages/db`: Drizzle schema, SQL migrations `0001`–`0010`, `custom-types`, `locks`, `migrate`, `seed-wrfc`.
  - `apps/api`: NestJS core (`main.ts` + `worker.ts`), auth + TOTP (`admin@rally.uk` / `JBSWY3DPEHPK3PXP`), **Floci S3 & SES SigV4 adapters (`FlociS3StorageAdapter`, `FlociSesEmailAdapter`, ADR-0010)** with automatic in-memory fallback when Docker/Floci `:4566` is offline, Club Config CRUD, availability, Hold engine, Stripe Connect, Matchmaking (`GET /v1/me/games`, dev demo games), Trust & Moderation, and **Ops & Compliance (`OpsService` + `OpsController` + `ClubOpsController`)**.
  - `apps/admin`: Vite + React + Tailwind Club & Platform Dashboard (`A01`, `A03`–`A16` full navigation complete), builds cleanly to `dist/`.
  - `apps/mobile`: **Expo SDK 58** (`expo@~58.1.0`, `expo-router@~58.0.33`, `react@19.3.0`, `react-native@0.88.1`, `react-native-reanimated@4.7.1`, `react-native-worklets@0.13.0`, `react-native-gesture-handler@~3.3.0`, `react-native-maps@1.29.11`, `expo-haptics@~58.0.8` deduplicated via root `overrides` for Expo Go Android C++ parity), full `P01`–`P31` player flows + 4-tab bar (`Home`, `Book`, `My Games`, `Inbox`) + pinned sticky top app bar (`Rally` + `Bell` + `Profile` `/profile` with Reanimated scroll-interpolated alabaster backdrop), scrollable 3-column wheel & calendar `DateOfBirthPicker` + unconstrained onboarding name inputs, Apricot-Obsidian styled Google Maps (`BrandedMapView` / `RALLY_GOOGLE_MAP_STYLE`), `<SilkWaveHero />`, persistent cross-page `profileStore` + `localStorage` Web persistence, `KeyboardAwareScroll`, Expo Go-safe `@stripe/stripe-react-native` adapter & simulated dev webhook flow.
  - CI: `.github/workflows/ci.yml` operational.

## Open items
- **Hosting (ADR-0012):** AWS London vs UK/EU PaaS — decide before pilot go-live.
- **Spec gaps G-01…G-19** in `docs/spec/AMENDMENTS.md` (proposed resolutions ready; G-14 Apple reviewer bypass needs founder sign-off; G-15 desk bookings needs club).
- **External:** WRFC Q1–Q15 (Spec §16.1), club agreement, VAT/legal advice, Information Commission fee, Apple/Google/Twilio/Stripe accounts.

## Current & Next Slices
- **Slice S0 (Foundations):** ✅ **100% COMPLETE & VERIFIED**
- **Slice S1 (Club Config & Availability):** ✅ **100% COMPLETE & VERIFIED**
- **Slice S2 (Book & Pay — Milestone M1: Internal Alpha):** ✅ **100% COMPLETE & VERIFIED**
- **Slice S3 (Open to Players & Matchmaking):** ✅ **100% COMPLETE & VERIFIED**
- **Slice S4 (Trust, Ratings, Reliability & Moderation — Milestone M2: Closed Beta):** ✅ **100% COMPLETE & VERIFIED**
- **Slice S5 (Pilot Hardening, Notifications, Compliance & QA — Milestone M3: Store Approval):** ✅ **100% COMPLETE & VERIFIED**
  - Club memberships & CSV import (`F22`, `G-10`, `P30`, `A11`) ✅
  - Notification outbox, quiet hours & SMS fallback (`R-NOT-2..3`, `P24`) ✅
  - Game message board (`P31`, `R-SAF-4`), support tickets (`F26`), GDPR export & deletion (`F19`, `R-ACC-1..3`, `G-12`) ✅
  - Club reports/CSV & staff management (`A13`, `A14`) ✅
- **Slice S6 (WRFC Pilot Launch — Milestones M4 & M5):** 🚀 **NEXT UP (External / Operational Readiness)**
