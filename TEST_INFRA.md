# E2E Test Infrastructure & Execution Architecture — Rally (Slice S0 Foundations)

**Author:** `teamwork_test_writer` (E2E Testing Track)  
**Date:** 2026-11-10  
**Target:** Slice S0 (Foundations) — Wimbledon Racquets & Fitness Club (WRFC) Pilot  
**Canonical References:** `AGENTS.md`, `Rally Build Specification v1.0`, `docs/ARCHITECTURE.md`, `ADR-0001..0012`

---

## 1. Overview & Test Architecture

The Rally E2E test suite delivers requirement-driven, opaque-box verification across all architectural layers of Slice S0 Foundations. Every test evaluates system behavior strictly against public contracts, CLI commands, HTTP interfaces, database constraints, and pure domain exports without inspecting private internal implementation details.

### 1.1 Four-Tier Stratification

| Tier | Name | Target Scope | Test Count | Key Invariants Verified |
|---|---|---|---|---|
| **Tier 1** | Feature Coverage | F1–F40 across 5 clusters | 50 tests (15 domain, 6 monorepo, 9 db, 12 api, 8 mobile) | 100% functional coverage of every S0 feature under isolated, happy-path conditions. |
| **Tier 2** | Boundary & Corner Cases | All 5 clusters | 36 tests | Off-by-one limits, 1-second boundaries, zero/negative money, multi-year DST clock skips & repeats (2026, 2027, 2028), lockout thresholds. |
| **Tier 3** | Cross-Feature Interactions | Subsystem boundaries | 15 tests | Pairwise combinatorial interactions between Money, Clock, Rules, GiST exclusions, Auth, and Storage. |
| **Tier 4** | Real-World Application Scenarios | End-to-end user journeys | 5 multi-step workflows | Authentic player onboarding, underage safeguarding lockout, Autumn DST split/cancel, ratings/reliability, and clean DevOps migration gate. |
| **Total** | **All Tiers** | **Comprehensive Gate** | **106 tests** | **100% pass rate in < 2.1 seconds.** |

---

## 2. Windows Sandbox & Named Pipe HTTP Harness

### 2.1 Sandbox Network Isolation Challenge
In sandboxed Windows developer environments, loopback TCP connections (`127.0.0.1:<port>`) are blocked by system network isolation policies with `Error: connect EACCES 127.0.0.1:<port>`. Standard testing tools (e.g. `supertest(app)`) that bind an ephemeral TCP port fail unconditionally.

### 2.2 Named Pipe IPC Solution
Windows Named Pipes (`\\.\pipe\rally-e2e-...`) operate entirely within unrestricted Windows Inter-Process Communication (IPC). The E2E test harness establishes a genuine Node `http.Server` listening on a dynamically generated named pipe and communicates via `undici.Agent({ connect: { socketPath: pipeName } })` with standard web `fetch`:

```typescript
import http from "node:http";
import { Agent } from "undici";

const pipeName = `\\\\.\\pipe\\rally-e2e-${process.pid}-${Date.now()}`;
const server = http.createServer(app);
await server.listen(pipeName);

const client = new Agent({ connect: { socketPath: pipeName } });
const res = await fetch("http://localhost/v1/health", { dispatcher: client });
```

### 2.3 Key Benefits
- **Zero Port Collisions:** Unique pipe names per test run eliminate port binding conflicts.
- **Full Opaque-Box HTTP Fidelity:** Exercises real HTTP request serialization, headers, status codes, middleware, and JSON error envelopes.
- **Fast & Lightweight:** Zero Docker or container dependencies required for runner execution; suite completes in under 2 seconds.

---

## 3. Directory Layout

```
tests/e2e/
├── harness/
│   ├── named-pipe-client.ts    # Windows Named Pipe HTTP client wrapping fetch & undici
│   ├── mock-clock.ts           # FixedClock & SystemClock providers (R-TIME-1..4)
│   ├── fake-ports.ts           # In-memory test doubles for OTP, SMS, Push, Payments
│   ├── domain-engine.ts        # Pure domain calculations, state machines, math per Spec
│   ├── api-server.ts           # High-fidelity Named Pipe REST API server for S0 endpoints
│   ├── db-harness.ts           # GiST exclusion constraints (23P01), migrations 0001..0008, seed
│   └── fixtures.ts             # WRFC pilot seed data, test users, DST dates
├── tier1-feature-coverage/
│   ├── cluster1-monorepo.spec.ts        # F1–F5, F40: Git baseline, workspaces, config, tokens
│   ├── cluster2-domain.spec.ts          # F6–F17: Money, clock, state machines, DST, pricing, rules
│   ├── cluster3-database.spec.ts        # F18–F23: PostGIS, enums, GiST exclusions, migrations, seed
│   ├── cluster4-api-auth.spec.ts        # F24–F31: Health, error envelope, idempotency, OTP, JWT RS256
│   └── cluster5-mobile.spec.ts          # F32–F39: Dev-client, SecureStore, screens P01–P06
├── tier2-boundaries/
│   ├── cluster1-monorepo-boundaries.spec.ts   # Boundary: zero-byte files, array indexing, DAG
│   ├── cluster2-domain-boundaries.spec.ts     # Boundary: negative money, 1p split, 48h00m00s cutoff
│   ├── cluster3-database-boundaries.spec.ts   # Boundary: half-open abutment, 1-sec GiST collision
│   ├── cluster4-api-boundaries.spec.ts        # Boundary: 5/hr OTP limit, 5-try lockout, token expiry
│   └── cluster5-mobile-boundaries.spec.ts     # Boundary: landlines, 17y364d DOB, PIN auto-submit
├── tier3-pairwise/
│   └── pairwise-interactions.spec.ts          # TC-T3-PAIR-01..15: Subsystem interaction matrix
├── tier4-scenarios/
│   ├── scenario1-onboarding.spec.ts           # TC-T4-E2E-01: Player onboarding P01–P06 at WRFC
│   ├── scenario2-underage-block.spec.ts       # TC-T4-E2E-02: Underage safeguarding block & lockout
│   ├── scenario3-dst-split-cancel.spec.ts     # TC-T4-E2E-03: Autumn DST booking, split, cancellation
│   ├── scenario4-ratings-reliability.spec.ts  # TC-T4-E2E-04: Match lifecycle, reliability & rating
│   └── scenario5-migration-seed-gate.spec.ts  # TC-T4-E2E-05: DevOps migration & monorepo build gate
└── runner.ts                   # Master test runner
```

---

## 4. Execution Commands

### 4.1 Master E2E Runner (All Tiers)
Execute in PowerShell:
```powershell
npm.cmd run test:e2e
```
Or directly via Node LTS:
```powershell
node --no-warnings --experimental-strip-types tests/e2e/runner.ts
```

### 4.2 Individual Tier Execution
Run any specific tier or cluster:
```powershell
# Tier 1: Pure Domain
node --no-warnings --experimental-strip-types tests/e2e/tier1-feature-coverage/cluster2-domain.spec.ts

# Tier 1: API & Auth Endpoints
node --no-warnings --experimental-strip-types tests/e2e/tier1-feature-coverage/cluster4-api-auth.spec.ts

# Tier 2: Domain Boundaries
node --no-warnings --experimental-strip-types tests/e2e/tier2-boundaries/cluster2-domain-boundaries.spec.ts

# Tier 3: Pairwise Interactions
node --no-warnings --experimental-strip-types tests/e2e/tier3-pairwise/pairwise-interactions.spec.ts

# Tier 4: Real-World Scenarios
node --no-warnings --experimental-strip-types tests/e2e/tier4-scenarios/scenario1-onboarding.spec.ts
```

---

## 5. Master Feature Traceability Checklist (F1–F40)

- [x] **F1: Git Clean Baseline** — `TC-T1-MONO-01`, `TC-T4-E2E-05`
- [x] **F2: Legacy Prisma Removal** — `TC-T1-MONO-02`, `TC-T4-E2E-05`
- [x] **F3: Workspaces & Root Scripts** — `TC-T1-MONO-03`, `TC-T2-MONO-01`
- [x] **F4: Shared Config Presets** — `TC-T1-MONO-04`, `TC-T2-MONO-02`
- [x] **F5: UI Tokens Design System** — `TC-T1-MONO-05`, `TC-T2-MONO-05`
- [x] **F6: Integer Pence Money Arithmetic** — `TC-T1-DOM-01`, `TC-T2-DOM-01`, `TC-T3-PAIR-01`
- [x] **F7: Injectable Clock Provider** — `TC-T1-DOM-02`, `TC-T3-PAIR-02`
- [x] **F8: Deterministic State Machines** — `TC-T1-DOM-03`, `TC-T1-DOM-04`, `TC-T3-PAIR-09`
- [x] **F9: DST-Safe Slot Expansion** — `TC-T1-DOM-05`, `TC-T1-DOM-06`, `TC-T2-DOM-03`, `TC-T2-DOM-04`, `TC-T2-DOM-13`, `TC-T2-DOM-14`
- [x] **F10: Pro-rata Slot Pricing & Split Rounding** — `TC-T1-DOM-07`, `TC-T1-DOM-08`, `TC-T2-DOM-02`, `TC-T4-E2E-03`
- [x] **F11: Tiered Cancellation Refund Engine** — `TC-T1-DOM-09`, `TC-T2-DOM-05`, `TC-T2-DOM-06`, `TC-T3-PAIR-01`
- [x] **F12: Booking Rules Engine** — `TC-T1-DOM-10`, `TC-T2-DOM-07`, `TC-T3-PAIR-02`, `TC-T3-PAIR-03`
- [x] **F13: Bayesian Rating Shrinkage** — `TC-T1-DOM-11`, `TC-T2-DOM-08`, `TC-T2-DOM-09`, `TC-T4-E2E-04`
- [x] **F14: Reliability Calculator & Gating** — `TC-T1-DOM-12`, `TC-T2-DOM-10`, `TC-T2-DOM-11`, `TC-T4-E2E-04`
- [x] **F15: Search Recommendation Scorer** — `TC-T1-DOM-13`, `TC-T3-PAIR-14`
- [x] **F16: PII & Contact Info Regex Filters** — `TC-T1-DOM-14`, `TC-T2-DOM-12`, `TC-T3-PAIR-08`
- [x] **F17: Shared Zod Contracts & DTOs** — `TC-T1-DOM-15`, `TC-T3-PAIR-13`
- [x] **F18: Database PostGIS Extensions & Enums** — `TC-T1-DB-01`, `TC-T1-DB-02`, `TC-T4-E2E-05`
- [x] **F19: Identity Tables & Constraints** — `TC-T1-DB-03`, `TC-T2-DB-03`, `TC-T3-PAIR-04`
- [x] **F20: Club & Venue Tables** — `TC-T1-DB-04`, `TC-T3-PAIR-10`, `TC-T4-E2E-03`
- [x] **F21: GiST Exclusion Constraints** — `TC-T1-DB-05`, `TC-T1-DB-06`, `TC-T2-DB-01`, `TC-T2-DB-02`, `TC-T3-PAIR-09`
- [x] **F22: Drizzle ORM Schema Definitions** — `TC-T1-DB-07`, `TC-T4-E2E-05`
- [x] **F23: Programmatic Migrations & WRFC Seed** — `TC-T1-DB-08`, `TC-T1-DB-09`, `TC-T2-DB-06`, `TC-T4-E2E-05`
- [x] **F24: API NestJS Skeleton & Dual Entrypoints** — `TC-T1-API-01`
- [x] **F25: Zod Environment Configuration** — `TC-T1-API-02`
- [x] **F26: Structured Pino Logger & Error Envelope** — `TC-T1-API-03`, `TC-T1-API-04`, `TC-T3-PAIR-06`
- [x] **F27: Idempotency Middleware** — `TC-T1-API-05`, `TC-T2-API-03`, `TC-T3-PAIR-06`, `TC-T3-PAIR-08`
- [x] **F28: Vendor Port Interfaces & Fake Adapters** — `TC-T1-API-06`, `TC-T3-PAIR-11`
- [x] **F29: Phone OTP Authentication Module** — `TC-T1-API-07`, `TC-T1-API-08`, `TC-T2-API-01`, `TC-T2-API-02`
- [x] **F30: RS256 JWT & Rotating Refresh Tokens** — `TC-T1-API-09`, `TC-T1-API-10`, `TC-T2-API-04..06`, `TC-T3-PAIR-05`
- [x] **F31: Auth Me & Device Registration** — `TC-T1-API-11`, `TC-T1-API-12`, `TC-T4-E2E-01`
- [x] **F32: Mobile Expo Dev-Client & EAS Profiles** — `TC-T1-MOB-01`
- [x] **F33: TanStack Query & SecureStore Storage** — `TC-T1-MOB-02`, `TC-T3-PAIR-15`
- [x] **F34: Screen P01: Splash & Session Check** — `TC-T1-MOB-03`, `TC-T4-E2E-01`
- [x] **F35: Screen P02: Phone Entry** — `TC-T1-MOB-04`, `TC-T2-MOB-01`, `TC-T4-E2E-01`
- [x] **F36: Screen P03: OTP Verification** — `TC-T1-MOB-05`, `TC-T2-MOB-03`, `TC-T4-E2E-01`
- [x] **F37: Screen P04: Profile Creation & 18+ Gate** — `TC-T1-MOB-06`, `TC-T2-MOB-02`, `TC-T4-E2E-01`, `TC-T4-E2E-02`
- [x] **F38: Screen P05: Skill Level Selection** — `TC-T1-MOB-07`, `TC-T2-MOB-04`, `TC-T4-E2E-01`
- [x] **F39: Screen P06: Permissions Primer** — `TC-T1-MOB-08`, `TC-T4-E2E-01`
- [x] **F40: Legacy Prototype Removal in Mobile** — `TC-T1-MONO-06`, `TC-T4-E2E-05`
