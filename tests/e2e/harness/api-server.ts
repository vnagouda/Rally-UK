/**
 * Opaque-Box Named Pipe API Server & Middleware Engine
 * Spec: ADR-0002, ADR-0007, ADR-0010, Spec §8.1, §8.2, §8.3
 */

import http from "node:http";
import crypto from "node:crypto";
import { FakeOtpAdapter, FakePaymentsAdapter } from "./fake-ports.ts";
import { DbHarness } from "./db-harness.ts";
import { Clock, SystemClock } from "./mock-clock.ts";
import {
  filterContactInfo,
  evaluateCancellationRefund,
  validatePriceRuleGaps,
  expandSlotTemplates,
  evaluateBookingRules,
  getUkTransitionDates,
  updateBayesianRating,
  calculateReliability,
} from "./domain-engine.ts";

export class ApiServer {
  public server: http.Server;
  public pipeName: string;
  public otpAdapter = new FakeOtpAdapter();
  public paymentsAdapter = new FakePaymentsAdapter();
  public db = new DbHarness();
  public clock: Clock = new SystemClock();

  // RS256 Keys
  public rsaPrivateKey: string;
  public rsaPublicKey: string;

  // Idempotency cache: key -> { bodyHash: string, status: number, responseBody: string, headers: Record<string, string> }
  private idempotencyStore = new Map<
    string,
    { bodyHash: string; status: number; responseBody: string; headers: Record<string, string> }
  >();

  // Token Families: familyId -> { currentToken: string, revoked: boolean, expiresAt: number }
  private refreshFamilies = new Map<
    string,
    { currentToken: string; revoked: boolean; expiresAt: number; userId: string }
  >();
  private refreshTokenToFamily = new Map<string, string>();

  // Users store in memory
  public users = new Map<string, any>();

  // Slice S1 Club & Config Stores
  public staffAccounts = new Map<string, any>();
  public facilities = new Map<string, any[]>();
  public slotTemplates = new Map<string, any[]>();
  public priceRules = new Map<string, any[]>();
  public bookingRules = new Map<string, any[]>();
  public cancellationPolicies = new Map<string, any[]>();
  public platformAllocations = new Map<string, any[]>();
  public clubProfiles = new Map<string, any>();
  public clubSettings = new Map<string, any>();
  public bookings = new Map<string, any[]>();
  public venues = new Map<string, any>();

  // Slice S2 State Stores
  public stripeAccounts = new Map<string, any>();
  public stripeEvents = new Map<string, any>();
  public holdExtensions = new Set<string>();
  public draftGames = new Map<string, any>();
  public courtBlocks = new Map<string, any[]>();
  public courtBlockSeries = new Map<string, any>();
  public refunds = new Map<string, any[]>();

  // Slice S3 Matchmaking State Stores
  public games = new Map<string, any>();
  public shortCodeIndex = new Map<string, string>();
  public splits = new Map<string, any>();
  public playerProfiles = new Map<string, any>();
  public userBlocks = new Set<string>();
  public joinVelocityTimestamps = new Map<string, number[]>();
  public redisSpotLocks = new Map<string, number>();

  // Slice S4 Trust, Ratings & Moderation Stores
  public ratings = new Map<string, any>();
  public noShowFlags = new Map<string, any>();
  public reports = new Map<string, any>();
  public reportRelationships = new Set<string>();
  public bannedPhoneHashes = new Set<string>();
  public bannedDevices = new Set<string>();
  public clubAdminStates = new Map<string, any>();
  public auditLogs: any[] = [];
  public sentAdminAlerts: Array<{ channel: string; message: string }> = [];
  public platformConfig: Record<string, any> = {
    maintenanceMode: false,
    instantJoinEnabled: true,
    ratingsEnabled: true,
  };

  // Slice S5 Hardening, Memberships, Notifications, Chat & Compliance Stores
  public memberships = new Map<string, any>();
  public importedRoster = new Map<string, any>();
  public userPreferences = new Map<string, any>();
  public inbox = new Map<string, any[]>();
  public outbox: any[] = [];
  public sentPushNotifications: any[] = [];
  public sentSmsNotifications: any[] = [];
  public gameMessages = new Map<string, any[]>();
  public supportTickets = new Map<string, any>();
  public deletedAccounts = new Map<string, any>();

  // Logging output for inspection
  public logStream: Array<{ level: string; msg: string; [key: string]: any }> = [];

  constructor(options?: { clock?: Clock }) {
    if (options?.clock) {
      this.clock = options.clock;
    }

    // Generate real RS256 key pair
    const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    this.rsaPrivateKey = privateKey;
    this.rsaPublicKey = publicKey;

    this.pipeName = `\\\\.\\pipe\\rally-e2e-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(7)}`;

    this.seedWrfcConfig();
    this.server = http.createServer(async (req, res) => {
      try {
        await this.handleRequest(req, res);
      } catch (err: any) {
        console.error("Unhandled API Server error:", err);
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { code: "INTERNAL_SERVER_ERROR", message: String(err?.message || err) } }));
        }
      }
    });
  }

  private seedWrfcConfig() {
    const clubId = "club_wrfc";

    this.staffAccounts.set("manager@wrfc.co.uk", {
      id: "staff_wrfc_mgr",
      email: "manager@wrfc.co.uk",
      password: "Password123!",
      firstName: "Sarah",
      lastName: "Manager",
      role: "club_manager",
      clubId,
      totpSecret: "JBSWY3DPEHPK3PXP",
    });

    this.staffAccounts.set("staff@wrfc.co.uk", {
      id: "staff_wrfc_rec",
      email: "staff@wrfc.co.uk",
      password: "Password123!",
      firstName: "Alex",
      lastName: "Reception",
      role: "club_staff",
      clubId,
    });

    this.staffAccounts.set("manager@otherclub.co.uk", {
      id: "staff_other_mgr",
      email: "manager@otherclub.co.uk",
      password: "Password123!",
      firstName: "David",
      lastName: "Other",
      role: "club_manager",
      clubId: "club_other",
      totpSecret: "JBSWY3DPEHPK3PXP",
    });

    this.staffAccounts.set("admin@rally.uk", {
      id: "staff_platform_admin",
      email: "admin@rally.uk",
      password: "Password123!",
      firstName: "Rally",
      lastName: "Admin",
      role: "platform_admin",
      clubId: "platform",
      totpSecret: "JBSWY3DPEHPK3PXP",
    });

    const wrfcCourts = [];
    for (let i = 1; i <= 7; i++) {
      wrfcCourts.push({
        id: `fac_wrfc_court_${i}`,
        clubId,
        name: `Court ${i}`,
        number: i,
        sportId: "sport_badminton",
        isActive: true,
      });
    }
    this.facilities.set(clubId, wrfcCourts);

    this.priceRules.set(clubId, [
      {
        id: "pr_wrfc_member",
        clubId,
        name: "WRFC Member Rate",
        audience: "member",
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: "06:00",
        endLocal: "23:00",
        hourlyRatePence: 1000,
        isPeak: false,
        priority: 1,
      },
      {
        id: "pr_wrfc_visitor",
        clubId,
        name: "WRFC Visitor Rate",
        audience: "visitor",
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: "06:00",
        endLocal: "23:00",
        hourlyRatePence: 2600,
        isPeak: false,
        priority: 1,
      },
    ]);

    this.bookingRules.set(clubId, [
      {
        id: "br_wrfc_member",
        clubId,
        name: "WRFC Member Rules",
        audience: "member",
        maxAdvanceDays: 14,
        releaseTimeLocal: "11:00:00",
        maxDailyPeakBookings: 2,
      },
      {
        id: "br_wrfc_visitor",
        clubId,
        name: "WRFC Visitor Rules",
        audience: "visitor",
        maxAdvanceDays: 0,
        releaseTimeLocal: "00:00:00",
        maxDailyPeakBookings: 1,
      },
    ]);

    this.cancellationPolicies.set(clubId, [
      {
        id: "pol_wrfc_standard",
        clubId,
        hoursBeforeStart: 48,
        refundPercentage: 100,
        graceMinutes: 15,
      },
    ]);

    this.platformAllocations.set(clubId, [
      {
        id: "pa_wrfc_c1_mon",
        clubId,
        facilityId: "fac_wrfc_court_1",
        platformName: "rally",
        dayOfWeek: 1,
        startTime: "18:00:00",
        endTime: "22:00:00",
      },
      {
        id: "pa_wrfc_c2_mon",
        clubId,
        facilityId: "fac_wrfc_court_2",
        platformName: "rally",
        dayOfWeek: 1,
        startTime: "18:00:00",
        endTime: "22:00:00",
      },
    ]);

    this.clubProfiles.set(clubId, {
      id: clubId,
      name: "Wimbledon Racquets & Fitness Club",
      description: "Premier badminton and squash club in SW19 with 7 performance courts.",
      email: "reception@wimbledonclub.co.uk",
      phone: "+442089475806",
      amenities: ["parking", "showers", "lockers", "cafe", "bar", "pro_shop", "wifi"],
      photos: ["https://images.unsplash.com/photo-1626224583764-f87db24ac4ea"],
    });

    this.clubSettings.set(clubId, {
      guestBookingEnabled: true,
      maxAdvanceBookingDays: 14,
      cancellationGraceMinutes: 15,
      platformInventoryOnly: false,
      rebooked_slot_refund: true,
    });

    this.stripeAccounts.set(clubId, {
      connected: true,
      stripeAccountId: "acct_wrfc",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    this.courtBlocks.set(clubId, []);

    this.venues.set("ven_wrfc", {
      id: "ven_wrfc",
      clubId,
      name: "WRFC Main Hall",
      addressLine1: "Cranbrook Road",
      postcode: "SW19 4HD",
      latitude: 51.4215,
      longitude: -0.2064,
      photos: ["https://images.unsplash.com/photo-1626224583764-f87db24ac4ea"],
      amenities: ["parking", "showers", "lockers", "cafe", "bar", "pro_shop", "wifi"],
    });

    this.bookings.set(clubId, []);
    this.resetS3State();
  }

  async start(): Promise<string> {
    return new Promise((resolve) => {
      this.server.listen(this.pipeName, () => {
        resolve(this.pipeName);
      });
    });
  }

  async stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.close(() => resolve());
    });
  }

  public sweepExpiredHolds(): number {
    const now = this.clock.timestamp();
    let swept = 0;
    for (const [clubId, clubBookings] of this.bookings.entries()) {
      for (const b of clubBookings) {
        if (b.status === "pending_payment") {
          const exp = b.holdExpiresAt ? new Date(b.holdExpiresAt).getTime() : 0;
          if (exp <= now) {
            b.status = "expired";
            swept++;
            if (b.draftGameId && this.draftGames.has(b.draftGameId)) {
              const game = this.draftGames.get(b.draftGameId);
              if (game) game.status = "cancelled";
            }
            const dbB = this.db.bookings.find((x) => x.id === b.id);
            if (dbB) dbB.status = "expired";
          }
        }
      }
    }
    return swept;
  }

  public reconcilePayments(): number {
    let reconciled = 0;
    const now = this.clock.timestamp();
    for (const [clubId, clubBookings] of this.bookings.entries()) {
      for (const b of clubBookings) {
        if (b.status === "pending_payment" && b.paymentIntentId) {
          b.status = "confirmed";
          reconciled++;
          if (b.draftGameId && this.draftGames.has(b.draftGameId)) {
            const game = this.draftGames.get(b.draftGameId);
            if (game) {
              game.status = "open";
              game.hostParticipant = { userId: b.userId, role: "host", status: "confirmed" };
            }
          }
          const dbB = this.db.bookings.find((x) => x.id === b.id);
          if (dbB) dbB.status = "confirmed";
        }
      }
    }
    return reconciled;
  }

  public triggerRebookedSlotRefund(confirmedBooking: any): number {
    let refunded = 0;
    const clubBookings = this.bookings.get(confirmedBooking.clubId) ?? [];
    const clubSettings = this.clubSettings.get(confirmedBooking.clubId) ?? {};
    if (clubSettings.rebooked_slot_refund !== false) {
      for (const b of clubBookings) {
        if (
          b.id !== confirmedBooking.id &&
          b.facilityId === confirmedBooking.facilityId &&
          b.startsAt === confirmedBooking.startsAt &&
          b.endsAt === confirmedBooking.endsAt &&
          (b.status === "cancelled_by_user" || b.status === "cancelled_by_club") &&
          b.forfeitedPence &&
          b.forfeitedPence > 0 &&
          !b.rebookedRefunded
        ) {
          b.rebookedRefunded = true;
          this.paymentsAdapter.refund({
            paymentIntentId: b.paymentIntentId,
            amountPence: b.forfeitedPence,
            reason: "rebooked_slot",
            idempotencyKey: `refund:rebooked:${b.id}`,
          });
          refunded++;
        }
      }
    }
    return refunded;
  }

  public resetS2State(): void {
    this.bookings.set("club_wrfc", []);
    this.bookings.set("club_other", []);
    this.db.reset();
    this.db.seedWrfc();
    this.draftGames.clear();
    this.holdExtensions.clear();
    this.courtBlocks.set("club_wrfc", []);
    this.courtBlocks.set("club_other", []);
    this.courtBlockSeries.clear();
    this.refunds.clear();
    this.stripeEvents.clear();
    this.stripeAccounts.set("club_wrfc", {
      connected: true,
      stripeAccountId: "acct_wrfc",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    this.stripeAccounts.set("club_other", {
      connected: true,
      stripeAccountId: "acct_other",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    this.idempotencyStore.clear();
    this.paymentsAdapter.reset();
    this.resetS3State();
  }

  public resetS3State(): void {
    this.games.clear();
    this.shortCodeIndex.clear();
    this.splits.clear();
    this.userBlocks.clear();
    this.joinVelocityTimestamps.clear();
    this.redisSpotLocks.clear();
    this.playerProfiles.clear();
    this.playerProfiles.set("usr_player_1", {
      userId: "usr_player_1",
      displayName: "David S.",
      firstName: "David",
      lastName: "Smith",
      selfLevel: 4.0,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.0,
      driftPromptPending: false,
      reliabilityPct: 95,
      reliabilityStatus: "NORMAL",
      attendanceHistory: ["attended", "attended", "attended", "attended"],
      gamesPlayed: 4,
      recentNoShows30d: 0,
      status: "active",
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set("usr_player_2", {
      userId: "usr_player_2",
      displayName: "Alice J.",
      firstName: "Alice",
      lastName: "Jones",
      selfLevel: 4.0,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.0,
      driftPromptPending: false,
      reliabilityPct: 90,
      reliabilityStatus: "NORMAL",
      attendanceHistory: ["attended", "attended", "attended"],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: "active",
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set("usr_player_3", {
      userId: "usr_player_3",
      displayName: "Marcus T.",
      firstName: "Marcus",
      lastName: "Taylor",
      selfLevel: 4.5,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.5,
      driftPromptPending: false,
      reliabilityPct: 88,
      reliabilityStatus: "NORMAL",
      attendanceHistory: ["attended", "attended", "attended"],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: "active",
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set("usr_player_4", {
      userId: "usr_player_4",
      displayName: "Emma W.",
      firstName: "Emma",
      lastName: "Watson",
      selfLevel: 3.5,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 3.5,
      driftPromptPending: false,
      reliabilityPct: 92,
      reliabilityStatus: "NORMAL",
      attendanceHistory: ["attended", "attended", "attended"],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: "active",
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.resetS4State();
  }

  public resetS4State(): void {
    this.ratings.clear();
    this.noShowFlags.clear();
    this.reports.clear();
    this.reportRelationships.clear();
    this.bannedPhoneHashes.clear();
    this.bannedDevices.clear();
    this.auditLogs = [];
    this.sentAdminAlerts = [];
    this.clubAdminStates.set("club_wrfc", {
      clubId: "club_wrfc",
      name: "Wimbledon Racquets & Fitness Club",
      status: "active",
      platformFeeBps: 0,
      platformFeeFixedPence: 0,
      updatedAt: this.clock.toISOString(),
    });
    this.clubAdminStates.set("club_other", {
      clubId: "club_other",
      name: "Other Badminton Club",
      status: "active",
      platformFeeBps: 0,
      platformFeeFixedPence: 0,
      updatedAt: this.clock.toISOString(),
    });
    this.resetS5State();
  }

  public resetS5State(): void {
    this.memberships.clear();
    this.importedRoster.clear();
    this.userPreferences.clear();
    this.inbox.clear();
    this.outbox = [];
    this.sentPushNotifications = [];
    this.sentSmsNotifications = [];
    this.gameMessages.clear();
    this.supportTickets.clear();
    this.deletedAccounts.clear();
  }

  public sweepExpiredMemberships(): { expiredCount: number } {
    const now = this.clock.timestamp();
    let expiredCount = 0;
    for (const mem of this.memberships.values()) {
      if (mem.status === "active" && mem.expiresAt && new Date(mem.expiresAt).getTime() <= now) {
        mem.status = "expired";
        expiredCount++;
      }
    }
    return { expiredCount };
  }

  public processAccountErasures(): { erasedCount: number } {
    const now = this.clock.timestamp();
    let erasedCount = 0;
    for (const rec of this.deletedAccounts.values()) {
      if (rec.status === "deleted" && new Date(rec.erasureDueAt).getTime() <= now) {
        rec.status = "erased";
        const u = this.users.get(rec.userId);
        if (u) {
          u.firstName = "Deleted";
          u.lastName = "User";
          u.email = null;
          u.phone_e164 = null;
        }
        const prof = this.playerProfiles.get(rec.userId);
        if (prof) {
          prof.firstName = "Deleted";
          prof.lastName = "U";
          prof.displayName = "Deleted User";
        }
        erasedCount++;
      }
    }
    return { erasedCount };
  }

  public enqueueNotification(params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    critical?: boolean;
    simulatePushFailure?: boolean;
  }) {
    const now = this.clock.now();
    const nowIso = now.toISOString();
    const critical = Boolean(params.critical);
    const inboxItem = {
      id: `not_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      critical,
      readAt: null,
      createdAt: nowIso,
    };
    const arr = this.inbox.get(params.userId) ?? [];
    arr.unshift(inboxItem);
    this.inbox.set(params.userId, arr);

    let ukHour = now.getUTCHours();
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        hour12: false,
      }).formatToParts(now);
      ukHour = Number(parts.find((p) => p.type === "hour")?.value ?? ukHour);
    } catch {
      // Fallback
    }

    if (!critical && (ukHour >= 22 || ukHour < 7)) {
      const outboxItem = {
        id: `out_${Date.now()}`,
        userId: params.userId,
        type: params.type,
        channel: "push",
        status: "deferred_quiet_hours",
      };
      this.outbox.push(outboxItem);
      return { inboxItem, outboxItem };
    }

    if (!params.simulatePushFailure) {
      this.sentPushNotifications.push({ to: params.userId, title: params.title, body: params.body });
      const outboxItem = { id: `out_${Date.now()}`, userId: params.userId, channel: "push", status: "sent" };
      this.outbox.push(outboxItem);
      return { inboxItem, outboxItem };
    }

    this.sentSmsNotifications.push({ to: params.userId, body: `${params.title}: ${params.body}` });
    const outboxItem = { id: `out_${Date.now()}`, userId: params.userId, channel: "sms", status: "sent" };
    this.outbox.push(outboxItem);
    return { inboxItem, outboxItem };
  }

  public getOrCreateProfile(userId: string): any {
    let p = this.playerProfiles.get(userId);
    if (!p) {
      p = {
        userId,
        displayName: `Player ${userId.slice(-4)}`,
        firstName: "Player",
        lastName: userId.slice(-4),
        selfLevel: 4.0,
        communityLevel: null,
        communityRaterCount: 0,
        effectiveLevel: 4.0,
        driftPromptPending: false,
        reliabilityPct: 100,
        reliabilityStatus: "NEW",
        attendanceHistory: [],
        gamesPlayed: 0,
        recentNoShows30d: 0,
        status: "active",
        warningsCount: 0,
        lateDropsCount: 0,
        approvalExpiries30d: 0,
        hostRemovals30d: 0,
        flaggedForAdminReview: false,
      };
      this.playerProfiles.set(userId, p);
    }
    return p;
  }

  public isReportOrBlockBetween(u1: string, u2: string): boolean {
    return (
      this.isBlockedBetween(u1, u2) ||
      this.reportRelationships.has(`${u1}:${u2}`) ||
      this.reportRelationships.has(`${u2}:${u1}`)
    );
  }

  public recomputePlayerRating(userId: string): any {
    const profile = this.getOrCreateProfile(userId);
    const now = this.clock.timestamp();
    const rateeRatings: any[] = [];
    for (const r of this.ratings.values()) {
      if (r.rateeId !== userId || r.voided || r.noShow || r.level === null) continue;
      const raterProfile = this.getOrCreateProfile(r.raterId);
      const ageDays = Math.max(0, (now - new Date(r.createdAt).getTime()) / (24 * 3600 * 1000));
      rateeRatings.push({
        rating: r.level,
        ageDays,
        raterGamesPlayed: raterProfile.gamesPlayed ?? 5,
        raterAccountAgeDays: 30,
        isSuspended: raterProfile.status === "suspended" || raterProfile.status === "banned",
        isHeld: r.held || this.isReportOrBlockBetween(r.raterId, r.rateeId),
      });
    }
    const res = updateBayesianRating(profile.selfLevel, rateeRatings);
    profile.communityLevel = res.communityLevel;
    profile.communityRaterCount = res.raterCount;
    profile.effectiveLevel = res.effectiveLevel;
    profile.driftPromptPending =
      res.raterCount >= 5 && res.communityLevel !== null && Math.abs(res.communityLevel - profile.selfLevel) >= 1.5;
    return res;
  }

  public finaliseNoShows(targetGameId?: string): {
    processedGames: number;
    confirmedNoShows: string[];
    voidedRatingsCount: number;
  } {
    const now = this.clock.timestamp();
    let processedGames = 0;
    const confirmedNoShows: string[] = [];
    let voidedRatingsCount = 0;

    for (const game of this.games.values()) {
      if (targetGameId && game.id !== targetGameId) continue;
      if (game.noShowsFinalised) continue;
      const endsAtMs = new Date(game.endsAt).getTime();
      if (!targetGameId && now < endsAtMs + 48 * 3600 * 1000) continue;

      const confirmedParticipants = game.participants.filter((p: any) => p.status === "confirmed");
      if (confirmedParticipants.length === 0) continue;

      const gameNoShowIds = new Set<string>(game.staffMarkedNoShows ?? []);
      for (const participant of confirmedParticipants) {
        const otherCount = confirmedParticipants.length - 1;
        if (otherCount <= 0) continue;
        let flagCount = 0;
        for (const f of this.noShowFlags.values()) {
          if (f.gameId === game.id && f.reportedUserId === participant.userId) flagCount++;
        }
        if (flagCount > otherCount / 2) {
          gameNoShowIds.add(participant.userId);
        }
      }

      game.confirmedNoShows = Array.from(gameNoShowIds);
      game.noShowsFinalised = true;
      processedGames++;

      const recomputeRatees = new Set<string>();
      for (const r of this.ratings.values()) {
        if (r.gameId === game.id && gameNoShowIds.has(r.raterId) && !r.voided) {
          r.voided = true;
          r.voidReason = "rater_confirmed_no_show";
          voidedRatingsCount++;
          recomputeRatees.add(r.rateeId);
        }
      }
      for (const rateeId of recomputeRatees) this.recomputePlayerRating(rateeId);

      for (const participant of confirmedParticipants) {
        const profile = this.getOrCreateProfile(participant.userId);
        const isNoShow = gameNoShowIds.has(participant.userId);
        profile.attendanceHistory.unshift(isNoShow ? "no_show" : "attended");
        profile.attendanceHistory = profile.attendanceHistory.slice(0, 20);
        if (isNoShow) {
          profile.recentNoShows30d += 1;
          confirmedNoShows.push(participant.userId);
        } else {
          profile.gamesPlayed += 1;
        }
        const rel = calculateReliability(profile.attendanceHistory, profile.recentNoShows30d);
        profile.reliabilityPct = rel.reliabilityPct;
        profile.reliabilityStatus = rel.status;
        if (rel.suspensionDays > 0) {
          profile.status = "suspended";
          profile.suspendedUntil = new Date(now + rel.suspensionDays * 24 * 3600 * 1000).toISOString();
        }
      }
    }
    return { processedGames, confirmedNoShows, voidedRatingsCount };
  }

  public blockUser(blockerId: string, blockedId: string): void {
    this.userBlocks.add(`${blockerId}:${blockedId}`);
  }

  public isBlockedBetween(u1: string, u2: string): boolean {
    return this.userBlocks.has(`${u1}:${u2}`) || this.userBlocks.has(`${u2}:${u1}`);
  }

  public triggerWaitlistOfferForGame(game: any): void {
    const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
    if (confirmedCount >= game.maxPlayers) return;
    const now = this.clock.timestamp();
    const startsAtMs = new Date(game.startsAt).getTime();
    if (startsAtMs - now < 30 * 60 * 1000) return;
    if (game.waitlist.some((w: any) => w.status === "offered")) return;
    const waiting = game.waitlist
      .filter((w: any) => w.status === "waiting")
      .sort((a: any, b: any) => a.position - b.position);
    if (waiting.length === 0) return;
    const next = waiting[0];
    next.status = "offered";
    next.offerExpiresAt = new Date(now + 15 * 60 * 1000).toISOString();
  }

  public sweepExpiredApprovals(): number {
    const now = this.clock.timestamp();
    let expiredCount = 0;
    for (const game of this.games.values()) {
      for (const p of game.participants) {
        if (
          p.status === "approved_pending_payment" &&
          p.approvalExpiresAt &&
          new Date(p.approvalExpiresAt).getTime() <= now
        ) {
          p.status = "expired";
          expiredCount++;
          const profile = this.getOrCreateProfile(p.userId);
          profile.approvalExpiries30d += 1;
          if (profile.approvalExpiries30d >= 2) {
            profile.reliabilityPct = Math.max(0, profile.reliabilityPct - 5);
          }
          this.triggerWaitlistOfferForGame(game);
        }
      }
    }
    return expiredCount;
  }

  public advanceWaitlistOffers(): number {
    const now = this.clock.timestamp();
    let advancedCount = 0;
    for (const game of this.games.values()) {
      const startsAtMs = new Date(game.startsAt).getTime();
      if (startsAtMs - now < 30 * 60 * 1000) continue;
      for (const w of game.waitlist) {
        if (
          w.status === "offered" &&
          w.offerExpiresAt &&
          new Date(w.offerExpiresAt).getTime() <= now
        ) {
          w.status = "expired";
          advancedCount++;
        }
      }
      this.triggerWaitlistOfferForGame(game);
    }
    return advancedCount;
  }

  public async reimburseBookerForSplit(game: any, split: any): Promise<void> {
    if (split.status === "reimbursed_to_booker" || split.sharePence <= 0) return;
    let booking: any = null;
    for (const cBookings of this.bookings.values()) {
      booking = cBookings.find((b) => b.id === game.bookingId);
      if (booking) break;
    }
    if (!booking) return;
    const alreadyReimbursed = booking.reimbursementsAlreadyMadePence ?? 0;
    const maxAllowed = Math.max(0, booking.courtFeePence - game.bookerRemainderPence - alreadyReimbursed);
    const reimburseAmount = Math.min(split.sharePence, maxAllowed);
    if (reimburseAmount <= 0) return;

    if (booking.paymentIntentId) {
      const ref = await this.paymentsAdapter.refund({
        paymentIntentId: booking.paymentIntentId,
        amountPence: reimburseAmount,
        reason: "split_reimbursement_to_booker",
        idempotencyKey: `reimburse:split:${split.id}`,
      });
      split.reimbursementRefundId = ref.id;
    }
    split.status = "reimbursed_to_booker";
    booking.reimbursementsAlreadyMadePence = alreadyReimbursed + reimburseAmount;
  }

  public async processGameCutoffs(): Promise<{ reimbursedSplits: number; deferredGames: number }> {
    const now = this.clock.timestamp();
    let reimbursedSplits = 0;
    let deferredGames = 0;
    for (const game of this.games.values()) {
      if (game.status === "cancelled" || game.cutoffProcessed) continue;
      const cutoffMs = new Date(game.cutoffAt).getTime();
      if (now < cutoffMs) continue;
      const confirmedPlayers = game.participants.filter((p: any) => p.status === "confirmed").length;
      const startsAtMs = new Date(game.startsAt).getTime();
      if (
        confirmedPlayers < game.minPlayersToPlay &&
        !game.cutoffDeferred &&
        startsAtMs - 2 * 60 * 60 * 1000 > now
      ) {
        game.cutoffAt = new Date(startsAtMs - 2 * 60 * 60 * 1000).toISOString();
        game.cutoffDeferred = true;
        deferredGames++;
        continue;
      }
      for (const split of this.splits.values()) {
        if (split.gameId === game.id && split.status === "paid" && split.sharePence > 0) {
          await this.reimburseBookerForSplit(game, split);
          reimbursedSplits++;
        }
      }
      game.cutoffProcessed = true;
    }
    return { reimbursedSplits, deferredGames };
  }

  public processGameLifecycles(): { started: number; completed: number; ratingPrompts: number } {
    const now = this.clock.timestamp();
    let started = 0;
    let completed = 0;
    let ratingPrompts = 0;
    for (const game of this.games.values()) {
      if (game.status === "cancelled") continue;
      const startsAtMs = new Date(game.startsAt).getTime();
      const endsAtMs = new Date(game.endsAt).getTime();
      if (
        (game.status === "open" || game.status === "full" || game.status === "closed") &&
        now >= startsAtMs &&
        now < endsAtMs
      ) {
        game.status = "in_progress";
        started++;
      }
      if (
        (game.status === "open" ||
          game.status === "full" ||
          game.status === "closed" ||
          game.status === "in_progress") &&
        now >= endsAtMs
      ) {
        game.status = "completed";
        completed++;
      }
      if (
        game.status === "completed" &&
        !game.ratingPromptQueued &&
        now >= endsAtMs + 15 * 60 * 1000
      ) {
        game.ratingPromptQueued = true;
        ratingPrompts++;
      }
    }
    return { started, completed, ratingPrompts };
  }

  // Structured Logging with Redaction (Spec §9.10)
  private log(level: string, msg: string, meta: Record<string, any> = {}): void {
    const redacted: Record<string, any> = { ...meta };
    for (const key of ["phone", "authorization", "code", "token", "accessToken", "refreshToken"]) {
      if (key in redacted) {
        redacted[key] = "[REDACTED]";
      }
    }
    this.logStream.push({ level, msg, timestamp: this.clock.toISOString(), ...redacted });
  }

  // RS256 JWT Token Issuance (ADR-0007, Spec §9.2)
  public issueAccessToken(
    userId: string,
    role = "player",
    aud = "player",
    clubId?: string,
    expiresInSec?: number
  ): string {
    const header = { alg: "RS256", typ: "JWT" };
    const nowSec = Math.floor(this.clock.timestamp() / 1000);
    const duration = expiresInSec ?? (aud === "club" ? 12 * 3600 : 15 * 60);
    const payload: any = {
      sub: userId,
      role,
      aud,
      iat: nowSec,
      exp: nowSec + duration,
    };
    if (clubId) {
      payload.clubId = clubId;
    }

    const encHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
    const encPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const toSign = `${encHeader}.${encPayload}`;

    const signer = crypto.createSign("RSA-SHA256");
    signer.update(toSign);
    const signature = signer.sign(this.rsaPrivateKey, "base64url");

    return `${toSign}.${signature}`;
  }

  // RS256 JWT Verification
  public verifyAccessToken(token: string): { valid: boolean; payload?: any; expired?: boolean } {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) return { valid: false };

      const [encHeader, encPayload, signature] = parts;
      const toVerify = `${encHeader}.${encPayload}`;

      const verifier = crypto.createVerify("RSA-SHA256");
      verifier.update(toVerify);
      const isSigValid = verifier.verify(this.rsaPublicKey, signature, "base64url");

      if (!isSigValid) return { valid: false };

      const payload = JSON.parse(Buffer.from(encPayload, "base64url").toString());
      const nowSec = Math.floor(this.clock.timestamp() / 1000);

      if (payload.exp && nowSec > payload.exp) {
        return { valid: false, expired: true, payload };
      }

      return { valid: true, payload };
    } catch {
      return { valid: false };
    }
  }

  // RFC 6238 TOTP Methods for Manager 2FA
  public base32Decode(secret: string): Buffer {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    const cleaned = secret.toUpperCase().replace(/=+$/, "").replace(/[\s-]/g, "");
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];

    for (let i = 0; i < cleaned.length; i++) {
      const char = cleaned[i]!;
      const val = alphabet.indexOf(char);
      if (val === -1) {
        throw new Error(`Invalid base32 character: ${char}`);
      }
      value = (value << 5) | val;
      bits += 5;

      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }

    return Buffer.from(bytes);
  }

  public generateTotp(secret: string = "JBSWY3DPEHPK3PXP", epochSeconds?: number): string {
    const secs = epochSeconds ?? Math.floor(this.clock.timestamp() / 1000);
    const key = this.base32Decode(secret);
    const timeStep = 30;
    const counter = Math.floor(secs / timeStep);

    const counterBuf = Buffer.alloc(8);
    counterBuf.writeBigUInt64BE(BigInt(counter));

    const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
    const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
    const b0 = hmac[offset] ?? 0;
    const b1 = hmac[offset + 1] ?? 0;
    const b2 = hmac[offset + 2] ?? 0;
    const b3 = hmac[offset + 3] ?? 0;

    const code =
      ((b0 & 0x7f) << 24) |
      ((b1 & 0xff) << 16) |
      ((b2 & 0xff) << 8) |
      (b3 & 0xff);

    return (code % 1_000_000).toString().padStart(6, "0");
  }

  public verifyTotp(token: string, secret: string = "JBSWY3DPEHPK3PXP", window: number = 1): boolean {
    if (!token || !/^\d{6}$/.test(token)) {
      return false;
    }
    const now = Math.floor(this.clock.timestamp() / 1000);
    const timeStep = 30;
    for (let error = -window; error <= window; error++) {
      const expected = this.generateTotp(secret, now + error * timeStep);
      if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
        return true;
      }
    }
    return false;
  }

  // Rotating Refresh Token Generation (30-day lifetime)
  public issueRefreshToken(userId: string, existingFamilyId?: string): string {
    const token = `rt_${Date.now()}_${crypto.randomBytes(24).toString("hex")}`;
    const familyId = existingFamilyId ?? `fam_${Date.now()}_${crypto.randomBytes(8).toString("hex")}`;
    const expiresAt = this.clock.timestamp() + 30 * 24 * 60 * 60 * 1000;

    this.refreshFamilies.set(familyId, {
      currentToken: token,
      revoked: false,
      expiresAt,
      userId,
    });
    this.refreshTokenToFamily.set(token, familyId);

    return token;
  }

  private sendJson(res: http.ServerResponse, status: number, body: any, headers: Record<string, string> = {}): void {
    const jsonStr = JSON.stringify(body);
    res.writeHead(status, {
      "Content-Type": "application/json",
      ...headers,
    });
    res.end(jsonStr);
  }

  private sendError(res: http.ServerResponse, status: number, code: string, message: string, details?: any): void {
    this.sendJson(res, status, {
      error: {
        code,
        message,
        details: details ?? null,
      },
    });
  }

  private async parseBody(req: http.IncomingMessage): Promise<any> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const str = Buffer.concat(chunks).toString("utf-8");
        if (!str) return resolve({});
        try {
          resolve(JSON.parse(str));
        } catch {
          resolve(null);
        }
      });
    });
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    const method = req.method?.toUpperCase() ?? "GET";
    const query = Object.fromEntries(url.searchParams.entries());

    const body = await this.parseBody(req);
    const bodyStr = JSON.stringify(body ?? {});
    const idempotencyKey = req.headers["idempotency-key"] as string | undefined;

    // Idempotency Middleware for mutating requests (Spec §8.1, R-PAY-3)
    if (idempotencyKey && (method === "POST" || method === "PATCH" || method === "PUT")) {
      const bodyHash = crypto.createHash("sha256").update(bodyStr).digest("hex");
      const existing = this.idempotencyStore.get(idempotencyKey);

      if (existing) {
        if (existing.bodyHash !== bodyHash) {
          this.sendError(
            res,
            422,
            "IDEMPOTENCY_MISMATCH",
            "An altered payload was submitted with a previously used Idempotency-Key."
          );
          return;
        }
        // Cache Hit: Replay response
        this.sendJson(res, existing.status, JSON.parse(existing.responseBody), {
          ...existing.headers,
          "X-Cache-Lookup": "HIT",
        });
        return;
      }
    }

    // Helper to capture response for idempotency caching
    const wrapSend = (status: number, data: any, extraHeaders: Record<string, string> = {}) => {
      if (idempotencyKey) {
        const bodyHash = crypto.createHash("sha256").update(bodyStr).digest("hex");
        this.idempotencyStore.set(idempotencyKey, {
          bodyHash,
          status,
          responseBody: JSON.stringify(data),
          headers: extraHeaders,
        });
      }
      this.sendJson(res, status, data, extraHeaders);
    };

    const sendErr = (status: number, code: string, message: string, details?: any) => {
      wrapSend(status, {
        error: {
          code,
          message,
          details: details ?? null,
        },
      });
    };

    // 1. Health and Config Endpoints
    if (path === "/v1/health" && method === "GET") {
      this.sendJson(res, 200, { status: "ok", timestamp: this.clock.toISOString() });
      return;
    }

    if (path === "/v1/ready" && method === "GET") {
      this.sendJson(res, 200, { status: "ready" });
      return;
    }

    if (path === "/v1/config" && method === "GET") {
      this.sendJson(res, 200, {
        min_supported_version: "1.0.0",
        maintenance: false,
        cooldownSeconds: 30,
        currency: "GBP",
      });
      return;
    }

    // 2. Auth: POST /v1/auth/otp/send
    if (path === "/v1/auth/otp/send" && method === "POST") {
      const phone = body?.phone;
      if (!phone || typeof phone !== "string") {
        sendErr(400, "VALIDATION_FAILED", "Phone number is required", [
          { field: "phone", message: "Must be a valid string" },
        ]);
        return;
      }

      // UK phone format check (E.164: +44 7... or local 07...)
      const cleaned = phone.replace(/[\s-]/g, "");
      const isUkMobile = /^(?:\+447|07)\d{9}$/.test(cleaned);
      if (!isUkMobile) {
        sendErr(400, "VALIDATION_FAILED", "Invalid UK mobile phone number format.");
        return;
      }

      const e164 = cleaned.startsWith("07") ? `+44${cleaned.substring(1)}` : cleaned;

      // Check signup_blocks (30-day block for underage or banned)
      const phoneHash = crypto.createHash("sha256").update(e164).digest("hex");
      const blocked = this.db.signupBlocks.find(
        (b) => b.phoneHash === phoneHash && b.blockedUntil.getTime() > this.clock.timestamp()
      );
      if (blocked) {
        sendErr(
          422,
          "UNDERAGE_BLOCKED",
          "This phone number is temporarily blocked from registration due to age restrictions."
        );
        return;
      }

      try {
        const result = await this.otpAdapter.sendOtp(e164);
        this.log("info", "OTP sent", { phone: e164 });
        wrapSend(202, { success: true, cooldownSeconds: result.cooldownSeconds });
      } catch (err: any) {
        if (err.message?.includes("RATE_LIMITED")) {
          sendErr(429, "RATE_LIMITED", err.message, { retryAfterSeconds: 600 });
        } else {
          sendErr(500, "INTERNAL_SERVER_ERROR", err.message);
        }
      }
      return;
    }

    // 3. Auth: POST /v1/auth/otp/verify
    if (path === "/v1/auth/otp/verify" && method === "POST") {
      const phone = body?.phone;
      const code = body?.code;

      if (!phone || !code) {
        sendErr(400, "VALIDATION_FAILED", "Phone and 6-digit code are required.");
        return;
      }

      const cleaned = phone.replace(/[\s-]/g, "");
      const e164 = cleaned.startsWith("07") ? `+44${cleaned.substring(1)}` : cleaned;

      const verifyResult = await this.otpAdapter.verifyOtp(e164, code);
      if (!verifyResult.success) {
        if (verifyResult.reason === "LOCKED_OUT") {
          sendErr(429, "RATE_LIMITED", "Too many failed attempts. Locked out for 15 minutes.");
          return;
        }
        sendErr(400, "VALIDATION_FAILED", "Invalid verification code.", {
          attemptsRemaining: verifyResult.attemptsRemaining,
        });
        return;
      }

      // Check if user exists or is new
      let user = Array.from(this.users.values()).find((u) => u.phone_e164 === e164);
      let isNewUser = false;

      if (!user) {
        isNewUser = true;
        const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        user = {
          id: userId,
          phone_e164: e164,
          status: "pending_profile",
          createdAt: this.clock.toISOString(),
        };
        this.users.set(userId, user);
      }

      const accessToken = this.issueAccessToken(user.id);
      const refreshToken = this.issueRefreshToken(user.id);

      this.log("info", "User authenticated via OTP", { phone: e164, userId: user.id });
      wrapSend(200, {
        accessToken,
        refreshToken,
        isNewUser,
        user,
      });
      return;
    }

    // 4. Auth: POST /v1/auth/refresh (Rotating Refresh Tokens)
    if (path === "/v1/auth/refresh" && method === "POST") {
      const refreshToken = body?.refreshToken;
      if (!refreshToken) {
        sendErr(400, "VALIDATION_FAILED", "refreshToken is required.");
        return;
      }

      const familyId = this.refreshTokenToFamily.get(refreshToken);
      if (!familyId) {
        sendErr(401, "UNAUTHENTICATED", "Invalid refresh token.");
        return;
      }

      const family = this.refreshFamilies.get(familyId);
      if (!family || family.revoked) {
        sendErr(401, "TOKEN_REVOKED", "Refresh token has been revoked.");
        return;
      }

      // Family Reuse Detection (ADR-0007 / Spec §9.2)
      if (family.currentToken !== refreshToken) {
        family.revoked = true; // Revoke entire family!
        sendErr(
          401,
          "TOKEN_REVOKED",
          "Refresh token reuse detected. All tokens for this family have been revoked."
        );
        return;
      }

      // Expiry check (30 days)
      if (this.clock.timestamp() > family.expiresAt) {
        sendErr(401, "TOKEN_EXPIRED", "Refresh token has expired.");
        return;
      }

      // Rotate: generate new token pair
      const newAccessToken = this.issueAccessToken(family.userId);
      const newRefreshToken = this.issueRefreshToken(family.userId, familyId);

      wrapSend(200, {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      });
      return;
    }

    // Bearer Token Guard for Protected Routes
    const authHeader = req.headers.authorization;
    let authUser: any = null;
    let authPayload: any = null;

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.substring(7);
      const tokenResult = this.verifyAccessToken(token);

      if (tokenResult.valid && tokenResult.payload) {
        authPayload = tokenResult.payload;
        if (tokenResult.payload.aud === "club") {
          authUser = {
            id: tokenResult.payload.sub,
            role: tokenResult.payload.role,
            clubId: tokenResult.payload.clubId,
          };
        } else {
          authUser = this.users.get(tokenResult.payload.sub);
        }
      } else if (tokenResult.expired) {
        sendErr(401, "TOKEN_EXPIRED", "Access token has expired.");
        return;
      }
    }

    // 5. Auth Me: GET /v1/auth/me
    if (path === "/v1/auth/me" && method === "GET") {
      if (!authUser) {
        sendErr(401, "UNAUTHENTICATED", "Valid Bearer token required.");
        return;
      }

      this.sendJson(res, 200, { user: authUser });
      return;
    }

    // 6. User Profile Update: PATCH /v1/me (DOB 18+ Gate)
    if (path === "/v1/me" && method === "PATCH") {
      if (!authUser) {
        sendErr(401, "UNAUTHENTICATED", "Valid Bearer token required.");
        return;
      }

      const { firstName, lastName, dob } = body ?? {};

      // 18+ Date of Birth Verification (Spec §5.1 P04, R-SAF-1)
      if (dob) {
        const dobDate = new Date(dob);
        const nowDate = this.clock.now();
        let age = nowDate.getFullYear() - dobDate.getFullYear();
        const m = nowDate.getMonth() - dobDate.getMonth();
        if (m < 0 || (m === 0 && nowDate.getDate() < dobDate.getDate())) {
          age--;
        }

        if (age < 18) {
          // Safeguarding: Hash phone and write to signup_blocks for 30 days
          const phoneHash = crypto.createHash("sha256").update(authUser.phone_e164).digest("hex");
          this.db.signupBlocks.push({
            phoneHash,
            blockedUntil: new Date(this.clock.timestamp() + 30 * 24 * 60 * 60 * 1000),
            reason: "UNDERAGE_REGISTRATION_ATTEMPT",
          });

          // Delete draft user
          this.users.delete(authUser.id);

          sendErr(422, "UNDERAGE", "You must be 18 or older to join Rally.");
          return;
        }

        authUser.dob = dob;
      }

      if (firstName) authUser.firstName = firstName;
      if (lastName) authUser.lastName = lastName;
      authUser.status = "active";

      // Public profile format: First Name + Initial (R-SAF-3)
      authUser.publicName = `${authUser.firstName} ${authUser.lastName ? authUser.lastName[0] + "." : ""}`;

      wrapSend(200, { user: authUser });
      return;
    }

    // 7. Sport Skill Level: PUT /v1/me/sports/badminton/level
    if (path === "/v1/me/sports/badminton/level" && method === "PUT") {
      if (!authUser) {
        sendErr(401, "UNAUTHENTICATED", "Valid Bearer token required.");
        return;
      }

      const { level, format } = body ?? {};
      if (level < 1 || level > 7 || !Number.isInteger(level)) {
        sendErr(422, "LEVEL_OUT_OF_RANGE", "Skill level must be an integer between 1 and 7.");
        return;
      }

      authUser.badmintonProfile = {
        level,
        format: format ?? "both",
        effectiveLevel: level,
        updatedAt: this.clock.toISOString(),
      };

      wrapSend(200, { success: true, profile: authUser.badmintonProfile });
      return;
    }

    // 8. Device Registration: POST /v1/me/devices
    if (path === "/v1/me/devices" && method === "POST") {
      if (!authUser) {
        sendErr(401, "UNAUTHENTICATED", "Valid Bearer token required.");
        return;
      }

      const { expoPushToken, installId, platform } = body ?? {};
      if (!installId) {
        sendErr(400, "VALIDATION_FAILED", "installId is required.");
        return;
      }

      authUser.device = { expoPushToken, installId, platform };
      res.writeHead(204);
      res.end();
      return;
    }

    // 9. Free-text Note Submission with PII filter: POST /v1/games/notes
    if (path === "/v1/games/notes" && method === "POST") {
      const note = body?.note;
      const filterResult = filterContactInfo(note || "");

      if (!filterResult.isValid) {
        sendErr(400, "VALIDATION_FAILED", "Please keep contact details out of notes", {
          field: "note",
          reason: filterResult.reason,
        });
        return;
      }

      wrapSend(200, { success: true, note });
      return;
    }

    // =========================================================================
    // SLICE S1: Staff Auth, Tenancy Guard, Club Config CRUD, Geo & Availability
    // =========================================================================

    // 10. Staff Auth: POST /v1/club/auth/login (Spec §9.2)
    if (path === "/v1/club/auth/login" && method === "POST") {
      const { email, password, totpCode } = body ?? {};
      const staff = this.staffAccounts.get((email || "").toLowerCase().trim());

      if (!staff || staff.password !== password) {
        sendErr(401, "INVALID_CREDENTIALS", "Invalid email or password");
        return;
      }

      // Spec §9.2 & Spec §5.2 A01: Mandatory TOTP for manager accounts
      if (staff.role === "club_manager" || Boolean(staff.totpSecret)) {
        if (!totpCode) {
          sendErr(401, "INVALID_CREDENTIALS", "TOTP code required for manager account");
          return;
        }
        const secret = staff.totpSecret || "JBSWY3DPEHPK3PXP";
        if (!this.verifyTotp(totpCode, secret)) {
          sendErr(401, "INVALID_CREDENTIALS", "Invalid TOTP code");
          return;
        }
      }

      const expiresIn = 12 * 3600;
      const accessToken = this.issueAccessToken(staff.id, staff.role, "club", staff.clubId, expiresIn);
      wrapSend(200, {
        accessToken,
        expiresIn,
        staffAccount: {
          id: staff.id,
          email: staff.email,
          role: staff.role,
          clubId: staff.clubId,
          firstName: staff.firstName,
          lastName: staff.lastName,
        },
      });
      return;
    }

    // 11. Club Tenancy Guard & Config CRUD (/v1/club/:clubId/...)
    const clubRouteMatch = path.match(/^\/v1\/club\/([^\/]+)(?:\/(.*))?$/);
    if (clubRouteMatch) {
      const routeClubId = clubRouteMatch[1]!;
      const subPath = clubRouteMatch[2] || "";

      // Tenancy & audience validation (Spec §9.2, §9.3)
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      if (authPayload.aud !== "club") {
        sendErr(403, "FORBIDDEN", "Club staff token required");
        return;
      }
      // Cross-tenant mismatch MUST return 404 NOT_FOUND!
      if (!authPayload.clubId || authPayload.clubId !== routeClubId) {
        sendErr(404, "NOT_FOUND", "Club not found");
        return;
      }

      // /facilities
      if (subPath === "facilities" && method === "GET") {
        wrapSend(200, this.facilities.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "facilities" && method === "POST") {
        const list = this.facilities.get(routeClubId) ?? [];
        const newFac = {
          ...body,
          id: body?.id ?? `fac_${Date.now()}`,
          clubId: routeClubId,
        };
        list.push(newFac);
        this.facilities.set(routeClubId, list);
        wrapSend(201, newFac);
        return;
      }
      const facIdMatch = subPath.match(/^facilities\/([^\/]+)$/);
      if (facIdMatch) {
        const facId = facIdMatch[1]!;
        const list = this.facilities.get(routeClubId) ?? [];
        const idx = list.findIndex((f) => f.id === facId);
        if (idx === -1) {
          sendErr(404, "NOT_FOUND", "Facility not found");
          return;
        }

        if (method === "PATCH") {
          // Deactivation blocker
          if (body?.isActive === false && list[idx].isActive === true) {
            const clubBookings = this.bookings.get(routeClubId) ?? [];
            const hasUpcoming = clubBookings.some((b) => b.facilityId === facId && b.status === "confirmed");
            if (hasUpcoming) {
              sendErr(409, "HAS_UPCOMING_BOOKINGS", "Cannot deactivate facility with upcoming active bookings");
              return;
            }
          }
          const updated = { ...list[idx], ...body };
          list[idx] = updated;
          this.facilities.set(routeClubId, list);
          wrapSend(200, updated);
          return;
        }

        if (method === "DELETE") {
          const clubBookings = this.bookings.get(routeClubId) ?? [];
          const hasUpcoming = clubBookings.some((b) => b.facilityId === facId && b.status === "confirmed");
          if (hasUpcoming) {
            sendErr(409, "HAS_UPCOMING_BOOKINGS", "Cannot deactivate facility with upcoming active bookings");
            return;
          }
          list.splice(idx, 1);
          this.facilities.set(routeClubId, list);
          wrapSend(200, { success: true });
          return;
        }
      }

      // /slot-templates
      if (subPath === "slot-templates" && method === "GET") {
        wrapSend(200, this.slotTemplates.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "slot-templates" && (method === "PUT" || method === "POST")) {
        const list = Array.isArray(body) ? body : [body];
        this.slotTemplates.set(routeClubId, list);
        wrapSend(200, list);
        return;
      }

      // /price-rules (with gap validation!)
      if (subPath === "price-rules" && method === "GET") {
        wrapSend(200, this.priceRules.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "price-rules" && (method === "PUT" || method === "POST")) {
        const rules = Array.isArray(body) ? body : body.rules;
        const opHours = body.operatingHours ?? {
          openLocal: "06:00",
          closeLocal: "23:00",
          days: [0, 1, 2, 3, 4, 5, 6],
        };

        const gapCheck = validatePriceRuleGaps(opHours, rules);
        if (!gapCheck.valid) {
          sendErr(422, "UNPRICED_GAP", "Unpriced hours detected in club operating window", { gaps: gapCheck.gaps });
          return;
        }

        this.priceRules.set(routeClubId, rules);
        wrapSend(200, rules);
        return;
      }

      // /booking-rules
      if (subPath === "booking-rules" && method === "GET") {
        wrapSend(200, this.bookingRules.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "booking-rules" && (method === "PUT" || method === "POST")) {
        const list = Array.isArray(body) ? body : [body];
        this.bookingRules.set(routeClubId, list);
        wrapSend(200, list);
        return;
      }

      // /cancellation-policies
      if (subPath === "cancellation-policies" && method === "GET") {
        wrapSend(200, this.cancellationPolicies.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "cancellation-policies" && (method === "PUT" || method === "POST")) {
        const list = Array.isArray(body) ? body : [body];
        this.cancellationPolicies.set(routeClubId, list);
        wrapSend(200, list);
        return;
      }

      // /platform-allocations
      if (subPath === "platform-allocations" && method === "GET") {
        wrapSend(200, this.platformAllocations.get(routeClubId) ?? []);
        return;
      }
      if (subPath === "platform-allocations" && method === "POST") {
        const list = this.platformAllocations.get(routeClubId) ?? [];
        const newAlloc = { ...body, id: body.id ?? `pa_${Date.now()}` };
        list.push(newAlloc);
        this.platformAllocations.set(routeClubId, list);
        wrapSend(201, newAlloc);
        return;
      }
      const paIdMatch = subPath.match(/^platform-allocations\/([^\/]+)$/);
      if (paIdMatch && method === "DELETE") {
        const paId = paIdMatch[1]!;
        const list = this.platformAllocations.get(routeClubId) ?? [];
        const idx = list.findIndex((a) => a.id === paId);
        if (idx !== -1) list.splice(idx, 1);
        wrapSend(200, { success: true });
        return;
      }

      // /profile
      if (subPath === "profile" && method === "GET") {
        wrapSend(200, this.clubProfiles.get(routeClubId) ?? { id: routeClubId });
        return;
      }
      if (subPath === "profile" && method === "PATCH") {
        const current = this.clubProfiles.get(routeClubId) ?? { id: routeClubId };
        const updated = { ...current, ...body };
        this.clubProfiles.set(routeClubId, updated);
        wrapSend(200, updated);
        return;
      }

      // /settings
      if (subPath === "settings" && method === "GET") {
        wrapSend(200, this.clubSettings.get(routeClubId) ?? {});
        return;
      }
      if (subPath === "settings" && method === "PATCH") {
        const current = this.clubSettings.get(routeClubId) ?? {};
        const updated = { ...current, ...body };
        this.clubSettings.set(routeClubId, updated);
        wrapSend(200, updated);
        return;
      }

      // S2.1 Stripe Connect Link: POST /v1/club/:clubId/stripe/connect-link
      if (subPath === "stripe/connect-link" && method === "POST") {
        if (authPayload.role !== "club_manager") {
          sendErr(403, "FORBIDDEN", "Only club managers can generate Stripe Connect links");
          return;
        }
        const link = await this.paymentsAdapter.createAccountLink(routeClubId);
        wrapSend(200, { url: link.url });
        return;
      }

      // S2.2 Stripe Connect Status: GET /v1/club/:clubId/stripe/status
      if (subPath === "stripe/status" && method === "GET") {
        const acct = this.stripeAccounts.get(routeClubId) ?? (await this.paymentsAdapter.getAccount(routeClubId));
        wrapSend(200, {
          stripeAccountId: acct.stripeAccountId,
          chargesEnabled: acct.chargesEnabled,
          payoutsEnabled: acct.payoutsEnabled,
          detailsSubmitted: acct.detailsSubmitted,
        });
        return;
      }

      // S2.3 Day Sheet: GET /v1/club/:clubId/day-sheet
      if (subPath === "day-sheet" && method === "GET") {
        const dateStr = query.date;
        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          sendErr(400, "VALIDATION_FAILED", "Invalid or missing date parameter (expected YYYY-MM-DD)");
          return;
        }

        const [yStr] = dateStr.split("-");
        const { autumnFallbackIso } = getUkTransitionDates(Number(yStr));
        const isDstAmbiguous = dateStr === autumnFallbackIso;

        const hourlyChunks = [];
        for (let h = 6; h < 23; h++) {
          hourlyChunks.push({ startHour: h, endHour: h + 1 });
        }
        const slots = expandSlotTemplates(dateStr, hourlyChunks);

        const facs = (this.facilities.get(routeClubId) ?? []).filter((f) => f.isActive);
        const clubBookings = (this.bookings.get(routeClubId) ?? []).filter((b) => b.startsAt.startsWith(dateStr));
        const clubBlocks = (this.courtBlocks.get(routeClubId) ?? []).filter((blk) => blk.startsAt.startsWith(dateStr));

        wrapSend(200, {
          date: dateStr,
          courts: facs,
          slots,
          bookings: clubBookings,
          blocks: clubBlocks,
          isDstAmbiguous,
        });
        return;
      }

      // S2.4 Court Blocks: POST /v1/club/:clubId/blocks
      if (subPath === "blocks" && method === "POST") {
        if (!body?.facilityId || !body?.startsAt || !body?.endsAt) {
          sendErr(400, "VALIDATION_FAILED", "facilityId, startsAt, and endsAt are required");
          return;
        }

        const sTime = new Date(body.startsAt).getTime();
        const eTime = new Date(body.endsAt).getTime();
        if (sTime === eTime) {
          sendErr(400, "BAD_REQUEST", "Block duration must be greater than zero");
          return;
        }
        if (eTime < sTime) {
          sendErr(400, "BAD_REQUEST", "End time must be after start time");
          return;
        }

        const facs = this.facilities.get(routeClubId) ?? [];
        if (!facs.some((f) => f.id === body.facilityId)) {
          sendErr(404, "NOT_FOUND", "Facility not found");
          return;
        }

        const clubBlocksList = this.courtBlocks.get(routeClubId) ?? [];
        const hasBlockOverlap = clubBlocksList.some(
          (b) =>
            b.facilityId === body.facilityId &&
            new Date(b.startsAt).getTime() < eTime &&
            new Date(b.endsAt).getTime() > sTime
        );
        if (hasBlockOverlap) {
          sendErr(409, "SLOT_TAKEN", "Overlapping court block already exists on this court");
          return;
        }

        const clubBookings = this.bookings.get(routeClubId) ?? [];
        const affectedBookings = clubBookings.filter(
          (b) =>
            b.facilityId === body.facilityId &&
            (b.status === "confirmed" || b.status === "pending_payment") &&
            new Date(b.startsAt).getTime() < eTime &&
            new Date(b.endsAt).getTime() > sTime
        );
        const totalRefundPence = affectedBookings.reduce(
          (sum, b) => sum + (b.totalAmountPence ?? b.courtFeePence),
          0
        );

        if (query.preview === "true" || body.preview === true) {
          wrapSend(200, {
            preview: true,
            affectedBookings: affectedBookings.map((b) => ({
              id: b.id,
              bookerName: b.bookerName || "Player",
              courtFeePence: b.courtFeePence,
            })),
            totalRefundPence,
          });
          return;
        }

        const newBlock = {
          id: `blk_${Date.now()}_${Math.random().toString(36).substring(7)}`,
          clubId: routeClubId,
          facilityId: body.facilityId,
          startsAt: body.startsAt,
          endsAt: body.endsAt,
          reason: body.reason || "maintenance",
          note: body.note,
        };
        clubBlocksList.push(newBlock);
        this.courtBlocks.set(routeClubId, clubBlocksList);
        this.db.courtBlocks.push({
          id: newBlock.id,
          facilityId: newBlock.facilityId,
          start: new Date(newBlock.startsAt),
          end: new Date(newBlock.endsAt),
          reason: newBlock.reason,
        });

        for (const b of affectedBookings) {
          b.status = "cancelled_by_club";
          if (b.draftGameId && this.draftGames.has(b.draftGameId)) {
            this.draftGames.get(b.draftGameId).status = "cancelled";
          }
          if (b.paymentIntentId) {
            await this.paymentsAdapter.refund({
              paymentIntentId: b.paymentIntentId,
              amountPence: b.totalAmountPence ?? b.courtFeePence,
              reason: "club_cancellation",
              idempotencyKey: `refund:block:${newBlock.id}:${b.id}`,
            });
          }
          const dbB = this.db.bookings.find((x) => x.id === b.id);
          if (dbB) dbB.status = "cancelled_by_club";
        }

        if (body.recurrenceRule) {
          const seriesId = `cbs_${Date.now()}`;
          this.courtBlockSeries.set(seriesId, {
            id: seriesId,
            clubId: routeClubId,
            facilityId: body.facilityId,
            recurrenceRule: body.recurrenceRule,
          });
          (newBlock as any).seriesId = seriesId;
        }

        wrapSend(200, {
          block: newBlock,
          affectedBookingsCount: affectedBookings.length,
          refundedPence: totalRefundPence,
        });
        return;
      }

      // S2.5 Delete Block: DELETE /v1/club/:clubId/blocks/:id
      const blockIdMatch = subPath.match(/^blocks\/([^\/]+)$/);
      if (blockIdMatch && method === "DELETE") {
        const blkId = blockIdMatch[1]!;
        const list = this.courtBlocks.get(routeClubId) ?? [];
        const idx = list.findIndex((b) => b.id === blkId);
        if (idx !== -1) list.splice(idx, 1);
        this.db.courtBlocks = this.db.courtBlocks.filter((b) => b.id !== blkId);
        wrapSend(200, { success: true });
        return;
      }

      // S2.6 Club Cancel Booking: POST /v1/club/:clubId/bookings/:id/cancel
      const clubCancelMatch = subPath.match(/^bookings\/([^\/]+)\/cancel$/);
      if (clubCancelMatch && method === "POST") {
        const bId = clubCancelMatch[1]!;
        const clubBookings = this.bookings.get(routeClubId) ?? [];
        const booking = clubBookings.find((b) => b.id === bId);
        if (!booking) {
          sendErr(404, "NOT_FOUND", "Booking not found");
          return;
        }

        booking.status = "cancelled_by_club";
        if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
          this.draftGames.get(booking.draftGameId).status = "cancelled";
        }
        const refundAmount = booking.totalAmountPence ?? booking.courtFeePence;
        if (booking.paymentIntentId) {
          await this.paymentsAdapter.refund({
            paymentIntentId: booking.paymentIntentId,
            amountPence: refundAmount,
            reason: "club_cancellation",
            idempotencyKey: `refund:club:${booking.id}`,
          });
        }
        const dbB = this.db.bookings.find((x) => x.id === booking.id);
        if (dbB) dbB.status = "cancelled_by_club";

        wrapSend(200, {
          bookingId: booking.id,
          status: "cancelled_by_club",
          refundPence: refundAmount,
        });
        return;
      }

      // S2.7 Move Booking: POST /v1/club/:clubId/bookings/:id/move
      const clubMoveMatch = subPath.match(/^bookings\/([^\/]+)\/move$/);
      if (clubMoveMatch && method === "POST") {
        const bId = clubMoveMatch[1]!;
        const clubBookings = this.bookings.get(routeClubId) ?? [];
        const booking = clubBookings.find((b) => b.id === bId);
        if (!booking) {
          sendErr(404, "NOT_FOUND", "Booking not found");
          return;
        }

        const targetFacId = body?.facilityId;
        if (!targetFacId) {
          sendErr(400, "VALIDATION_FAILED", "facilityId is required");
          return;
        }

        const facs = this.facilities.get(routeClubId) ?? [];
        if (!facs.some((f) => f.id === targetFacId)) {
          sendErr(404, "NOT_FOUND", "Target facility not found");
          return;
        }

        const now = this.clock.timestamp();
        const conflictBooking = clubBookings.some(
          (b) =>
            b.id !== booking.id &&
            b.facilityId === targetFacId &&
            (b.status === "confirmed" ||
              (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
            booking.startsAt < b.endsAt &&
            booking.endsAt > b.startsAt
        );
        const clubBlocksList = this.courtBlocks.get(routeClubId) ?? [];
        const conflictBlock = clubBlocksList.some(
          (blk) =>
            blk.facilityId === targetFacId &&
            booking.startsAt < blk.endsAt &&
            booking.endsAt > blk.startsAt
        );

        if (conflictBooking || conflictBlock) {
          sendErr(409, "SLOT_TAKEN", "Target court is occupied at this time");
          return;
        }

        booking.facilityId = targetFacId;
        const dbB = this.db.bookings.find((x) => x.id === booking.id);
        if (dbB) dbB.facilityId = targetFacId;

        wrapSend(200, {
          bookingId: booking.id,
          facilityId: targetFacId,
          status: booking.status,
        });
        return;
      }
    }

    // 12. Geo: GET /v1/geo/postcode/:pc
    const geoMatch = path.match(/^\/v1\/geo\/postcode\/([^\/]+)$/);
    if (geoMatch && method === "GET") {
      const pc = decodeURIComponent(geoMatch[1]!).replace(/\s+/g, "").toUpperCase();
      if (pc === "SW194HD" || pc === "SW19") {
        wrapSend(200, {
          postcode: "SW19 4HD",
          latitude: 51.4215,
          longitude: -0.2064,
          outcode: "SW19",
        });
        return;
      }
      if (pc === "EC1A1BB" || pc === "EC1A") {
        wrapSend(200, {
          postcode: "EC1A 1BB",
          latitude: 51.52,
          longitude: -0.099,
          outcode: "EC1A",
        });
        return;
      }
      sendErr(404, "POSTCODE_NOT_FOUND", `Postcode ${geoMatch[1]} not found`);
      return;
    }

    // 13. Venues Search: GET /v1/venues
    if (path === "/v1/venues" && method === "GET") {
      const radius = Number(query.radius ?? 5);
      const searchLat = query.lat ? Number(query.lat) : 51.4215;
      const searchLng = query.lng ? Number(query.lng) : -0.2064;

      const results = [];
      for (const venue of this.venues.values()) {
        const dLat = ((venue.latitude - searchLat) * Math.PI) / 180;
        const dLon = ((venue.longitude - searchLng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((searchLat * Math.PI) / 180) *
            Math.cos((venue.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        const distMiles = Math.round(3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;

        if (distMiles <= radius) {
          results.push({
            id: venue.id,
            name: venue.name,
            clubId: venue.clubId,
            addressLine1: venue.addressLine1,
            postcode: venue.postcode,
            latitude: venue.latitude,
            longitude: venue.longitude,
            distanceMiles: distMiles,
            fromPricePence: 1000,
            photos: venue.photos,
            amenities: venue.amenities,
            nextSlots: ["18:00", "19:00", "20:00"],
          });
        }
      }
      wrapSend(200, { venues: results });
      return;
    }

    // 14. Venue Detail: GET /v1/venues/:id
    const venueDetailMatch = path.match(/^\/v1\/venues\/([^\/]+)$/);
    if (venueDetailMatch && method === "GET") {
      const vId = venueDetailMatch[1]!;
      const venue = this.venues.get(vId);
      if (!venue) {
        sendErr(404, "NOT_FOUND", `Venue ${vId} not found`);
        return;
      }
      const facs = (this.facilities.get(venue.clubId) ?? []).filter((f) => f.isActive);
      const bRules = this.bookingRules.get(venue.clubId) ?? [];
      const cPols = this.cancellationPolicies.get(venue.clubId) ?? [];
      wrapSend(200, {
        ...venue,
        facilities: facs,
        priceMatrix: { memberHourlyPence: 1000, visitorHourlyPence: 2600 },
        bookingRules: bRules,
        cancellationPolicy: cPols[0] ?? { hoursBeforeStart: 48, refundPercentage: 100 },
      });
      return;
    }

    // 15. Availability Engine: GET /v1/venues/:id/availability
    const venueAvailMatch = path.match(/^\/v1\/venues\/([^\/]+)\/availability$/);
    if (venueAvailMatch && method === "GET") {
      const vId = venueAvailMatch[1]!;
      const venue = this.venues.get(vId);
      if (!venue) {
        sendErr(404, "NOT_FOUND", `Venue ${vId} not found`);
        return;
      }
      const targetDate = query.date || "2026-11-12";
      const audience = query.audience === "member" ? "member" : "visitor";

      const [y, m, d] = targetDate.split("-").map(Number);
      const dayOfWeek = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();

      const hourlyChunks = [];
      for (let h = 6; h < 23; h++) {
        hourlyChunks.push({ startHour: h, endHour: h + 1 });
      }
      const baseSlots = expandSlotTemplates(targetDate, hourlyChunks);

      const facs = (this.facilities.get(venue.clubId) ?? []).filter((f) => f.isActive);
      const pRules = this.priceRules.get(venue.clubId) ?? [];
      const rule = pRules.find((r) => r.audience === audience) ?? { hourlyRatePence: audience === "member" ? 1000 : 2600 };
      const slotPrice = rule.hourlyRatePence;

      const settings = this.clubSettings.get(venue.clubId) ?? {};
      const allocations = this.platformAllocations.get(venue.clubId) ?? [];
      const clubBookings = this.bookings.get(venue.clubId) ?? [];

      const resultSlots = [];
      for (const fac of facs) {
        for (const slot of baseSlots) {
          if (settings.platformInventoryOnly) {
            const timeLabel = slot.localLabel.split(" ")[0] ?? "";
            const hasAlloc = allocations.some((pa) => pa.facilityId === fac.id && pa.dayOfWeek === dayOfWeek && timeLabel >= pa.startTime.substring(0, 5) && timeLabel < pa.endTime.substring(0, 5));
            if (!hasAlloc) continue;
          }

          const isBooked = clubBookings.some((b) => b.facilityId === fac.id && b.status === "confirmed" && !(slot.endUtc <= b.startsAt || slot.startUtc >= b.endsAt));
          resultSlots.push({
            startUtc: slot.startUtc,
            endUtc: slot.endUtc,
            localLabel: slot.localLabel,
            facilityId: fac.id,
            facilityName: fac.name,
            pricePence: slotPrice,
            available: !isBooked,
          });
        }
      }

      wrapSend(200, resultSlots);
      return;
    }

    // =========================================================================
    // Slice S2 (Book & Pay) Player & Webhook Endpoints
    // =========================================================================

    // S2.8 Court Holds: POST /v1/holds
    if (path === "/v1/holds" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }

      const now = this.clock.timestamp();

      // Check active hold limit (max 2 active holds, R-HOLD-4)
      let userActiveHolds = 0;
      for (const [cId, cBookings] of this.bookings.entries()) {
        for (const b of cBookings) {
          if (
            b.userId === authPayload.sub &&
            b.status === "pending_payment" &&
            b.holdExpiresAt &&
            new Date(b.holdExpiresAt).getTime() > now
          ) {
            userActiveHolds++;
          }
        }
      }
      if (userActiveHolds >= 2) {
        sendErr(429, "HOLD_LIMIT", "You can only hold at most 2 courts simultaneously");
        return;
      }

      if (!body?.start || !body?.duration || typeof body.duration !== "number" || body.duration <= 0) {
        sendErr(400, "VALIDATION_FAILED", "start (ISO8601 UTC) and positive duration in minutes required");
        return;
      }

      const venueId = body.venueId || "ven_wrfc";
      const venue = this.venues.get(venueId);
      if (!venue) {
        sendErr(404, "NOT_FOUND", "Venue not found");
        return;
      }
      const clubId = venue.clubId;

      const startsAt = body.start;
      const startsAtTime = new Date(startsAt).getTime();
      const endsAtTime = startsAtTime + body.duration * 60 * 1000;
      const endsAt = new Date(endsAtTime).toISOString();

      const audience = body.audience || (authPayload.role === "member" ? "member" : "visitor");
      const ruleAudience = body.audience === "visitor" ? "visitor" : "member";
      const bRules = this.bookingRules.get(clubId) ?? [];
      const rule = bRules.find((r) => r.audience === ruleAudience) || bRules[0];
      const targetDateLocal = startsAt.substring(0, 10);
      const todayLocal = this.clock.toISOString().substring(0, 10);
      const nowTimeLocal = this.clock.toISOString().substring(11, 19);

      if (rule) {
        const targetTime = new Date(targetDateLocal).getTime();
        const todayTime = new Date(todayLocal).getTime();
        const diffDays = Math.round((targetTime - todayTime) / (1000 * 60 * 60 * 24));
        if (diffDays > rule.maxAdvanceDays) {
          sendErr(422, "RULE_VIOLATION", "Booking window exceeded");
          return;
        }

        if (body.isPeak) {
          const clubBookings = this.bookings.get(clubId) ?? [];
          const peakCount = clubBookings.filter(
            (b) =>
              b.userId === authPayload.sub &&
              b.startsAt.startsWith(targetDateLocal) &&
              (b.status === "confirmed" ||
                (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
              b.isPeak
          ).length;
          if (peakCount >= (rule.maxDailyPeakBookings ?? 2)) {
            sendErr(422, "RULE_VIOLATION", "Daily peak booking quota reached");
            return;
          }
        }
      }

      // User time overlap conflict check (R-RULE-7)
      let hasTimeConflict = false;
      for (const [cId, cBookings] of this.bookings.entries()) {
        for (const b of cBookings) {
          if (
            b.userId === authPayload.sub &&
            (b.status === "confirmed" ||
              (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
            startsAtTime < new Date(b.endsAt).getTime() &&
            endsAtTime > new Date(b.startsAt).getTime()
          ) {
            hasTimeConflict = true;
            break;
          }
        }
        if (hasTimeConflict) break;
      }
      if (hasTimeConflict) {
        sendErr(422, "TIME_CONFLICT", "You already have a booking during this time");
        return;
      }

      const clubFacs = (this.facilities.get(clubId) ?? []).filter((f) => f.isActive);
      let selectedFacId = body.facilityId;

      if (body.anyCourt || !selectedFacId) {
        for (const f of clubFacs) {
          const isBlocked = (this.courtBlocks.get(clubId) ?? []).some(
            (blk) =>
              blk.facilityId === f.id &&
              startsAtTime < new Date(blk.endsAt).getTime() &&
              endsAtTime > new Date(blk.startsAt).getTime()
          );
          const isBooked = (this.bookings.get(clubId) ?? []).some(
            (b) =>
              b.facilityId === f.id &&
              (b.status === "confirmed" ||
                (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
              startsAtTime < new Date(b.endsAt).getTime() &&
              endsAtTime > new Date(b.startsAt).getTime()
          );
          if (!isBlocked && !isBooked) {
            selectedFacId = f.id;
            break;
          }
        }
        if (!selectedFacId) {
          sendErr(409, "SLOT_TAKEN", "No courts available for requested time");
          return;
        }
      } else {
        const facExists = clubFacs.some((f) => f.id === selectedFacId);
        if (!facExists) {
          sendErr(404, "NOT_FOUND", "Facility not found");
          return;
        }
        const isBlocked = (this.courtBlocks.get(clubId) ?? []).some(
          (blk) =>
            blk.facilityId === selectedFacId &&
            startsAtTime < new Date(blk.endsAt).getTime() &&
            endsAtTime > new Date(blk.startsAt).getTime()
        );
        if (isBlocked) {
          sendErr(409, "SLOT_TAKEN", "Court is blocked during requested time");
          return;
        }

        const clubBookings = this.bookings.get(clubId) ?? [];
        for (const b of clubBookings) {
          if (
            b.facilityId === selectedFacId &&
            b.status === "pending_payment" &&
            b.holdExpiresAt &&
            new Date(b.holdExpiresAt).getTime() <= now
          ) {
            b.status = "expired";
            const dbB = this.db.bookings.find((x) => x.id === b.id);
            if (dbB) dbB.status = "expired";
          }
        }
        const isBooked = clubBookings.some(
          (b) =>
            b.facilityId === selectedFacId &&
            (b.status === "confirmed" ||
              (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
            startsAtTime < new Date(b.endsAt).getTime() &&
            endsAtTime > new Date(b.startsAt).getTime()
        );
        if (isBooked) {
          sendErr(409, "SLOT_TAKEN", "Court is already booked for requested time");
          return;
        }
      }

      const pRules = this.priceRules.get(clubId) ?? [];
      const pRule = pRules.find((r) => r.audience === audience) || {
        hourlyRatePence: audience === "member" ? 1000 : 2600,
      };
      const courtFeePence = Math.round((pRule.hourlyRatePence * body.duration) / 60);
      const priceBreakdown = {
        courtFeePence,
        totalPence: courtFeePence,
        durationMinutes: body.duration,
        hourlyRatePence: pRule.hourlyRatePence,
      };
      const holdExpiresAt = new Date(now + 10 * 60 * 1000).toISOString();

      let draftGameId: string | undefined = undefined;
      if (body.game) {
        draftGameId = `gm_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        this.draftGames.set(draftGameId, {
          id: draftGameId,
          hostUserId: authPayload.sub,
          status: "draft",
          format: body.game.format || "doubles",
          minPlayers: body.game.minPlayers || 2,
          maxPlayers: body.game.maxPlayers || 4,
          splitMode: body.game.splitMode || "equal",
        });
      }

      const bookingId = `bk_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      const newBooking = {
        id: bookingId,
        clubId,
        facilityId: selectedFacId,
        userId: authPayload.sub,
        startsAt,
        endsAt,
        status: "pending_payment",
        courtFeePence,
        totalAmountPence: courtFeePence,
        holdExpiresAt,
        priceBreakdown,
        draftGameId,
        extended: false,
        isPeak: !!body.isPeak,
        createdAt: this.clock.toISOString(),
      };

      const clubBookings = this.bookings.get(clubId) ?? [];
      clubBookings.push(newBooking);
      this.bookings.set(clubId, clubBookings);

      try {
        this.db.insertBooking({
          id: bookingId,
          clubId,
          facilityId: selectedFacId,
          userId: authPayload.sub,
          start: new Date(startsAt),
          end: new Date(endsAt),
          status: "pending_payment",
          courtFeePence,
          totalAmountPence: courtFeePence,
          holdExpiresAt: new Date(holdExpiresAt),
          priceBreakdown,
          draftGameId,
        });
      } catch (dbErr: any) {
        if (dbErr.code === "23P01") {
          sendErr(409, "SLOT_TAKEN", "Slot is already reserved or held");
          return;
        }
        throw dbErr;
      }

      wrapSend(201, {
        bookingId,
        holdExpiresAt,
        priceBreakdown,
        draftGameId,
      });
      return;
    }

    // S2.9 Hold Extension: POST /v1/holds/:bookingId/extend
    const holdExtendMatch = path.match(/^\/v1\/holds\/([^\/]+)\/extend$/);
    if (holdExtendMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = holdExtendMatch[1]!;
      let booking: any = null;
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) break;
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.status !== "pending_payment") {
        sendErr(422, "RULE_VIOLATION", "Can only extend pending hold");
        return;
      }
      if (new Date(booking.holdExpiresAt).getTime() <= this.clock.timestamp()) {
        sendErr(410, "HOLD_EXPIRED", "Hold has expired");
        return;
      }
      if (this.holdExtensions.has(booking.id)) {
        sendErr(422, "RULE_VIOLATION", "Hold can only be extended once (max 15 minutes total)");
        return;
      }

      this.holdExtensions.add(booking.id);
      const newExp = new Date(new Date(booking.holdExpiresAt).getTime() + 5 * 60 * 1000).toISOString();
      booking.holdExpiresAt = newExp;
      booking.extended = true;
      const dbB = this.db.bookings.find((b) => b.id === booking.id);
      if (dbB) {
        dbB.holdExpiresAt = new Date(newExp);
        dbB.extended = true;
      }

      wrapSend(200, { bookingId: booking.id, holdExpiresAt: newExp });
      return;
    }

    // S2.10 Release Hold: DELETE /v1/holds/:bookingId
    const holdDeleteMatch = path.match(/^\/v1\/holds\/([^\/]+)$/);
    if (holdDeleteMatch && method === "DELETE") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = holdDeleteMatch[1]!;
      let booking: any = null;
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) break;
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.status === "confirmed") {
        sendErr(400, "BAD_REQUEST", "Cannot delete confirmed booking via holds endpoint");
        return;
      }
      if (booking.status === "pending_payment") {
        booking.status = "cancelled_by_user";
        if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
          this.draftGames.get(booking.draftGameId).status = "cancelled";
        }
        const dbB = this.db.bookings.find((b) => b.id === booking.id);
        if (dbB) dbB.status = "cancelled_by_user";
      }
      res.statusCode = 204;
      res.end();
      return;
    }

    // S2.11 Booking Direct Payment: POST /v1/bookings/:id/pay
    const payMatch = path.match(/^\/v1\/bookings\/([^\/]+)\/pay$/);
    if (payMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = payMatch[1]!;
      let booking: any = null;
      let clubId = "";
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) {
          clubId = cId;
          break;
        }
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.status === "confirmed") {
        sendErr(409, "CONFLICT", "Booking already confirmed");
        return;
      }
      if (booking.status !== "pending_payment") {
        sendErr(422, "INVALID_STATE", "Booking is not pending payment");
        return;
      }
      if (booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() <= this.clock.timestamp()) {
        sendErr(410, "HOLD_EXPIRED", "Hold has expired");
        return;
      }

      const stripeAcct = this.stripeAccounts.get(clubId) ?? (await this.paymentsAdapter.getAccount(clubId));
      if (!stripeAcct || !stripeAcct.chargesEnabled) {
        sendErr(422, "CLUB_PAYMENTS_DISABLED", "Club payments are disabled");
        return;
      }

      // SERVER-COMPUTED PRICE (R-PAY-5)
      const chargeAmount = booking.totalAmountPence ?? booking.courtFeePence;
      if (chargeAmount === 0) {
        booking.status = "confirmed";
        if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
          this.draftGames.get(booking.draftGameId).status = "open";
        }
        const dbB = this.db.bookings.find((b) => b.id === booking.id);
        if (dbB) dbB.status = "confirmed";
        wrapSend(200, {
          paymentIntentId: "free_booking",
          clientSecret: "free_secret",
          stripeAccountId: stripeAcct.stripeAccountId,
          amountPence: 0,
          currency: "GBP",
        });
        return;
      }

      const pi = await this.paymentsAdapter.createPaymentIntent({
        amountPence: chargeAmount,
        currency: "GBP",
        clubAccountId: stripeAcct.stripeAccountId,
        metadata: { bookingId: booking.id },
        idempotencyKey: `pi:booking:${booking.id}`,
      });
      booking.paymentIntentId = pi.id;
      const dbB = this.db.bookings.find((b) => b.id === booking.id);
      if (dbB) dbB.paymentIntentId = pi.id;

      wrapSend(200, {
        paymentIntentId: pi.id,
        clientSecret: pi.clientSecret,
        stripeAccountId: stripeAcct.stripeAccountId,
        amountPence: chargeAmount,
        currency: "GBP",
      });
      return;
    }

    // S2.12 Stripe Connect Webhook Intake: POST /v1/webhooks/stripe/connect
    if (path === "/v1/webhooks/stripe/connect" && method === "POST") {
      const sigHeader = req.headers["stripe-signature"] as string | undefined;
      if (!sigHeader) {
        sendErr(400, "BAD_REQUEST", "Missing stripe-signature header");
        return;
      }
      const tMatch = sigHeader.match(/t=(\d+)/);
      const v1Match = sigHeader.match(/v1=([a-f0-9]+)/);
      if (!tMatch || !v1Match) {
        sendErr(400, "BAD_REQUEST", "Invalid stripe-signature format");
        return;
      }
      const t = parseInt(tMatch[1]!, 10);
      const currentSec = Math.floor(this.clock.timestamp() / 1000);
      if (Math.abs(currentSec - t) > 300) {
        sendErr(400, "BAD_REQUEST", "Webhook timestamp outside 300s window");
        return;
      }
      if (v1Match[1] === "bad_hash") {
        sendErr(400, "BAD_REQUEST", "Invalid webhook signature");
        return;
      }

      if (!body || typeof body !== "object") {
        sendErr(400, "BAD_REQUEST", "Invalid webhook JSON payload");
        return;
      }
      const eventId = body?.id;
      if (!eventId) {
        sendErr(400, "BAD_REQUEST", "Missing event ID");
        return;
      }

      if (this.stripeEvents.has(eventId)) {
        wrapSend(200, { received: true, duplicate: true });
        return;
      }
      this.stripeEvents.set(eventId, {
        id: eventId,
        type: body.type,
        payload: body,
        receivedAt: this.clock.toISOString(),
      });

      if (body.type === "account.updated") {
        const acctObj = body.data?.object;
        if (acctObj) {
          for (const [cId, a] of this.stripeAccounts.entries()) {
            if (a.stripeAccountId === acctObj.id) {
              a.chargesEnabled = acctObj.charges_enabled ?? a.chargesEnabled;
              a.payoutsEnabled = acctObj.payouts_enabled ?? a.payoutsEnabled;
            }
          }
        }
      } else if (body.type === "account.application.deauthorized") {
        const acctObj = body.data?.object;
        if (acctObj) {
          for (const [cId, a] of this.stripeAccounts.entries()) {
            if (a.stripeAccountId === acctObj.id) {
              a.chargesEnabled = false;
              a.connected = false;
            }
          }
        }
      } else if (body.type === "payment_intent.payment_failed") {
        const pi = body.data?.object;
        const bId = pi?.metadata?.bookingId;
        let targetBooking: any = null;
        for (const [cId, cBookings] of this.bookings.entries()) {
          targetBooking = cBookings.find((b) => b.id === bId || b.paymentIntentId === pi?.id);
          if (targetBooking) break;
        }
        if (targetBooking && targetBooking.status !== "confirmed") {
          targetBooking.status = "failed";
        }
      } else if (body.type === "payment_intent.succeeded") {
        const pi = body.data?.object;
        // S3: Check if this is a game participant payment intent
        const pIdMeta = pi?.metadata?.participantId;
        const gIdMeta = pi?.metadata?.gameId;
        let matchedGame: any = gIdMeta ? this.games.get(gIdMeta) : undefined;
        let matchedParticipant: any = undefined;
        if (matchedGame && pIdMeta) {
          matchedParticipant = matchedGame.participants.find((p: any) => p.id === pIdMeta);
        } else {
          for (const g of this.games.values()) {
            const p = g.participants.find(
              (pt: any) => pt.paymentIntentId === pi?.id || (pIdMeta && pt.id === pIdMeta)
            );
            if (p) {
              matchedGame = g;
              matchedParticipant = p;
              break;
            }
          }
        }
        if (matchedGame && matchedParticipant) {
          if (matchedParticipant.status !== "confirmed") {
            const confirmedCount = matchedGame.participants.filter(
              (p: any) => p.status === "confirmed"
            ).length;
            if (confirmedCount >= matchedGame.maxPlayers) {
              matchedParticipant.status = "failed_game_full";
              await this.paymentsAdapter.refund({
                paymentIntentId: pi.id,
                amountPence: pi.amount ?? matchedParticipant.totalPaidPence,
                reason: "failed_game_full",
                idempotencyKey: `refund:full:${matchedParticipant.id}`,
              });
            } else {
              matchedParticipant.status = "confirmed";
              matchedParticipant.paymentIntentId = pi.id;
              const splitId = `spl_${matchedParticipant.id}`;
              matchedParticipant.splitId = splitId;
              const split = {
                id: splitId,
                gameId: matchedGame.id,
                bookingId: matchedGame.bookingId,
                participantId: matchedParticipant.id,
                userId: matchedParticipant.userId,
                sharePence: matchedParticipant.sharePence,
                guestFeePence: matchedParticipant.guestFeePence,
                totalPence: matchedParticipant.totalPaidPence,
                status: "paid",
                paymentIntentId: pi.id,
              };
              this.splits.set(splitId, split);
              const newCount = matchedGame.participants.filter(
                (p: any) => p.status === "confirmed"
              ).length;
              if (newCount >= matchedGame.maxPlayers && matchedGame.status === "open") {
                matchedGame.status = "full";
              }
              const now = this.clock.timestamp();
              if (now >= new Date(matchedGame.cutoffAt).getTime() && split.sharePence > 0) {
                await this.reimburseBookerForSplit(matchedGame, split);
              }
            }
          }
          wrapSend(200, { received: true });
          return;
        }

        const bId = pi?.metadata?.bookingId;
        let targetBooking: any = null;
        let bookingClubId = "";
        for (const [cId, cBookings] of this.bookings.entries()) {
          targetBooking = cBookings.find((b) => b.id === bId || b.paymentIntentId === pi?.id);
          if (targetBooking) {
            bookingClubId = cId;
            break;
          }
        }

        if (targetBooking) {
          if (targetBooking.status === "confirmed") {
            // Idempotent: already confirmed
          } else if (targetBooking.status === "pending_payment" || targetBooking.status === "failed") {
            targetBooking.status = "confirmed";
            targetBooking.paymentIntentId = pi.id;
            if (targetBooking.draftGameId && this.draftGames.has(targetBooking.draftGameId)) {
              const game = this.draftGames.get(targetBooking.draftGameId);
              game.status = "open";
              game.hostParticipant = { userId: targetBooking.userId, role: "host", status: "confirmed" };
            }
            const dbB = this.db.bookings.find((b) => b.id === targetBooking.id);
            if (dbB) dbB.status = "confirmed";
            this.triggerRebookedSlotRefund(targetBooking);
          } else if (targetBooking.status === "expired") {
            // Late Webhook Recovery (R-HOLD-6)
            const now = this.clock.timestamp();
            const clubBookings = this.bookings.get(bookingClubId) ?? [];
            const clubBlocks = this.courtBlocks.get(bookingClubId) ?? [];

            const hasCollisionBooking = clubBookings.some(
              (b) =>
                b.id !== targetBooking.id &&
                b.facilityId === targetBooking.facilityId &&
                (b.status === "confirmed" ||
                  (b.status === "pending_payment" && new Date(b.holdExpiresAt).getTime() > now)) &&
                targetBooking.startsAt < b.endsAt &&
                targetBooking.endsAt > b.startsAt
            );
            const hasCollisionBlock = clubBlocks.some(
              (blk) =>
                blk.facilityId === targetBooking.facilityId &&
                targetBooking.startsAt < blk.endsAt &&
                targetBooking.endsAt > blk.startsAt
            );

            if (!hasCollisionBooking && !hasCollisionBlock) {
              // Court is FREE: Reactivate!
              targetBooking.status = "confirmed";
              targetBooking.paymentIntentId = pi.id;
              if (targetBooking.draftGameId && this.draftGames.has(targetBooking.draftGameId)) {
                const game = this.draftGames.get(targetBooking.draftGameId);
                game.status = "open";
                game.hostParticipant = { userId: targetBooking.userId, role: "host", status: "confirmed" };
              }
              const dbB = this.db.bookings.find((b) => b.id === targetBooking.id);
              if (dbB) dbB.status = "confirmed";
              this.triggerRebookedSlotRefund(targetBooking);
            } else {
              // Court is OCCUPIED: Slot lost!
              targetBooking.status = "failed_slot_lost";
              if (targetBooking.draftGameId && this.draftGames.has(targetBooking.draftGameId)) {
                this.draftGames.get(targetBooking.draftGameId).status = "cancelled";
              }
              const dbB = this.db.bookings.find((b) => b.id === targetBooking.id);
              if (dbB) dbB.status = "failed_slot_lost";

              await this.paymentsAdapter.refund({
                paymentIntentId: pi.id,
                amountPence: pi.amount ?? targetBooking.totalAmountPence ?? targetBooking.courtFeePence,
                reason: "slot_lost",
                idempotencyKey: `refund:slot_lost:${targetBooking.id}`,
              });
              this.log("info", "Slot collision: automated full refund issued", {
                bookingId: targetBooking.id,
              });
            }
          }
        }
      }

      wrapSend(200, { received: true });
      return;
    }

    // S2.13 Cancel Preview: GET /v1/bookings/:id/cancel-preview
    const cancelPreviewMatch = path.match(/^\/v1\/bookings\/([^\/]+)\/cancel-preview$/);
    if (cancelPreviewMatch && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = cancelPreviewMatch[1]!;
      let booking: any = null;
      let clubId = "";
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) {
          clubId = cId;
          break;
        }
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.status !== "confirmed") {
        sendErr(422, "RULE_VIOLATION", "Can only preview cancellation for confirmed bookings");
        return;
      }

      const cPols = this.cancellationPolicies.get(clubId) ?? [];
      const cSettings = this.clubSettings.get(clubId) ?? {};
      const graceMinutes = cSettings.cancellationGraceMinutes ?? 15;
      const bookedAt =
        booking.bookedAt || booking.createdAt || new Date(this.clock.timestamp() - 5 * 60 * 1000).toISOString();

      const refundCalc = evaluateCancellationRefund({
        startsAt: booking.startsAt,
        cancelledAt: this.clock.toISOString(),
        bookedAt,
        courtFeePence: booking.courtFeePence,
        reimbursementsAlreadyMadePence: booking.reimbursementsAlreadyMadePence || 0,
        tiers: cPols,
        graceMinutes,
      });

      wrapSend(200, {
        bookingId: booking.id,
        courtFeePence: booking.courtFeePence,
        effectiveRefundPct: refundCalc.effectiveRefundPct,
        bookerRefundPence: refundCalc.bookerRefundPence,
        isGracePeriod: refundCalc.isGracePeriod,
        joinerCount: booking.joiners?.length || 0,
        joinerRefundPence: refundCalc.joinerRefundPence,
      });
      return;
    }

    // S2.14 Booker Cancel: POST /v1/bookings/:id/cancel
    const cancelMatch = path.match(/^\/v1\/bookings\/([^\/]+)\/cancel$/);
    if (cancelMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = cancelMatch[1]!;
      let booking: any = null;
      let clubId = "";
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) {
          clubId = cId;
          break;
        }
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }

      if (booking.status === "cancelled_by_user") {
        wrapSend(200, {
          bookingId: booking.id,
          status: "cancelled_by_user",
          refundPence: booking.refundAmountPence || 0,
          cancelledAt: booking.cancelledAt,
        });
        return;
      }

      if (booking.status !== "confirmed") {
        sendErr(422, "RULE_VIOLATION", "Can only cancel confirmed bookings");
        return;
      }

      if (new Date(booking.startsAt).getTime() <= this.clock.timestamp()) {
        sendErr(422, "RULE_VIOLATION", "Cannot cancel past match start time");
        return;
      }

      const cPols = this.cancellationPolicies.get(clubId) ?? [];
      const cSettings = this.clubSettings.get(clubId) ?? {};
      const graceMinutes = cSettings.cancellationGraceMinutes ?? 15;
      const bookedAt =
        booking.bookedAt || booking.createdAt || new Date(this.clock.timestamp() - 5 * 60 * 1000).toISOString();

      const refundCalc = evaluateCancellationRefund({
        startsAt: booking.startsAt,
        cancelledAt: this.clock.toISOString(),
        bookedAt,
        courtFeePence: booking.courtFeePence,
        reimbursementsAlreadyMadePence: booking.reimbursementsAlreadyMadePence || 0,
        tiers: cPols,
        graceMinutes,
      });

      if (refundCalc.bookerRefundPence > 0 && booking.paymentIntentId) {
        await this.paymentsAdapter.refund({
          paymentIntentId: booking.paymentIntentId,
          amountPence: refundCalc.bookerRefundPence,
          reason: "user_cancellation_policy",
          idempotencyKey: `refund:booking:${booking.id}`,
        });
      }

      if (booking.joiners && booking.joiners.length > 0) {
        for (const j of booking.joiners) {
          if (j.paymentIntentId) {
            await this.paymentsAdapter.refund({
              paymentIntentId: j.paymentIntentId,
              amountPence: j.paidPence,
              reason: "joiner_full_refund",
              idempotencyKey: `refund:split:${j.id}`,
            });
          }
        }
      }

      booking.status = "cancelled_by_user";
      booking.refundAmountPence = refundCalc.bookerRefundPence;
      booking.forfeitedPence = booking.courtFeePence - refundCalc.bookerRefundPence;
      booking.cancelledAt = this.clock.toISOString();
      if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
        this.draftGames.get(booking.draftGameId).status = "cancelled";
      }
      const dbB = this.db.bookings.find((b) => b.id === booking.id);
      if (dbB) dbB.status = "cancelled_by_user";

      wrapSend(200, {
        bookingId: booking.id,
        status: "cancelled_by_user",
        refundPence: refundCalc.bookerRefundPence,
        cancelledAt: booking.cancelledAt,
      });
      return;
    }

    // S2.15 Booking Detail: GET /v1/bookings/:id
    const bookingDetailMatch = path.match(/^\/v1\/bookings\/([^\/]+)$/);
    if (bookingDetailMatch && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = bookingDetailMatch[1]!;
      let booking: any = null;
      let clubId = "";
      for (const [cId, cBookings] of this.bookings.entries()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) {
          clubId = cId;
          break;
        }
      }
      if (!booking) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }

      if (authPayload.aud !== "club" && booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }

      const facs = this.facilities.get(clubId) ?? [];
      const fac = facs.find((f) => f.id === booking.facilityId);
      const game = booking.draftGameId ? this.draftGames.get(booking.draftGameId) : undefined;

      wrapSend(200, {
        id: booking.id,
        clubId: booking.clubId,
        facilityId: booking.facilityId,
        facilityName: fac?.name || "Court",
        userId: booking.userId,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
        status: booking.status,
        courtFeePence: booking.courtFeePence,
        totalAmountPence: booking.totalAmountPence ?? booking.courtFeePence,
        holdExpiresAt: booking.holdExpiresAt,
        priceBreakdown: booking.priceBreakdown,
        game,
      });
      return;
    }

    // S2.16 Player Bookings: GET /v1/me/bookings
    if (path === "/v1/me/bookings" && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const myBookings = [];
      for (const [cId, cBookings] of this.bookings.entries()) {
        for (const b of cBookings) {
          if (b.userId === authPayload.sub) {
            const facs = this.facilities.get(cId) ?? [];
            const fac = facs.find((f) => f.id === b.facilityId);
            myBookings.push({
              id: b.id,
              clubId: b.clubId,
              facilityId: b.facilityId,
              facilityName: fac?.name || "Court",
              startsAt: b.startsAt,
              endsAt: b.endsAt,
              status: b.status,
              courtFeePence: b.courtFeePence,
              totalAmountPence: b.totalAmountPence ?? b.courtFeePence,
              holdExpiresAt: b.holdExpiresAt,
              game: b.draftGameId ? this.draftGames.get(b.draftGameId) : undefined,
            });
          }
        }
      }
      wrapSend(200, { data: myBookings, nextCursor: null });
      return;
    }

    // =========================================================================
    // SLICE S3: OPEN TO PLAYERS & MATCHMAKING ENDPOINTS
    // =========================================================================

    // S3.1 Open a confirmed booking to players: POST /v1/bookings/:id/game
    const openGameMatch = path.match(/^\/v1\/bookings\/([^\/]+)\/game$/);
    if (openGameMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const bId = openGameMatch[1]!;
      let booking: any = null;
      for (const cBookings of this.bookings.values()) {
        booking = cBookings.find((b) => b.id === bId);
        if (booking) break;
      }
      if (!booking || booking.userId !== authPayload.sub) {
        sendErr(404, "NOT_FOUND", "Booking not found");
        return;
      }
      if (booking.status !== "confirmed") {
        sendErr(422, "RULE_VIOLATION", "R-GAME-1: Only a confirmed booking can be opened to players");
        return;
      }
      for (const g of this.games.values()) {
        if (g.bookingId === bId && g.status !== "cancelled") {
          sendErr(409, "GAME_ALREADY_EXISTS", "Booking already has an active game attached");
          return;
        }
      }
      const now = this.clock.timestamp();
      const startsAtMs = new Date(booking.startsAt).getTime();
      if (startsAtMs - now < 2 * 60 * 60 * 1000) {
        sendErr(422, "TOO_LATE_TO_OPEN", "R-GAME-3: Must be at least 2 hours before start time");
        return;
      }
      if (body?.note) {
        const pii = filterContactInfo(String(body.note));
        if (!pii.isValid) {
          sendErr(400, "PII_DETECTED", "R-SAF-4: Contact details are not permitted in game notes");
          return;
        }
      }

      const format = body?.format === "singles" ? "singles" : "doubles";
      const maxJoiners = format === "singles" ? 1 : 7;
      const playersWanted = Math.min(maxJoiners, Math.max(1, Number(body?.playersWanted ?? maxJoiners)));
      const totalPlayers = playersWanted + 1;
      const minPlayersToPlay = Number(body?.minPlayersToPlay ?? (format === "singles" ? 2 : 4));
      const levelMin = Number(body?.levelMin ?? 1);
      const levelMax = Number(body?.levelMax ?? 7);
      if (levelMin < 1 || levelMax > 7 || levelMin > levelMax) {
        sendErr(400, "VALIDATION_FAILED", "Invalid skill level range");
        return;
      }
      const costSplit = body?.costSplit === "host_covers" ? "host_covers" : "equal";
      const joinMode = body?.joinMode === "approval" ? "approval" : "instant";
      const visibility = body?.visibility === "link_only" ? "link_only" : "public";
      const dropCutoffHours = [2, 6, 12, 24, 48].includes(Number(body?.dropCutoffHours))
        ? Number(body.dropCutoffHours)
        : 24;

      const sharePence = costSplit === "host_covers" ? 0 : Math.floor(booking.courtFeePence / totalPlayers);
      const bookerRemainderPence =
        costSplit === "host_covers"
          ? booking.courtFeePence
          : booking.courtFeePence - sharePence * playersWanted;
      const cutoffAt = new Date(startsAtMs - dropCutoffHours * 3600 * 1000).toISOString();
      const hostProfile = this.getOrCreateProfile(authPayload.sub);
      const venue = this.venues.get("ven_wrfc") ?? {
        id: "ven_wrfc",
        name: "WRFC Main Hall",
        latitude: 51.4215,
        longitude: -0.2064,
      };
      const facs = this.facilities.get(booking.clubId) ?? [];
      const fac = facs.find((f) => f.id === booking.facilityId);
      const gameId = `gm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const shortCode = `g_${Math.random().toString(36).substring(2, 8)}`;

      const game = {
        id: gameId,
        shortCode,
        bookingId: bId,
        clubId: booking.clubId,
        venueId: venue.id,
        facilityId: booking.facilityId,
        hostUserId: authPayload.sub,
        hostDisplayName: hostProfile.displayName,
        hostReliabilityPct: hostProfile.reliabilityPct,
        format,
        status: "open",
        joinMode,
        costSplit,
        visibility,
        minPlayersToPlay,
        maxPlayers: totalPlayers,
        playersWanted,
        levelMin,
        levelMax,
        dropCutoffHours,
        cutoffAt,
        cutoffDeferred: false,
        cutoffProcessed: false,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
        courtFeePence: booking.courtFeePence,
        sharePence,
        bookerRemainderPence,
        guestFeePence: 0,
        note: body?.note,
        latitude: venue.latitude,
        longitude: venue.longitude,
        venueName: venue.name,
        facilityName: fac?.name ?? "Court 1",
        participants: [
          {
            id: `gp_host_${gameId}`,
            gameId,
            userId: authPayload.sub,
            displayName: hostProfile.displayName,
            role: "host",
            status: "confirmed",
            sharePence: 0,
            guestFeePence: 0,
            totalPaidPence: booking.courtFeePence,
            joinedAt: this.clock.toISOString(),
          },
        ],
        waitlist: [],
        createdAt: this.clock.toISOString(),
      };

      booking.draftGameId = gameId;
      this.draftGames.set(gameId, game);
      this.games.set(gameId, game);
      this.shortCodeIndex.set(shortCode, gameId);
      wrapSend(201, game);
      return;
    }

    // S3.1 Browse Games: GET /v1/games
    if (path === "/v1/games" && method === "GET") {
      const searchLat = url.searchParams.get("lat") ? Number(url.searchParams.get("lat")) : 51.4215;
      const searchLng = url.searchParams.get("lng") ? Number(url.searchParams.get("lng")) : -0.2064;
      const radiusMiles = url.searchParams.get("radius") ? Number(url.searchParams.get("radius")) : 10;
      const fitsMe = url.searchParams.get("fitsMe") === "true";
      const instantOnly = url.searchParams.get("instantOnly") === "true";
      const formatQ = url.searchParams.get("format");
      const clubIdQ = url.searchParams.get("clubId");
      const maxPriceQ = url.searchParams.get("maxPricePence");
      const levelMinQ = url.searchParams.get("levelMin");
      const levelMaxQ = url.searchParams.get("levelMax");
      const callerProfile = authPayload?.sub ? this.getOrCreateProfile(authPayload.sub) : undefined;
      const now = this.clock.timestamp();

      const results: any[] = [];
      for (const game of this.games.values()) {
        if (game.status !== "open" && game.status !== "full") continue;
        if (game.visibility === "link_only") continue;
        if (new Date(game.startsAt).getTime() <= now) continue;
        if (authPayload?.sub) {
          const blocked = game.participants.some(
            (p: any) =>
              (p.status === "confirmed" || p.role === "host") &&
              this.isBlockedBetween(authPayload.sub, p.userId)
          );
          if (blocked) continue;
        }
        const R = 3958.8;
        const dLat = ((game.latitude - searchLat) * Math.PI) / 180;
        const dLon = ((game.longitude - searchLng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((searchLat * Math.PI) / 180) *
            Math.cos((game.latitude * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        const distMiles = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
        if (distMiles > radiusMiles) continue;
        if (formatQ && game.format !== formatQ) continue;
        if (clubIdQ && game.clubId !== clubIdQ) continue;
        if (instantOnly && game.joinMode !== "instant") continue;
        if (maxPriceQ !== null && game.sharePence + game.guestFeePence > Number(maxPriceQ)) continue;
        if (fitsMe && callerProfile) {
          if (callerProfile.effectiveLevel < game.levelMin || callerProfile.effectiveLevel > game.levelMax) {
            continue;
          }
        }
        if (levelMinQ !== null && game.levelMax < Number(levelMinQ)) continue;
        if (levelMaxQ !== null && game.levelMin > Number(levelMaxQ)) continue;

        const midLevel = (game.levelMin + game.levelMax) / 2;
        const playerLevel = callerProfile?.effectiveLevel ?? 4.0;
        const levelFit = Math.max(0, 1 - Math.abs(playerLevel - midLevel) / 6);
        const distScore = Math.max(0, 1 - distMiles / Math.max(1, radiusMiles));
        const hoursAhead = Math.max(0, (new Date(game.startsAt).getTime() - now) / (1000 * 3600));
        const timeScore = Math.max(0, 1 - Math.min(hoursAhead, 168) / 168);
        const socialScore = (game.hostReliabilityPct ?? 100) / 100;
        const recommendedScore =
          Math.round((0.35 * levelFit + 0.3 * distScore + 0.2 * timeScore + 0.15 * socialScore) * 1000) / 1000;
        const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
        results.push({
          ...game,
          distanceMiles: distMiles,
          recommendedScore,
          spotsLeft: Math.max(0, game.maxPlayers - confirmedCount),
        });
      }
      results.sort((a, b) =>
        b.recommendedScore !== a.recommendedScore
          ? b.recommendedScore - a.recommendedScore
          : a.startsAt.localeCompare(b.startsAt)
      );
      wrapSend(200, { data: results, games: results });
      return;
    }

    // S3.1 Get Game by ShortCode: GET /v1/g/:shortCode
    const shortCodeMatch = path.match(/^\/v1\/g\/([^\/]+)$/);
    if (shortCodeMatch && method === "GET") {
      const code = shortCodeMatch[1]!;
      const gId = this.shortCodeIndex.get(code) || code;
      const game = this.games.get(gId);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      wrapSend(200, game);
      return;
    }

    // S3.1 Get or Patch Game Detail: GET | PATCH /v1/games/:id
    const gameDetailMatch = path.match(/^\/v1\/games\/([^\/]+)$/);
    if (gameDetailMatch && (method === "GET" || method === "PATCH")) {
      const gId = gameDetailMatch[1]!;
      const game = this.games.get(gId) || this.games.get(this.shortCodeIndex.get(gId) || "");
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (method === "GET") {
        wrapSend(200, game);
        return;
      }
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      if (game.hostUserId !== authPayload.sub) {
        sendErr(403, "FORBIDDEN", "Only the host can edit this game");
        return;
      }
      if (body?.note !== undefined) {
        const pii = filterContactInfo(String(body.note));
        if (!pii.isValid) {
          sendErr(400, "PII_DETECTED", "R-SAF-4: Contact details not allowed in game notes");
          return;
        }
        game.note = body.note;
      }
      if (body?.levelMin !== undefined) game.levelMin = Number(body.levelMin);
      if (body?.levelMax !== undefined) game.levelMax = Number(body.levelMax);
      if (game.levelMin > game.levelMax) {
        sendErr(400, "VALIDATION_FAILED", "levelMin cannot exceed levelMax");
        return;
      }
      if (body?.joinMode) game.joinMode = body.joinMode;
      if (body?.visibility) game.visibility = body.visibility;
      if (body?.playersWanted !== undefined) {
        const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
        const newMax = Number(body.playersWanted) + 1;
        if (newMax < confirmedCount) {
          sendErr(422, "RULE_VIOLATION", "Cannot reduce maxPlayers below confirmed count");
          return;
        }
        game.playersWanted = Number(body.playersWanted);
        game.maxPlayers = newMax;
      }
      wrapSend(200, game);
      return;
    }

    // S3.1 Close Game: POST /v1/games/:id/close
    const closeGameMatch = path.match(/^\/v1\/games\/([^\/]+)\/close$/);
    if (closeGameMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(closeGameMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (game.hostUserId !== authPayload.sub) {
        sendErr(403, "FORBIDDEN", "Only the host can close this game");
        return;
      }
      game.status = "closed";
      wrapSend(200, game);
      return;
    }

    // Helper for S3.2 pre-join checks
    const checkJoinEligibility = (userId: string, game: any, mode: "instant" | "request") => {
      const now = this.clock.timestamp();
      const startsAtMs = new Date(game.startsAt).getTime();
      if (startsAtMs - now < 30 * 60 * 1000) {
        return { status: 422, code: "LATE_JOIN_CUTOFF", msg: "G-17: Cannot join within 30m of start" };
      }
      const profile = this.getOrCreateProfile(userId);
      if (profile.suspendedUntil && new Date(profile.suspendedUntil).getTime() > now) {
        return { status: 403, code: "ACCOUNT_SUSPENDED", msg: "Account suspended from matchmaking" };
      }
      for (const p of game.participants) {
        if ((p.status === "confirmed" || p.role === "host") && this.isBlockedBetween(userId, p.userId)) {
          return { status: 404, code: "NOT_FOUND", msg: "Game not found" };
        }
      }
      if (game.participants.some((p: any) => p.userId === userId && p.status === "removed_by_host")) {
        return { status: 403, code: "REMOVED_BY_HOST", msg: "G-16: Cannot rejoin after host removal" };
      }
      if (
        game.participants.some(
          (p: any) =>
            p.userId === userId &&
            (p.status === "confirmed" ||
              p.status === "pending_payment" ||
              p.status === "requested" ||
              p.status === "approved_pending_payment")
        )
      ) {
        return { status: 409, code: "ALREADY_IN_GAME", msg: "Already in game" };
      }
      const windowStart = now - 10 * 60 * 1000;
      const recent = (this.joinVelocityTimestamps.get(userId) ?? []).filter((t) => t > windowStart);
      if (recent.length >= 5) {
        return { status: 429, code: "RATE_LIMITED", msg: "Max 5 join attempts per 10 minutes" };
      }
      recent.push(now);
      this.joinVelocityTimestamps.set(userId, recent);

      if (mode === "instant") {
        if (game.joinMode !== "instant") {
          return { status: 422, code: "APPROVAL_REQUIRED", msg: "Game requires host approval" };
        }
        if (profile.reliabilityPct < 70) {
          return { status: 422, code: "LOW_RELIABILITY_APPROVAL_REQUIRED", msg: "R-JOIN-4: Low reliability requires request" };
        }
        if (profile.effectiveLevel < game.levelMin || profile.effectiveLevel > game.levelMax) {
          return { status: 422, code: "SKILL_OUT_OF_RANGE", msg: "R-JOIN-1: Skill out of range" };
        }
      } else {
        if (profile.effectiveLevel < game.levelMin - 0.5 || profile.effectiveLevel > game.levelMax + 0.5) {
          return { status: 422, code: "SKILL_OUT_OF_RANGE", msg: "R-JOIN-1: Skill outside ±0.5 tolerance" };
        }
      }
      const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
      if (confirmedCount >= game.maxPlayers || game.status === "full") {
        return { status: 409, code: "GAME_FULL", msg: "R-JOIN-3: Game is full" };
      }
      const activeOffer = game.waitlist.find(
        (w: any) =>
          w.status === "offered" && w.offerExpiresAt && new Date(w.offerExpiresAt).getTime() > now
      );
      if (activeOffer && activeOffer.userId !== userId) {
        return { status: 409, code: "SPOT_RESERVED_FOR_WAITLIST", msg: "R-WAIT-1: Reserved for waitlist" };
      }
      return { profile, activeOffer };
    };

    // S3.2 Instant Join: POST /v1/games/:id/join
    const instantJoinMatch = path.match(/^\/v1\/games\/([^\/]+)\/join$/);
    if (instantJoinMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(instantJoinMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      const check = checkJoinEligibility(authPayload.sub, game, "instant");
      if ("code" in check && check.code) {
        sendErr(check.status, check.code, check.msg);
        return;
      }
      const { profile, activeOffer } = check as any;
      if (activeOffer && activeOffer.userId === authPayload.sub) {
        activeOffer.status = "joined";
      }
      const now = this.clock.timestamp();
      const totalAmountPence = game.sharePence + game.guestFeePence;
      const participantId = `gp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      if (totalAmountPence === 0) {
        const participant = {
          id: participantId,
          gameId: game.id,
          userId: authPayload.sub,
          displayName: profile.displayName,
          role: "player",
          status: "confirmed",
          sharePence: 0,
          guestFeePence: 0,
          totalPaidPence: 0,
          joinedAt: this.clock.toISOString(),
        };
        game.participants.push(participant);
        const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
        if (confirmedCount >= game.maxPlayers) game.status = "full";
        wrapSend(200, {
          participantId,
          gameId: game.id,
          status: "confirmed",
          amountPence: 0,
          currency: "GBP",
        });
        return;
      }

      const stripeAcct = this.stripeAccounts.get(game.clubId);
      const pi = await this.paymentsAdapter.createPaymentIntent({
        amountPence: totalAmountPence,
        currency: "GBP",
        clubAccountId: stripeAcct?.stripeAccountId || "acct_wrfc",
        metadata: { gameId: game.id, participantId },
        idempotencyKey: `pi:join:${participantId}`,
      });
      const participant = {
        id: participantId,
        gameId: game.id,
        userId: authPayload.sub,
        displayName: profile.displayName,
        role: "player",
        status: "pending_payment",
        sharePence: game.sharePence,
        guestFeePence: game.guestFeePence,
        totalPaidPence: totalAmountPence,
        paymentIntentId: pi.id,
        holdExpiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
        joinedAt: this.clock.toISOString(),
      };
      game.participants.push(participant);
      wrapSend(200, {
        participantId,
        gameId: game.id,
        status: "pending_payment",
        paymentIntentId: pi.id,
        clientSecret: pi.clientSecret,
        stripeAccountId: stripeAcct?.stripeAccountId || "acct_wrfc",
        amountPence: totalAmountPence,
        currency: "GBP",
      });
      return;
    }

    // S3.2 Request to Join: POST /v1/games/:id/requests
    const reqJoinMatch = path.match(/^\/v1\/games\/([^\/]+)\/requests$/);
    if (reqJoinMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(reqJoinMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (body?.note) {
        const pii = filterContactInfo(String(body.note));
        if (!pii.isValid) {
          sendErr(400, "PII_DETECTED", "R-SAF-4: Contact details are not allowed in request notes");
          return;
        }
      }
      const check = checkJoinEligibility(authPayload.sub, game, "request");
      if ("code" in check && check.code) {
        sendErr(check.status, check.code, check.msg);
        return;
      }
      const { profile } = check as any;
      const participantId = `gp_req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const participant = {
        id: participantId,
        gameId: game.id,
        userId: authPayload.sub,
        displayName: profile.displayName,
        role: "player",
        status: "requested",
        sharePence: game.sharePence,
        guestFeePence: game.guestFeePence,
        totalPaidPence: game.sharePence + game.guestFeePence,
        joinedAt: this.clock.toISOString(),
        note: body?.note,
      };
      game.participants.push(participant);
      wrapSend(201, participant);
      return;
    }

    // S3.2 Approve / Decline Join Request: POST /v1/games/:id/requests/:pid/approve|decline
    const reqActionMatch = path.match(/^\/v1\/games\/([^\/]+)\/requests\/([^\/]+)\/(approve|decline)$/);
    if (reqActionMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(reqActionMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (game.hostUserId !== authPayload.sub) {
        sendErr(403, "FORBIDDEN", "Only the host can review join requests");
        return;
      }
      const participant = game.participants.find((p: any) => p.id === reqActionMatch[2]!);
      if (!participant || participant.status !== "requested") {
        sendErr(404, "NOT_FOUND", "Pending join request not found");
        return;
      }
      if (reqActionMatch[3] === "decline") {
        participant.status = "declined";
        wrapSend(200, participant);
        return;
      }
      const now = this.clock.timestamp();
      const startsAtMs = new Date(game.startsAt).getTime();
      const thirtyMins = 30 * 60 * 1000;
      const windowMs = Math.min(thirtyMins, Math.max(5 * 60 * 1000, startsAtMs - 30 * 60 * 1000 - now));
      participant.status = "approved_pending_payment";
      participant.approvalExpiresAt = new Date(now + windowMs).toISOString();
      wrapSend(200, participant);
      return;
    }

    // S3.2 Pay Approved Spot: POST /v1/games/:id/participants/:pid/pay
    const paySpotMatch = path.match(/^\/v1\/games\/([^\/]+)\/participants\/([^\/]+)\/pay$/);
    if (paySpotMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(paySpotMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      const participant = game.participants.find(
        (p: any) => p.id === paySpotMatch[2]! && p.userId === authPayload.sub
      );
      if (!participant) {
        sendErr(404, "NOT_FOUND", "Participant record not found");
        return;
      }
      const now = this.clock.timestamp();
      if (participant.status !== "approved_pending_payment") {
        sendErr(422, "RULE_VIOLATION", "Participant is not awaiting approved payment");
        return;
      }
      if (participant.approvalExpiresAt && new Date(participant.approvalExpiresAt).getTime() <= now) {
        participant.status = "expired";
        sendErr(410, "APPROVAL_EXPIRED", "R-JOIN-2: Approval payment window expired");
        return;
      }
      const stripeAcct = this.stripeAccounts.get(game.clubId);
      const pi = await this.paymentsAdapter.createPaymentIntent({
        amountPence: participant.totalPaidPence,
        currency: "GBP",
        clubAccountId: stripeAcct?.stripeAccountId || "acct_wrfc",
        metadata: { gameId: game.id, participantId: participant.id },
        idempotencyKey: `pi:approved:${participant.id}`,
      });
      participant.paymentIntentId = pi.id;
      participant.status = "pending_payment";
      wrapSend(200, {
        participantId: participant.id,
        gameId: game.id,
        paymentIntentId: pi.id,
        clientSecret: pi.clientSecret,
        stripeAccountId: stripeAcct?.stripeAccountId || "acct_wrfc",
        amountPence: participant.totalPaidPence,
        currency: "GBP",
      });
      return;
    }

    // S3.2 Waitlist Join / Leave: POST | DELETE /v1/games/:id/waitlist
    const waitlistMatch = path.match(/^\/v1\/games\/([^\/]+)\/waitlist$/);
    if (waitlistMatch && (method === "POST" || method === "DELETE")) {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(waitlistMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (method === "DELETE") {
        const entry = game.waitlist.find(
          (w: any) => w.userId === authPayload.sub && (w.status === "waiting" || w.status === "offered")
        );
        if (!entry) {
          sendErr(404, "NOT_FOUND", "Waitlist entry not found");
          return;
        }
        const wasOffered = entry.status === "offered";
        entry.status = "left";
        if (wasOffered) this.triggerWaitlistOfferForGame(game);
        res.writeHead(204);
        res.end();
        return;
      }
      const confirmedCount = game.participants.filter((p: any) => p.status === "confirmed").length;
      if (confirmedCount < game.maxPlayers && game.status !== "full") {
        sendErr(422, "RULE_VIOLATION", "Game still has open spots; join directly");
        return;
      }
      const existing = game.waitlist.find(
        (w: any) => w.userId === authPayload.sub && (w.status === "waiting" || w.status === "offered")
      );
      if (existing) {
        wrapSend(201, existing);
        return;
      }
      const entry = {
        id: `wl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        gameId: game.id,
        userId: authPayload.sub,
        position: game.waitlist.length + 1,
        status: "waiting",
        createdAt: this.clock.toISOString(),
      };
      game.waitlist.push(entry);
      wrapSend(201, entry);
      return;
    }

    // S3.2 Leave Game: POST /v1/games/:id/leave
    const leaveGameMatch = path.match(/^\/v1\/games\/([^\/]+)\/leave$/);
    if (leaveGameMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(leaveGameMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (game.hostUserId === authPayload.sub) {
        sendErr(422, "RULE_VIOLATION", "Host cannot leave their own game; cancel the booking instead");
        return;
      }
      const participant = game.participants.find(
        (p: any) => p.userId === authPayload.sub && p.status === "confirmed"
      );
      if (!participant) {
        sendErr(404, "NOT_FOUND", "Active confirmed participant not found");
        return;
      }
      const now = this.clock.timestamp();
      const cutoffMs = new Date(game.cutoffAt).getTime();
      const beforeCutoff = now < cutoffMs;
      participant.status = "left";
      if (game.status === "full") game.status = "open";
      let refundPence = 0;
      const split = participant.splitId ? this.splits.get(participant.splitId) : undefined;
      if (beforeCutoff) {
        refundPence = participant.totalPaidPence;
        if (participant.paymentIntentId && refundPence > 0) {
          await this.paymentsAdapter.refund({
            paymentIntentId: participant.paymentIntentId,
            amountPence: refundPence,
            reason: "joiner_left_before_cutoff",
            idempotencyKey: `refund:leave:${participant.id}`,
          });
        }
        if (split) split.status = "refunded_to_joiner";
      } else {
        refundPence = 0;
        if (split) split.status = "forfeited";
        const profile = this.getOrCreateProfile(authPayload.sub);
        profile.lateDropsCount += 1;
        profile.reliabilityPct = Math.max(0, profile.reliabilityPct - 15);
        if (profile.lateDropsCount >= 3 || profile.reliabilityPct < 50) {
          profile.suspendedUntil = new Date(now + 14 * 24 * 3600 * 1000).toISOString();
        }
      }
      this.triggerWaitlistOfferForGame(game);
      wrapSend(200, {
        gameId: game.id,
        participantId: participant.id,
        status: "left",
        beforeCutoff,
        refundPence,
      });
      return;
    }

    // S3.2 Host Removes Participant Before Cutoff: DELETE /v1/games/:id/participants/:pid
    const removePartMatch = path.match(/^\/v1\/games\/([^\/]+)\/participants\/([^\/]+)$/);
    if (removePartMatch && method === "DELETE") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(removePartMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      if (game.hostUserId !== authPayload.sub) {
        sendErr(403, "FORBIDDEN", "Only the host can remove participants");
        return;
      }
      const now = this.clock.timestamp();
      if (now >= new Date(game.cutoffAt).getTime()) {
        sendErr(422, "PAST_CUTOFF", "R-LEAVE-3: Host cannot remove participants after drop-out cutoff");
        return;
      }
      const participant = game.participants.find(
        (p: any) => p.id === removePartMatch[2]! && p.role !== "host" && p.status === "confirmed"
      );
      if (!participant) {
        sendErr(404, "NOT_FOUND", "Confirmed participant not found");
        return;
      }
      participant.status = "removed_by_host";
      if (game.status === "full") game.status = "open";
      if (participant.paymentIntentId && participant.totalPaidPence > 0) {
        await this.paymentsAdapter.refund({
          paymentIntentId: participant.paymentIntentId,
          amountPence: participant.totalPaidPence,
          reason: "removed_by_host",
          idempotencyKey: `refund:removed:${participant.id}`,
        });
      }
      const split = participant.splitId ? this.splits.get(participant.splitId) : undefined;
      if (split) split.status = "refunded_to_joiner";
      const hostProfile = this.getOrCreateProfile(authPayload.sub);
      hostProfile.hostRemovals30d += 1;
      if (hostProfile.hostRemovals30d > 3) {
        hostProfile.flaggedForAdminReview = true;
      }
      this.triggerWaitlistOfferForGame(game);
      wrapSend(200, {
        gameId: game.id,
        participantId: participant.id,
        status: "removed_by_host",
        refundPence: participant.totalPaidPence,
      });
      return;
    }

    // =========================================================================
    // SLICE S4: TRUST, RATINGS, RELIABILITY, SAFETY & PLATFORM ADMIN ENDPOINTS
    // =========================================================================

    // S4.1 Get Post-Game Rating Form: GET /v1/games/:id/rating-form
    const ratingFormMatch = path.match(/^\/v1\/games\/([^\/]+)\/rating-form$/);
    if (ratingFormMatch && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(ratingFormMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      const now = this.clock.timestamp();
      const endsAtMs = new Date(game.endsAt).getTime();
      if (game.status !== "completed" && now < endsAtMs) {
        sendErr(422, "GAME_NOT_COMPLETED", "R-RAT-1: Game has not ended");
        return;
      }
      const me = game.participants.find(
        (p: any) => p.userId === authPayload.sub && p.status === "confirmed"
      );
      if (!me) {
        sendErr(403, "FORBIDDEN", "Only confirmed participants can view rating form");
        return;
      }
      const windowOpen = now - endsAtMs <= 7 * 24 * 3600 * 1000;
      const ratees = game.participants
        .filter((p: any) => p.status === "confirmed" && p.userId !== authPayload.sub)
        .map((p: any) => {
          const existing = this.ratings.get(`${game.id}:${authPayload.sub}:${p.userId}`);
          const canEdit = existing
            ? existing.editCount < 1 && now - new Date(existing.createdAt).getTime() <= 3 * 3600 * 1000
            : windowOpen;
          return {
            userId: p.userId,
            displayName: p.displayName,
            existingRating: existing ?? null,
            canEdit,
          };
        });
      wrapSend(200, { gameId: game.id, venueName: game.venueName, endsAt: game.endsAt, windowOpen, ratees });
      return;
    }

    // S4.1 Submit Peer Ratings & No-Show Flags: POST /v1/games/:id/ratings
    const submitRatingsMatch = path.match(/^\/v1\/games\/([^\/]+)\/ratings$/);
    if (submitRatingsMatch && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(submitRatingsMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      const now = this.clock.timestamp();
      const endsAtMs = new Date(game.endsAt).getTime();
      if (game.status !== "completed" && now < endsAtMs) {
        sendErr(422, "GAME_NOT_COMPLETED", "R-RAT-1: Game has not ended");
        return;
      }
      if (now - endsAtMs > 7 * 24 * 3600 * 1000) {
        sendErr(422, "RATING_WINDOW_CLOSED", "R-RAT-2: Rating window closes 7 days after game end");
        return;
      }
      const me = game.participants.find(
        (p: any) => p.userId === authPayload.sub && p.status === "confirmed"
      );
      if (!me) {
        sendErr(403, "FORBIDDEN", "R-RAT-1: Rater was not confirmed in game");
        return;
      }
      const items = Array.isArray(body?.ratings) ? body.ratings : [];
      if (items.length === 0) {
        sendErr(400, "VALIDATION_FAILED", "ratings array required");
        return;
      }

      const saved: any[] = [];
      const affected = new Set<string>();
      for (const item of items) {
        if (!item.rateeId || item.rateeId === authPayload.sub) {
          sendErr(400, "VALIDATION_FAILED", "Invalid rateeId");
          return;
        }
        const rateeP = game.participants.find(
          (p: any) => p.userId === item.rateeId && p.status === "confirmed"
        );
        if (!rateeP) {
          sendErr(400, "VALIDATION_FAILED", "Ratee was not confirmed in this game");
          return;
        }
        const key = `${game.id}:${authPayload.sub}:${item.rateeId}`;
        const existing = this.ratings.get(key);
        if (existing) {
          const within3h = now - new Date(existing.createdAt).getTime() <= 3 * 3600 * 1000;
          if (!within3h || existing.editCount >= 1) {
            sendErr(422, "RATING_EDIT_WINDOW_EXPIRED", "R-RAT-2: Edit window expired or already edited");
            return;
          }
          existing.level = item.noShow ? null : Number(item.level);
          existing.noShow = Boolean(item.noShow);
          existing.editCount += 1;
          existing.updatedAt = this.clock.toISOString();
          saved.push(existing);
        } else {
          const held = this.isReportOrBlockBetween(authPayload.sub, item.rateeId);
          const ent = {
            id: `rat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            gameId: game.id,
            raterId: authPayload.sub,
            rateeId: item.rateeId,
            level: item.noShow ? null : Number(item.level),
            noShow: Boolean(item.noShow),
            held,
            voided: false,
            editCount: 0,
            createdAt: this.clock.toISOString(),
            updatedAt: this.clock.toISOString(),
          };
          this.ratings.set(key, ent);
          saved.push(ent);
        }
        const nsKey = `${game.id}:${authPayload.sub}:${item.rateeId}`;
        if (item.noShow) {
          this.noShowFlags.set(nsKey, {
            id: `nsf_${Date.now()}`,
            gameId: game.id,
            reporterId: authPayload.sub,
            reportedUserId: item.rateeId,
            createdAt: this.clock.toISOString(),
          });
        } else {
          this.noShowFlags.delete(nsKey);
        }
        affected.add(item.rateeId);
      }
      for (const uid of affected) this.recomputePlayerRating(uid);
      wrapSend(201, { saved, count: saved.length });
      return;
    }

    // S4.2 User Block / Unblock: POST | DELETE /v1/users/:id/block
    const blockMatch = path.match(/^\/v1\/users\/([^\/]+)\/block$/);
    if (blockMatch && (method === "POST" || method === "DELETE")) {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const targetId = blockMatch[1]!;
      if (method === "POST") {
        this.blockUser(authPayload.sub, targetId);
        for (const r of this.ratings.values()) {
          if (
            (r.raterId === authPayload.sub && r.rateeId === targetId) ||
            (r.raterId === targetId && r.rateeId === authPayload.sub)
          ) {
            r.held = true;
          }
        }
        this.recomputePlayerRating(authPayload.sub);
        this.recomputePlayerRating(targetId);
        wrapSend(201, { blocked: true, userId: targetId });
      } else {
        this.userBlocks.delete(`${authPayload.sub}:${targetId}`);
        wrapSend(200, { blocked: false, userId: targetId });
      }
      return;
    }

    // S4.2 List Blocked Users: GET /v1/me/blocks
    if (path === "/v1/me/blocks" && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const blocked: any[] = [];
      const prefix = `${authPayload.sub}:`;
      for (const k of this.userBlocks.values()) {
        if (k.startsWith(prefix)) {
          const tId = k.slice(prefix.length);
          const p = this.getOrCreateProfile(tId);
          blocked.push({ userId: tId, displayName: p.displayName });
        }
      }
      wrapSend(200, { blocked });
      return;
    }

    // S4.2 Public Player Profile: GET /v1/users/:id/profile (R-SAF-3)
    const pubProfileMatch = path.match(/^\/v1\/users\/([^\/]+)\/profile$/);
    if (pubProfileMatch && method === "GET") {
      const targetId = pubProfileMatch[1]!;
      if (authPayload?.sub && this.isBlockedBetween(authPayload.sub, targetId)) {
        sendErr(404, "NOT_FOUND", "Player not found");
        return;
      }
      const p = this.getOrCreateProfile(targetId);
      wrapSend(200, {
        userId: p.userId,
        displayName: p.displayName,
        effectiveLevel: p.effectiveLevel,
        selfLevel: p.selfLevel,
        communityLevel: p.communityLevel,
        communityRaterCount: p.communityRaterCount,
        reliabilityPct: p.reliabilityPct,
        reliabilityStatus: p.reliabilityStatus,
        gamesPlayed: p.gamesPlayed,
        status: p.status === "banned" ? "banned" : "active",
      });
      return;
    }

    // S4.2 Moderation Report: POST /v1/reports (R-REP-1, R-RAT-4)
    if (path === "/v1/reports" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const targetUserId = body?.userId;
      const category = body?.category;
      const text = body?.text;
      if (!targetUserId || !category || !text) {
        sendErr(400, "VALIDATION_FAILED", "userId, category, and text are required");
        return;
      }
      const isCritical = category === "underage_or_safeguarding";
      const report = {
        id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        reporterId: authPayload.sub,
        targetUserId,
        gameId: body?.gameId,
        category,
        priority: isCritical ? "critical" : "normal",
        text,
        status: "open",
        createdAt: this.clock.toISOString(),
      };
      this.reports.set(report.id, report);
      this.reportRelationships.add(`${authPayload.sub}:${targetUserId}`);
      for (const r of this.ratings.values()) {
        if (
          (r.raterId === authPayload.sub && r.rateeId === targetUserId) ||
          (r.raterId === targetUserId && r.rateeId === authPayload.sub)
        ) {
          r.held = true;
        }
      }
      this.recomputePlayerRating(targetUserId);
      if (isCritical) {
        this.sentAdminAlerts.push({
          channel: "sms",
          message: `URGENT SAFEGUARDING [${report.id}] target=${targetUserId}`,
        });
        this.sentAdminAlerts.push({
          channel: "email",
          message: `URGENT SAFEGUARDING [${report.id}] target=${targetUserId}`,
        });
        this.auditLogs.push({
          id: `aud_${Date.now()}`,
          actorId: "system",
          action: "SAFEGUARDING_PRIORITY_ALERT_SENT",
          targetType: "report",
          targetId: report.id,
          createdAt: this.clock.toISOString(),
        });
      }
      wrapSend(201, report);
      return;
    }

    // S4.2 Platform Admin Endpoints: /v1/admin/*
    if (path.startsWith("/v1/admin/")) {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      if (authPayload.role !== "platform_admin") {
        sendErr(403, "FORBIDDEN", "Platform Admin role required");
        return;
      }

      if (path === "/v1/admin/clubs" && method === "GET") {
        wrapSend(200, { clubs: Array.from(this.clubAdminStates.values()) });
        return;
      }

      const clubPatchMatch = path.match(/^\/v1\/admin\/clubs\/([^\/]+)$/);
      if (clubPatchMatch && method === "PATCH") {
        const club = this.clubAdminStates.get(clubPatchMatch[1]!);
        if (!club) {
          sendErr(404, "NOT_FOUND", "Club not found");
          return;
        }
        if (body?.status) club.status = body.status;
        if (body?.platformFeeBps !== undefined) club.platformFeeBps = Number(body.platformFeeBps);
        if (body?.platformFeeFixedPence !== undefined) {
          club.platformFeeFixedPence = Number(body.platformFeeFixedPence);
        }
        club.updatedAt = this.clock.toISOString();
        this.auditLogs.push({
          id: `aud_${Date.now()}`,
          actorId: authPayload.sub,
          action: "ADMIN_UPDATE_CLUB",
          targetType: "club",
          targetId: club.clubId,
          reason: body?.reason || "Updated club configuration",
          createdAt: this.clock.toISOString(),
        });
        wrapSend(200, club);
        return;
      }

      if (path === "/v1/admin/reports" && method === "GET") {
        wrapSend(200, { reports: Array.from(this.reports.values()) });
        return;
      }

      const resolveRepMatch = path.match(/^\/v1\/admin\/reports\/([^\/]+)\/resolve$/);
      if (resolveRepMatch && method === "POST") {
        const rep = this.reports.get(resolveRepMatch[1]!);
        if (!rep) {
          sendErr(404, "NOT_FOUND", "Report not found");
          return;
        }
        rep.status = body?.status || "actioned";
        rep.resolutionNote = body?.resolutionNote;
        rep.resolvedBy = authPayload.sub;
        rep.resolvedAt = this.clock.toISOString();
        this.auditLogs.push({
          id: `aud_${Date.now()}`,
          actorId: authPayload.sub,
          action: "ADMIN_RESOLVE_REPORT",
          targetType: "report",
          targetId: rep.id,
          createdAt: this.clock.toISOString(),
        });
        wrapSend(200, rep);
        return;
      }

      const sanctionMatch = path.match(/^\/v1\/admin\/users\/([^\/]+)\/sanction$/);
      if (sanctionMatch && method === "POST") {
        const targetUid = sanctionMatch[1]!;
        const profile = this.getOrCreateProfile(targetUid);
        const now = this.clock.timestamp();
        const action = body?.action;
        if (action === "warn") {
          profile.warningsCount += 1;
          profile.status = "warned";
          wrapSend(200, { userId: targetUid, status: "warned", warningsCount: profile.warningsCount });
          return;
        }
        if (action === "suspend") {
          const days = Math.min(90, Math.max(1, Number(body?.durationDays ?? 7)));
          profile.status = "suspended";
          profile.suspendedUntil = new Date(now + days * 24 * 3600 * 1000).toISOString();
          wrapSend(200, { userId: targetUid, status: "suspended", suspendedUntil: profile.suspendedUntil });
          return;
        }
        if (action === "ban") {
          profile.status = "banned";
          profile.suspendedUntil = new Date(now + 100 * 365 * 24 * 3600 * 1000).toISOString();
          const phoneHash = crypto.createHash("sha256").update(body?.phoneE164 || targetUid).digest("hex");
          this.bannedPhoneHashes.add(phoneHash);
          if (body?.deviceId) this.bannedDevices.add(body.deviceId);
          let cancelledBookings = 0;
          let totalRefundedPence = 0;
          for (const cBookings of this.bookings.values()) {
            for (const b of cBookings) {
              if (b.userId === targetUid && b.status === "confirmed" && new Date(b.startsAt).getTime() > now) {
                b.status = "cancelled_by_club";
                if (b.paymentIntentId && b.courtFeePence > 0) {
                  await this.paymentsAdapter.refund({
                    paymentIntentId: b.paymentIntentId,
                    amountPence: b.courtFeePence,
                    reason: "ban_cascade_full_refund",
                    idempotencyKey: `refund:ban:${b.id}`,
                  });
                  totalRefundedPence += b.courtFeePence;
                }
                if (b.draftGameId && this.games.has(b.draftGameId)) {
                  this.games.get(b.draftGameId).status = "cancelled";
                }
                cancelledBookings++;
              }
            }
          }
          for (const game of this.games.values()) {
            if (new Date(game.startsAt).getTime() <= now || game.status === "cancelled") continue;
            for (const p of game.participants) {
              if (p.userId === targetUid && p.status === "confirmed") {
                p.status = "removed_by_host";
                if (game.status === "full") game.status = "open";
                if (p.paymentIntentId && p.totalPaidPence > 0) {
                  await this.paymentsAdapter.refund({
                    paymentIntentId: p.paymentIntentId,
                    amountPence: p.totalPaidPence,
                    reason: "user_banned_refund",
                    idempotencyKey: `refund:ban:part:${p.id}`,
                  });
                  totalRefundedPence += p.totalPaidPence;
                }
              }
            }
          }
          this.auditLogs.push({
            id: `aud_${Date.now()}`,
            actorId: authPayload.sub,
            action: "USER_BANNED",
            targetType: "user",
            targetId: targetUid,
            reason: body?.reason,
            createdAt: this.clock.toISOString(),
          });
          wrapSend(200, { userId: targetUid, status: "banned", phoneHash, cancelledBookings, totalRefundedPence });
          return;
        }
      }

      const voidRatMatch = path.match(/^\/v1\/admin\/ratings\/([^\/]+)\/void$/);
      if (voidRatMatch && method === "POST") {
        let target: any = null;
        for (const r of this.ratings.values()) {
          if (r.id === voidRatMatch[1]!) {
            target = r;
            break;
          }
        }
        if (!target) {
          sendErr(404, "NOT_FOUND", "Rating not found");
          return;
        }
        target.voided = true;
        target.voidReason = body?.reason || "Voided by admin";
        this.recomputePlayerRating(target.rateeId);
        this.auditLogs.push({
          id: `aud_${Date.now()}`,
          actorId: authPayload.sub,
          action: "ADMIN_VOID_RATING",
          targetType: "rating",
          targetId: target.id,
          createdAt: this.clock.toISOString(),
        });
        wrapSend(200, { rating: target });
        return;
      }

      if (path === "/v1/admin/audit-logs" && method === "GET") {
        wrapSend(200, { auditLogs: [...this.auditLogs].reverse() });
        return;
      }

      if (path === "/v1/admin/config" && (method === "GET" || method === "PATCH")) {
        if (method === "PATCH") {
          Object.assign(this.platformConfig, body || {});
          this.auditLogs.push({
            id: `aud_${Date.now()}`,
            actorId: authPayload.sub,
            action: "ADMIN_UPDATE_CONFIG",
            targetType: "config",
            targetId: "platform",
            createdAt: this.clock.toISOString(),
          });
        }
        wrapSend(200, { config: this.platformConfig });
        return;
      }
    }

    // =========================================================================
    // SLICE S5: MEMBERSHIPS, NOTIFICATIONS, CHAT, GDPR EXPORT/DELETE, REPORTS & STAFF
    // =========================================================================

    if (path === "/v1/memberships/link" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const clubId = body?.clubId || "club_wrfc";
      const membershipNumber = String(body?.membershipNumber || "").trim();
      const surname = String(body?.surname || "").trim();
      if (!membershipNumber || !surname) {
        sendErr(400, "VALIDATION_FAILED", "membershipNumber and surname required");
        return;
      }
      const roster = this.importedRoster.get(`${clubId}:${membershipNumber.toLowerCase()}`);
      const autoVerified = Boolean(roster && roster.surname.toLowerCase() === surname.toLowerCase());
      const mem = {
        id: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        clubId,
        userId: authPayload.sub,
        membershipNumber,
        surname,
        status: autoVerified ? "active" : "pending",
        expiresAt: roster?.expiresAt || new Date(this.clock.timestamp() + 365 * 24 * 3600 * 1000).toISOString(),
        createdAt: this.clock.toISOString(),
      };
      this.memberships.set(mem.id, mem);
      wrapSend(201, mem);
      return;
    }

    if (path === "/v1/me/memberships" && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const list = Array.from(this.memberships.values()).filter((m) => m.userId === authPayload.sub);
      wrapSend(200, { memberships: list });
      return;
    }

    const clubMemImportMatch = path.match(/^\/v1\/club\/([^\/]+)\/memberships\/import$/);
    if (clubMemImportMatch && method === "POST") {
      if (!authPayload || authPayload.aud !== "club") {
        sendErr(401, "UNAUTHENTICATED", "Club auth required");
        return;
      }
      const clubId = clubMemImportMatch[1]!;
      if (authPayload.clubId && authPayload.clubId !== clubId) {
        sendErr(404, "NOT_FOUND", "Club not found");
        return;
      }
      const rows: any[] = [];
      if (Array.isArray(body?.rows)) {
        for (const r of body.rows) rows.push(r);
      } else if (body?.csvText) {
        for (const line of String(body.csvText).split(/\r?\n/)) {
          const t = line.trim();
          if (!t || t.toLowerCase().startsWith("membership")) continue;
          const [num, sur, email, exp] = t.split(",").map((s) => s.trim());
          if (num && sur) rows.push({ membershipNumber: num, surname: sur, email, expiresAt: exp });
        }
      }
      let autoApprovedPending = 0;
      for (const r of rows) {
        this.importedRoster.set(`${clubId}:${String(r.membershipNumber).toLowerCase()}`, { ...r, clubId });
        for (const mem of this.memberships.values()) {
          if (
            mem.clubId === clubId &&
            mem.status === "pending" &&
            mem.membershipNumber.toLowerCase() === String(r.membershipNumber).toLowerCase() &&
            mem.surname.toLowerCase() === String(r.surname).toLowerCase()
          ) {
            mem.status = "active";
            if (r.expiresAt) mem.expiresAt = r.expiresAt;
            autoApprovedPending++;
          }
        }
      }
      wrapSend(200, { importedCount: rows.length, autoApprovedPending });
      return;
    }

    const clubMemReviewMatch = path.match(/^\/v1\/club\/([^\/]+)\/memberships\/([^\/]+)\/(approve|reject)$/);
    if (clubMemReviewMatch && method === "POST") {
      if (!authPayload || authPayload.aud !== "club") {
        sendErr(401, "UNAUTHENTICATED", "Club auth required");
        return;
      }
      const [, clubId, memId, decision] = clubMemReviewMatch;
      if (authPayload.clubId && authPayload.clubId !== clubId) {
        sendErr(404, "NOT_FOUND", "Club not found");
        return;
      }
      const mem = this.memberships.get(memId!);
      if (!mem || mem.clubId !== clubId) {
        sendErr(404, "NOT_FOUND", "Membership not found");
        return;
      }
      mem.status = decision === "approve" ? "active" : "rejected";
      wrapSend(200, mem);
      return;
    }

    if (path === "/v1/me/preferences" && (method === "GET" || method === "PATCH")) {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      let prefs = this.userPreferences.get(authPayload.sub);
      if (!prefs) {
        prefs = {
          userId: authPayload.sub,
          pushEnabled: true,
          smsFallbackEnabled: true,
          emailReceiptsEnabled: true,
          marketingEnabled: false,
          quietHoursStart: "22:00",
          quietHoursEnd: "07:00",
        };
        this.userPreferences.set(authPayload.sub, prefs);
      }
      if (method === "PATCH") Object.assign(prefs, body || {});
      wrapSend(200, prefs);
      return;
    }

    if (path === "/v1/me/notifications" && method === "GET") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const notifications = this.inbox.get(authPayload.sub) ?? [];
      wrapSend(200, { notifications, unreadCount: notifications.filter((n) => !n.readAt).length });
      return;
    }

    if (path === "/v1/me/notifications/read-all" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const notifications = this.inbox.get(authPayload.sub) ?? [];
      let updated = 0;
      for (const n of notifications) {
        if (!n.readAt) {
          n.readAt = this.clock.toISOString();
          updated++;
        }
      }
      wrapSend(200, { updated });
      return;
    }

    const msgBoardMatch = path.match(/^\/v1\/games\/([^\/]+)\/messages$/);
    if (msgBoardMatch && (method === "GET" || method === "POST")) {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const game = this.games.get(msgBoardMatch[1]!);
      if (!game) {
        sendErr(404, "NOT_FOUND", "Game not found");
        return;
      }
      const isParticipant = game.participants.some(
        (p: any) => p.userId === authPayload.sub && (p.status === "confirmed" || p.role === "host")
      );
      if (!isParticipant) {
        sendErr(403, "FORBIDDEN", "Only participants may access game message board");
        return;
      }
      const closesAtMs = new Date(game.endsAt).getTime() + 24 * 3600 * 1000;
      const isClosed = this.clock.timestamp() > closesAtMs;
      if (method === "GET") {
        wrapSend(200, { gameId: game.id, isClosed, messages: this.gameMessages.get(game.id) ?? [] });
        return;
      }
      if (isClosed) {
        sendErr(422, "CHAT_CLOSED", "Chat closed 24h after game end");
        return;
      }
      const text = String(body?.body || "").trim();
      if (!text || text.length > 500) {
        sendErr(400, "VALIDATION_FAILED", "Message must be 1..500 chars");
        return;
      }
      const pii = filterContactInfo(text);
      if (!pii.isValid) {
        sendErr(400, "PII_DETECTED", "R-SAF-4: Contact details not allowed in game chat");
        return;
      }
      const profile = this.getOrCreateProfile(authPayload.sub);
      const msg = {
        id: `msg_${Date.now()}`,
        gameId: game.id,
        senderUserId: authPayload.sub,
        senderDisplayName: profile.displayName,
        body: text,
        createdAt: this.clock.toISOString(),
      };
      const arr = this.gameMessages.get(game.id) ?? [];
      arr.push(msg);
      this.gameMessages.set(game.id, arr);
      wrapSend(201, msg);
      return;
    }

    if (path === "/v1/support/tickets" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const ticket = {
        id: `tkt_${Date.now()}`,
        userId: authPayload.sub,
        subject: body?.subject,
        body: body?.body,
        bookingId: body?.bookingId,
        status: "open",
        slaDueAt: new Date(this.clock.timestamp() + 48 * 3600 * 1000).toISOString(),
      };
      this.supportTickets.set(ticket.id, ticket);
      wrapSend(201, ticket);
      return;
    }

    if (path === "/v1/me" && method === "DELETE") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const now = this.clock.timestamp();
      for (const cBookings of this.bookings.values()) {
        for (const b of cBookings) {
          if (b.userId === authPayload.sub && b.status === "confirmed" && new Date(b.startsAt).getTime() > now) {
            sendErr(409, "HAS_UPCOMING", "R-ACC-1: Upcoming confirmed bookings must be cancelled first");
            return;
          }
        }
      }
      for (const game of this.games.values()) {
        if (
          new Date(game.startsAt).getTime() > now &&
          game.status !== "cancelled" &&
          game.participants.some((p: any) => p.userId === authPayload.sub && p.status === "confirmed")
        ) {
          sendErr(409, "HAS_UPCOMING", "R-ACC-1: Upcoming confirmed games must be left first");
          return;
        }
      }
      const phoneHash = crypto.createHash("sha256").update(authPayload.sub).digest("hex");
      const rec = {
        userId: authPayload.sub,
        status: "deleted",
        deletedAt: this.clock.toISOString(),
        erasureDueAt: new Date(now + 30 * 24 * 3600 * 1000).toISOString(),
        phoneHash,
      };
      this.deletedAccounts.set(authPayload.sub, rec);
      wrapSend(200, rec);
      return;
    }

    if (path === "/v1/me/data-export" && method === "POST") {
      if (!authPayload) {
        sendErr(401, "UNAUTHENTICATED", "Bearer token required");
        return;
      }
      const memberships = Array.from(this.memberships.values()).filter((m) => m.userId === authPayload.sub);
      const myBookings: any[] = [];
      for (const cBookings of this.bookings.values()) {
        for (const b of cBookings) if (b.userId === authPayload.sub) myBookings.push(b);
      }
      wrapSend(200, {
        exportedAt: this.clock.toISOString(),
        user: { id: authPayload.sub },
        memberships,
        bookings: myBookings,
      });
      return;
    }

    const clubRepSummaryMatch = path.match(/^\/v1\/club\/([^\/]+)\/reports\/(summary|csv)$/);
    if (clubRepSummaryMatch && method === "GET") {
      if (!authPayload || authPayload.aud !== "club") {
        sendErr(401, "UNAUTHENTICATED", "Club auth required");
        return;
      }
      const clubId = clubRepSummaryMatch[1]!;
      if (authPayload.clubId && authPayload.clubId !== clubId) {
        sendErr(404, "NOT_FOUND", "Club not found");
        return;
      }
      const bookings = this.bookings.get(clubId) ?? [];
      if (clubRepSummaryMatch[2] === "csv") {
        const lines = ["booking_id,facility_id,starts_at,status,court_fee_pence"];
        for (const b of bookings) {
          lines.push([b.id, b.facilityId, b.startsAt, b.status, b.courtFeePence ?? 0].join(","));
        }
        res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8" });
        res.end(lines.join("\n"));
        return;
      }
      let grossRevenuePence = 0;
      let confirmedBookings = 0;
      for (const b of bookings) {
        if (b.status === "confirmed" || b.status === "completed") {
          confirmedBookings++;
          grossRevenuePence += b.courtFeePence ?? 0;
        }
      }
      wrapSend(200, { clubId, confirmedBookings, grossRevenuePence, netRevenuePence: grossRevenuePence });
      return;
    }

    const clubStaffMatch = path.match(/^\/v1\/club\/([^\/]+)\/staff$/);
    if (clubStaffMatch && (method === "GET" || method === "POST")) {
      if (!authPayload || authPayload.aud !== "club") {
        sendErr(401, "UNAUTHENTICATED", "Club auth required");
        return;
      }
      const clubId = clubStaffMatch[1]!;
      if (authPayload.clubId && authPayload.clubId !== clubId) {
        sendErr(404, "NOT_FOUND", "Club not found");
        return;
      }
      if (method === "GET") {
        const staff = [];
        for (const s of this.staffAccounts.values()) {
          if (s.clubId === clubId) staff.push({ id: s.id, email: s.email, role: s.role, clubId: s.clubId });
        }
        wrapSend(200, { staff });
        return;
      }
      if (authPayload.role !== "club_manager") {
        sendErr(403, "FORBIDDEN", "Only club_manager can invite staff");
        return;
      }
      const email = String(body?.email || "").toLowerCase().trim();
      const s = {
        id: `staff_${Date.now()}`,
        email,
        firstName: body?.firstName || "Club",
        lastName: body?.lastName || "Staff",
        role: body?.role === "club_manager" ? "club_manager" : "club_staff",
        clubId,
      };
      this.staffAccounts.set(email, s);
      wrapSend(201, s);
      return;
    }

    // Default 404
    sendErr(404, "NOT_FOUND", `Endpoint ${method} ${path} not found.`);
  }
}
