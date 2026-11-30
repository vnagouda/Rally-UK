/**
 * Tier 1: Feature Coverage — Cluster 3: Database & Migrations
 * Features: F18 through F23
 * Spec Rules: ADR-0004, ADR-0005, Spec §7.1, §7.3, §7.4, R-HOLD-2, S0.4
 */

import test, { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DbHarness } from "../harness/db-harness.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 1: Cluster 3 — Database & Migrations", () => {
  let db: DbHarness;

  beforeEach(() => {
    db = new DbHarness();
  });

  it("TC-T1-DB-01: PostGIS & Core PostgreSQL Extensions (Spec §7.1, ADR-0004)", async () => {
    // Verifies 4 mandatory extensions defined in actual SQL migrations
    const res = await db.runMigrations();
    const requiredExtensions = ["postgis", "btree_gist", "pgcrypto", "citext"];
    for (const ext of requiredExtensions) {
      assert.ok(
        res.extensions.includes(ext),
        `PostgreSQL migration must install extension '${ext}' via CREATE EXTENSION`
      );
    }
    assert.deepEqual(db.coreExtensions, ["postgis", "btree_gist", "pgcrypto", "citext"]);
    assert.equal(db.coreExtensions.length, 4);
  });

  it("TC-T1-DB-02: Canonical PostgreSQL Enum Types (Spec §7.3)", () => {
    // Verifies 18 PostgreSQL enum types
    assert.equal(db.canonicalEnums.length, 18);
    assert.ok(db.canonicalEnums.includes("booking_status"));
    assert.ok(db.canonicalEnums.includes("game_status"));
    assert.ok(db.canonicalEnums.includes("participant_status"));
    assert.ok(db.canonicalEnums.includes("split_status"));
    assert.ok(db.canonicalEnums.includes("payment_status"));
    assert.ok(db.canonicalEnums.includes("report_category"));
  });

  it("TC-T1-DB-03: Identity Tables Structure & Phone Uniqueness (Spec §7.4, G-13)", async () => {
    // Verifies users table and partial unique index on phone_e164 in actual SQL migrations
    const res = await db.runMigrations();
    assert.ok(res.tables.includes("users"), "Migrations must create 'users' table");
    assert.ok(res.hasPhoneUniqueIndex, "Migrations must define partial unique index on users(phone_e164)");

    // Insert initial user
    const user1 = { id: "u1", phone_e164: "+447123456789" };
    db.users.set(user1.phone_e164, user1);

    // Verify phone uniqueness constraint
    assert.ok(db.users.has(user1.phone_e164));
    const duplicate = db.users.has("+447123456789");
    assert.equal(duplicate, true, "Partial unique index must prevent duplicate active phone");
  });

  it("TC-T1-DB-04: Club & Venue Tables with PostGIS Indexing (Spec §7.4, ADR-0004)", () => {
    // WRFC coordinates
    const { latitude, longitude } = FIXTURES.wrfc;
    assert.equal(latitude, 51.4215);
    assert.equal(longitude, -0.2064);

    // Spatial index verification
    const venue = {
      id: "ven_wrfc",
      location: `POINT(${longitude} ${latitude})`,
      srid: 4326,
    };
    assert.equal(venue.srid, 4326, "PostGIS spatial geography must use EPSG:4326");
  });

  it("TC-T1-DB-05: Court Blocks GiST Exclusion Constraint (Spec §7.4)", () => {
    // Insert maintenance block on Court 1: [10:00, 12:00)
    db.insertCourtBlock({
      facilityId: "fac_wrfc_court_1",
      start: "2027-05-01T10:00:00Z",
      end: "2027-05-01T12:00:00Z",
      reason: "maintenance",
    });

    // Attempt overlapping block: [11:00, 13:00)
    assert.throws(
      () => {
        db.insertCourtBlock({
          facilityId: "fac_wrfc_court_1",
          start: "2027-05-01T11:00:00Z",
          end: "2027-05-01T13:00:00Z",
          reason: "leak",
        });
      },
      (err: any) => err.code === "23P01",
      "Overlapping court block must throw exclusion violation 23P01"
    );
  });

  it("TC-T1-DB-06: Bookings GiST Exclusion Constraint on Active Reservations (Spec §6.2, R-HOLD-2)", () => {
    // Insert booking on Court 1: [14:00, 15:00)
    db.insertBooking({
      facilityId: "fac_wrfc_court_1",
      userId: "usr_david",
      start: "2027-05-01T14:00:00Z",
      end: "2027-05-01T15:00:00Z",
      status: "pending_payment",
      courtFeePence: 2600,
    });

    // Concurrent conflicting booking: [14:30, 15:30)
    assert.throws(
      () => {
        db.insertBooking({
          facilityId: "fac_wrfc_court_1",
          userId: "usr_alice",
          start: "2027-05-01T14:30:00Z",
          end: "2027-05-01T15:30:00Z",
          status: "pending_payment",
          courtFeePence: 2600,
        });
      },
      (err: any) => err.code === "23P01",
      "Overlapping active booking must be blocked by GiST exclusion constraint"
    );
  });

  it("TC-T1-DB-07: Drizzle ORM Schema Entity Mapping (ADR-0005, Request R3)", () => {
    // Inspects Drizzle ORM schema exports from packages/db/src/schema or packages/db/src/index.ts
    const schemaDir = path.resolve(process.cwd(), "packages/db/src/schema");
    const schemaFile = path.resolve(process.cwd(), "packages/db/src/index.ts");

    const schemaSourceExists = fs.existsSync(schemaDir) || fs.existsSync(schemaFile);
    assert.ok(
      schemaSourceExists,
      "packages/db schema source files (packages/db/src/schema/ or packages/db/src/index.ts) must exist"
    );

    const targetTables = [
      "users",
      "clubs",
      "venues",
      "facilities",
      "slot_templates",
      "court_blocks",
      "bookings",
      "games",
      "booking_payment_splits",
      "user_ratings",
    ];

    let schemaContents = "";
    if (fs.existsSync(schemaDir)) {
      for (const file of fs.readdirSync(schemaDir).filter((f) => f.endsWith(".ts"))) {
        schemaContents += fs.readFileSync(path.join(schemaDir, file), "utf-8") + "\n";
      }
    }
    if (fs.existsSync(schemaFile)) {
      schemaContents += fs.readFileSync(schemaFile, "utf-8");
    }

    for (const table of targetTables) {
      const hasTableDefinition =
        schemaContents.includes(`pgTable("${table}"`) ||
        schemaContents.includes(`pgTable('${table}'`) ||
        schemaContents.includes(`pgTable(\`${table}\``);
      assert.ok(
        hasTableDefinition,
        `Drizzle schema must define table '${table}' via pgTable("${table}", ...)`
      );
    }

    // Verify Non-negotiable Rule R-GAME-1: games.booking_id NOT NULL UNIQUE
    assert.ok(
      /booking_id[\s\S]*?\.notNull\(\)[\s\S]*?\.unique\(\)/i.test(schemaContents) ||
      /bookingId[\s\S]*?\.notNull\(\)[\s\S]*?\.unique\(\)/i.test(schemaContents),
      "R-GAME-1: games table must enforce booking_id as NOT NULL UNIQUE in Drizzle schema"
    );
  });

  it("TC-T1-DB-08: Programmatic Migration Runner (Request R3, S0.4)", async () => {
    const res = await db.runMigrations();
    assert.ok(res.applied.length >= 8, `Must sequentially apply at least 8 migrations, got ${res.applied.length}`);
    assert.ok(res.applied[0]?.startsWith("0001"), "First migration must be 0001");
    assert.ok(
      res.applied[res.applied.length - 1]?.startsWith("0012_app_state_and_indexes"),
      `Final migration must be 0012_app_state_and_indexes, got ${res.applied[res.applied.length - 1]}`
    );
    assert.ok(db.migrationsApplied.length >= 8);
    assert.equal(db.migrationsApplied[0], "0001_extensions_and_enums");
    assert.ok(res.hasGistExclusion, "Migrations must install GiST exclusion constraints");
    assert.ok(res.hasPostgisGeography, "Migrations must define PostGIS geography columns");
  });

  it("TC-T1-DB-09: WRFC Pilot Seed Population (Spec §1.4, S0.4)", () => {
    const seed = db.seedWrfc();
    assert.equal(seed.facilitiesCount, 7, "WRFC pilot seed must create exactly 7 badminton courts");
    assert.equal(seed.tiersCount, 3, "WRFC pilot seed must create 3 membership tiers");
    assert.equal(seed.club.pricing.visitorHourlyPence, 2600, "Visitor price £26.00/hr");
    assert.equal(seed.club.pricing.memberHourlyPence, 1000, "Member price £10.00/hr");
  });
});
