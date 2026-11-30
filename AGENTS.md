# AGENTS.md — Rally (repo: sportsapp-uk)

Canonical instructions for every AI agent and human contributor. `CLAUDE.md` imports this file.
Nested `AGENTS.md` files (e.g. `apps/mobile/AGENTS.md`) add local rules on top of this one.

## 0. Session protocol (do this every time)
1. Read `MEMORY.md` first (≈1 page: what the project is, current state, pending decisions).
2. For anything non-trivial, check the relevant Spec section and ADRs before writing code.
3. At the end of a session, append an entry to `LOG.md`. Update `MEMORY.md` if the project state changed,
   and the gap tables in `PRD.md` §11 if a feature moved.
4. Any decision that changes or deviates from the Spec → new ADR in `docs/adr/` **and** an entry in
   `docs/spec/AMENDMENTS.md`. Never silently diverge.

## 1. What this is
**Rally** (placeholder name): a UK, multi-club **badminton** court booking + matchmaking platform.
Player app (Expo) + club/platform dashboard (web) + NestJS API. Pilot club: Wimbledon Racquets & Fitness Club (WRFC).

## 2. Source-of-truth hierarchy (highest wins)
1. `Rally_ Multi-Club Badminton Booking and Matchmaking Platform Build Specification.md` — **the Spec (v1.0)**
2. `docs/spec/AMENDMENTS.md` + accepted ADRs in `docs/adr/` — the only sanctioned deviations from the Spec
3. `PRD.md` — distilled requirements + gap analysis
4. `docs/ARCHITECTURE.md`, `docs/BUILD-PLAN.md`, `docs/ENGINEERING-STANDARDS.md`, `docs/LOCAL-DEV.md`
5. Code

If code disagrees with docs, the docs are the intent: fix the code, or change the docs deliberately via ADR.
Anything written before 2026-11-10 that contradicts the Spec (old Prisma schema, old shared enums,
"Host a game" screen, Firebase auth, SOCIAL_FREE/OPEN_PAID games) is **legacy and must not be extended**.

## 3. Locked stack (change only via ADR)
| Layer | Choice | ADR |
|---|---|---|
| Mobile | Expo (React Native + TS), Expo Router, NativeWind, TanStack Query; **dev-client builds via EAS** | 0009 |
| API | NestJS (TS strict), modular monolith; separate `worker` entrypoint for BullMQ jobs | — |
| Admin | Vite + React + Tailwind (`apps/admin`), club dashboard + platform admin | 0008 |
| DB | PostgreSQL 16 + PostGIS, btree_gist, pgcrypto, citext | 0004 |
| Data access | **Drizzle ORM** for queries; **hand-written SQL migrations** for constraints/PostGIS | 0005 |
| Cache/locks/queues | Redis + BullMQ | 0004 |
| Payments | **Stripe Connect Standard, direct charges** on the club's account; split Model A | 0003 |
| Auth | **Twilio Verify** phone OTP → own JWT (RS256 15 min) + rotating refresh (30 d) | 0007 |
| Push / SMS / Email | Expo push / Twilio / transactional email (provider via adapter) | 0010 |
| Monorepo | **npm workspaces** (Turborepo optional later) | 0006 |
| Validation/contracts | zod schemas in `packages/shared`, used by api, mobile, admin | — |

## 4. Non-negotiable rules (each is a test case; IDs from the Spec)
- **No game without a confirmed booking** — `games.booking_id NOT NULL UNIQUE` (R-GAME-1). No standalone "Host a game".
- **Booking/join confirmed only by the `payment_intent.succeeded` webhook** (R-PAY-1). Never on client say-so.
- **No double booking**: Redis hold is the fast path; the Postgres `EXCLUDE USING gist` constraint is the truth (R-HOLD-1/2).
- **Server computes every price**; the client never sends amounts (R-PAY-5). Prices are snapshotted (R-PRICE-4).
- **A spot exists only once paid** — no debts (R-SPLIT-4).
- **Every Stripe mutation carries a domain-derived idempotency key**; webhooks are stored first, processed by queue (R-PAY-2/3).
- **Money = integer pence + currency**. Never floats.
- **Time = `timestamptz` UTC**; club tz Europe/London; slot templates in local time, DST-safe (R-TIME-*). Inject a Clock; never call `new Date()` in domain logic.
- **Tenant isolation**: every club-owned table has `club_id`; every club repository method requires it; cross-tenant → 404.
- **18+ only**; public profile = first name + initial; no contact details in free text (R-SAF-*).
- **Third-party services only behind adapters** (ports & adapters) so they can be faked, emulated (e.g. Floci) or swapped (ADR-0010).

## 5. Repo layout (target — see `docs/ARCHITECTURE.md` §3)
```
apps/mobile   apps/api   apps/admin
packages/shared   packages/db   packages/ui-tokens   packages/config
infra/        docs/ (spec/, adr/, runbooks/)
PRD.md  MEMORY.md  LOG.md  AGENTS.md  CLAUDE.md
```

## 6. Conventions
- TypeScript `strict` everywhere. ESLint + Prettier. Conventional Commits.
- Tests reference rule IDs in their names, e.g. `it('R-HOLD-2: 200 concurrent holds → exactly 1 succeeds')`.
- en-GB copy, 24 h time, miles, GBP with 2 decimals.
- Never commit secrets; `.env.example` documents every variable; env is zod-validated at boot.
- Don't add a dependency without checking maintenance status and licence; prefer fewer, well-maintained libs.

## 7. Commands (current)
- Install: `npm install` from repo root (npm workspaces).
- Mobile: `cd apps/mobile && npx expo start`
- API: `cd apps/api && npm run start:dev`
- Local infra (after S0): `docker compose -f infra/docker-compose.yml up -d` — see `docs/LOCAL-DEV.md`.

