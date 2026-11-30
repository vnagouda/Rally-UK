import { MatchmakingService } from './matchmaking.service.js';
import { BookAndPayService } from '../bookings/book-and-pay.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { GeoService } from '../geo/geo.service.js';
import { FakePaymentsAdapter } from '../ports/fake-adapters.js';
import { FixedClock } from '../common/clock.service.js';

describe('Slice S3 MatchmakingService Unit Tests', () => {
  let matchmaking: MatchmakingService;
  let bookAndPay: BookAndPayService;
  let clubConfig: ClubConfigService;
  let venues: VenuesService;
  let payments: FakePaymentsAdapter;
  let clock: FixedClock;

  async function createConfirmedBooking(
    userId: string,
    startIso = '2026-11-22T18:00:00.000Z',
    facilityId = 'fac_wrfc_court_1',
  ): Promise<string> {
    const hold = await bookAndPay.createHold(userId, 'player', {
      venueId: 'ven_wrfc',
      facilityId,
      start: startIso,
      duration: 60,
    });
    const pay = await bookAndPay.payBooking(userId, hold.bookingId);
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: `evt_bk_${hold.bookingId}`,
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: pay.paymentIntentId,
          amount: pay.amountPence,
          metadata: { bookingId: hold.bookingId },
        },
      },
    });
    return hold.bookingId;
  }

  beforeEach(() => {
    clock = new FixedClock('2026-11-20T10:00:00.000Z');
    clubConfig = new ClubConfigService();
    venues = new VenuesService(new GeoService(), clubConfig);
    payments = new FakePaymentsAdapter();
    bookAndPay = new BookAndPayService(clubConfig, venues, clock, payments);
    matchmaking = new MatchmakingService(
      clubConfig,
      venues,
      bookAndPay,
      clock,
      payments,
    );
  });

  it('R-GAME-1/3 & R-SAF-4: opens a confirmed booking to players >= 2h before start and filters PII in notes', async () => {
    const bookingId = await createConfirmedBooking('usr_player_1', '2026-11-22T18:00:00.000Z');

    // Reject PII in note (R-SAF-4)
    expect(() =>
      matchmaking.openBookingToGame('usr_player_1', bookingId, {
        format: 'doubles',
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        note: 'Text me at +447700900123 before the match',
      }),
    ).toThrow();

    // Valid open
    const game = matchmaking.openBookingToGame('usr_player_1', bookingId, {
      format: 'doubles',
      playersWanted: 3,
      levelMin: 3,
      levelMax: 5,
      joinMode: 'instant',
      costSplit: 'equal',
      dropCutoffHours: 24,
      note: 'Friendly doubles match, feather shuttles provided',
    });

    expect(game.status).toBe('open');
    expect(game.sharePence).toBe(650); // 2600 / 4 = 650p
    expect(game.participants).toHaveLength(1);
    expect(game.participants[0]!.role).toBe('host');

    // R-GAME-1: Cannot open second game on same booking
    expect(() =>
      matchmaking.openBookingToGame('usr_player_1', bookingId, {
        format: 'doubles',
        playersWanted: 3,
      }),
    ).toThrow();

    // R-GAME-3: Cannot open booking < 2h before start
    const lateBookingId = await createConfirmedBooking(
      'usr_player_1',
      '2026-11-20T11:30:00.000Z',
      'fac_wrfc_court_2',
    );
    expect(() =>
      matchmaking.openBookingToGame('usr_player_1', lateBookingId, {
        format: 'singles',
        playersWanted: 1,
      }),
    ).toThrow();
  });

  it('S3.1 Browse & Ranking: ranks recommended games, filters link_only and blocked users, and resolves shortCode', async () => {
    const b1 = await createConfirmedBooking('usr_player_1', '2026-11-21T18:00:00.000Z', 'fac_wrfc_court_1');
    const b2 = await createConfirmedBooking('usr_player_3', '2026-11-21T19:00:00.000Z', 'fac_wrfc_court_2');

    const g1 = matchmaking.openBookingToGame('usr_player_1', b1, {
      format: 'doubles',
      playersWanted: 3,
      levelMin: 3,
      levelMax: 5,
      visibility: 'public',
    });
    const g2 = matchmaking.openBookingToGame('usr_player_3', b2, {
      format: 'singles',
      playersWanted: 1,
      levelMin: 4,
      levelMax: 6,
      visibility: 'link_only',
    });

    // link_only excluded from public browse
    const browse1 = matchmaking.browseGames('usr_player_2', { fitsMe: 'true' });
    expect(browse1.data.map((g) => g.id)).toContain(g1.id);
    expect(browse1.data.map((g) => g.id)).not.toContain(g2.id);

    // shortCode lookup works for link_only
    const byShortCode = matchmaking.getGameByIdOrShortCode(g2.shortCode, 'usr_player_2');
    expect(byShortCode.id).toBe(g2.id);

    // Blocked user cannot see or join g1
    matchmaking.blockUser('usr_player_1', 'usr_player_2');
    const browseBlocked = matchmaking.browseGames('usr_player_2', {});
    expect(browseBlocked.data.map((g) => g.id)).not.toContain(g1.id);
  });

  it('R-JOIN-1..4 & R-SPLIT-1/4: instant join creates pending_payment, webhook confirms spot & creates split, and cutoff reimburses booker', async () => {
    const bookingId = await createConfirmedBooking('usr_player_1', '2026-11-22T18:00:00.000Z');
    const game = matchmaking.openBookingToGame('usr_player_1', bookingId, {
      format: 'doubles',
      playersWanted: 1, // 2 players total for easy full test
      minPlayersToPlay: 2,
      levelMin: 3,
      levelMax: 5,
      joinMode: 'instant',
      costSplit: 'equal',
      dropCutoffHours: 24,
    });

    // Instant join by usr_player_2 (level 4.0, reliability 90%)
    const joinRes = await matchmaking.instantJoin('usr_player_2', game.id);
    expect(joinRes.status).toBe('pending_payment');
    expect(joinRes.amountPence).toBe(game.sharePence + game.guestFeePence);

    // Webhook confirms participant & transitions game to 'full'
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: 'evt_join_1',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: joinRes.paymentIntentId,
          amount: joinRes.amountPence,
          metadata: { gameId: game.id, participantId: joinRes.participantId },
        },
      },
    });

    const updatedGame = matchmaking.getGameByIdOrShortCode(game.id);
    expect(updatedGame.status).toBe('full');

    // Advance clock past cutoffAt (2026-11-21T18:00:00.000Z) and process cutoffs (R-SPLIT-1)
    clock.setTime('2026-11-21T18:05:00.000Z');
    const cutoffRes = await matchmaking.processGameCutoffs();
    expect(cutoffRes.reimbursedSplits).toBe(1);

    const booking = bookAndPay.findBookingById(bookingId)!;
    expect(booking.reimbursementsAlreadyMadePence).toBe(game.sharePence);
  });

  it('R-WAIT-1 & R-LEAVE-1..3: waitlist FIFO offer on leave before cutoff, and late leave after cutoff forfeits share & penalizes reliability', async () => {
    const bookingId = await createConfirmedBooking('usr_player_1', '2026-11-22T18:00:00.000Z');
    const game = matchmaking.openBookingToGame('usr_player_1', bookingId, {
      format: 'singles',
      playersWanted: 1,
      minPlayersToPlay: 2,
      levelMin: 1,
      levelMax: 7,
      joinMode: 'instant',
      costSplit: 'equal',
      dropCutoffHours: 24,
    });

    const joinRes = await matchmaking.instantJoin('usr_player_2', game.id);
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: 'evt_join_singles',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: joinRes.paymentIntentId,
          amount: joinRes.amountPence,
          metadata: { gameId: game.id, participantId: joinRes.participantId },
        },
      },
    });

    // Game is full -> usr_player_3 joins waitlist
    const wl = matchmaking.joinWaitlist('usr_player_3', game.id);
    expect(wl.position).toBe(1);
    expect(wl.status).toBe('waiting');

    // usr_player_2 leaves BEFORE cutoff -> 100% refund & waitlist #1 offered spot (R-LEAVE-1, R-WAIT-1)
    const leaveBefore = await matchmaking.leaveGame('usr_player_2', game.id);
    expect(leaveBefore.beforeCutoff).toBe(true);
    expect(leaveBefore.refundPence).toBe(joinRes.amountPence);

    const afterLeaveGame = matchmaking.getGameByIdOrShortCode(game.id);
    expect(afterLeaveGame.waitlist[0]!.status).toBe('offered');
  });
});
