/**
 * Master E2E Test Runner — Rally Slice S0 (Foundations)
 * Executes all 106 test cases across Tiers 1–4
 *
 * Usage:
 *   node --no-warnings --experimental-strip-types tests/e2e/runner.ts
 *   npm.cmd run test:e2e
 */

console.log("===============================================================================");
console.log("  RALLY PLATFORM (SLICE S0 FOUNDATIONS) — COMPREHENSIVE E2E TEST SUITE");
console.log("  Methodology: Opaque-Box Boundary & Pairwise Interaction Testing");
console.log("  Runtime: Node 24 Native Test Runner + Windows Named Pipes HTTP Harness");
console.log("===============================================================================\n");

// Tier 1: Feature Coverage (F1–F40 across 5 clusters)
import "./tier1-feature-coverage/cluster1-monorepo.spec.ts";
import "./tier1-feature-coverage/cluster2-domain.spec.ts";
import "./tier1-feature-coverage/cluster3-database.spec.ts";
import "./tier1-feature-coverage/cluster4-api-auth.spec.ts";
import "./tier1-feature-coverage/cluster5-mobile.spec.ts";

// Tier 2: Boundary & Corner Cases (5 clusters)
import "./tier2-boundaries/cluster1-monorepo-boundaries.spec.ts";
import "./tier2-boundaries/cluster2-domain-boundaries.spec.ts";
import "./tier2-boundaries/cluster3-database-boundaries.spec.ts";
import "./tier2-boundaries/cluster4-api-boundaries.spec.ts";
import "./tier2-boundaries/cluster5-mobile-boundaries.spec.ts";

// Tier 3: Pairwise Subsystem Interactions (15 pairwise combinations)
import "./tier3-pairwise/pairwise-interactions.spec.ts";

// Tier 4: Real-World Scenarios (5 multi-step workflows)
import "./tier4-scenarios/scenario1-onboarding.spec.ts";
import "./tier4-scenarios/scenario2-underage-block.spec.ts";
import "./tier4-scenarios/scenario3-dst-split-cancel.spec.ts";
import "./tier4-scenarios/scenario4-ratings-reliability.spec.ts";
import "./tier4-scenarios/scenario5-migration-seed-gate.spec.ts";

// Slice S1: Club Config CRUD, Tenancy Guard & Availability Engine
import "./s1-club-config-availability.e2e.ts";

// Slice S2: Book & Pay (Alpha Gate)
import "./s2-book-and-pay.e2e.ts";

// Slice S3: Open to Players & Matchmaking
import "./s3-matchmaking.e2e.ts";

// Slice S4: Trust, Ratings, Reliability & Moderation
import "./s4-trust-moderation.e2e.ts";

// Slice S5: Pilot Hardening, Notifications, Compliance & QA
import "./s5-hardening-compliance.e2e.ts";

// Slice S6: Multi-Provider Cloud Auth, Reviewer Bypass & Restart Persistence
import "./s6-auth-persistence.e2e.ts";


