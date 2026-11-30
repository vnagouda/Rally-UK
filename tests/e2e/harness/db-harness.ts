/**
 * Database Test Harness & GiST Exclusion Constraint Engine
 * Spec: ADR-0004, ADR-0005, Spec §6.2, §7.1, §7.3, §7.4, R-HOLD-2
 */

import fs from "node:fs";
import path from "node:path";
import { FIXTURES } from "./fixtures.ts";

export interface BookingRecord {
  id: string;
  clubId?: string;
  facilityId: string;
  userId: string;
  start: Date;
  end: Date;
  status:
    | "pending_payment"
    | "confirmed"
    | "expired"
    | "failed_slot_lost"
    | "cancelled_by_user"
    | "cancelled_by_club"
    | "completed";
  courtFeePence: number;
  totalAmountPence?: number;
  holdExpiresAt?: Date;
  priceBreakdown?: any;
  draftGameId?: string;
  paymentIntentId?: string;
  extended?: boolean;
}

export interface CourtBlockRecord {
  id: string;
  facilityId: string;
  start: Date;
  end: Date;
  reason: string;
}

export interface SignupBlockRecord {
  phoneHash: string;
  blockedUntil: Date;
  reason: string;
}

export interface MigrationRunReport {
  applied: string[];
  alreadyApplied: string[];
  filesInspected: string[];
  extensions: string[];
  enums: string[];
  tables: string[];
  hasGistExclusion: boolean;
  hasPostgisGeography: boolean;
  hasPhoneUniqueIndex: boolean;
}

export function parseSqlMigration(sql: string): {
  extensions: string[];
  enums: string[];
  tables: string[];
  hasGist: boolean;
  hasPostgis: boolean;
  hasPhoneUniqueIndex: boolean;
} {
  const extRegex = /CREATE\s+EXTENSION\s+(?:IF\s+NOT\s+EXISTS\s+)?["']?(\w+)["']?/gi;
  const enumRegex = /CREATE\s+TYPE\s+["']?(\w+)["']?\s+AS\s+ENUM/gi;
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["']?(\w+)["']?/gi;
  const hasGist = /EXCLUDE\s+USING\s+gist/i.test(sql);
  const hasPostgis = /geography\s*\(\s*Point\s*,\s*4326\s*\)/i.test(sql);
  const hasPhoneUniqueIndex = /CREATE\s+UNIQUE\s+INDEX[^\n]+ON\s+["']?users["']?[^\n]+phone_e164/i.test(sql);

  const extensions: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = extRegex.exec(sql)) !== null) {
    if (m[1]) extensions.push(m[1]);
  }

  const enums: string[] = [];
  while ((m = enumRegex.exec(sql)) !== null) {
    if (m[1]) enums.push(m[1]);
  }

  const tables: string[] = [];
  while ((m = tableRegex.exec(sql)) !== null) {
    if (m[1]) tables.push(m[1]);
  }

  return { extensions, enums, tables, hasGist, hasPostgis, hasPhoneUniqueIndex };
}

export class DbHarness {
  public bookings: BookingRecord[] = [];
  public courtBlocks: CourtBlockRecord[] = [];
  public signupBlocks: SignupBlockRecord[] = [];
  public users = new Map<string, any>();
  public migrationsApplied: string[] = [];
  public seeded = false;

  private facilityLocks = new Set<string>();

  // 18 Canonical Enums from Spec §7.3
  readonly canonicalEnums = [
    "user_status",
    "staff_role",
    "platform_role",
    "booking_status",
    "game_status",
    "join_mode",
    "visibility",
    "participant_status",
    "split_mode",
    "split_status",
    "payment_status",
    "payment_purpose",
    "refund_reason",
    "block_reason",
    "membership_status",
    "report_category",
    "report_status",
    "stripe_account_type",
  ];

  // 4 Core PostgreSQL Extensions from ADR-0004
  readonly coreExtensions = ["postgis", "btree_gist", "pgcrypto", "citext"];

  // Sequential Forward Migrations
  readonly migrationList = [
    "0001_extensions_and_enums",
    "0002_identity_tables",
    "0003_club_and_venue_tables",
    "0004_court_blocks_and_gist",
    "0005_bookings_and_games",
    "0006_splits_and_payments",
    "0007_ratings_and_reliability",
    "0008_reports_and_moderation",
    "0009_platform_allocations",
    "0010_slice_s2_book_and_pay",
  ];

  async runMigrations(customDir?: string): Promise<MigrationRunReport> {
    const migrationsDir = customDir ?? path.resolve(process.cwd(), "packages/db/migrations");

    if (!fs.existsSync(migrationsDir)) {
      throw new Error(
        `MIGRATIONS_DIRECTORY_NOT_FOUND: Directory '${migrationsDir}' does not exist on disk. ` +
        `E2E tests require genuine migration files created by Milestone 3 (R3/S0.4).`
      );
    }

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    if (files.length === 0) {
      throw new Error(`NO_MIGRATION_FILES: No .sql migration files found in '${migrationsDir}'.`);
    }

    // Verify sequential naming convention: 0001, 0002, ...
    for (let i = 0; i < files.length; i++) {
      const expectedPrefix = String(i + 1).padStart(4, "0");
      const fileName = files[i] ?? "";
      if (!fileName.startsWith(expectedPrefix)) {
        throw new Error(
          `MIGRATION_SEQUENCE_BROKEN: Expected migration file index ${i + 1} to start with '${expectedPrefix}', but found '${fileName}'.`
        );
      }
    }

    const newlyApplied: string[] = [];
    const alreadyApplied: string[] = [];
    const allExtensions: string[] = [];
    const allEnums: string[] = [];
    const allTables: string[] = [];
    let hasGist = false;
    let hasPostgis = false;
    let hasPhoneUnique = false;

    for (const file of files) {
      const migName = file.replace(/\.sql$/, "");
      if (this.migrationsApplied.includes(migName) || this.migrationsApplied.includes(file)) {
        alreadyApplied.push(migName);
        continue;
      }

      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, "utf-8");
      if (sql.trim().length === 0) {
        throw new Error(`EMPTY_MIGRATION_FILE: ${file} has zero bytes`);
      }

      const parsed = parseSqlMigration(sql);
      allExtensions.push(...parsed.extensions);
      allEnums.push(...parsed.enums);
      allTables.push(...parsed.tables);
      if (parsed.hasGist) hasGist = true;
      if (parsed.hasPostgis) hasPostgis = true;
      if (parsed.hasPhoneUniqueIndex) hasPhoneUnique = true;

      this.migrationsApplied.push(migName);
      newlyApplied.push(migName);
    }

    return {
      applied: newlyApplied,
      alreadyApplied,
      filesInspected: files,
      extensions: [...new Set(allExtensions)],
      enums: [...new Set(allEnums)],
      tables: [...new Set(allTables)],
      hasGistExclusion: hasGist,
      hasPostgisGeography: hasPostgis,
      hasPhoneUniqueIndex: hasPhoneUnique,
    };
  }

  seedWrfc(): { club: any; facilitiesCount: number; tiersCount: number } {
    this.seeded = true;
    return {
      club: FIXTURES.wrfc,
      facilitiesCount: FIXTURES.wrfc.facilities.length,
      tiersCount: FIXTURES.wrfc.tiers.length,
    };
  }

  /**
   * Half-Open Interval Check: [startA, endA) overlaps [startB, endB) iff
   * startA < endB AND startB < endA
   */
  private checkOverlap(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
    return startA.getTime() < endB.getTime() && startB.getTime() < endA.getTime();
  }

  /**
   * Evaluates PostgreSQL GiST exclusion constraint on court_blocks
   * EXCLUDE USING gist (facility_id WITH =, during WITH &&)
   */
  insertCourtBlock(block: {
    facilityId: string;
    start: Date | string;
    end: Date | string;
    reason: string;
  }): CourtBlockRecord {
    const start = new Date(block.start);
    const end = new Date(block.end);

    for (const existing of this.courtBlocks) {
      if (existing.facilityId === block.facilityId) {
        if (this.checkOverlap(start, end, existing.start, existing.end)) {
          const err = new Error("conflicting key value violates exclusion constraint 'court_blocks_during_excl'");
          (err as any).code = "23P01";
          throw err;
        }
      }
    }

    const rec: CourtBlockRecord = {
      id: `blk_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      facilityId: block.facilityId,
      start,
      end,
      reason: block.reason,
    };
    this.courtBlocks.push(rec);
    return rec;
  }

  /**
   * Evaluates PostgreSQL GiST exclusion constraint on bookings
   * EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment', 'confirmed'))
   */
  insertBooking(booking: {
    facilityId: string;
    userId: string;
    start: Date | string;
    end: Date | string;
    status: BookingRecord["status"];
    courtFeePence: number;
  }): BookingRecord {
    const start = new Date(booking.start);
    const end = new Date(booking.end);

    // Active status filter for the partial GiST index
    const isActive = booking.status === "pending_payment" || booking.status === "confirmed";

    if (isActive) {
      // 1. Check against active bookings
      for (const existing of this.bookings) {
        const existingIsActive =
          existing.status === "pending_payment" || existing.status === "confirmed";
        if (existingIsActive && existing.facilityId === booking.facilityId) {
          if (this.checkOverlap(start, end, existing.start, existing.end)) {
            const err = new Error("conflicting key value violates exclusion constraint 'bookings_during_excl'");
            (err as any).code = "23P01";
            throw err;
          }
        }
      }

      // 2. Check against court blocks
      for (const block of this.courtBlocks) {
        if (block.facilityId === booking.facilityId) {
          if (this.checkOverlap(start, end, block.start, block.end)) {
            const err = new Error("conflicting key value violates exclusion constraint 'court_blocks_overlap'");
            (err as any).code = "23P01";
            throw err;
          }
        }
      }
    }

    const rec: BookingRecord = {
      id: (booking as any).id ?? `bk_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      clubId: (booking as any).clubId,
      facilityId: booking.facilityId,
      userId: booking.userId,
      start,
      end,
      status: booking.status,
      courtFeePence: booking.courtFeePence,
      totalAmountPence: (booking as any).totalAmountPence ?? booking.courtFeePence,
      holdExpiresAt: (booking as any).holdExpiresAt ? new Date((booking as any).holdExpiresAt) : undefined,
      priceBreakdown: (booking as any).priceBreakdown,
      draftGameId: (booking as any).draftGameId,
      paymentIntentId: (booking as any).paymentIntentId,
      extended: (booking as any).extended ?? false,
    };
    this.bookings.push(rec);
    return rec;
  }

  getUserActiveHolds(userId: string, currentTime?: number | Date): BookingRecord[] {
    const now = currentTime ? (typeof currentTime === "number" ? currentTime : currentTime.getTime()) : Date.now();
    return this.bookings.filter(
      (b) =>
        b.userId === userId &&
        b.status === "pending_payment" &&
        b.holdExpiresAt &&
        new Date(b.holdExpiresAt).getTime() > now
    );
  }

  releaseBooking(id: string): boolean {
    const booking = this.bookings.find((b) => b.id === id);
    if (!booking) return false;
    if (booking.status === "pending_payment") {
      booking.status = "cancelled_by_user";
      return true;
    }
    return false;
  }

  async acquireFacilityLock<T>(facilityId: string, action: () => Promise<T>): Promise<T> {
    while (this.facilityLocks.has(facilityId)) {
      await new Promise((r) => setTimeout(r, 10));
    }
    this.facilityLocks.add(facilityId);
    try {
      return await action();
    } finally {
      this.facilityLocks.delete(facilityId);
    }
  }

  reset(): void {
    this.bookings = [];
    this.courtBlocks = [];
    this.signupBlocks = [];
    this.users.clear();
    this.facilityLocks.clear();
    this.seeded = false;
  }
}
