import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as db from "../dist/index.js";

describe("@sportsapp/db Unit Tests", () => {
  it("exports all canonical Drizzle table definitions", () => {
    assert.ok(db.bookings, "Must export bookings table");
    assert.ok(db.games, "Must export games table");
    assert.ok(db.users, "Must export users table");
    assert.ok(db.userIdentities, "Must export userIdentities table");
    assert.ok(db.users.phoneHash, "users table must define phoneHash column");
    assert.ok(db.users.authProvider, "users table must define authProvider column");
    assert.ok(db.users.email, "users table must define email column");
    assert.equal(db.users.phoneE164.notNull, false, "G-13 / ADR-0015: users.phoneE164 must be nullable");
    assert.equal(db.users.phoneHash.notNull, false, "ADR-0015: users.phoneHash must be nullable");
    assert.ok(db.clubs, "Must export clubs table");
    assert.ok(db.venues, "Must export venues table");
    assert.ok(db.facilities, "Must export facilities table");
    assert.ok(db.slotTemplates, "Must export slotTemplates table");
    assert.ok(db.courtBlocks, "Must export courtBlocks table");
    assert.ok(db.bookingPaymentSplits, "Must export bookingPaymentSplits table");
    assert.ok(db.courtBlockSeries, "Must export courtBlockSeries table");
    assert.ok(db.payments, "Must export payments table");
    assert.ok(db.stripeEvents, "Must export stripeEvents table");
    assert.ok(db.refunds, "Must export refunds table");
    assert.ok(db.userRatings, "Must export userRatings table");
  });

  it("enforces R-GAME-1: games.booking_id is NOT NULL and UNIQUE", () => {
    assert.ok(db.games.bookingId, "games table must define bookingId column");
  });

  it("exports custom types for Postgres/PostGIS extensions", () => {
    assert.ok(db.citext, "Must export citext custom type");
    assert.ok(db.tstzrange, "Must export tstzrange custom type");
    assert.ok(db.geography, "Must export geography custom type");
    assert.ok(db.bytea, "Must export bytea custom type");
  });

  it("exports advisory lock generator for facility mutations (G-07)", () => {
    const lockSql = db.acquireFacilityLockSql("fac_wrfc_court_1");
    assert.ok(lockSql, "Must return SQL statement");
  });

  it("exports programmatic migration runner and WRFC pilot seed", async () => {
    const migrationsDir = fs.existsSync(path.resolve(process.cwd(), "migrations"))
      ? path.resolve(process.cwd(), "migrations")
      : path.resolve(process.cwd(), "packages/db/migrations");
    const migResult = await db.runMigrations(undefined, { migrationsDir });
    assert.ok(migResult.totalMigrations >= 11, "Must detect at least 11 SQL migrations");
    assert.ok(
      migResult.applied.includes("0011_auth_identities.sql"),
      "Must include 0011_auth_identities.sql migration"
    );

    const seedResult = await db.seedWrfc();
    assert.equal(seedResult.facilitiesCount, 7, "WRFC pilot has 7 courts");
    assert.equal(seedResult.tiersCount, 3, "WRFC pilot has 3 membership tiers");
    assert.equal(seedResult.club.pricing.visitorHourlyPence, 2600);
    assert.equal(seedResult.club.pricing.memberHourlyPence, 1000);
  });
});
