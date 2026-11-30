import { Injectable, HttpStatus, Inject } from '@nestjs/common';
import crypto from 'node:crypto';
import { ApiException } from '../common/api-exception.js';
import { Clock, CLOCK_SERVICE } from '../common/clock.service.js';
import {
  EMAIL_PORT,
  PAYMENTS_PORT,
  SMS_PORT,
  type EmailPort,
  type PaymentsPort,
  type SmsPort,
} from '../ports/ports.interface.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import {
  BookAndPayService,
  type S2BookingEntity,
} from '../bookings/book-and-pay.service.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import {
  calculateReliability,
  CreateReportSchema,
  formatPublicName,
  SubmitRatingsSchema,
  updateBayesianRating,
  type AttendanceOutcome,
  type RatingInput,
  type ReportCategory,
  type ReportStatus,
} from '@sportsapp/shared';

export interface PeerRatingEntity {
  id: string;
  gameId: string;
  raterId: string;
  rateeId: string;
  level: number | null;
  noShow: boolean;
  held: boolean;
  holdReason?: string;
  voided: boolean;
  voidReason?: string;
  editCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoShowFlagEntity {
  id: string;
  gameId: string;
  reporterId: string;
  reportedUserId: string;
  createdAt: string;
}

export interface ModerationReportEntity {
  id: string;
  reporterId: string;
  targetUserId: string;
  gameId?: string;
  category: ReportCategory;
  priority: 'normal' | 'critical';
  text: string;
  status: ReportStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface PlatformClubAdminState {
  clubId: string;
  name: string;
  status: 'pending' | 'active' | 'suspended';
  platformFeeBps: number;
  platformFeeFixedPence: number;
  updatedAt: string;
}

export interface AuditLogEntity {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

@Injectable()
export class TrustService {
  public ratings = new Map<string, PeerRatingEntity>();
  public noShowFlags = new Map<string, NoShowFlagEntity>();
  public reports = new Map<string, ModerationReportEntity>();
  public reportRelationships = new Set<string>(); // "userA:userB"
  public bannedPhoneHashes = new Set<string>();
  public bannedDevices = new Set<string>();
  public clubAdminStates = new Map<string, PlatformClubAdminState>();
  public auditLogs: AuditLogEntity[] = [];
  public platformConfig: Record<string, any> = {
    maintenanceMode: false,
    instantJoinEnabled: true,
    ratingsEnabled: true,
    safeguardingAlertsEnabled: true,
    minAppVersionIos: '1.0.0',
    minAppVersionAndroid: '1.0.0',
  };

  constructor(
    private readonly clubConfigService: ClubConfigService,
    private readonly bookAndPayService: BookAndPayService,
    private readonly matchmakingService: MatchmakingService,
    @Inject(CLOCK_SERVICE) private readonly clock: Clock,
    @Inject(PAYMENTS_PORT) private readonly paymentsPort: PaymentsPort,
    @Inject(EMAIL_PORT) private readonly emailPort: EmailPort,
    @Inject(SMS_PORT) private readonly smsPort: SmsPort,
  ) {
    this.seedDefaults();
  }

  public seedDefaults() {
    this.clubAdminStates.set('club_wrfc', {
      clubId: 'club_wrfc',
      name: 'Wimbledon Racquets & Fitness Club',
      status: 'active',
      platformFeeBps: 0,
      platformFeeFixedPence: 0,
      updatedAt: this.clock.toISOString(),
    });
    this.clubAdminStates.set('club_other', {
      clubId: 'club_other',
      name: 'Other Badminton Club',
      status: 'active',
      platformFeeBps: 0,
      platformFeeFixedPence: 0,
      updatedAt: this.clock.toISOString(),
    });
  }

  public resetState() {
    this.ratings.clear();
    this.noShowFlags.clear();
    this.reports.clear();
    this.reportRelationships.clear();
    this.bannedPhoneHashes.clear();
    this.bannedDevices.clear();
    this.auditLogs = [];
    this.seedDefaults();
  }

  private recordAudit(
    actorId: string,
    action: string,
    targetType: string,
    targetId: string,
    reason?: string,
    metadata?: Record<string, any>,
  ): AuditLogEntity {
    const entry: AuditLogEntity = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      actorId,
      action,
      targetType,
      targetId,
      reason,
      metadata,
      createdAt: this.clock.toISOString(),
    };
    this.auditLogs.push(entry);
    return entry;
  }

  private isReportOrBlockBetween(u1: string, u2: string): boolean {
    return (
      this.matchmakingService.isBlockedBetween(u1, u2) ||
      this.reportRelationships.has(`${u1}:${u2}`) ||
      this.reportRelationships.has(`${u2}:${u1}`)
    );
  }

  // S4.1: GET /v1/games/:id/rating-form
  getRatingForm(userId: string, gameId: string) {
    const game = this.matchmakingService.getGameByIdOrShortCode(gameId, userId);
    const now = this.clock.timestamp();
    const endsAtMs = new Date(game.endsAt).getTime();

    if (game.status !== 'completed' && now < endsAtMs) {
      throw new ApiException(
        'GAME_NOT_COMPLETED',
        'R-RAT-1: Ratings can only be submitted after the game has ended',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const me = game.participants.find(
      (p) => p.userId === userId && p.status === 'confirmed',
    );
    if (!me) {
      throw new ApiException(
        'FORBIDDEN',
        'R-RAT-1: Only confirmed participants of this game can submit ratings',
        HttpStatus.FORBIDDEN,
      );
    }

    const windowOpen = now - endsAtMs <= 7 * 24 * 60 * 60 * 1000;
    const ratees = game.participants
      .filter((p) => p.status === 'confirmed' && p.userId !== userId)
      .map((p) => {
        const existing = this.ratings.get(`${game.id}:${userId}:${p.userId}`);
        const canEdit = existing
          ? existing.editCount < 1 &&
            now - new Date(existing.createdAt).getTime() <= 3 * 60 * 60 * 1000
          : windowOpen;
        return {
          userId: p.userId,
          displayName: p.displayName,
          existingRating: existing
            ? {
                id: existing.id,
                level: existing.level,
                noShow: existing.noShow,
                editCount: existing.editCount,
                createdAt: existing.createdAt,
              }
            : null,
          canEdit,
        };
      });

    return {
      gameId: game.id,
      venueName: game.venueName,
      endsAt: game.endsAt,
      windowOpen,
      ratees,
    };
  }

  // S4.1: POST /v1/games/:id/ratings (R-RAT-1..4, R-NOSHOW-1)
  submitRatings(userId: string, gameId: string, rawBody: any) {
    const parsed = SubmitRatingsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        parsed.error.errors[0]?.message || 'Invalid ratings payload',
        HttpStatus.BAD_REQUEST,
      );
    }

    const game = this.matchmakingService.getGameByIdOrShortCode(gameId, userId);
    const now = this.clock.timestamp();
    const endsAtMs = new Date(game.endsAt).getTime();

    if (game.status !== 'completed' && now < endsAtMs) {
      throw new ApiException(
        'GAME_NOT_COMPLETED',
        'R-RAT-1: Game has not ended yet',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (now - endsAtMs > 7 * 24 * 60 * 60 * 1000) {
      throw new ApiException(
        'RATING_WINDOW_CLOSED',
        'R-RAT-2: Rating window closes 7 days after game end',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const raterParticipant = game.participants.find(
      (p) => p.userId === userId && p.status === 'confirmed',
    );
    if (!raterParticipant) {
      throw new ApiException(
        'FORBIDDEN',
        'R-RAT-1: Rater was not a confirmed participant in this game',
        HttpStatus.FORBIDDEN,
      );
    }

    const confirmedNoShowIds = new Set<string>(
      (game as any).confirmedNoShows ?? [],
    );
    if (confirmedNoShowIds.has(userId)) {
      throw new ApiException(
        'FORBIDDEN',
        'R-RAT-1: Confirmed no-shows cannot submit ratings',
        HttpStatus.FORBIDDEN,
      );
    }

    const saved: PeerRatingEntity[] = [];
    const affectedRatees = new Set<string>();

    for (const item of parsed.data.ratings) {
      if (item.rateeId === userId) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Cannot rate yourself',
          HttpStatus.BAD_REQUEST,
        );
      }

      const rateeParticipant = game.participants.find(
        (p) => p.userId === item.rateeId && p.status === 'confirmed',
      );
      if (!rateeParticipant) {
        throw new ApiException(
          'VALIDATION_FAILED',
          `R-RAT-1: Ratee ${item.rateeId} was not a confirmed participant`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!item.noShow && (item.level === null || item.level < 1 || item.level > 7)) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Skill level between 1 and 7 is required unless marking no-show',
          HttpStatus.BAD_REQUEST,
        );
      }

      const key = `${game.id}:${userId}:${item.rateeId}`;
      const existing = this.ratings.get(key);
      if (existing) {
        const within3h =
          now - new Date(existing.createdAt).getTime() <= 3 * 60 * 60 * 1000;
        if (!within3h || existing.editCount >= 1) {
          throw new ApiException(
            'RATING_EDIT_WINDOW_EXPIRED',
            'R-RAT-2: Ratings can only be edited once within 3 hours of submission',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        }
        existing.level = item.noShow ? null : item.level;
        existing.noShow = Boolean(item.noShow);
        existing.editCount += 1;
        existing.updatedAt = this.clock.toISOString();
        saved.push(existing);
      } else {
        const held = this.isReportOrBlockBetween(userId, item.rateeId);
        const entity: PeerRatingEntity = {
          id: `rat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          gameId: game.id,
          raterId: userId,
          rateeId: item.rateeId,
          level: item.noShow ? null : item.level,
          noShow: Boolean(item.noShow),
          held,
          holdReason: held ? 'blocked_or_reported' : undefined,
          voided: false,
          editCount: 0,
          createdAt: this.clock.toISOString(),
          updatedAt: this.clock.toISOString(),
        };
        this.ratings.set(key, entity);
        saved.push(entity);
      }

      // Record or clear no-show flag (R-NOSHOW-1)
      const nsKey = `${game.id}:${userId}:${item.rateeId}`;
      if (item.noShow) {
        this.noShowFlags.set(nsKey, {
          id: `nsf_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          gameId: game.id,
          reporterId: userId,
          reportedUserId: item.rateeId,
          createdAt: this.clock.toISOString(),
        });
      } else {
        this.noShowFlags.delete(nsKey);
      }

      affectedRatees.add(item.rateeId);
    }

    for (const rateeId of affectedRatees) {
      this.recomputePlayerRating(rateeId);
    }

    return { saved, count: saved.length };
  }

  // S4.1: Recompute Bayesian community & effective skill level (R-RAT-3, R-RAT-7)
  recomputePlayerRating(userId: string) {
    const profile = this.matchmakingService.getOrCreateProfile(userId);
    const now = this.clock.timestamp();

    const rateeRatings: RatingInput[] = [];
    for (const r of this.ratings.values()) {
      if (r.rateeId !== userId || r.voided || r.noShow || r.level === null) {
        continue;
      }
      const raterProfile = this.matchmakingService.getOrCreateProfile(r.raterId);
      const ageDays = Math.max(
        0,
        (now - new Date(r.createdAt).getTime()) / (24 * 60 * 60 * 1000),
      );
      rateeRatings.push({
        rating: r.level,
        ageDays,
        raterGamesPlayed: raterProfile.gamesPlayed ?? 5,
        raterAccountAgeDays: 30,
        isSuspended: raterProfile.status === 'suspended' || raterProfile.status === 'banned',
        isHeld: r.held || this.isReportOrBlockBetween(r.raterId, r.rateeId),
      });
    }

    const result = updateBayesianRating(profile.selfLevel, rateeRatings);
    profile.communityLevel = result.communityLevel;
    profile.communityRaterCount = result.raterCount;
    profile.effectiveLevel = result.effectiveLevel;

    // R-RAT-7: Drift prompt when community diverges >= 1.5 with >= 5 raters
    if (
      result.raterCount >= 5 &&
      result.communityLevel !== null &&
      Math.abs(result.communityLevel - profile.selfLevel) >= 1.5
    ) {
      profile.driftPromptPending = true;
    } else {
      profile.driftPromptPending = false;
    }

    return {
      userId,
      selfLevel: profile.selfLevel,
      communityLevel: profile.communityLevel,
      effectiveLevel: profile.effectiveLevel,
      raterCount: profile.communityRaterCount,
      isEstablished: result.isEstablished,
      driftPromptPending: profile.driftPromptPending,
    };
  }

  runNightlyRatingAggregation(): { updatedUsers: number } {
    let updatedUsers = 0;
    for (const profile of this.matchmakingService.playerProfiles.values()) {
      this.recomputePlayerRating(profile.userId);
      updatedUsers++;
    }
    return { updatedUsers };
  }

  // S4.1: Abuse Detector (R-RAT-5) — detects reciprocal inflation pairs
  runAbuseDetector(): { heldRatingsCount: number; flaggedPairs: number } {
    const pairRatings = new Map<string, PeerRatingEntity[]>();
    for (const r of this.ratings.values()) {
      if (r.voided || r.held || r.noShow || r.level === null) continue;
      const key = [r.raterId, r.rateeId].sort().join(':');
      const arr = pairRatings.get(key) ?? [];
      arr.push(r);
      pairRatings.set(key, arr);
    }

    let heldRatingsCount = 0;
    let flaggedPairs = 0;
    const affectedUsers = new Set<string>();

    for (const [pairKey, list] of pairRatings.entries()) {
      const [u1, u2] = pairKey.split(':') as [string, string];
      const u1Profile = this.matchmakingService.getOrCreateProfile(u1);
      const u2Profile = this.matchmakingService.getOrCreateProfile(u2);

      const u1HighToU2 = list.filter(
        (r) => r.raterId === u1 && r.level !== null && r.level >= u2Profile.selfLevel + 1.5,
      );
      const u2HighToU1 = list.filter(
        (r) => r.raterId === u2 && r.level !== null && r.level >= u1Profile.selfLevel + 1.5,
      );

      if (u1HighToU2.length >= 3 && u2HighToU1.length >= 3) {
        flaggedPairs++;
        for (const r of [...u1HighToU2, ...u2HighToU1]) {
          r.held = true;
          r.holdReason = 'reciprocal_inflation';
          heldRatingsCount++;
        }
        affectedUsers.add(u1);
        affectedUsers.add(u2);

        // Auto-create moderation review item
        const repId = `rep_abuse_${Date.now()}_${flaggedPairs}`;
        this.reports.set(repId, {
          id: repId,
          reporterId: 'system_abuse_detector',
          targetUserId: u1,
          category: 'other',
          priority: 'normal',
          text: `Automated R-RAT-5 alert: Reciprocal rating inflation detected between ${u1} and ${u2}`,
          status: 'open',
          createdAt: this.clock.toISOString(),
        });
      }
    }

    for (const uId of affectedUsers) {
      this.recomputePlayerRating(uId);
    }

    return { heldRatingsCount, flaggedPairs };
  }

  // S4.1: No-Show Finaliser (R-NOSHOW-1..3, R-REL-1..2)
  finaliseNoShows(targetGameId?: string): {
    processedGames: number;
    confirmedNoShows: string[];
    voidedRatingsCount: number;
  } {
    const now = this.clock.timestamp();
    let processedGames = 0;
    const confirmedNoShows: string[] = [];
    let voidedRatingsCount = 0;

    for (const game of this.matchmakingService.games.values()) {
      if (targetGameId && game.id !== targetGameId) continue;
      if ((game as any).noShowsFinalised) continue;

      const endsAtMs = new Date(game.endsAt).getTime();
      if (!targetGameId && now < endsAtMs + 48 * 60 * 60 * 1000) {
        continue;
      }

      const confirmedParticipants = game.participants.filter(
        (p) => p.status === 'confirmed',
      );
      if (confirmedParticipants.length === 0) continue;

      const gameNoShowIds = new Set<string>((game as any).staffMarkedNoShows ?? []);

      for (const participant of confirmedParticipants) {
        const otherCount = confirmedParticipants.length - 1;
        if (otherCount <= 0) continue;

        let flagCount = 0;
        for (const flag of this.noShowFlags.values()) {
          if (
            flag.gameId === game.id &&
            flag.reportedUserId === participant.userId
          ) {
            flagCount++;
          }
        }

        // Strict majority (> 50% of other confirmed attendees)
        if (flagCount > otherCount / 2) {
          gameNoShowIds.add(participant.userId);
        }
      }

      (game as any).confirmedNoShows = Array.from(gameNoShowIds);
      (game as any).noShowsFinalised = true;
      processedGames++;

      // Void any ratings submitted by confirmed no-shows (R-NOSHOW-2)
      const recomputeRatees = new Set<string>();
      for (const r of this.ratings.values()) {
        if (r.gameId === game.id && gameNoShowIds.has(r.raterId) && !r.voided) {
          r.voided = true;
          r.voidReason = 'rater_confirmed_no_show';
          voidedRatingsCount++;
          recomputeRatees.add(r.rateeId);
        }
      }
      for (const rateeId of recomputeRatees) {
        this.recomputePlayerRating(rateeId);
      }

      // Update reliability for each participant (R-REL-1..2)
      for (const participant of confirmedParticipants) {
        const profile = this.matchmakingService.getOrCreateProfile(participant.userId);
        const isNoShow = gameNoShowIds.has(participant.userId);
        const outcome: AttendanceOutcome = isNoShow ? 'no_show' : 'attended';
        profile.attendanceHistory.unshift(outcome);
        profile.attendanceHistory = profile.attendanceHistory.slice(0, 20);
        if (isNoShow) {
          profile.recentNoShows30d += 1;
          confirmedNoShows.push(participant.userId);
        } else {
          profile.gamesPlayed += 1;
        }

        const rel = calculateReliability(
          profile.attendanceHistory,
          profile.recentNoShows30d,
        );
        profile.reliabilityPct = rel.reliabilityPct;
        profile.reliabilityStatus = rel.status;
        if (rel.suspensionDays > 0) {
          profile.status = 'suspended';
          profile.suspendedUntil = new Date(
            now + rel.suspensionDays * 24 * 60 * 60 * 1000,
          ).toISOString();
        }
      }
    }

    return { processedGames, confirmedNoShows, voidedRatingsCount };
  }

  // S4.2: User Blocking (R-SAF-5)
  blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Cannot block yourself',
        HttpStatus.BAD_REQUEST,
      );
    }
    this.matchmakingService.blockUser(blockerId, blockedId);
    // Hold existing ratings between blocked users (R-RAT-4)
    for (const r of this.ratings.values()) {
      if (
        (r.raterId === blockerId && r.rateeId === blockedId) ||
        (r.raterId === blockedId && r.rateeId === blockerId)
      ) {
        r.held = true;
        r.holdReason = 'user_blocked';
      }
    }
    this.recomputePlayerRating(blockerId);
    this.recomputePlayerRating(blockedId);
    return { blocked: true, userId: blockedId };
  }

  unblockUser(blockerId: string, blockedId: string) {
    this.matchmakingService.userBlocks.delete(`${blockerId}:${blockedId}`);
    return { blocked: false, userId: blockedId };
  }

  getBlockedUsers(blockerId: string) {
    const blocked: Array<{ userId: string; displayName: string }> = [];
    const prefix = `${blockerId}:`;
    for (const key of this.matchmakingService.userBlocks.values()) {
      if (key.startsWith(prefix)) {
        const targetId = key.slice(prefix.length);
        const profile = this.matchmakingService.getOrCreateProfile(targetId);
        blocked.push({
          userId: targetId,
          displayName: profile.displayName,
        });
      }
    }
    return { blocked };
  }

  // S4.2: Public Player Profile (R-SAF-3: First Name + Initial only)
  getPublicProfile(requesterId: string | undefined, targetUserId: string) {
    if (requesterId && this.matchmakingService.isBlockedBetween(requesterId, targetUserId)) {
      throw new ApiException('NOT_FOUND', 'Player not found', HttpStatus.NOT_FOUND);
    }
    const profile = this.matchmakingService.getOrCreateProfile(targetUserId);
    const displayName =
      profile.firstName && profile.lastName
        ? formatPublicName(profile.firstName, profile.lastName)
        : profile.displayName;

    return {
      userId: profile.userId,
      displayName,
      effectiveLevel: profile.effectiveLevel,
      selfLevel: profile.selfLevel,
      communityLevel: profile.communityLevel,
      communityRaterCount: profile.communityRaterCount,
      reliabilityPct: profile.reliabilityPct,
      reliabilityStatus: profile.reliabilityStatus,
      gamesPlayed: profile.gamesPlayed,
      status: profile.status === 'banned' ? 'banned' : 'active',
    };
  }

  // S4.2: Moderation Reports (R-REP-1 + R-RAT-4)
  async createReport(reporterId: string, rawBody: any) {
    const parsed = CreateReportSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        parsed.error.errors[0]?.message || 'Invalid report payload',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { userId: targetUserId, gameId, category, text } = parsed.data;
    if (reporterId === targetUserId) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Cannot report yourself',
        HttpStatus.BAD_REQUEST,
      );
    }

    const isCritical = category === 'underage_or_safeguarding';
    const report: ModerationReportEntity = {
      id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      reporterId,
      targetUserId,
      gameId,
      category,
      priority: isCritical ? 'critical' : 'normal',
      text,
      status: 'open',
      createdAt: this.clock.toISOString(),
    };
    this.reports.set(report.id, report);
    this.reportRelationships.add(`${reporterId}:${targetUserId}`);

    // Hold any ratings between reporter & reported user (R-RAT-4)
    for (const r of this.ratings.values()) {
      if (
        (r.raterId === reporterId && r.rateeId === targetUserId) ||
        (r.raterId === targetUserId && r.rateeId === reporterId)
      ) {
        r.held = true;
        r.holdReason = 'moderation_report';
      }
    }
    this.recomputePlayerRating(targetUserId);

    // R-REP-1: Immediate SMS + Email safeguarding alert to platform admin
    if (isCritical) {
      await this.smsPort.sendSms(
        '+447700900001',
        `URGENT RALLY SAFEGUARDING ALERT [${report.id}]: Underage/safeguarding report against ${targetUserId}. Review immediately.`,
      );
      await this.emailPort.sendEmail(
        'safeguarding@rally.uk',
        `CRITICAL Safeguarding Report ${report.id}`,
        `<p>Safeguarding report filed by ${reporterId} against ${targetUserId}.</p><p>Details: ${text}</p>`,
      );
      this.recordAudit(
        'system',
        'SAFEGUARDING_PRIORITY_ALERT_SENT',
        'report',
        report.id,
        'R-REP-1 immediate admin SMS + email dispatch',
        { targetUserId },
      );
    }

    return report;
  }

  // S4.2: Platform Admin Endpoints (Spec §8.5)
  getAdminClubs() {
    return { clubs: Array.from(this.clubAdminStates.values()) };
  }

  updateAdminClub(
    adminId: string,
    clubId: string,
    body: {
      status?: 'pending' | 'active' | 'suspended';
      platformFeeBps?: number;
      platformFeeFixedPence?: number;
      reason?: string;
    },
  ) {
    const existing = this.clubAdminStates.get(clubId);
    if (!existing) {
      throw new ApiException('NOT_FOUND', 'Club not found', HttpStatus.NOT_FOUND);
    }
    if (body.status) existing.status = body.status;
    if (body.platformFeeBps !== undefined) {
      if (body.platformFeeBps < 0 || body.platformFeeBps > 3000) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'platformFeeBps must be between 0 and 3000',
          HttpStatus.BAD_REQUEST,
        );
      }
      existing.platformFeeBps = body.platformFeeBps;
    }
    if (body.platformFeeFixedPence !== undefined) {
      if (body.platformFeeFixedPence < 0) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'platformFeeFixedPence cannot be negative',
          HttpStatus.BAD_REQUEST,
        );
      }
      existing.platformFeeFixedPence = body.platformFeeFixedPence;
    }
    existing.updatedAt = this.clock.toISOString();

    this.recordAudit(
      adminId,
      'ADMIN_UPDATE_CLUB',
      'club',
      clubId,
      body.reason || 'Platform admin club update',
      { ...body },
    );

    return existing;
  }

  getAdminReports(status?: ReportStatus) {
    let list = Array.from(this.reports.values());
    if (status) {
      list = list.filter((r) => r.status === status);
    }
    list.sort((a, b) => {
      if (a.priority === 'critical' && b.priority !== 'critical') return -1;
      if (b.priority === 'critical' && a.priority !== 'critical') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
    return { reports: list };
  }

  resolveAdminReport(
    adminId: string,
    reportId: string,
    body: { status: 'in_review' | 'actioned' | 'dismissed'; resolutionNote?: string },
  ) {
    const report = this.reports.get(reportId);
    if (!report) {
      throw new ApiException('NOT_FOUND', 'Report not found', HttpStatus.NOT_FOUND);
    }
    report.status = body.status;
    report.resolutionNote = body.resolutionNote;
    report.resolvedBy = adminId;
    report.resolvedAt = this.clock.toISOString();

    this.recordAudit(
      adminId,
      'ADMIN_RESOLVE_REPORT',
      'report',
      reportId,
      body.resolutionNote || `Marked report ${body.status}`,
    );

    return report;
  }

  // R-BAN-1: Warn, Suspend (1-90d), or Ban user with 100% refunds on future bookings/joins
  async sanctionUser(
    adminId: string,
    targetUserId: string,
    body: {
      action: 'warn' | 'suspend' | 'ban';
      reason: string;
      durationDays?: number;
      phoneE164?: string;
      deviceId?: string;
    },
  ) {
    if (!body?.reason || body.reason.trim().length < 3) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'A clear moderation reason is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const profile = this.matchmakingService.getOrCreateProfile(targetUserId);
    const now = this.clock.timestamp();

    if (body.action === 'warn') {
      profile.warningsCount += 1;
      profile.status = 'warned';
      this.recordAudit(adminId, 'USER_WARNED', 'user', targetUserId, body.reason);
      return {
        userId: targetUserId,
        status: profile.status,
        warningsCount: profile.warningsCount,
        cancelledBookings: 0,
        cancelledGameParticipations: 0,
        totalRefundedPence: 0,
      };
    }

    if (body.action === 'suspend') {
      const days = Math.min(90, Math.max(1, Number(body.durationDays ?? 7)));
      profile.status = 'suspended';
      profile.suspendedUntil = new Date(
        now + days * 24 * 60 * 60 * 1000,
      ).toISOString();
      this.recordAudit(
        adminId,
        'USER_SUSPENDED',
        'user',
        targetUserId,
        body.reason,
        { durationDays: days },
      );
      return {
        userId: targetUserId,
        status: profile.status,
        suspendedUntil: profile.suspendedUntil,
        cancelledBookings: 0,
        cancelledGameParticipations: 0,
        totalRefundedPence: 0,
      };
    }

    // BAN (R-BAN-1)
    profile.status = 'banned';
    profile.suspendedUntil = new Date(
      now + 100 * 365 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const phoneHash = crypto
      .createHash('sha256')
      .update(body.phoneE164 || targetUserId)
      .digest('hex');
    this.bannedPhoneHashes.add(phoneHash);
    if (body.deviceId) {
      this.bannedDevices.add(body.deviceId);
    }

    let cancelledBookings = 0;
    let cancelledGameParticipations = 0;
    let totalRefundedPence = 0;

    // 1. Cancel all future confirmed bookings owned by the banned user (100% refund)
    for (const [clubId, cBookings] of this.clubConfigService.bookings.entries()) {
      const stripeAcct = this.bookAndPayService.stripeAccounts.get(clubId);
      for (const b of cBookings as S2BookingEntity[]) {
        if (
          b.userId === targetUserId &&
          b.status === 'confirmed' &&
          new Date(b.startsAt).getTime() > now
        ) {
          b.status = 'cancelled_by_club' as any;
          b.cancelledAt = this.clock.toISOString();
          b.cancellationReason = 'Account banned';
          if (b.paymentIntentId && b.courtFeePence > 0) {
            await this.paymentsPort.createRefund({
              clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
              paymentIntentId: b.paymentIntentId,
              amountPence: b.courtFeePence,
              reason: 'ban_cascade_full_refund',
            });
            totalRefundedPence += b.courtFeePence;
          }
          if (b.draftGameId && this.matchmakingService.games.has(b.draftGameId)) {
            this.matchmakingService.games.get(b.draftGameId)!.status = 'cancelled';
          }
          cancelledBookings++;
        }
      }
    }

    // 2. Remove from all future open/full games & refund 100%
    for (const game of this.matchmakingService.games.values()) {
      if (new Date(game.startsAt).getTime() <= now) continue;
      if (game.status === 'cancelled') continue;

      if (game.hostUserId === targetUserId) {
        game.status = 'cancelled';
        // Also refund any confirmed joiners
        const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);
        for (const p of game.participants) {
          if (p.role !== 'host' && p.status === 'confirmed' && p.paymentIntentId) {
            await this.paymentsPort.createRefund({
              clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
              paymentIntentId: p.paymentIntentId,
              amountPence: p.totalPaidPence,
              reason: 'host_banned_game_cancelled',
            });
            totalRefundedPence += p.totalPaidPence;
          }
        }
        continue;
      }

      const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);
      for (const p of game.participants) {
        if (p.userId === targetUserId && p.status === 'confirmed') {
          p.status = 'removed_by_host';
          if (game.status === 'full') game.status = 'open';
          if (p.paymentIntentId && p.totalPaidPence > 0) {
            await this.paymentsPort.createRefund({
              clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
              paymentIntentId: p.paymentIntentId,
              amountPence: p.totalPaidPence,
              reason: 'user_banned_refund',
            });
            totalRefundedPence += p.totalPaidPence;
          }
          if (p.splitId) {
            const spl = this.matchmakingService.splits.get(p.splitId);
            if (spl) spl.status = 'refunded_to_joiner';
          }
          cancelledGameParticipations++;
          this.matchmakingService.triggerWaitlistOffer(game);
        }
      }
    }

    this.recordAudit(adminId, 'USER_BANNED', 'user', targetUserId, body.reason, {
      phoneHash,
      deviceId: body.deviceId,
      cancelledBookings,
      cancelledGameParticipations,
      totalRefundedPence,
    });

    return {
      userId: targetUserId,
      status: 'banned',
      phoneHash,
      cancelledBookings,
      cancelledGameParticipations,
      totalRefundedPence,
    };
  }

  // R-RAT-10: Void rating by admin
  voidRating(adminId: string, ratingId: string, body: { reason?: string }) {
    let target: PeerRatingEntity | undefined;
    for (const r of this.ratings.values()) {
      if (r.id === ratingId) {
        target = r;
        break;
      }
    }
    if (!target) {
      throw new ApiException('NOT_FOUND', 'Rating not found', HttpStatus.NOT_FOUND);
    }
    target.voided = true;
    target.voidReason = body?.reason || 'Voided by platform admin';

    const updatedRating = this.recomputePlayerRating(target.rateeId);
    this.recordAudit(
      adminId,
      'ADMIN_VOID_RATING',
      'rating',
      ratingId,
      target.voidReason,
      { rateeId: target.rateeId },
    );

    return { rating: target, updatedProfile: updatedRating };
  }

  getAuditLogs() {
    return { auditLogs: [...this.auditLogs].reverse() };
  }

  getPlatformConfig() {
    return { config: this.platformConfig };
  }

  updatePlatformConfig(adminId: string, body: Record<string, any>) {
    Object.assign(this.platformConfig, body);
    this.recordAudit(
      adminId,
      'ADMIN_UPDATE_CONFIG',
      'config',
      'platform',
      'Remote config & feature flags updated',
      body,
    );
    return { config: this.platformConfig };
  }
}
