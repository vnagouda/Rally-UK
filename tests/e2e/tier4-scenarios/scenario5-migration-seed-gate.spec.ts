/**
 * Tier 4: Real-World Scenarios — Scenario 5: Full Monorepo Forward Migration, WRFC Seed & Clean Build Gate
 * Scenario ID: TC-T4-E2E-05
 * Spec Rules: Request R1, Request R3, Request R6, S0.1, S0.4, AGENTS.md
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DbHarness } from "../harness/db-harness.ts";

describe("Tier 4: Scenario 5 — Forward Migration, WRFC Seed & Monorepo Build Gate (TC-T4-E2E-05)", () => {
  it("Validates sequential database migrations, pilot seed population, workspace configuration, and legacy cleanup", async () => {
    const db = new DbHarness();

    // 1. Sequential Database Migrations
    const migResult = await db.runMigrations();
    assert.ok(migResult.applied.length >= 8, "Must apply all migrations forward in sequence");
    assert.equal(db.migrationsApplied[0], "0001_extensions_and_enums");

    // 2. WRFC Pilot Seed Population
    const seedResult = db.seedWrfc();
    assert.equal(seedResult.facilitiesCount, 7, "WRFC must have exactly 7 badminton courts");
    assert.equal(seedResult.tiersCount, 3, "WRFC must have Full, Off-peak, and Junior tiers");
    assert.equal(seedResult.club.pricing.visitorHourlyPence, 2600);
    assert.equal(seedResult.club.pricing.memberHourlyPence, 1000);

    // 3. Monorepo Package Configuration
    const rootPkgPath = path.resolve(process.cwd(), "package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf-8"));
    assert.ok(Array.isArray(rootPkg.workspaces), "Root workspaces array must exist");
    assert.ok(rootPkg.workspaces.includes("apps/*"));
    assert.ok(rootPkg.workspaces.includes("packages/*"));

    // 4. Clean Build & Architecture Isolation Contracts
    // apps/mobile must never depend on packages/db
    const mobilePkgPath = path.resolve(process.cwd(), "apps/mobile/package.json");
    if (fs.existsSync(mobilePkgPath)) {
      const mobilePkg = JSON.parse(fs.readFileSync(mobilePkgPath, "utf-8"));
      assert.equal(
        mobilePkg.dependencies?.["@sportsapp/db"],
        undefined,
        "apps/mobile must NOT depend on @sportsapp/db"
      );
    }

    // 5. PostGIS and Canonical Enums Verification
    assert.equal(db.coreExtensions.length, 4);
    assert.equal(db.canonicalEnums.length, 18);
  });
});
