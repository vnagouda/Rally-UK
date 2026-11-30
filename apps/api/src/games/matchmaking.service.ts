import { Injectable, HttpStatus, Inject, Optional } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { BookAndPayService, type S2BookingEntity } from '../bookings/book-and-pay.service.js';
import { CLOCK_SERVICE, type Clock } from '../common/clock.service.js';
import { PAYMENTS_PORT, type PaymentsPort } from '../ports/ports.interface.js';
import { LocalStatePersistenceService } from '../common/persistence/local-state-persistence.service.js';
import {
  calculateJoinerShare as calculateShare,
  filterContactInfo,
  REDIS_KEYS,
} from '@sportsapp/shared';

export interface GameParticipantEntity {
  id: string;
  gameId: string;
  userId: string;
  displayName: string;
  role: 'host' | 'player';
  status:
    | 'confirmed'
    | 'pending_payment'
    | 'requested'
    | 'approved_pending_payment'
    | 'declined'
    | 'expired'
    | 'left'
    | 'removed_by_host'
    | 'failed_game_full';
  sharePence: number;
  guestFeePence: number;
  totalPaidPence: number;
  paymentIntentId?: string;
  splitId?: string;
  approvalExpiresAt?: string;
  holdExpiresAt?: string;
  joinedAt: string;
  note?: string;
}

export interface SplitEntity {
  id: string;
  gameId: string;
  bookingId: string;
  participantId: string;
  userId: string;
  sharePence: number;
  guestFeePence: number;
  totalPence: number;
  status:
    | 'pending'
    | 'paid'
    | 'reimbursed_to_booker'
    | 'refunded_to_joiner'
    | 'forfeited';
  paymentIntentId?: string;
  reimbursementRefundId?: string;
}

export interface WaitlistEntryEntity {
  id: string;
  gameId: string;
  userId: string;
  position: number;
  status: 'waiting' | 'offered' | 'expired' | 'joined' | 'left';
  offerExpiresAt?: string;
  createdAt: string;
}

export interface GameEntity {
  id: string;
  shortCode: string;
  bookingId: string;
  clubId: string;
  venueId: string;
  facilityId: string;
  hostUserId: string;
  hostDisplayName: string;
  hostReliabilityPct: number;
  format: 'singles' | 'doubles';
  status: 'draft' | 'open' | 'full' | 'closed' | 'in_progress' | 'completed' | 'cancelled';
  joinMode: 'instant' | 'approval';
  costSplit: 'equal' | 'host_covers';
  visibility: 'public' | 'link_only';
  minPlayersToPlay: number;
  maxPlayers: number;
  playersWanted: number;
  levelMin: number;
  levelMax: number;
  dropCutoffHours: 2 | 6 | 12 | 24 | 48;
  cutoffAt: string;
  cutoffDeferred: boolean;
  cutoffProcessed: boolean;
  startsAt: string;
  endsAt: string;
  courtFeePence: number;
  sharePence: number;
  bookerRemainderPence: number;
  guestFeePence: number;
  note?: string;
  latitude: number;
  longitude: number;
  venueName: string;
  facilityName: string;
  participants: GameParticipantEntity[];
  waitlist: WaitlistEntryEntity[];
  ratingPromptQueued?: boolean;
  createdAt: string;
}

export interface PlayerTrustProfile {
  userId: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  selfLevel: number;
  communityLevel: number | null;
  communityRaterCount: number;
  effectiveLevel: number;
  driftPromptPending: boolean;
  reliabilityPct: number;
  reliabilityStatus: 'NEW' | 'NORMAL' | 'REQUEST_ONLY' | 'SUSPENDED';
  attendanceHistory: Array<'attended' | 'late_drop' | 'no_show'>;
  gamesPlayed: number;
  recentNoShows30d: number;
  status: 'active' | 'warned' | 'suspended' | 'banned';
  warningsCount: number;
  suspendedUntil?: string;
  lateDropsCount: number;
  approvalExpiries30d: number;
  hostRemovals30d: number;
  flaggedForAdminReview: boolean;
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

@Injectable()
export class MatchmakingService {
  public games = new Map<string, GameEntity>();
  public shortCodeIndex = new Map<string, string>();
  public splits = new Map<string, SplitEntity>();
  public playerProfiles = new Map<string, PlayerTrustProfile>();
  public userBlocks = new Set<string>(); // "blockerId:blockedId"
  public joinVelocityTimestamps = new Map<string, number[]>(); // userId -> timestamps
  public redisSpotLocks = new Map<string, number>(); // key -> expiresAt
  public notificationHandler?: (params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    critical?: boolean;
    data?: Record<string, any>;
  }) => void;

  constructor(
    private readonly clubConfigService: ClubConfigService,
    private readonly venuesService: VenuesService,
    private readonly bookAndPayService: BookAndPayService,
    @Inject(CLOCK_SERVICE) private readonly clock: Clock,
    @Inject(PAYMENTS_PORT) private readonly paymentsPort: PaymentsPort,
    @Optional() private readonly persistence?: LocalStatePersistenceService,
  ) {
    this.seedDefaultPlayers();
    this.hydrateFromPersistence();
    this.persistence?.registerHydrationHook(() => this.hydrateFromPersistence());
    this.bookAndPayService.participantWebhookHandler = (pi: any) =>
      this.handleParticipantWebhookSucceeded(pi);
    this.bookAndPayService.bookingConfirmedHandler = (booking: S2BookingEntity) =>
      this.syncConfirmedDraftGame(booking);
    this.bookAndPayService.gameLookupHandler = (gameId: string) =>
      this.games.get(gameId);
    this.bookAndPayService.bookingCancelledHandler = (booking: S2BookingEntity) => {
      if (booking.draftGameId && this.games.has(booking.draftGameId)) {
        this.games.get(booking.draftGameId)!.status = 'cancelled';
        this.persistState();
      }
    };
  }

  public hydrateFromPersistence(): void {
    const data = this.persistence?.loadNamespace<{
      games?: Array<[string, GameEntity]>;
      shortCodeIndex?: Array<[string, string]>;
      splits?: Array<[string, SplitEntity]>;
      playerProfiles?: Array<[string, PlayerTrustProfile]>;
      userBlocks?: string[];
    }>('games');
    if (!data) return;

    if (Array.isArray(data.games)) {
      this.games.clear();
      for (const [k, v] of data.games) this.games.set(k, v);
    }
    if (Array.isArray(data.shortCodeIndex)) {
      this.shortCodeIndex.clear();
      for (const [k, v] of data.shortCodeIndex) this.shortCodeIndex.set(k, v);
    }
    if (Array.isArray(data.splits)) {
      this.splits.clear();
      for (const [k, v] of data.splits) this.splits.set(k, v);
    }
    if (Array.isArray(data.playerProfiles)) {
      for (const [k, v] of data.playerProfiles) this.playerProfiles.set(k, v);
    }
    if (Array.isArray(data.userBlocks)) {
      this.userBlocks.clear();
      for (const b of data.userBlocks) this.userBlocks.add(b);
    }
  }

  public persistState(): void {
    if (!this.persistence) return;
    this.persistence.saveNamespace('games', {
      games: Array.from(this.games.entries()),
      shortCodeIndex: Array.from(this.shortCodeIndex.entries()),
      splits: Array.from(this.splits.entries()),
      playerProfiles: Array.from(this.playerProfiles.entries()),
      userBlocks: Array.from(this.userBlocks.values()),
    });
  }

  public syncConfirmedDraftGame(booking: S2BookingEntity) {
    if (!booking.draftGameId) return;
    const draft = this.bookAndPayService.draftGames.get(booking.draftGameId);
    if (!draft || this.games.has(draft.id)) return;
    const format: 'singles' | 'doubles' = draft.format === 'singles' ? 'singles' : 'doubles';
    const maxJoiners = format === 'singles' ? 1 : 7;
    const defaultJoiners = format === 'singles' ? 1 : 3;
    const requestedJoiners =
      draft.playersWanted !== undefined
        ? Number(draft.playersWanted)
        : draft.maxPlayers !== undefined
          ? Math.max(1, Number(draft.maxPlayers) - 1)
          : defaultJoiners;
    const playersWanted = Math.min(maxJoiners, Math.max(1, requestedJoiners));
    const totalPlayers = playersWanted + 1;
    const minPlayersToPlay = Number(
      draft.minPlayersToPlay ?? draft.minPlayers ?? (format === 'singles' ? 2 : Math.min(4, totalPlayers)),
    );
    const costSplit: 'equal' | 'host_covers' =
      (draft.costSplit ?? draft.splitMode) === 'host_covers' ? 'host_covers' : 'equal';
    const joinMode: 'instant' | 'approval' = draft.joinMode === 'approval' ? 'approval' : 'instant';
    const visibility: 'public' | 'link_only' = draft.visibility === 'link_only' ? 'link_only' : 'public';
    const dropCutoffHours = ([2, 6, 12, 24, 48].includes(Number(draft.dropCutoffHours))
      ? Number(draft.dropCutoffHours)
      : 24) as 2 | 6 | 12 | 24 | 48;
    const shareCalc =
      costSplit === 'host_covers'
        ? { sharePence: 0, bookerRemainderPence: booking.courtFeePence }
        : calculateShare(booking.courtFeePence, totalPlayers);
    const pRules = this.clubConfigService.getPriceRules(booking.clubId);
    const guestFeePence = pRules[0]?.guestFeePence ?? 0;
    const startsAtMs = new Date(booking.startsAt).getTime();
    const cutoffAt = new Date(startsAtMs - dropCutoffHours * 60 * 60 * 1000).toISOString();
    const hostProfile = this.getOrCreateProfile(booking.userId);
    const facs = this.clubConfigService.getFacilities(booking.clubId);
    const fac = facs.find((f) => f.id === booking.facilityId);
    const venue = this.venuesService.getVenueById('ven_wrfc');
    const shortCode = draft.shortCode || `g_${Math.random().toString(36).substring(2, 8)}`;

    const hostParticipant: GameParticipantEntity = {
      id: `gp_host_${draft.id}`,
      gameId: draft.id,
      userId: booking.userId,
      displayName: hostProfile.displayName,
      role: 'host',
      status: 'confirmed',
      sharePence: 0,
      guestFeePence: 0,
      totalPaidPence: booking.courtFeePence,
      joinedAt: this.clock.toISOString(),
    };

    const game: GameEntity = {
      id: draft.id,
      shortCode,
      bookingId: booking.id,
      clubId: booking.clubId,
      venueId: venue.id,
      facilityId: booking.facilityId,
      hostUserId: booking.userId,
      hostDisplayName: hostProfile.displayName,
      hostReliabilityPct: hostProfile.reliabilityPct,
      format,
      status: 'open',
      joinMode,
      costSplit,
      visibility,
      minPlayersToPlay,
      maxPlayers: totalPlayers,
      playersWanted,
      levelMin: Number(draft.levelMin ?? 1),
      levelMax: Number(draft.levelMax ?? 7),
      dropCutoffHours,
      cutoffAt,
      cutoffDeferred: false,
      cutoffProcessed: false,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      courtFeePence: booking.courtFeePence,
      sharePence: shareCalc.sharePence,
      bookerRemainderPence: shareCalc.bookerRemainderPence,
      guestFeePence,
      note: draft.note ? String(draft.note) : undefined,
      latitude: venue.latitude,
      longitude: venue.longitude,
      venueName: venue.name,
      facilityName: fac?.name ?? 'Court 1',
      participants: [hostParticipant],
      waitlist: [],
      createdAt: this.clock.toISOString(),
    };

    this.games.set(game.id, game);
    this.shortCodeIndex.set(shortCode, game.id);
    this.persistState();
  }

  public seedDefaultPlayers() {
    this.playerProfiles.set('usr_player_1', {
      userId: 'usr_player_1',
      displayName: 'David S.',
      firstName: 'David',
      lastName: 'Smith',
      selfLevel: 4.0,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.0,
      driftPromptPending: false,
      reliabilityPct: 95,
      reliabilityStatus: 'NORMAL',
      attendanceHistory: ['attended', 'attended', 'attended', 'attended'],
      gamesPlayed: 4,
      recentNoShows30d: 0,
      status: 'active',
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set('usr_player_2', {
      userId: 'usr_player_2',
      displayName: 'Alice J.',
      firstName: 'Alice',
      lastName: 'Jones',
      selfLevel: 4.0,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.0,
      driftPromptPending: false,
      reliabilityPct: 90,
      reliabilityStatus: 'NORMAL',
      attendanceHistory: ['attended', 'attended', 'attended'],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: 'active',
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set('usr_player_3', {
      userId: 'usr_player_3',
      displayName: 'Marcus T.',
      firstName: 'Marcus',
      lastName: 'Taylor',
      selfLevel: 4.5,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 4.5,
      driftPromptPending: false,
      reliabilityPct: 88,
      reliabilityStatus: 'NORMAL',
      attendanceHistory: ['attended', 'attended', 'attended'],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: 'active',
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
    this.playerProfiles.set('usr_player_4', {
      userId: 'usr_player_4',
      displayName: 'Emma W.',
      firstName: 'Emma',
      lastName: 'Watson',
      selfLevel: 3.5,
      communityLevel: null,
      communityRaterCount: 0,
      effectiveLevel: 3.5,
      driftPromptPending: false,
      reliabilityPct: 92,
      reliabilityStatus: 'NORMAL',
      attendanceHistory: ['attended', 'attended', 'attended'],
      gamesPlayed: 3,
      recentNoShows30d: 0,
      status: 'active',
      warningsCount: 0,
      lateDropsCount: 0,
      approvalExpiries30d: 0,
      hostRemovals30d: 0,
      flaggedForAdminReview: false,
    });
  }

  public getOrCreateProfile(userId: string): PlayerTrustProfile {
    let p = this.playerProfiles.get(userId);
    if (!p) {
      p = {
        userId,
        displayName: `Player ${userId.slice(-4)}`,
        firstName: 'Player',
        lastName: userId.slice(-4),
        selfLevel: 4.0,
        communityLevel: null,
        communityRaterCount: 0,
        effectiveLevel: 4.0,
        driftPromptPending: false,
        reliabilityPct: 100,
        reliabilityStatus: 'NEW',
        attendanceHistory: [],
        gamesPlayed: 0,
        recentNoShows30d: 0,
        status: 'active',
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

  public blockUser(blockerId: string, blockedId: string) {
    this.userBlocks.add(`${blockerId}:${blockedId}`);
    this.persistState();
  }

  public isBlockedBetween(u1: string, u2: string): boolean {
    return this.userBlocks.has(`${u1}:${u2}`) || this.userBlocks.has(`${u2}:${u1}`);
  }

  // S3.1: Open a confirmed booking to players (POST /v1/bookings/:id/game)
  openBookingToGame(userId: string, bookingId: string, body: any): GameEntity {
    const booking = this.bookAndPayService.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (booking.status !== 'confirmed') {
      throw new ApiException(
        'RULE_VIOLATION',
        'R-GAME-1: Only a confirmed booking can be opened to players',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Check R-GAME-1 uniqueness
    for (const g of this.games.values()) {
      if (g.bookingId === bookingId && g.status !== 'cancelled') {
        throw new ApiException(
          'GAME_ALREADY_EXISTS',
          'Booking already has an active game attached',
          HttpStatus.CONFLICT,
        );
      }
    }

    // Check R-GAME-3: must be >= 2 hours before start
    const now = this.clock.timestamp();
    const startsAtMs = new Date(booking.startsAt).getTime();
    if (startsAtMs - now < 2 * 60 * 60 * 1000) {
      throw new ApiException(
        'TOO_LATE_TO_OPEN',
        'R-GAME-3: Bookings can only be opened to players at least 2 hours before start time',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Check R-SAF-4 PII filter on note
    if (body?.note) {
      const pii = filterContactInfo(String(body.note));
      if (!pii.isValid) {
        throw new ApiException(
          'PII_DETECTED',
          'R-SAF-4: Contact information (phone, email, URL) is not permitted in game notes',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const format: 'singles' | 'doubles' = body?.format === 'singles' ? 'singles' : 'doubles';
    const maxJoiners = format === 'singles' ? 1 : 7;
    const playersWanted = Math.min(
      maxJoiners,
      Math.max(1, Number(body?.playersWanted ?? maxJoiners)),
    );
    const totalPlayers = playersWanted + 1;
    const minPlayersToPlay = Number(
      body?.minPlayersToPlay ?? (format === 'singles' ? 2 : 4),
    );
    const levelMin = Number(body?.levelMin ?? 1);
    const levelMax = Number(body?.levelMax ?? 7);
    if (levelMin < 1 || levelMax > 7 || levelMin > levelMax) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid skill level range (must be 1..7 with levelMin <= levelMax)',
        HttpStatus.BAD_REQUEST,
      );
    }

    const costSplit: 'equal' | 'host_covers' =
      body?.costSplit === 'host_covers' ? 'host_covers' : 'equal';
    const joinMode: 'instant' | 'approval' =
      body?.joinMode === 'approval' ? 'approval' : 'instant';
    const visibility: 'public' | 'link_only' =
      body?.visibility === 'link_only' ? 'link_only' : 'public';
    const dropCutoffHours = ([2, 6, 12, 24, 48].includes(Number(body?.dropCutoffHours))
      ? Number(body.dropCutoffHours)
      : 24) as 2 | 6 | 12 | 24 | 48;

    const shareCalc =
      costSplit === 'host_covers'
        ? { sharePence: 0, bookerRemainderPence: booking.courtFeePence }
        : calculateShare(booking.courtFeePence, totalPlayers);

    const pRules = this.clubConfigService.getPriceRules(booking.clubId);
    const guestFeePence = pRules[0]?.guestFeePence ?? 0;

    const cutoffAt = new Date(
      startsAtMs - dropCutoffHours * 60 * 60 * 1000,
    ).toISOString();

    const hostProfile = this.getOrCreateProfile(userId);
    const facs = this.clubConfigService.getFacilities(booking.clubId);
    const fac = facs.find((f) => f.id === booking.facilityId);
    const venue = this.venuesService.getVenueById('ven_wrfc');

    const gameId = `gm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const shortCode = `g_${Math.random().toString(36).substring(2, 8)}`;

    const hostParticipant: GameParticipantEntity = {
      id: `gp_host_${gameId}`,
      gameId,
      userId,
      displayName: hostProfile.displayName,
      role: 'host',
      status: 'confirmed',
      sharePence: 0,
      guestFeePence: 0,
      totalPaidPence: booking.courtFeePence,
      joinedAt: this.clock.toISOString(),
    };

    const game: GameEntity = {
      id: gameId,
      shortCode,
      bookingId,
      clubId: booking.clubId,
      venueId: venue.id,
      facilityId: booking.facilityId,
      hostUserId: userId,
      hostDisplayName: hostProfile.displayName,
      hostReliabilityPct: hostProfile.reliabilityPct,
      format,
      status: 'open',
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
      sharePence: shareCalc.sharePence,
      bookerRemainderPence: shareCalc.bookerRemainderPence,
      guestFeePence,
      note: body?.note,
      latitude: venue.latitude,
      longitude: venue.longitude,
      venueName: venue.name,
      facilityName: fac?.name ?? 'Court 1',
      participants: [hostParticipant],
      waitlist: [],
      createdAt: this.clock.toISOString(),
    };

    booking.draftGameId = gameId;
    this.games.set(gameId, game);
    this.shortCodeIndex.set(shortCode, gameId);
    this.persistState();
    this.bookAndPayService.persistState();
    return game;
  }

  // S3.1: Edit game (PATCH /v1/games/:id)
  updateGame(userId: string, gameId: string, body: any): GameEntity {
    const game = this.games.get(gameId);
    if (!game) {
      throw new ApiException('NOT_FOUND', 'Game not found', HttpStatus.NOT_FOUND);
    }
    if (game.hostUserId !== userId) {
      throw new ApiException('FORBIDDEN', 'Only the host can edit this game', HttpStatus.FORBIDDEN);
    }
    if (body?.note !== undefined) {
      const pii = filterContactInfo(String(body.note));
      if (!pii.isValid) {
        throw new ApiException(
          'PII_DETECTED',
          'R-SAF-4: Contact details are not allowed in game notes',
          HttpStatus.BAD_REQUEST,
        );
      }
      game.note = body.note;
    }
    if (body?.levelMin !== undefined) game.levelMin = Number(body.levelMin);
    if (body?.levelMax !== undefined) game.levelMax = Number(body.levelMax);
    if (game.levelMin > game.levelMax) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'levelMin cannot exceed levelMax',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (body?.joinMode) game.joinMode = body.joinMode;
    if (body?.visibility) game.visibility = body.visibility;
    if (body?.playersWanted !== undefined) {
      const confirmedCount = this.getConfirmedCount(game);
      const newMaxPlayers = Number(body.playersWanted) + 1;
      if (newMaxPlayers < confirmedCount) {
        throw new ApiException(
          'RULE_VIOLATION',
          'Cannot reduce max players below current confirmed player count',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      game.playersWanted = Number(body.playersWanted);
      game.maxPlayers = newMaxPlayers;
      if (confirmedCount >= game.maxPlayers && game.status === 'open') {
        game.status = 'full';
      } else if (confirmedCount < game.maxPlayers && game.status === 'full') {
        game.status = 'open';
      }
    }
    this.persistState();
    return game;
  }

  // S3.1: Close game to new joiners (POST /v1/games/:id/close)
  closeGame(userId: string, gameId: string): GameEntity {
    const game = this.games.get(gameId);
    if (!game) {
      throw new ApiException('NOT_FOUND', 'Game not found', HttpStatus.NOT_FOUND);
    }
    if (game.hostUserId !== userId) {
      throw new ApiException('FORBIDDEN', 'Only the host can close this game', HttpStatus.FORBIDDEN);
    }
    game.status = 'closed';
    this.persistState();
    return game;
  }

  // S3.1: Browse & Rank Games (GET /v1/games, Spec §9.8)
  browseGames(userId: string | undefined, query: any) {
    const searchLat = query?.lat !== undefined ? Number(query.lat) : 51.4215;
    const searchLng = query?.lng !== undefined ? Number(query.lng) : -0.2064;
    const radiusMiles = query?.radius !== undefined ? Number(query.radius) : 10;
    const fitsMe = query?.fitsMe === 'true' || query?.fitsMe === true;
    const instantOnly = query?.instantOnly === 'true' || query?.instantOnly === true;
    const callerProfile = userId ? this.getOrCreateProfile(userId) : undefined;
    const now = this.clock.timestamp();

    const results: Array<GameEntity & { distanceMiles: number; recommendedScore: number; spotsLeft: number }> = [];

    for (const game of this.games.values()) {
      if (game.status !== 'open' && game.status !== 'full') continue;
      if (game.visibility === 'link_only') continue;
      if (new Date(game.startsAt).getTime() <= now) continue;

      // R-SAF-5: hide games involving blocked users
      if (userId) {
        const hasBlockedParticipant = game.participants.some(
          (p) =>
            (p.status === 'confirmed' || p.role === 'host') &&
            this.isBlockedBetween(userId, p.userId),
        );
        if (hasBlockedParticipant) continue;
      }

      const distMiles = haversineMiles(searchLat, searchLng, game.latitude, game.longitude);
      if (distMiles > radiusMiles) continue;

      if (query?.format && game.format !== query.format) continue;
      if (query?.clubId && game.clubId !== query.clubId) continue;
      if (query?.date && !game.startsAt.startsWith(String(query.date))) continue;
      if (instantOnly && game.joinMode !== 'instant') continue;
      if (
        query?.maxPricePence !== undefined &&
        game.sharePence + game.guestFeePence > Number(query.maxPricePence)
      ) {
        continue;
      }

      if (fitsMe && callerProfile) {
        if (
          callerProfile.effectiveLevel < game.levelMin ||
          callerProfile.effectiveLevel > game.levelMax
        ) {
          continue;
        }
      }

      if (query?.levelMin !== undefined && game.levelMax < Number(query.levelMin)) continue;
      if (query?.levelMax !== undefined && game.levelMin > Number(query.levelMax)) continue;

      // Spec §9.8 Recommended Score: 0.35*level_fit + 0.30*(1 - d/radius) + 0.20*time_score + 0.15*social_score
      const midLevel = (game.levelMin + game.levelMax) / 2;
      const playerLevel = callerProfile?.effectiveLevel ?? 4.0;
      const levelFit = Math.max(0, 1 - Math.abs(playerLevel - midLevel) / 6);
      const distScore = Math.max(0, 1 - distMiles / Math.max(1, radiusMiles));
      const hoursAhead = Math.max(0, (new Date(game.startsAt).getTime() - now) / (1000 * 3600));
      const timeScore = Math.max(0, 1 - Math.min(hoursAhead, 168) / 168);
      const socialScore = (game.hostReliabilityPct ?? 100) / 100;

      const recommendedScore =
        Math.round(
          (0.35 * levelFit + 0.3 * distScore + 0.2 * timeScore + 0.15 * socialScore) * 1000,
        ) / 1000;

      const confirmedCount = this.getConfirmedCount(game);
      const spotsLeft = Math.max(0, game.maxPlayers - confirmedCount);

      results.push({
        ...game,
        distanceMiles: distMiles,
        recommendedScore,
        spotsLeft,
      });
    }

    results.sort((a, b) => {
      if (b.recommendedScore !== a.recommendedScore) {
        return b.recommendedScore - a.recommendedScore;
      }
      return a.startsAt.localeCompare(b.startsAt);
    });

    return { data: results, games: results };
  }

  getGameByIdOrShortCode(idOrCode: string, _userId?: string): GameEntity {
    const direct = this.games.get(idOrCode);
    if (direct) return direct;
    const mappedId = this.shortCodeIndex.get(idOrCode);
    if (mappedId && this.games.has(mappedId)) {
      return this.games.get(mappedId)!;
    }
    throw new ApiException('NOT_FOUND', 'Game not found', HttpStatus.NOT_FOUND);
  }

  // S3.2: Pre-join eligibility checks
  private assertJoinEligibility(
    userId: string,
    game: GameEntity,
    mode: 'instant' | 'request',
  ): PlayerTrustProfile {
    const now = this.clock.timestamp();
    const startsAtMs = new Date(game.startsAt).getTime();

    // G-17: Late join cutoff is 30 mins before start
    if (startsAtMs - now < 30 * 60 * 1000) {
      throw new ApiException(
        'LATE_JOIN_CUTOFF',
        'G-17: Cannot join within 30 minutes of match start',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (game.hostUserId === userId) {
      throw new ApiException(
        'ALREADY_IN_GAME',
        'Host is already in this game',
        HttpStatus.CONFLICT,
      );
    }

    const existingActive = game.participants.find(
      (p) =>
        p.userId === userId &&
        (p.status === 'confirmed' ||
          p.status === 'pending_payment' ||
          p.status === 'requested' ||
          p.status === 'approved_pending_payment'),
    );
    if (existingActive) {
      throw new ApiException(
        'ALREADY_IN_GAME',
        'You have already joined or requested this game',
        HttpStatus.CONFLICT,
      );
    }

    // R-SAF-5: Block relationship check against all confirmed participants
    for (const p of game.participants) {
      if (
        (p.status === 'confirmed' || p.role === 'host') &&
        this.isBlockedBetween(userId, p.userId)
      ) {
        throw new ApiException(
          'BLOCKED_RELATIONSHIP',
          'R-SAF-5: Cannot join a game involving a blocked player',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    const profile = this.getOrCreateProfile(userId);

    if (profile.status === 'banned') {
      throw new ApiException(
        'ACCOUNT_BANNED',
        'R-BAN-1: Your account has been banned from Rally',
        HttpStatus.FORBIDDEN,
      );
    }

    // R-REL-2: Suspension check (<50% reliability or active suspension)
    if (
      (profile.suspendedUntil && new Date(profile.suspendedUntil).getTime() > now) ||
      profile.reliabilityPct < 50
    ) {
      throw new ApiException(
        'RELIABILITY_SUSPENDED',
        'R-REL-2: Your account is currently suspended from joining games due to low reliability',
        HttpStatus.FORBIDDEN,
      );
    }

    // R-RAT-8: Skill level range check
    if (profile.effectiveLevel < game.levelMin || profile.effectiveLevel > game.levelMax) {
      throw new ApiException(
        'LEVEL_OUT_OF_RANGE',
        `R-RAT-8: Your skill level (${profile.effectiveLevel}) is outside this game's range (${game.levelMin}-${game.levelMax})`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // R-REL-2: Reliability < 70% restricts instant join (must request to join)
    if (mode === 'instant' && profile.reliabilityPct < 70) {
      throw new ApiException(
        'RELIABILITY_RESTRICTED',
        'R-REL-2: Players with reliability below 70% must request to join rather than instant-joining',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // R-RULE-7: Time conflict check across bookings & confirmed games
    const endsAtMs = new Date(game.endsAt).getTime();
    for (const otherGame of this.games.values()) {
      if (otherGame.id === game.id || otherGame.status === 'cancelled') continue;
      const inOther = otherGame.participants.some(
        (p) =>
          p.userId === userId &&
          (p.status === 'confirmed' ||
            (p.status === 'pending_payment' &&
              p.holdExpiresAt &&
              new Date(p.holdExpiresAt).getTime() > now)),
      );
      if (
        inOther &&
        startsAtMs < new Date(otherGame.endsAt).getTime() &&
        endsAtMs > new Date(otherGame.startsAt).getTime()
      ) {
        throw new ApiException(
          'TIME_CONFLICT',
          'R-RULE-7: You already have an overlapping game or booking during this time',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    // R-SAF-6: Velocity limit (< 5 joins in 24h)
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const recentJoins = (this.joinVelocityTimestamps.get(userId) ?? []).filter(
      (t) => t > dayAgo,
    );
    if (recentJoins.length >= 5) {
      throw new ApiException(
        'JOIN_VELOCITY_EXCEEDED',
        'R-SAF-6: Maximum 5 game joins per 24 hours exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return profile;
  }

  private recordJoinVelocity(userId: string) {
    const now = this.clock.timestamp();
    const list = this.joinVelocityTimestamps.get(userId) ?? [];
    list.push(now);
    this.joinVelocityTimestamps.set(userId, list);
  }

  public getConfirmedCount(game: GameEntity): number {
    const now = this.clock.timestamp();
    return game.participants.filter(
      (p) =>
        p.status === 'confirmed' ||
        (p.status === 'approved_pending_payment' &&
          p.approvalExpiresAt &&
          new Date(p.approvalExpiresAt).getTime() > now),
    ).length;
  }

  // S3.2: Instant Join (POST /v1/games/:id/join)
  async instantJoin(userId: string, gameId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.status === 'closed' || game.status === 'cancelled') {
      throw new ApiException('INVALID_STATE', 'Game is closed', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (game.joinMode === 'approval') {
      throw new ApiException(
        'APPROVAL_REQUIRED',
        'This game requires host approval; use POST /v1/games/:id/requests',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Check if user has an active waitlist offer on a full game
    const now = this.clock.timestamp();
    const activeWaitlistOffer = game.waitlist.find(
      (w) =>
        w.userId === userId &&
        w.status === 'offered' &&
        (!w.offerExpiresAt || new Date(w.offerExpiresAt).getTime() > now),
    );

    const confirmedOrReservedCount = this.getConfirmedCount(game);
    if (confirmedOrReservedCount >= game.maxPlayers && !activeWaitlistOffer) {
      throw new ApiException('GAME_FULL', 'Game is currently full', HttpStatus.CONFLICT);
    }

    const profile = this.assertJoinEligibility(userId, game, 'instant');
    this.recordJoinVelocity(userId);

    const participantId = `gp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const splitId = `sp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const totalPence = game.sharePence + game.guestFeePence;
    const holdExpiresAt = new Date(now + 10 * 60 * 1000).toISOString();

    const spotKey = REDIS_KEYS.gameSpotUserKey(game.id, userId);
    this.redisSpotLocks.set(spotKey, now + 10 * 60 * 1000);

    const participant: GameParticipantEntity = {
      id: participantId,
      gameId: game.id,
      userId,
      displayName: profile.displayName,
      role: 'player',
      status: totalPence === 0 ? 'confirmed' : 'pending_payment',
      sharePence: game.sharePence,
      guestFeePence: game.guestFeePence,
      totalPaidPence: totalPence,
      splitId,
      holdExpiresAt,
      joinedAt: this.clock.toISOString(),
    };

    const split: SplitEntity = {
      id: splitId,
      gameId: game.id,
      bookingId: game.bookingId,
      participantId,
      userId,
      sharePence: game.sharePence,
      guestFeePence: game.guestFeePence,
      totalPence,
      status: totalPence === 0 ? 'paid' : 'pending',
    };

    game.participants.push(participant);
    this.splits.set(splitId, split);

    if (totalPence === 0) {
      if (activeWaitlistOffer) activeWaitlistOffer.status = 'joined';
      if (this.getConfirmedCount(game) >= game.maxPlayers) {
        game.status = 'full';
      }
      this.notificationHandler?.({
        userId,
        type: 'spot_confirmed',
        title: 'Spot Confirmed',
        body: `You're confirmed for ${game.hostDisplayName}'s ${game.format} game at ${game.venueName} (${game.facilityName}).`,
        data: { gameId: game.id },
      });
      return {
        participantId,
        splitId,
        status: 'confirmed',
        amountPence: 0,
        sharePence: 0,
        guestFeePence: 0,
      };
    }

    const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);
    const charge = await this.paymentsPort.createDirectCharge({
      clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
      amountPence: totalPence,
      currency: 'GBP',
      idempotencyKey: `pi:participant:${participantId}`,
    });

    participant.paymentIntentId = charge.paymentIntentId;
    split.paymentIntentId = charge.paymentIntentId;
    this.persistState();

    return {
      participantId,
      splitId,
      status: 'pending_payment',
      paymentIntentId: charge.paymentIntentId,
      clientSecret: charge.clientSecret,
      stripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
      amountPence: totalPence,
      sharePence: game.sharePence,
      guestFeePence: game.guestFeePence,
      holdExpiresAt,
    };
  }

  // S3.2: Request to Join (POST /v1/games/:id/requests)
  requestToJoin(userId: string, gameId: string, noteOrBody?: string | { note?: string }) {
    const note =
      typeof noteOrBody === 'string'
        ? noteOrBody
        : noteOrBody && typeof noteOrBody === 'object'
          ? noteOrBody.note
          : undefined;
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.status !== 'open') {
      throw new ApiException(
        'INVALID_STATE',
        'Game is not open for join requests',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (note) {
      const pii = filterContactInfo(String(note));
      if (!pii.isValid) {
        throw new ApiException(
          'PII_DETECTED',
          'R-SAF-4: Contact details are not allowed in request notes',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const profile = this.assertJoinEligibility(userId, game, 'request');
    this.recordJoinVelocity(userId);

    const participantId = `gp_req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const participant: GameParticipantEntity = {
      id: participantId,
      gameId: game.id,
      userId,
      displayName: profile.displayName,
      role: 'player',
      status: 'requested',
      sharePence: game.sharePence,
      guestFeePence: game.guestFeePence,
      totalPaidPence: game.sharePence + game.guestFeePence,
      joinedAt: this.clock.toISOString(),
      note,
    };

    game.participants.push(participant);
    this.notificationHandler?.({
      userId: game.hostUserId,
      type: 'join_request',
      title: 'New Join Request',
      body: `${profile.displayName} requested to join your ${game.format} game at ${game.venueName}.`,
      data: { gameId: game.id, participantId },
    });
    this.notificationHandler?.({
      userId,
      type: 'join_request_sent',
      title: 'Join Request Sent',
      body: `Your request for ${game.hostDisplayName}'s ${game.format} game at ${game.venueName} is awaiting host approval.`,
      data: { gameId: game.id },
    });
    this.persistState();
    return participant;
  }

  // S3.2: Host Approves Request (POST /v1/games/:id/requests/:pid/approve, R-JOIN-2)
  approveJoinRequest(hostUserId: string, gameId: string, participantId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.hostUserId !== hostUserId) {
      throw new ApiException('FORBIDDEN', 'Only the host can approve requests', HttpStatus.FORBIDDEN);
    }
    const participant = game.participants.find((p) => p.id === participantId);
    if (!participant || participant.status !== 'requested') {
      throw new ApiException('NOT_FOUND', 'Pending join request not found', HttpStatus.NOT_FOUND);
    }
    if (this.getConfirmedCount(game) >= game.maxPlayers) {
      throw new ApiException('GAME_FULL', 'No free spots remaining', HttpStatus.CONFLICT);
    }

    const now = this.clock.timestamp();
    const cutoffMs = new Date(game.cutoffAt).getTime();
    const startsAtMs = new Date(game.startsAt).getTime();
    const targetBoundMs = cutoffMs > now ? cutoffMs : startsAtMs;
    const windowMs = Math.max(
      5 * 60 * 1000,
      Math.min(2 * 60 * 60 * 1000, targetBoundMs - now),
    );
    const approvalExpiresAt = new Date(now + windowMs).toISOString();

    participant.status = 'approved_pending_payment';
    participant.approvalExpiresAt = approvalExpiresAt;

    if (this.getConfirmedCount(game) >= game.maxPlayers) {
      game.status = 'full';
    }

    return participant;
  }

  // S3.2: Host Declines Request (POST /v1/games/:id/requests/:pid/decline)
  declineJoinRequest(hostUserId: string, gameId: string, participantId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.hostUserId !== hostUserId) {
      throw new ApiException('FORBIDDEN', 'Only the host can decline requests', HttpStatus.FORBIDDEN);
    }
    const participant = game.participants.find((p) => p.id === participantId);
    if (!participant || participant.status !== 'requested') {
      throw new ApiException('NOT_FOUND', 'Pending join request not found', HttpStatus.NOT_FOUND);
    }
    participant.status = 'declined';
    return participant;
  }

  // S3.2: Approved Player Pays (POST /v1/games/:id/participants/:pid/pay)
  async payApprovedSpot(userId: string, gameId: string, participantId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    const participant = game.participants.find((p) => p.id === participantId);
    if (!participant || participant.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Participant record not found', HttpStatus.NOT_FOUND);
    }
    if (participant.status !== 'approved_pending_payment') {
      throw new ApiException(
        'INVALID_STATE',
        'Participant is not awaiting approval payment',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const now = this.clock.timestamp();
    if (
      participant.approvalExpiresAt &&
      new Date(participant.approvalExpiresAt).getTime() <= now
    ) {
      participant.status = 'expired';
      if (this.getConfirmedCount(game) < game.maxPlayers && game.status === 'full') {
        game.status = 'open';
      }
      throw new ApiException(
        'APPROVAL_EXPIRED',
        'R-JOIN-2: Your 2-hour payment window has expired',
        HttpStatus.GONE,
      );
    }

    const splitId =
      participant.splitId ?? `sp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    participant.splitId = splitId;
    const totalPence = participant.sharePence + participant.guestFeePence;

    const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);
    const charge = await this.paymentsPort.createDirectCharge({
      clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
      amountPence: totalPence,
      currency: 'GBP',
      idempotencyKey: `pi:participant:${participant.id}`,
    });

    participant.paymentIntentId = charge.paymentIntentId;
    this.splits.set(splitId, {
      id: splitId,
      gameId: game.id,
      bookingId: game.bookingId,
      participantId: participant.id,
      userId,
      sharePence: participant.sharePence,
      guestFeePence: participant.guestFeePence,
      totalPence,
      status: 'pending',
      paymentIntentId: charge.paymentIntentId,
    });

    return {
      participantId: participant.id,
      splitId,
      paymentIntentId: charge.paymentIntentId,
      clientSecret: charge.clientSecret,
      stripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
      amountPence: totalPence,
    };
  }

  // Webhook confirmation for participant join PaymentIntent
  async handleParticipantWebhookSucceeded(pi: any): Promise<boolean> {
    const pid = pi?.metadata?.participantId;
    let targetGame: GameEntity | undefined;
    let targetParticipant: GameParticipantEntity | undefined;

    for (const g of this.games.values()) {
      const found = g.participants.find(
        (p) => (pid && p.id === pid) || (pi?.id && p.paymentIntentId === pi.id),
      );
      if (found) {
        targetGame = g;
        targetParticipant = found;
        break;
      }
    }

    if (!targetGame || !targetParticipant) return false;
    if (targetParticipant.status === 'confirmed') return true;

    const confirmedNow = targetGame.participants.filter((p) => p.status === 'confirmed').length;
    const stripeAcct = this.bookAndPayService.stripeAccounts.get(targetGame.clubId);

    // Check race condition: if game already filled by someone else while paying
    if (confirmedNow >= targetGame.maxPlayers) {
      targetParticipant.status = 'failed_game_full';
      await this.paymentsPort.createRefund({
        clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
        paymentIntentId: pi.id,
        amountPence: pi.amount ?? targetParticipant.totalPaidPence,
        reason: 'game_full_race',
      });
      return true;
    }

    targetParticipant.status = 'confirmed';
    const split = targetParticipant.splitId
      ? this.splits.get(targetParticipant.splitId)
      : undefined;
    if (split) {
      split.status = 'paid';
    }

    // Mark waitlist entry joined if applicable
    for (const w of targetGame.waitlist) {
      if (w.userId === targetParticipant.userId && w.status === 'offered') {
        w.status = 'joined';
      }
    }

    // Sync onto booking.joiners for S2/S3 cancellation compatibility
    const booking = this.bookAndPayService.findBookingById(targetGame.bookingId);
    if (booking) {
      booking.joiners = booking.joiners ?? [];
      booking.joiners.push({
        id: split?.id ?? targetParticipant.id,
        paymentIntentId: pi.id,
        paidPence: targetParticipant.totalPaidPence,
      });
    }

    const updatedConfirmed = targetGame.participants.filter(
      (p) => p.status === 'confirmed',
    ).length;
    if (updatedConfirmed >= targetGame.maxPlayers) {
      targetGame.status = 'full';
    }

    this.notificationHandler?.({
      userId: targetParticipant.userId,
      type: 'spot_confirmed',
      title: 'Spot Confirmed',
      body: `Your spot in ${targetGame.hostDisplayName}'s ${targetGame.format} game at ${targetGame.venueName} (${targetGame.facilityName}) is confirmed!`,
      data: { gameId: targetGame.id },
    });
    if (targetGame.hostUserId !== targetParticipant.userId) {
      this.notificationHandler?.({
        userId: targetGame.hostUserId,
        type: 'player_joined',
        title: `${targetParticipant.displayName} joined your game`,
        body: `${updatedConfirmed}/${targetGame.maxPlayers} spots filled for ${targetGame.facilityName}.`,
        data: { gameId: targetGame.id },
      });
    }

    // R-SPLIT-2: If join occurred after cutoff (or cutoff was already processed), immediately reimburse booker
    const now = this.clock.timestamp();
    if (
      (targetGame.cutoffProcessed || now >= new Date(targetGame.cutoffAt).getTime()) &&
      split &&
      split.sharePence > 0
    ) {
      await this.reimburseBookerForSplit(targetGame, split);
    }

    this.persistState();
    return true;
  }

  // S3.2: Waitlist (POST / DELETE /v1/games/:id/waitlist, R-WAIT-1)
  joinWaitlist(userId: string, gameId: string): WaitlistEntryEntity {
    const game = this.getGameByIdOrShortCode(gameId);
    const activeWaitlist = game.waitlist.filter(
      (w) => w.status === 'waiting' || w.status === 'offered',
    );
    if (activeWaitlist.some((w) => w.userId === userId)) {
      throw new ApiException(
        'ALREADY_WAITLISTED',
        'You are already on the waitlist for this game',
        HttpStatus.CONFLICT,
      );
    }
    if (activeWaitlist.length >= 10) {
      throw new ApiException(
        'WAITLIST_FULL',
        'R-WAIT-1: Waitlist is full (maximum 10 players)',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const entry: WaitlistEntryEntity = {
      id: `wl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      gameId: game.id,
      userId,
      position: activeWaitlist.length + 1,
      status: 'waiting',
      createdAt: this.clock.toISOString(),
    };
    game.waitlist.push(entry);
    this.persistState();
    return entry;
  }

  leaveWaitlist(userId: string, gameId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    const entry = game.waitlist.find(
      (w) => w.userId === userId && (w.status === 'waiting' || w.status === 'offered'),
    );
    if (!entry) {
      throw new ApiException('NOT_FOUND', 'Waitlist entry not found', HttpStatus.NOT_FOUND);
    }
    entry.status = 'left';
    return { success: true };
  }

  public triggerWaitlistOffer(game: GameEntity) {
    const now = this.clock.timestamp();
    const startsAtMs = new Date(game.startsAt).getTime();
    const waiting = game.waitlist
      .filter((w) => w.status === 'waiting')
      .sort((a, b) => a.position - b.position);

    if (waiting.length === 0) return;

    if (startsAtMs - now > 2 * 60 * 60 * 1000) {
      // > 2h to start: exclusive 15-minute window to #1 waitlister
      const first = waiting[0]!;
      first.status = 'offered';
      first.offerExpiresAt = new Date(now + 15 * 60 * 1000).toISOString();
    } else {
      // <= 2h to start: broadcast to all waiting players (first to pay wins)
      for (const w of waiting) {
        w.status = 'offered';
        w.offerExpiresAt = game.startsAt;
      }
    }
  }

  public advanceWaitlistOffers(): number {
    const now = this.clock.timestamp();
    let advanced = 0;
    for (const game of this.games.values()) {
      let expiredAny = false;
      for (const w of game.waitlist) {
        if (
          w.status === 'offered' &&
          w.offerExpiresAt &&
          new Date(w.offerExpiresAt).getTime() <= now
        ) {
          w.status = 'expired';
          expiredAny = true;
          advanced++;
        }
      }
      if (expiredAny && this.getConfirmedCount(game) < game.maxPlayers) {
        this.triggerWaitlistOffer(game);
      }
    }
    return advanced;
  }

  // S3.2: Player Leaves Game (POST /v1/games/:id/leave, R-LEAVE-1..2)
  async leaveGame(userId: string, gameId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.hostUserId === userId) {
      throw new ApiException(
        'RULE_VIOLATION',
        'Host cannot leave their own game; cancel the booking instead',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const participant = game.participants.find(
      (p) =>
        p.userId === userId &&
        (p.status === 'confirmed' ||
          p.status === 'approved_pending_payment' ||
          p.status === 'requested'),
    );
    if (!participant) {
      throw new ApiException('NOT_FOUND', 'Active participation not found', HttpStatus.NOT_FOUND);
    }

    const wasConfirmed = participant.status === 'confirmed';
    const now = this.clock.timestamp();
    const beforeCutoff = now < new Date(game.cutoffAt).getTime();
    const split = participant.splitId ? this.splits.get(participant.splitId) : undefined;
    const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);

    participant.status = 'left';

    let refundPence = 0;
    if (wasConfirmed) {
      if (beforeCutoff) {
        // R-LEAVE-1: Leave before cutoff -> 100% refund of share + guest fee
        refundPence = participant.totalPaidPence;
        if (participant.paymentIntentId && refundPence > 0) {
          await this.paymentsPort.createRefund({
            clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
            paymentIntentId: participant.paymentIntentId,
            amountPence: refundPence,
            reason: 'leave_before_cutoff',
          });
        }
        if (split) {
          split.status = 'refunded_to_joiner';
        }
      } else {
        // R-LEAVE-2: Leave after cutoff -> 0 refund, share still reimburses booker, counts as late drop
        refundPence = 0;
        if (split && split.status === 'paid' && split.sharePence > 0) {
          await this.reimburseBookerForSplit(game, split);
        }
        const profile = this.getOrCreateProfile(userId);
        profile.lateDropsCount += 1;
        profile.reliabilityPct = Math.max(0, profile.reliabilityPct - 5);
      }
    }

    if (this.getConfirmedCount(game) < game.maxPlayers && game.status === 'full') {
      game.status = 'open';
    }
    this.triggerWaitlistOffer(game);
    this.persistState();

    return {
      gameId: game.id,
      participantId: participant.id,
      status: 'left',
      beforeCutoff,
      refundPence,
    };
  }

  // S3.2: Host Removes Participant Before Cutoff (DELETE /v1/games/:id/participants/:pid, R-LEAVE-3)
  async removeParticipant(hostUserId: string, gameId: string, participantId: string) {
    const game = this.getGameByIdOrShortCode(gameId);
    if (game.hostUserId !== hostUserId) {
      throw new ApiException(
        'FORBIDDEN',
        'Only the host can remove a participant',
        HttpStatus.FORBIDDEN,
      );
    }

    const now = this.clock.timestamp();
    if (now >= new Date(game.cutoffAt).getTime()) {
      throw new ApiException(
        'PAST_CUTOFF',
        'R-LEAVE-3: Host cannot remove participants after the drop-out cutoff',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const participant = game.participants.find(
      (p) => p.id === participantId && p.role !== 'host',
    );
    if (!participant || participant.status === 'removed_by_host') {
      throw new ApiException('NOT_FOUND', 'Participant not found', HttpStatus.NOT_FOUND);
    }

    const wasConfirmed = participant.status === 'confirmed';
    participant.status = 'removed_by_host';

    let refundPence = 0;
    if (wasConfirmed) {
      refundPence = participant.totalPaidPence;
      const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);
      if (participant.paymentIntentId && refundPence > 0) {
        await this.paymentsPort.createRefund({
          clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
          paymentIntentId: participant.paymentIntentId,
          amountPence: refundPence,
          reason: 'removed_by_host',
        });
      }
      const split = participant.splitId ? this.splits.get(participant.splitId) : undefined;
      if (split) {
        split.status = 'refunded_to_joiner';
      }
    }

    // Track host removals in 30d; > 3 flags host for admin review (R-LEAVE-3)
    const hostProfile = this.getOrCreateProfile(hostUserId);
    hostProfile.hostRemovals30d += 1;
    if (hostProfile.hostRemovals30d > 3) {
      hostProfile.flaggedForAdminReview = true;
    }

    if (this.getConfirmedCount(game) < game.maxPlayers && game.status === 'full') {
      game.status = 'open';
    }
    this.triggerWaitlistOffer(game);
    this.persistState();

    return {
      gameId: game.id,
      participantId: participant.id,
      status: 'removed_by_host',
      refundPence,
      hostFlaggedForReview: hostProfile.flaggedForAdminReview,
    };
  }

  // S3.2: Sweep expired 2h approval windows (R-JOIN-2, R-REL-3)
  sweepExpiredApprovals(): number {
    const now = this.clock.timestamp();
    let swept = 0;
    for (const game of this.games.values()) {
      for (const p of game.participants) {
        if (
          p.status === 'approved_pending_payment' &&
          p.approvalExpiresAt &&
          new Date(p.approvalExpiresAt).getTime() <= now
        ) {
          p.status = 'expired';
          swept++;
          const profile = this.getOrCreateProfile(p.userId);
          profile.approvalExpiries30d += 1;
          // R-REL-3: 3 unpaid approval expiries in 30d counts as 1 late drop
          if (profile.approvalExpiries30d % 3 === 0) {
            profile.lateDropsCount += 1;
            profile.reliabilityPct = Math.max(0, profile.reliabilityPct - 5);
          }
          if (this.getConfirmedCount(game) < game.maxPlayers && game.status === 'full') {
            game.status = 'open';
          }
          this.triggerWaitlistOffer(game);
        }
      }
    }
    return swept;
  }

  // S3.3: Split Model A Reimbursement Helper (R-SPLIT-1..2, R-PRICE-2)
  private async reimburseBookerForSplit(game: GameEntity, split: SplitEntity) {
    if (split.status === 'reimbursed_to_booker' || split.sharePence <= 0) return;
    const booking = this.bookAndPayService.findBookingById(game.bookingId);
    const stripeAcct = this.bookAndPayService.stripeAccounts.get(game.clubId);

    if (booking?.paymentIntentId) {
      const ref = await this.paymentsPort.createRefund({
        clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
        paymentIntentId: booking.paymentIntentId,
        amountPence: split.sharePence,
        reason: `reimb:split:${split.id}`,
      });
      split.reimbursementRefundId = ref.refundId;
    }
    split.status = 'reimbursed_to_booker';
    if (booking) {
      booking.reimbursementsAlreadyMadePence =
        (booking.reimbursementsAlreadyMadePence ?? 0) + split.sharePence;
    }
  }

  // S3.3: Process Game Cutoffs (game-cutoff job, R-SPLIT-1, R-SPLIT-5)
  async processGameCutoffs(): Promise<{ reimbursedSplits: number; deferredGames: number }> {
    const now = this.clock.timestamp();
    let reimbursedSplits = 0;
    let deferredGames = 0;

    for (const game of this.games.values()) {
      if (game.status === 'cancelled' || game.cutoffProcessed) continue;
      const cutoffMs = new Date(game.cutoffAt).getTime();
      if (now < cutoffMs) continue;

      const confirmedPlayers = game.participants.filter(
        (p) => p.status === 'confirmed',
      ).length;
      const startsAtMs = new Date(game.startsAt).getTime();

      // R-SPLIT-5: If confirmed < minPlayersToPlay and not yet deferred and startsAt - 2h > now -> defer cutoff to startsAt - 2h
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

      // Otherwise process reimbursements for all paid splits (R-SPLIT-1)
      for (const split of this.splits.values()) {
        if (
          split.gameId === game.id &&
          split.status === 'paid' &&
          split.sharePence > 0
        ) {
          await this.reimburseBookerForSplit(game, split);
          reimbursedSplits++;
        }
      }
      game.cutoffProcessed = true;
    }

    return { reimbursedSplits, deferredGames };
  }

  // S3.3: Game Lifecycle Transitions (open/full -> in_progress -> completed + rating prompt)
  processGameLifecycles(): { started: number; completed: number; ratingPrompts: number } {
    const now = this.clock.timestamp();
    let started = 0;
    let completed = 0;
    let ratingPrompts = 0;

    for (const game of this.games.values()) {
      if (game.status === 'cancelled') continue;
      const startsAtMs = new Date(game.startsAt).getTime();
      const endsAtMs = new Date(game.endsAt).getTime();

      if (
        (game.status === 'open' || game.status === 'full' || game.status === 'closed') &&
        now >= startsAtMs &&
        now < endsAtMs
      ) {
        game.status = 'in_progress';
        started++;
      }

      if (
        (game.status === 'open' ||
          game.status === 'full' ||
          game.status === 'closed' ||
          game.status === 'in_progress') &&
        now >= endsAtMs
      ) {
        game.status = 'completed';
        completed++;
      }

      if (
        game.status === 'completed' &&
        !game.ratingPromptQueued &&
        now >= endsAtMs + 15 * 60 * 1000
      ) {
        game.ratingPromptQueued = true;
        ratingPrompts++;
      }
    }

    return { started, completed, ratingPrompts };
  }

  // Returns all games where the user is host, active participant, or waitlisted
  getMyGames(userId: string) {
    const mine: Array<GameEntity & { myRole: 'host' | 'player' | 'waitlisted'; myStatus: string }> = [];
    for (const game of this.games.values()) {
      const part = game.participants.find(
        (p) =>
          p.userId === userId &&
          p.status !== 'left' &&
          p.status !== 'declined' &&
          p.status !== 'expired' &&
          p.status !== 'removed_by_host',
      );
      if (part) {
        mine.push({
          ...game,
          myRole: part.role === 'host' ? 'host' : 'player',
          myStatus: part.status,
        });
        continue;
      }
      const wl = game.waitlist.find(
        (w) => w.userId === userId && (w.status === 'waiting' || w.status === 'offered'),
      );
      if (wl) {
        mine.push({
          ...game,
          myRole: 'waitlisted',
          myStatus: wl.status,
        });
      }
    }
    mine.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { games: mine, data: mine };
  }

  // Called only on live dev server boot (main.ts) so unit tests remain isolated
  seedDemoGamesForDev() {
    if (this.games.size > 0) return;

    const venue = this.venuesService.getVenueById('ven_wrfc');
    const clubBookings = (this.clubConfigService.bookings.get('club_wrfc') ?? []) as S2BookingEntity[];
    this.clubConfigService.bookings.set('club_wrfc', clubBookings);

    const makeFutureSlot = (daysAhead: number, hourUtc: number) => {
      const s = new Date(this.clock.timestamp());
      s.setUTCDate(s.getUTCDate() + daysAhead);
      s.setUTCHours(hourUtc, 0, 0, 0);
      const e = new Date(s.getTime() + 60 * 60 * 1000);
      return { startsAt: s.toISOString(), endsAt: e.toISOString() };
    };

    const demoSpecs = [
      {
        id: 'gm_wrfc_open_1',
        shortCode: 'wrfc01',
        bookingId: 'bk_wrfc_seed_1',
        facilityId: 'fac_c1',
        facilityName: 'Court 1',
        hostUserId: 'usr_player_1',
        format: 'doubles' as const,
        status: 'open' as const,
        joinMode: 'instant' as const,
        costSplit: 'equal' as const,
        maxPlayers: 4,
        levelMin: 1,
        levelMax: 7,
        courtFeePence: 2600,
        sharePence: 650,
        slot: makeFutureSlot(1, 18),
        note: 'All-levels friendly WRFC doubles — feather shuttles provided!',
        extraPlayers: ['usr_player_4'],
      },
      {
        id: 'gm_wrfc_open_2',
        shortCode: 'wrfc02',
        bookingId: 'bk_wrfc_seed_2',
        facilityId: 'fac_c3',
        facilityName: 'Court 3',
        hostUserId: 'usr_player_3',
        format: 'singles' as const,
        status: 'open' as const,
        joinMode: 'approval' as const,
        costSplit: 'equal' as const,
        maxPlayers: 2,
        levelMin: 3,
        levelMax: 7,
        courtFeePence: 2600,
        sharePence: 1300,
        slot: makeFutureSlot(1, 19),
        note: 'Fast-paced competitive singles hit. Request to join with your usual level.',
        extraPlayers: [] as string[],
      },
      {
        id: 'gm_wrfc_open_3',
        shortCode: 'wrfc03',
        bookingId: 'bk_wrfc_seed_3',
        facilityId: 'fac_c5',
        facilityName: 'Court 5',
        hostUserId: 'usr_player_2',
        format: 'doubles' as const,
        status: 'open' as const,
        joinMode: 'instant' as const,
        costSplit: 'equal' as const,
        maxPlayers: 6,
        levelMin: 2,
        levelMax: 6,
        courtFeePence: 1800,
        sharePence: 300,
        slot: makeFutureSlot(2, 18),
        note: '6-player rotation social session so everyone gets breathers between games.',
        extraPlayers: ['usr_player_1', 'usr_player_4'],
      },
      {
        id: 'gm_wrfc_full_4',
        shortCode: 'wrfc04',
        bookingId: 'bk_wrfc_seed_4',
        facilityId: 'fac_c2',
        facilityName: 'Court 2',
        hostUserId: 'usr_player_4',
        format: 'doubles' as const,
        status: 'full' as const,
        joinMode: 'instant' as const,
        costSplit: 'host_covers' as const,
        maxPlayers: 4,
        levelMin: 1,
        levelMax: 5,
        courtFeePence: 1000,
        sharePence: 0,
        slot: makeFutureSlot(2, 10),
        note: 'Morning club social — currently full, join waitlist for auto-offers!',
        extraPlayers: ['usr_player_1', 'usr_player_2', 'usr_player_3'],
      },
    ];

    for (const spec of demoSpecs) {
      const host = this.getOrCreateProfile(spec.hostUserId);
      const cutoffAt = new Date(
        new Date(spec.slot.startsAt).getTime() - 24 * 60 * 60 * 1000,
      ).toISOString();

      clubBookings.push({
        id: spec.bookingId,
        clubId: 'club_wrfc',
        facilityId: spec.facilityId,
        userId: spec.hostUserId,
        startsAt: spec.slot.startsAt,
        endsAt: spec.slot.endsAt,
        status: 'confirmed',
        courtFeePence: spec.courtFeePence,
        totalAmountPence: spec.courtFeePence,
        draftGameId: spec.id,
        createdAt: this.clock.toISOString(),
        bookedAt: this.clock.toISOString(),
      });

      const participants: GameParticipantEntity[] = [
        {
          id: `gp_host_${spec.id}`,
          gameId: spec.id,
          userId: spec.hostUserId,
          displayName: host.displayName,
          role: 'host',
          status: 'confirmed',
          sharePence: 0,
          guestFeePence: 0,
          totalPaidPence: spec.courtFeePence,
          joinedAt: this.clock.toISOString(),
        },
      ];

      for (const uid of spec.extraPlayers) {
        const p = this.getOrCreateProfile(uid);
        participants.push({
          id: `gp_${spec.id}_${uid}`,
          gameId: spec.id,
          userId: uid,
          displayName: p.displayName,
          role: 'player',
          status: 'confirmed',
          sharePence: spec.sharePence,
          guestFeePence: 0,
          totalPaidPence: spec.sharePence,
          joinedAt: this.clock.toISOString(),
        });
      }

      const game: GameEntity = {
        id: spec.id,
        shortCode: spec.shortCode,
        bookingId: spec.bookingId,
        clubId: 'club_wrfc',
        venueId: venue.id,
        facilityId: spec.facilityId,
        hostUserId: spec.hostUserId,
        hostDisplayName: host.displayName,
        hostReliabilityPct: host.reliabilityPct,
        format: spec.format,
        status: spec.status,
        joinMode: spec.joinMode,
        costSplit: spec.costSplit,
        visibility: 'public',
        minPlayersToPlay: spec.format === 'singles' ? 2 : 4,
        maxPlayers: spec.maxPlayers,
        playersWanted: spec.maxPlayers - 1,
        levelMin: spec.levelMin,
        levelMax: spec.levelMax,
        dropCutoffHours: 24,
        cutoffAt,
        cutoffDeferred: false,
        cutoffProcessed: false,
        startsAt: spec.slot.startsAt,
        endsAt: spec.slot.endsAt,
        courtFeePence: spec.courtFeePence,
        sharePence: spec.sharePence,
        bookerRemainderPence: Math.max(0, spec.courtFeePence - spec.sharePence * (spec.maxPlayers - 1)),
        guestFeePence: 0,
        note: spec.note,
        latitude: venue.latitude,
        longitude: venue.longitude,
        venueName: 'Wimbledon Racquets & Fitness Club',
        facilityName: spec.facilityName,
        participants,
        waitlist: [],
        createdAt: this.clock.toISOString(),
      };

      this.games.set(game.id, game);
      this.shortCodeIndex.set(game.shortCode, game.id);
    }
  }
}
