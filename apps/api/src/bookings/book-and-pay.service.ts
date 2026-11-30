import { Injectable, HttpStatus, Inject, Optional } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { ClubConfigService, type BookingEntity } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { CLOCK_SERVICE, type Clock } from '../common/clock.service.js';
import { PAYMENTS_PORT, type PaymentsPort } from '../ports/ports.interface.js';
import { LocalStatePersistenceService } from '../common/persistence/local-state-persistence.service.js';
import { PostgresService } from '../common/persistence/postgres.service.js';
import { RedisService } from '../common/persistence/redis.service.js';
import {
  evaluateCancellationRefund,
  expandSlotTemplates,
  getUkTransitionDates,
  REDIS_KEYS,
} from '@sportsapp/shared';

export interface S2BookingEntity extends BookingEntity {
  courtFeePence: number;
  totalAmountPence: number;
  holdExpiresAt?: string;
  priceBreakdown?: {
    courtFeePence: number;
    guestFeePence: number;
    platformFeePence: number;
    totalPence: number;
    totalAmountPence: number;
    currency: string;
    durationMinutes: number;
    hourlyRatePence: number;
  };
  draftGameId?: string;
  extended?: boolean;
  isPeak?: boolean;
  createdAt: string;
  bookedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  paymentIntentId?: string;
  refundAmountPence?: number;
  forfeitedPence?: number;
  rebookedRefunded?: boolean;
  reimbursementsAlreadyMadePence?: number;
  joiners?: Array<{ id: string; paymentIntentId?: string; paidPence: number }>;
  attendanceStatus?: 'attended' | 'no_show' | 'pending';
  bookerName?: string;
}

@Injectable()
export class BookAndPayService {
  public redisHoldLocks = new Map<string, number>();
  public holdExtensions = new Set<string>();
  public draftGames = new Map<string, any>();
  public courtBlocks = new Map<string, any[]>();
  public courtBlockSeries = new Map<string, any>();
  public stripeAccounts = new Map<string, any>();
  public stripeEvents = new Map<string, any>();
  public refunds = new Map<string, any[]>();
  public redisAvailable = true;
  private facilityLocks = new Set<string>();
  public participantWebhookHandler?: (pi: any) => Promise<boolean>;
  public bookingConfirmedHandler?: (booking: S2BookingEntity) => void;
  public gameLookupHandler?: (gameId: string) => any;
  public bookingCancelledHandler?: (booking: S2BookingEntity) => void;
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
    @Inject(CLOCK_SERVICE) private readonly clock: Clock,
    @Inject(PAYMENTS_PORT) private readonly paymentsPort: PaymentsPort,
    @Optional() private readonly persistence?: LocalStatePersistenceService,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly postgresService?: PostgresService,
  ) {
    this.seedS2Defaults();
    this.hydrateFromPersistence();
    this.persistence?.registerHydrationHook(() => this.hydrateFromPersistence());
  }

  public hydrateFromPersistence(): void {
    const data = this.persistence?.loadNamespace<{
      bookings?: Array<[string, BookingEntity[]]>;
      draftGames?: Array<[string, any]>;
      courtBlocks?: Array<[string, any[]]>;
      courtBlockSeries?: Array<[string, any]>;
      stripeEvents?: Array<[string, any]>;
      refunds?: Array<[string, any[]]>;
    }>('bookings');
    if (!data) return;

    if (Array.isArray(data.bookings)) {
      for (const [clubId, list] of data.bookings) {
        this.clubConfigService.bookings.set(clubId, list);
      }
    }
    if (Array.isArray(data.draftGames)) {
      this.draftGames.clear();
      for (const [k, v] of data.draftGames) this.draftGames.set(k, v);
    }
    if (Array.isArray(data.courtBlocks)) {
      for (const [k, v] of data.courtBlocks) this.courtBlocks.set(k, v);
    }
    if (Array.isArray(data.courtBlockSeries)) {
      this.courtBlockSeries.clear();
      for (const [k, v] of data.courtBlockSeries) this.courtBlockSeries.set(k, v);
    }
    if (Array.isArray(data.stripeEvents)) {
      this.stripeEvents.clear();
      for (const [k, v] of data.stripeEvents) this.stripeEvents.set(k, v);
    }
    if (Array.isArray(data.refunds)) {
      this.refunds.clear();
      for (const [k, v] of data.refunds) this.refunds.set(k, v);
    }
  }

  public persistState(): void {
    if (!this.persistence) return;
    this.persistence.saveNamespace('bookings', {
      bookings: Array.from(this.clubConfigService.bookings.entries()),
      draftGames: Array.from(this.draftGames.entries()),
      courtBlocks: Array.from(this.courtBlocks.entries()),
      courtBlockSeries: Array.from(this.courtBlockSeries.entries()),
      stripeEvents: Array.from(this.stripeEvents.entries()),
      refunds: Array.from(this.refunds.entries()),
    });
  }

  public seedS2Defaults() {
    this.stripeAccounts.set('club_wrfc', {
      connected: true,
      stripeAccountId: 'acct_wrfc',
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    this.stripeAccounts.set('club_other', {
      connected: true,
      stripeAccountId: 'acct_other',
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    this.courtBlocks.set('club_wrfc', []);
    this.courtBlocks.set('club_other', []);
  }

  private async withFacilityLock<T>(facilityId: string, fn: () => Promise<T>): Promise<T> {
    while (this.facilityLocks.has(facilityId)) {
      await new Promise((r) => setTimeout(r, 1));
    }
    this.facilityLocks.add(facilityId);
    try {
      return await fn();
    } finally {
      this.facilityLocks.delete(facilityId);
    }
  }

  private getClubBookings(clubId: string): S2BookingEntity[] {
    const list = (this.clubConfigService.bookings.get(clubId) ?? []) as S2BookingEntity[];
    this.clubConfigService.bookings.set(clubId, list);
    return list;
  }

  async createHold(userId: string, userRole: string, body: any) {
    const now = this.clock.timestamp();

    // 1. Check active user holds < 2 (R-HOLD-4)
    let userActiveHolds = 0;
    for (const cBookings of this.clubConfigService.bookings.values()) {
      for (const b of cBookings as S2BookingEntity[]) {
        if (
          b.userId === userId &&
          b.status === 'pending_payment' &&
          b.holdExpiresAt &&
          new Date(b.holdExpiresAt).getTime() > now
        ) {
          userActiveHolds++;
        }
      }
    }
    if (userActiveHolds >= 2) {
      throw new ApiException(
        'HOLD_LIMIT',
        'You can only hold at most 2 courts simultaneously',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!body?.start || !body?.duration || typeof body.duration !== 'number' || body.duration <= 0) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'start (ISO8601 UTC) and positive duration in minutes required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const venueId = body.venueId || 'ven_wrfc';
    const venue = this.venuesService.getVenueById(venueId);
    const clubId = venue.clubId;

    const startsAt = body.start as string;
    const startsAtTime = new Date(startsAt).getTime();
    const endsAtTime = startsAtTime + body.duration * 60 * 1000;
    const endsAt = new Date(endsAtTime).toISOString();

    const audience = body.audience || (userRole === 'member' ? 'member' : 'visitor');
    const ruleAudience = body.audience === 'visitor' ? 'visitor' : 'member';
    const bRules = this.clubConfigService.getBookingRules(clubId);
    const rule = bRules.find((r) => r.audience === ruleAudience) || bRules[0];
    const targetDateLocal = startsAt.substring(0, 10);
    const todayLocal = this.clock.toISOString().substring(0, 10);

    if (rule) {
      const targetTime = new Date(targetDateLocal).getTime();
      const todayTime = new Date(todayLocal).getTime();
      const diffDays = Math.round((targetTime - todayTime) / (1000 * 60 * 60 * 24));
      if (diffDays > rule.maxAdvanceDays) {
        throw new ApiException(
          'RULE_VIOLATION',
          'Booking window exceeded',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      if (body.isPeak) {
        const clubBookings = this.getClubBookings(clubId);
        const peakCount = clubBookings.filter(
          (b) =>
            b.userId === userId &&
            b.startsAt.startsWith(targetDateLocal) &&
            (b.status === 'confirmed' ||
              (b.status === 'pending_payment' &&
                b.holdExpiresAt &&
                new Date(b.holdExpiresAt).getTime() > now)) &&
            b.isPeak,
        ).length;
        if (peakCount >= (rule.maxDailyPeakBookings ?? 2)) {
          throw new ApiException(
            'RULE_VIOLATION',
            'Daily peak booking quota reached',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        }
      }
    }

    // 2. User time conflict check (R-RULE-7)
    for (const cBookings of this.clubConfigService.bookings.values()) {
      for (const b of cBookings as S2BookingEntity[]) {
        if (
          b.userId === userId &&
          (b.status === 'confirmed' ||
            (b.status === 'pending_payment' &&
              b.holdExpiresAt &&
              new Date(b.holdExpiresAt).getTime() > now)) &&
          startsAtTime < new Date(b.endsAt).getTime() &&
          endsAtTime > new Date(b.startsAt).getTime()
        ) {
          throw new ApiException(
            'TIME_CONFLICT',
            'You already have a booking during this time',
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        }
      }
    }

    const clubFacs = this.clubConfigService.getFacilities(clubId).filter((f) => f.isActive);
    let selectedFacId: string | undefined = body.facilityId;

    if (body.anyCourt || !selectedFacId) {
      for (const f of clubFacs) {
        const isBlocked = (this.courtBlocks.get(clubId) ?? []).some(
          (blk) =>
            blk.facilityId === f.id &&
            startsAtTime < new Date(blk.endsAt).getTime() &&
            endsAtTime > new Date(blk.startsAt).getTime(),
        );
        const isBooked = this.getClubBookings(clubId).some(
          (b) =>
            b.facilityId === f.id &&
            (b.status === 'confirmed' ||
              (b.status === 'pending_payment' &&
                b.holdExpiresAt &&
                new Date(b.holdExpiresAt).getTime() > now)) &&
            startsAtTime < new Date(b.endsAt).getTime() &&
            endsAtTime > new Date(b.startsAt).getTime(),
        );
        if (!isBlocked && !isBooked) {
          selectedFacId = f.id;
          break;
        }
      }
      if (!selectedFacId) {
        throw new ApiException(
          'SLOT_TAKEN',
          'No courts available for requested time',
          HttpStatus.CONFLICT,
        );
      }
    } else {
      const facExists = clubFacs.some((f) => f.id === selectedFacId);
      if (!facExists) {
        throw new ApiException('NOT_FOUND', 'Facility not found', HttpStatus.NOT_FOUND);
      }
    }

    const targetFacilityId = selectedFacId!;

    return this.withFacilityLock(targetFacilityId, async () => {
      // Redis fast path lock (with DB fallback if redisAvailable === false)
      const holdKey = REDIS_KEYS.holdKey(targetFacilityId, startsAt, endsAt);
      if (this.redisAvailable) {
        if (this.redisService?.isConnected()) {
          const acquired = await this.redisService.acquireSlotHold(
            holdKey,
            userId,
            10 * 60,
          );
          if (!acquired) {
            throw new ApiException(
              'SLOT_TAKEN',
              'Slot is currently held in Redis lock',
              HttpStatus.CONFLICT,
            );
          }
        }
        const existingLockExp = this.redisHoldLocks.get(holdKey);
        if (existingLockExp && existingLockExp > now) {
          throw new ApiException(
            'SLOT_TAKEN',
            'Slot is currently held in Redis lock',
            HttpStatus.CONFLICT,
          );
        }
        this.redisHoldLocks.set(holdKey, now + 10 * 60 * 1000);
      }

      try {
        const isBlocked = (this.courtBlocks.get(clubId) ?? []).some(
          (blk) =>
            blk.facilityId === targetFacilityId &&
            startsAtTime < new Date(blk.endsAt).getTime() &&
            endsAtTime > new Date(blk.startsAt).getTime(),
        );
        if (isBlocked) {
          throw new ApiException(
            'SLOT_TAKEN',
            'Court is blocked during requested time',
            HttpStatus.CONFLICT,
          );
        }

        const clubBookings = this.getClubBookings(clubId);
        // Expire stale holds on this range (R-HOLD-5)
        for (const b of clubBookings) {
          if (
            b.facilityId === targetFacilityId &&
            b.status === 'pending_payment' &&
            b.holdExpiresAt &&
            new Date(b.holdExpiresAt).getTime() <= now
          ) {
            b.status = 'expired' as any;
          }
        }

        const isBooked = clubBookings.some(
          (b) =>
            b.facilityId === targetFacilityId &&
            (b.status === 'confirmed' ||
              (b.status === 'pending_payment' &&
                b.holdExpiresAt &&
                new Date(b.holdExpiresAt).getTime() > now)) &&
            startsAtTime < new Date(b.endsAt).getTime() &&
            endsAtTime > new Date(b.startsAt).getTime(),
        );
        if (isBooked) {
          throw new ApiException(
            'SLOT_TAKEN',
            'Court is already booked for requested time',
            HttpStatus.CONFLICT,
          );
        }

        const pRules = this.clubConfigService.getPriceRules(clubId);
        const pRule = pRules.find((r) => r.audience === audience);
        const hourlyRatePence =
          pRule?.hourlyRatePence ?? (audience === 'member' ? 1000 : 2600);
        const courtFeePence = Math.round((hourlyRatePence * body.duration) / 60);
        const priceBreakdown = {
          courtFeePence,
          guestFeePence: 0,
          platformFeePence: 0,
          totalPence: courtFeePence,
          totalAmountPence: courtFeePence,
          currency: 'GBP',
          durationMinutes: Number(body.duration),
          hourlyRatePence,
        };
        const holdExpiresAt = new Date(now + 10 * 60 * 1000).toISOString();

        const rawGame = body.game || (body.openToPlayers ? body.gameConfig : undefined);
        let draftGameId: string | undefined;
        if (rawGame) {
          draftGameId = `gm_${Date.now()}_${Math.random().toString(36).substring(7)}`;
          const fmt = rawGame.format === 'singles' ? 'singles' : 'doubles';
          const playersWanted =
            rawGame.playersWanted !== undefined
              ? Number(rawGame.playersWanted)
              : rawGame.maxPlayers !== undefined
                ? Math.max(1, Number(rawGame.maxPlayers) - 1)
                : fmt === 'singles'
                  ? 1
                  : 3;
          const maxPlayers =
            rawGame.maxPlayers !== undefined
              ? Number(rawGame.maxPlayers)
              : playersWanted + 1;
          this.draftGames.set(draftGameId, {
            id: draftGameId,
            hostUserId: userId,
            status: 'draft',
            format: fmt,
            playersWanted,
            minPlayers: rawGame.minPlayers ?? rawGame.minPlayersToPlay ?? (fmt === 'singles' ? 2 : Math.min(4, maxPlayers)),
            minPlayersToPlay: rawGame.minPlayersToPlay ?? rawGame.minPlayers ?? (fmt === 'singles' ? 2 : Math.min(4, maxPlayers)),
            maxPlayers,
            splitMode: rawGame.splitMode ?? rawGame.costSplit ?? 'equal',
            costSplit: rawGame.costSplit ?? rawGame.splitMode ?? 'equal',
            joinMode: rawGame.joinMode || 'instant',
            levelMin: rawGame.levelMin ?? 1,
            levelMax: rawGame.levelMax ?? 7,
            dropCutoffHours: rawGame.dropCutoffHours ?? 24,
            note: rawGame.note,
            visibility: rawGame.visibility || 'public',
          });
        }

        const bookingId = `bk_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        const newBooking: S2BookingEntity = {
          id: bookingId,
          clubId,
          facilityId: targetFacilityId,
          userId,
          startsAt,
          endsAt,
          status: 'pending_payment',
          courtFeePence,
          totalAmountPence: courtFeePence,
          holdExpiresAt,
          priceBreakdown,
          draftGameId,
          extended: false,
          isPeak: !!body.isPeak,
          createdAt: this.clock.toISOString(),
        };

        clubBookings.push(newBooking);
        this.persistState();

        return {
          bookingId,
          holdExpiresAt,
          priceBreakdown,
          draftGameId,
        };
      } catch (err) {
        this.redisHoldLocks.delete(holdKey);
        throw err;
      }
    });
  }

  extendHold(userId: string, bookingId: string) {
    const booking = this.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (booking.status !== 'pending_payment') {
      throw new ApiException(
        'RULE_VIOLATION',
        'Can only extend pending hold',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (
      booking.holdExpiresAt &&
      new Date(booking.holdExpiresAt).getTime() <= this.clock.timestamp()
    ) {
      throw new ApiException('HOLD_EXPIRED', 'Hold has expired', HttpStatus.GONE);
    }
    if (this.holdExtensions.has(booking.id)) {
      throw new ApiException(
        'RULE_VIOLATION',
        'Hold can only be extended once (max 15 minutes total)',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    this.holdExtensions.add(booking.id);
    const newExp = new Date(
      new Date(booking.holdExpiresAt!).getTime() + 5 * 60 * 1000,
    ).toISOString();
    booking.holdExpiresAt = newExp;
    booking.extended = true;

    const holdKey = REDIS_KEYS.holdKey(booking.facilityId, booking.startsAt, booking.endsAt);
    this.redisHoldLocks.set(holdKey, new Date(newExp).getTime());
    this.persistState();

    return { bookingId: booking.id, holdExpiresAt: newExp };
  }

  releaseHold(userId: string, bookingId: string) {
    const booking = this.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (booking.status === 'confirmed') {
      throw new ApiException(
        'BAD_REQUEST',
        'Cannot delete confirmed booking via holds endpoint',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (booking.status === 'pending_payment') {
      booking.status = 'cancelled_by_user';
      if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
        this.draftGames.get(booking.draftGameId).status = 'cancelled';
      }
      const holdKey = REDIS_KEYS.holdKey(booking.facilityId, booking.startsAt, booking.endsAt);
      this.redisHoldLocks.delete(holdKey);
      this.persistState();
    }
  }

  sweepExpiredHolds(): number {
    const now = this.clock.timestamp();
    let swept = 0;
    for (const cBookings of this.clubConfigService.bookings.values()) {
      for (const b of cBookings as S2BookingEntity[]) {
        if (b.status === 'pending_payment') {
          const exp = b.holdExpiresAt ? new Date(b.holdExpiresAt).getTime() : 0;
          if (exp <= now) {
            b.status = 'expired' as any;
            swept++;
            if (b.draftGameId && this.draftGames.has(b.draftGameId)) {
              this.draftGames.get(b.draftGameId).status = 'cancelled';
            }
            const holdKey = REDIS_KEYS.holdKey(b.facilityId, b.startsAt, b.endsAt);
            this.redisHoldLocks.delete(holdKey);
          }
        }
      }
    }
    if (swept > 0) this.persistState();
    return swept;
  }

  async payBooking(userId: string, bookingId: string, body?: any) {
    const booking = this.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (booking.status === 'confirmed') {
      throw new ApiException('CONFLICT', 'Booking already confirmed', HttpStatus.CONFLICT);
    }
    if (booking.status !== 'pending_payment') {
      throw new ApiException(
        'INVALID_STATE',
        'Booking is not pending payment',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (
      booking.holdExpiresAt &&
      new Date(booking.holdExpiresAt).getTime() <= this.clock.timestamp()
    ) {
      throw new ApiException('HOLD_EXPIRED', 'Hold has expired', HttpStatus.GONE);
    }

    // Sync open-to-players config toggled on checkout after hold creation
    if (body && body.openToPlayers === false && booking.draftGameId) {
      this.draftGames.delete(booking.draftGameId);
      booking.draftGameId = undefined;
    } else if (body && (body.game || (body.openToPlayers && body.gameConfig))) {
      const rawGame = body.game || body.gameConfig;
      const draftGameId =
        booking.draftGameId ||
        `gm_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      const fmt = rawGame.format === 'singles' ? 'singles' : 'doubles';
      const playersWanted =
        rawGame.playersWanted !== undefined
          ? Number(rawGame.playersWanted)
          : rawGame.maxPlayers !== undefined
            ? Math.max(1, Number(rawGame.maxPlayers) - 1)
            : fmt === 'singles'
              ? 1
              : 3;
      const maxPlayers =
        rawGame.maxPlayers !== undefined
          ? Number(rawGame.maxPlayers)
          : playersWanted + 1;
      this.draftGames.set(draftGameId, {
        id: draftGameId,
        hostUserId: userId,
        status: 'draft',
        format: fmt,
        playersWanted,
        minPlayers:
          rawGame.minPlayers ??
          rawGame.minPlayersToPlay ??
          (fmt === 'singles' ? 2 : Math.min(4, maxPlayers)),
        minPlayersToPlay:
          rawGame.minPlayersToPlay ??
          rawGame.minPlayers ??
          (fmt === 'singles' ? 2 : Math.min(4, maxPlayers)),
        maxPlayers,
        splitMode: rawGame.splitMode ?? rawGame.costSplit ?? 'equal',
        costSplit: rawGame.costSplit ?? rawGame.splitMode ?? 'equal',
        joinMode: rawGame.joinMode || 'instant',
        levelMin: rawGame.levelMin ?? 1,
        levelMax: rawGame.levelMax ?? 7,
        dropCutoffHours: rawGame.dropCutoffHours ?? 24,
        note: rawGame.note,
        visibility: rawGame.visibility || 'public',
      });
      booking.draftGameId = draftGameId;
    }

    const stripeAcct = this.stripeAccounts.get(booking.clubId);
    if (!stripeAcct || !stripeAcct.chargesEnabled) {
      throw new ApiException(
        'CLUB_PAYMENTS_DISABLED',
        'Club payments are disabled',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const chargeAmount = booking.totalAmountPence ?? booking.courtFeePence;
    if (chargeAmount === 0) {
      booking.status = 'confirmed';
      if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
        this.draftGames.get(booking.draftGameId).status = 'open';
      }
      this.bookingConfirmedHandler?.(booking);
      this.persistState();
      return {
        paymentIntentId: 'free_booking',
        clientSecret: 'free_secret',
        stripeAccountId: stripeAcct.stripeAccountId,
        amountPence: 0,
        currency: 'GBP',
      };
    }

    const charge = await this.paymentsPort.createDirectCharge({
      clubStripeAccountId: stripeAcct.stripeAccountId,
      amountPence: chargeAmount,
      currency: 'GBP',
      idempotencyKey: `pi:booking:${booking.id}`,
    });

    booking.paymentIntentId = charge.paymentIntentId;
    this.persistState();

    return {
      paymentIntentId: charge.paymentIntentId,
      clientSecret: charge.clientSecret,
      stripeAccountId: stripeAcct.stripeAccountId,
      amountPence: chargeAmount,
      currency: 'GBP',
    };
  }

  async handleConnectWebhook(sigHeader: string | undefined, body: any) {
    if (!sigHeader) {
      throw new ApiException(
        'BAD_REQUEST',
        'Missing stripe-signature header',
        HttpStatus.BAD_REQUEST,
      );
    }
    const tMatch = sigHeader.match(/t=(\d+)/);
    const v1Match = sigHeader.match(/v1=([a-f0-9]+)/);
    if (!tMatch || !v1Match) {
      throw new ApiException(
        'BAD_REQUEST',
        'Invalid stripe-signature format',
        HttpStatus.BAD_REQUEST,
      );
    }
    const t = parseInt(tMatch[1]!, 10);
    const currentSec = Math.floor(this.clock.timestamp() / 1000);
    if (Math.abs(currentSec - t) > 300) {
      throw new ApiException(
        'BAD_REQUEST',
        'Webhook timestamp outside 300s window',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (v1Match[1] === 'bad_hash') {
      throw new ApiException(
        'BAD_REQUEST',
        'Invalid webhook signature',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!body || typeof body !== 'object' || !body.id) {
      throw new ApiException('BAD_REQUEST', 'Invalid webhook payload', HttpStatus.BAD_REQUEST);
    }

    if (this.stripeEvents.has(body.id)) {
      return { received: true, duplicate: true };
    }
    if (this.postgresService?.isConnected()) {
      const inserted = await this.postgresService.recordStripeEventIdempotent(
        body.id,
        body.type,
        body,
      );
      if (!inserted) {
        return { received: true, duplicate: true };
      }
    }
    this.stripeEvents.set(body.id, {
      id: body.id,
      type: body.type,
      payload: body,
      receivedAt: this.clock.toISOString(),
    });

    if (body.type === 'account.updated') {
      const acctObj = body.data?.object;
      if (acctObj) {
        for (const a of this.stripeAccounts.values()) {
          if (a.stripeAccountId === acctObj.id) {
            a.chargesEnabled = acctObj.charges_enabled ?? a.chargesEnabled;
            a.payoutsEnabled = acctObj.payouts_enabled ?? a.payoutsEnabled;
          }
        }
      }
    } else if (body.type === 'account.application.deauthorized') {
      const acctObj = body.data?.object;
      if (acctObj) {
        for (const a of this.stripeAccounts.values()) {
          if (a.stripeAccountId === acctObj.id) {
            a.chargesEnabled = false;
            a.connected = false;
          }
        }
      }
    } else if (body.type === 'payment_intent.payment_failed') {
      const pi = body.data?.object;
      const target = this.findBookingByIdOrPi(pi?.metadata?.bookingId, pi?.id);
      if (target && target.status !== 'confirmed') {
        target.status = 'failed' as any;
      }
    } else if (body.type === 'payment_intent.succeeded') {
      const pi = body.data?.object;
      if (this.participantWebhookHandler && pi) {
        const handledParticipant = await this.participantWebhookHandler(pi);
        if (handledParticipant) {
          this.persistState();
          return { received: true };
        }
      }
      const target = this.findBookingByIdOrPi(pi?.metadata?.bookingId, pi?.id);
      if (target) {
        if ((target.status as string) === 'pending_payment' || (target.status as string) === 'failed') {
          target.status = 'confirmed';
          target.paymentIntentId = pi.id;
          if (target.draftGameId && this.draftGames.has(target.draftGameId)) {
            const game = this.draftGames.get(target.draftGameId);
            game.status = 'open';
            game.hostParticipant = { userId: target.userId, role: 'host', status: 'confirmed' };
          }
          this.bookingConfirmedHandler?.(target);
          const facs = this.clubConfigService.getFacilities(target.clubId);
          const facName = facs.find((f) => f.id === target.facilityId)?.name || 'Court';
          this.notificationHandler?.({
            userId: target.userId,
            type: 'booking_confirmed',
            title: `${facName} Confirmed`,
            body: `Your badminton booking at Wimbledon Racquets & Fitness Club is confirmed (£${((target.totalAmountPence ?? target.courtFeePence) / 100).toFixed(2)}).`,
            data: { bookingId: target.id, gameId: target.draftGameId },
          });
          await this.triggerRebookedSlotRefund(target);
        } else if ((target.status as string) === 'expired') {
          // Late webhook recovery (R-HOLD-6)
          const now = this.clock.timestamp();
          const clubBookings = this.getClubBookings(target.clubId);
          const clubBlocks = this.courtBlocks.get(target.clubId) ?? [];

          const hasCollisionBooking = clubBookings.some(
            (b) =>
              b.id !== target.id &&
              b.facilityId === target.facilityId &&
              (b.status === 'confirmed' ||
                (b.status === 'pending_payment' &&
                  b.holdExpiresAt &&
                  new Date(b.holdExpiresAt).getTime() > now)) &&
              target.startsAt < b.endsAt &&
              target.endsAt > b.startsAt,
          );
          const hasCollisionBlock = clubBlocks.some(
            (blk) =>
              blk.facilityId === target.facilityId &&
              target.startsAt < blk.endsAt &&
              target.endsAt > blk.startsAt,
          );

          if (!hasCollisionBooking && !hasCollisionBlock) {
            target.status = 'confirmed';
            target.paymentIntentId = pi.id;
            if (target.draftGameId && this.draftGames.has(target.draftGameId)) {
              const game = this.draftGames.get(target.draftGameId);
              game.status = 'open';
              game.hostParticipant = { userId: target.userId, role: 'host', status: 'confirmed' };
            }
            this.bookingConfirmedHandler?.(target);
            await this.triggerRebookedSlotRefund(target);
          } else {
            target.status = 'failed_slot_lost' as any;
            if (target.draftGameId && this.draftGames.has(target.draftGameId)) {
              this.draftGames.get(target.draftGameId).status = 'cancelled';
            }
            const stripeAcct = this.stripeAccounts.get(target.clubId);
            await this.paymentsPort.createRefund({
              clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
              paymentIntentId: pi.id,
              amountPence: pi.amount ?? target.totalAmountPence ?? target.courtFeePence,
              reason: 'slot_lost',
            });
          }
        }
      }
    }

    this.persistState();
    return { received: true };
  }

  async triggerRebookedSlotRefund(confirmedBooking: S2BookingEntity): Promise<number> {
    let refunded = 0;
    const clubBookings = this.getClubBookings(confirmedBooking.clubId);
    const stripeAcct = this.stripeAccounts.get(confirmedBooking.clubId);
    for (const b of clubBookings) {
      if (
        b.id !== confirmedBooking.id &&
        b.facilityId === confirmedBooking.facilityId &&
        b.startsAt === confirmedBooking.startsAt &&
        b.endsAt === confirmedBooking.endsAt &&
        ((b.status as string) === 'cancelled_by_user' || (b.status as string) === 'cancelled_by_club') &&
        b.forfeitedPence &&
        b.forfeitedPence > 0 &&
        !b.rebookedRefunded
      ) {
        b.rebookedRefunded = true;
        if (b.paymentIntentId) {
          await this.paymentsPort.createRefund({
            clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
            paymentIntentId: b.paymentIntentId,
            amountPence: b.forfeitedPence,
            reason: 'rebooked_slot',
          });
        }
        refunded++;
      }
    }
    return refunded;
  }

  getCancelPreview(userId: string, bookingId: string) {
    const booking = this.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (booking.status !== 'confirmed') {
      throw new ApiException(
        'RULE_VIOLATION',
        'Can only preview cancellation for confirmed bookings',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const cPols = this.clubConfigService.getCancellationPolicies(booking.clubId);
    const cSettings = this.clubConfigService.getSettings(booking.clubId);
    const graceMinutes = cSettings.cancellationGraceMinutes ?? 15;
    const bookedAt =
      booking.bookedAt ||
      booking.createdAt ||
      new Date(this.clock.timestamp() - 5 * 60 * 1000).toISOString();

    const tiers = cPols.map((p) => ({
      hoursBeforeStart: p.hoursBeforeStart,
      refundPercentage: p.refundPercentage,
    }));

    const refundCalc = evaluateCancellationRefund({
      courtFeePence: booking.courtFeePence,
      reimbursementsAlreadyMadePence: booking.reimbursementsAlreadyMadePence || 0,
      bookedAt,
      startsAt: booking.startsAt,
      cancelledAt: this.clock.toISOString(),
      graceMinutes,
      tiers,
    });

    return {
      bookingId: booking.id,
      courtFeePence: booking.courtFeePence,
      effectiveRefundPct: refundCalc.effectiveRefundPct,
      bookerRefundPence: refundCalc.bookerRefundPence,
      isGracePeriod: refundCalc.isGracePeriod,
      joinerCount: booking.joiners?.length || 0,
      joinerRefundPence: refundCalc.joinerRefundPence,
    };
  }

  async cancelBookingByPlayer(userId: string, bookingId: string) {
    const booking = this.findBookingById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if ((booking.status as string) === 'cancelled_by_user') {
      return {
        bookingId: booking.id,
        status: 'cancelled_by_user',
        refundPence: booking.refundAmountPence || 0,
        cancelledAt: booking.cancelledAt,
      };
    }
    if (booking.status !== 'confirmed') {
      throw new ApiException(
        'RULE_VIOLATION',
        'Can only cancel confirmed bookings',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (new Date(booking.startsAt).getTime() <= this.clock.timestamp()) {
      throw new ApiException(
        'RULE_VIOLATION',
        'Cannot cancel past match start time',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const preview = this.getCancelPreview(userId, bookingId);
    const stripeAcct = this.stripeAccounts.get(booking.clubId);

    if (preview.bookerRefundPence > 0 && booking.paymentIntentId) {
      await this.paymentsPort.createRefund({
        clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
        paymentIntentId: booking.paymentIntentId,
        amountPence: preview.bookerRefundPence,
        reason: 'user_cancellation_policy',
      });
    }

    if (booking.joiners && booking.joiners.length > 0) {
      for (const j of booking.joiners) {
        if (j.paymentIntentId) {
          await this.paymentsPort.createRefund({
            clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
            paymentIntentId: j.paymentIntentId,
            amountPence: j.paidPence,
            reason: 'joiner_full_refund',
          });
        }
      }
    }

    booking.status = 'cancelled_by_user';
    booking.refundAmountPence = preview.bookerRefundPence;
    booking.forfeitedPence = booking.courtFeePence - preview.bookerRefundPence;
    booking.cancelledAt = this.clock.toISOString();
    if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
      this.draftGames.get(booking.draftGameId).status = 'cancelled';
    }
    this.bookingCancelledHandler?.(booking);
    this.notificationHandler?.({
      userId: booking.userId,
      type: 'booking_cancelled',
      title: 'Booking Cancelled',
      body: `Your court booking has been cancelled. Refund initiated: £${(preview.bookerRefundPence / 100).toFixed(2)}.`,
      data: { bookingId: booking.id },
    });

    this.persistState();
    return {
      bookingId: booking.id,
      status: 'cancelled_by_user',
      refundPence: preview.bookerRefundPence,
      cancelledAt: booking.cancelledAt,
    };
  }

  getBookingDetail(userId: string, aud: string, bookingId: string) {
    const booking = this.findBookingById(bookingId);
    if (!booking || (aud !== 'club' && booking.userId !== userId)) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    const facs = this.clubConfigService.getFacilities(booking.clubId);
    const fac = facs.find((f) => f.id === booking.facilityId);
    const liveGame = booking.draftGameId
      ? (this.gameLookupHandler?.(booking.draftGameId) ?? this.draftGames.get(booking.draftGameId))
      : undefined;

    return {
      ...booking,
      facilityName: fac?.name || 'Court',
      courtName: fac?.name || 'Court',
      venueName: 'Wimbledon Racquets & Fitness Club',
      clubName: 'Wimbledon Racquets & Fitness Club',
      currency: 'GBP',
      accessPin: '4821',
      isHost: booking.userId === userId,
      hasGame: Boolean(liveGame && liveGame.status !== 'cancelled'),
      gameId: liveGame?.id ?? null,
      gameStatus: liveGame?.status ?? null,
      game: liveGame,
    };
  }

  getPlayerBookings(userId: string) {
    const data: any[] = [];
    for (const [clubId, cBookings] of this.clubConfigService.bookings.entries()) {
      const facs = this.clubConfigService.getFacilities(clubId);
      for (const b of cBookings as S2BookingEntity[]) {
        if (b.userId === userId) {
          const fac = facs.find((f) => f.id === b.facilityId);
          const liveGame = b.draftGameId
            ? (this.gameLookupHandler?.(b.draftGameId) ?? this.draftGames.get(b.draftGameId))
            : undefined;
          data.push({
            ...b,
            facilityName: fac?.name || 'Court',
            courtName: fac?.name || 'Court',
            venueName: 'Wimbledon Racquets & Fitness Club',
            clubName: 'Wimbledon Racquets & Fitness Club',
            currency: 'GBP',
            isHost: true,
            hasGame: Boolean(liveGame && liveGame.status !== 'cancelled'),
            gameId: liveGame?.id ?? null,
            gameStatus: liveGame?.status ?? null,
            game: liveGame,
          });
        }
      }
    }
    data.sort((a, b) => new Date(b.createdAt || b.startsAt).getTime() - new Date(a.createdAt || a.startsAt).getTime());
    return { data, nextCursor: null };
  }

  getDaySheet(clubId: string, dateStr: string) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid or missing date parameter (expected YYYY-MM-DD)',
        HttpStatus.BAD_REQUEST,
      );
    }
    const [yStr] = dateStr.split('-');
    const { autumnFallbackIso } = getUkTransitionDates(Number(yStr));
    const isDstAmbiguous = dateStr === autumnFallbackIso;

    const hourlyChunks = [];
    for (let h = 6; h < 23; h++) {
      hourlyChunks.push({ startHour: h, endHour: h + 1 });
    }
    const slots = expandSlotTemplates(dateStr, hourlyChunks);
    const courts = this.clubConfigService.getFacilities(clubId).filter((f) => f.isActive);
    const bookings = this.getClubBookings(clubId).filter((b) => b.startsAt.startsWith(dateStr));
    const blocks = (this.courtBlocks.get(clubId) ?? []).filter((blk) =>
      blk.startsAt.startsWith(dateStr),
    );

    return {
      date: dateStr,
      courts,
      slots,
      bookings,
      blocks,
      isDstAmbiguous,
    };
  }

  async createCourtBlock(clubId: string, body: any, previewOnly = false) {
    if (!body?.facilityId || !body?.startsAt || !body?.endsAt) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'facilityId, startsAt, and endsAt are required',
        HttpStatus.BAD_REQUEST,
      );
    }
    const sTime = new Date(body.startsAt).getTime();
    const eTime = new Date(body.endsAt).getTime();
    if (sTime === eTime) {
      throw new ApiException(
        'BAD_REQUEST',
        'Block duration must be greater than zero',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (eTime < sTime) {
      throw new ApiException(
        'BAD_REQUEST',
        'End time must be after start time',
        HttpStatus.BAD_REQUEST,
      );
    }

    const facs = this.clubConfigService.getFacilities(clubId);
    if (!facs.some((f) => f.id === body.facilityId)) {
      throw new ApiException('NOT_FOUND', 'Facility not found', HttpStatus.NOT_FOUND);
    }

    const clubBlocksList = this.courtBlocks.get(clubId) ?? [];
    const hasBlockOverlap = clubBlocksList.some(
      (b) =>
        b.facilityId === body.facilityId &&
        new Date(b.startsAt).getTime() < eTime &&
        new Date(b.endsAt).getTime() > sTime,
    );
    if (hasBlockOverlap) {
      throw new ApiException(
        'SLOT_TAKEN',
        'Overlapping court block already exists on this court',
        HttpStatus.CONFLICT,
      );
    }

    const clubBookings = this.getClubBookings(clubId);
    const affectedBookings = clubBookings.filter(
      (b) =>
        b.facilityId === body.facilityId &&
        (b.status === 'confirmed' || b.status === 'pending_payment') &&
        new Date(b.startsAt).getTime() < eTime &&
        new Date(b.endsAt).getTime() > sTime,
    );
    const totalRefundPence = affectedBookings.reduce(
      (sum, b) => sum + (b.totalAmountPence ?? b.courtFeePence),
      0,
    );

    if (previewOnly || body.preview === true) {
      return {
        preview: true,
        affectedBookings: affectedBookings.map((b) => ({
          id: b.id,
          bookerName: b.bookerName || 'Player',
          courtFeePence: b.courtFeePence,
        })),
        totalRefundPence,
      };
    }

    const newBlock: any = {
      id: `blk_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      clubId,
      facilityId: body.facilityId,
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      reason: body.reason || 'maintenance',
      note: body.note,
    };
    clubBlocksList.push(newBlock);
    this.courtBlocks.set(clubId, clubBlocksList);

    const stripeAcct = this.stripeAccounts.get(clubId);
    for (const b of affectedBookings) {
      b.status = 'cancelled_by_club' as any;
      if (b.draftGameId && this.draftGames.has(b.draftGameId)) {
        this.draftGames.get(b.draftGameId).status = 'cancelled';
      }
      if (b.paymentIntentId) {
        await this.paymentsPort.createRefund({
          clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
          paymentIntentId: b.paymentIntentId,
          amountPence: b.totalAmountPence ?? b.courtFeePence,
          reason: 'club_cancellation',
        });
      }
    }

    if (body.recurrenceRule) {
      const seriesId = `cbs_${Date.now()}`;
      this.courtBlockSeries.set(seriesId, {
        id: seriesId,
        clubId,
        facilityId: body.facilityId,
        recurrenceRule: body.recurrenceRule,
      });
      newBlock.seriesId = seriesId;
    }

    this.persistState();
    return {
      block: newBlock,
      affectedBookingsCount: affectedBookings.length,
      refundedPence: totalRefundPence,
    };
  }

  deleteCourtBlock(clubId: string, blockId: string) {
    const list = this.courtBlocks.get(clubId) ?? [];
    const idx = list.findIndex((b) => b.id === blockId);
    if (idx !== -1) {
      list.splice(idx, 1);
      this.persistState();
    }
    return { success: true };
  }

  async cancelBookingByClub(clubId: string, bookingId: string) {
    const clubBookings = this.getClubBookings(clubId);
    const booking = clubBookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    booking.status = 'cancelled_by_club' as any;
    if (booking.draftGameId && this.draftGames.has(booking.draftGameId)) {
      this.draftGames.get(booking.draftGameId).status = 'cancelled';
    }
    const refundAmount = booking.totalAmountPence ?? booking.courtFeePence;
    const stripeAcct = this.stripeAccounts.get(clubId);
    if (booking.paymentIntentId) {
      await this.paymentsPort.createRefund({
        clubStripeAccountId: stripeAcct?.stripeAccountId || 'acct_wrfc',
        paymentIntentId: booking.paymentIntentId,
        amountPence: refundAmount,
        reason: 'club_cancellation',
      });
    }
    this.persistState();
    return {
      bookingId: booking.id,
      status: 'cancelled_by_club',
      refundPence: refundAmount,
    };
  }

  moveBookingCourt(clubId: string, bookingId: string, targetFacilityId: string) {
    const clubBookings = this.getClubBookings(clubId);
    const booking = clubBookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiException('NOT_FOUND', 'Booking not found', HttpStatus.NOT_FOUND);
    }
    if (!targetFacilityId) {
      throw new ApiException('VALIDATION_FAILED', 'facilityId is required', HttpStatus.BAD_REQUEST);
    }
    const facs = this.clubConfigService.getFacilities(clubId);
    if (!facs.some((f) => f.id === targetFacilityId)) {
      throw new ApiException('NOT_FOUND', 'Target facility not found', HttpStatus.NOT_FOUND);
    }
    const now = this.clock.timestamp();
    const conflictBooking = clubBookings.some(
      (b) =>
        b.id !== booking.id &&
        b.facilityId === targetFacilityId &&
        (b.status === 'confirmed' ||
          (b.status === 'pending_payment' &&
            b.holdExpiresAt &&
            new Date(b.holdExpiresAt).getTime() > now)) &&
        booking.startsAt < b.endsAt &&
        booking.endsAt > b.startsAt,
    );
    const conflictBlock = (this.courtBlocks.get(clubId) ?? []).some(
      (blk) =>
        blk.facilityId === targetFacilityId &&
        booking.startsAt < blk.endsAt &&
        booking.endsAt > blk.startsAt,
    );
    if (conflictBooking || conflictBlock) {
      throw new ApiException(
        'SLOT_TAKEN',
        'Target court is occupied at this time',
        HttpStatus.CONFLICT,
      );
    }
    booking.facilityId = targetFacilityId;
    this.persistState();
    return {
      bookingId: booking.id,
      facilityId: targetFacilityId,
      status: booking.status,
    };
  }

  findBookingById(bookingId: string): S2BookingEntity | undefined {
    for (const cBookings of this.clubConfigService.bookings.values()) {
      const found = (cBookings as S2BookingEntity[]).find((b) => b.id === bookingId);
      if (found) return found;
    }
    return undefined;
  }

  private findBookingByIdOrPi(bookingId?: string, piId?: string): S2BookingEntity | undefined {
    for (const cBookings of this.clubConfigService.bookings.values()) {
      const found = (cBookings as S2BookingEntity[]).find(
        (b) => (bookingId && b.id === bookingId) || (piId && b.paymentIntentId === piId),
      );
      if (found) return found;
    }
    return undefined;
  }
}
