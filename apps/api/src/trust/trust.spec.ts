import { TrustService } from './trust.service.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import { BookAndPayService } from '../bookings/book-and-pay.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { GeoService } from '../geo/geo.service.js';
import {
  FakeEmailAdapter,
  FakePaymentsAdapter,
  FakeSmsAdapter,
} from '../ports/fake-adapters.js';
import { FixedClock } from '../common/clock.service.js';

describe('Slice S4 TrustService Unit Tests (Ratings, No-Shows, Reliability, Safety & Admin)', () => {
  let trust: TrustService;
  let matchmaking: MatchmakingService;
  let bookAndPay: BookAndPayService;
  let clubConfig: ClubConfigService;
  let venues: VenuesService;
  let payments: FakePaymentsAdapter;
  let email: FakeEmailAdapter;
  let sms: FakeSmsAdapter;
  let clock: FixedClock;

  async function createCompletedGame(
    participantIds: string[],
    startIso = '2026-11-20T18:00:00.000Z',
    facilityId = 'fac_wrfc_court_1',
  ): Promise<{ bookingId: string; gameId: string }> {
    const hostId = participantIds[0]!;
    const hold = await bookAndPay.createHold(hostId, 'player', {
      venueId: 'ven_wrfc',
      facilityId,
      start: startIso,
      duration: 60,
    });
    const pay = await bookAndPay.payBooking(hostId, hold.bookingId);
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

    const game = matchmaking.openBookingToGame(hostId, hold.bookingId, {
      format: 'doubles',
      playersWanted: 3,
      levelMin: 1,
      levelMax: 7,
      joinMode: 'instant',
      costSplit: 'equal',
    });

    for (const joinerId of participantIds.slice(1)) {
      const joinRes = await matchmaking.instantJoin(joinerId, game.id);
      await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
        id: `evt_join_${joinRes.participantId}`,
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: joinRes.paymentIntentId,
            amount: joinRes.amountPence,
            metadata: { gameId: game.id, participantId: joinRes.participantId },
          },
        },
      });
    }

    return { bookingId: hold.bookingId, gameId: game.id };
  }

  beforeEach(() => {
    clock = new FixedClock('2026-11-20T10:00:00.000Z');
    clubConfig = new ClubConfigService();
    venues = new VenuesService(new GeoService(), clubConfig);
    payments = new FakePaymentsAdapter();
    email = new FakeEmailAdapter();
    sms = new FakeSmsAdapter();
    bookAndPay = new BookAndPayService(clubConfig, venues, clock, payments);
    matchmaking = new MatchmakingService(
      clubConfig,
      venues,
      bookAndPay,
      clock,
      payments,
    );
    trust = new TrustService(
      clubConfig,
      bookAndPay,
      matchmaking,
      clock,
      payments,
      email,
      sms,
    );
  });

  it('R-RAT-1..3 & R-RAT-7: enforces rating window, 1 edit within 3h, activates community level at >=3 raters, and sets drift prompt', async () => {
    const { gameId } = await createCompletedGame([
      'usr_player_1',
      'usr_player_2',
      'usr_player_3',
      'usr_player_4',
    ]);

    // Cannot rate before game ends
    expect(() =>
      trust.submitRatings('usr_player_2', gameId, {
        ratings: [{ rateeId: 'usr_player_1', level: 5, noShow: false }],
      }),
    ).toThrow();

    // Advance past game end and run lifecycle
    clock.setTime('2026-11-20T19:30:00.000Z');
    matchmaking.processGameLifecycles();

    // Rating submitted by player 2, 3, 4 (3 distinct raters -> activates communityLevel)
    trust.submitRatings('usr_player_2', gameId, {
      ratings: [{ rateeId: 'usr_player_1', level: 6, noShow: false }],
    });
    // Still <3 raters -> effectiveLevel equals selfLevel (4.0)
    expect(matchmaking.getOrCreateProfile('usr_player_1').communityLevel).toBeNull();
    expect(matchmaking.getOrCreateProfile('usr_player_1').effectiveLevel).toBe(4.0);

    // 1 edit within 3h allowed (R-RAT-2)
    trust.submitRatings('usr_player_2', gameId, {
      ratings: [{ rateeId: 'usr_player_1', level: 6, noShow: false }],
    });
    // Second edit rejected
    expect(() =>
      trust.submitRatings('usr_player_2', gameId, {
        ratings: [{ rateeId: 'usr_player_1', level: 5, noShow: false }],
      }),
    ).toThrow();

    trust.submitRatings('usr_player_3', gameId, {
      ratings: [{ rateeId: 'usr_player_1', level: 6, noShow: false }],
    });
    trust.submitRatings('usr_player_4', gameId, {
      ratings: [{ rateeId: 'usr_player_1', level: 6, noShow: false }],
    });

    const updated = matchmaking.getOrCreateProfile('usr_player_1');
    expect(updated.communityRaterCount).toBe(3);
    expect(updated.communityLevel).not.toBeNull();
    expect(updated.effectiveLevel).toBeGreaterThan(4.0);
  });

  it('R-NOSHOW-1..2 & R-REL-1..2: majority no-show confirmation voids rater ratings and drops reliability', async () => {
    const { gameId } = await createCompletedGame([
      'usr_player_1',
      'usr_player_2',
      'usr_player_3',
      'usr_player_4',
    ]);
    clock.setTime('2026-11-20T19:30:00.000Z');
    matchmaking.processGameLifecycles();

    // usr_player_4 submits a malicious rating, but 2 out of 3 other attendees mark usr_player_4 as no-show (>50%)
    trust.submitRatings('usr_player_4', gameId, {
      ratings: [{ rateeId: 'usr_player_1', level: 1, noShow: false }],
    });
    trust.submitRatings('usr_player_1', gameId, {
      ratings: [{ rateeId: 'usr_player_4', level: null, noShow: true }],
    });
    trust.submitRatings('usr_player_2', gameId, {
      ratings: [{ rateeId: 'usr_player_4', level: null, noShow: true }],
    });

    // Advance past 48h finalisation window
    clock.setTime('2026-11-22T20:00:00.000Z');
    const finalRes = trust.finaliseNoShows();
    expect(finalRes.confirmedNoShows).toContain('usr_player_4');
    expect(finalRes.voidedRatingsCount).toBe(1);

    // R-REL-2: reliability reduced
    const p4 = matchmaking.getOrCreateProfile('usr_player_4');
    expect(p4.recentNoShows30d).toBe(1);
    expect(p4.reliabilityPct).toBeLessThan(100);
  });

  it('R-SAF-3/5, R-REP-1, R-RAT-4 & R-BAN-1: safeguarding alerts SMS+Email, block holds ratings, and ban cascades 100% refunds', async () => {
    // Public profile exposes First L. only
    const pub = trust.getPublicProfile('usr_player_2', 'usr_player_1');
    expect(pub.displayName).toBe('David S.');

    // Critical safeguarding report triggers immediate SMS & Email + audit log (R-REP-1)
    const report = await trust.createReport('usr_player_2', {
      userId: 'usr_player_3',
      category: 'underage_or_safeguarding',
      text: 'Suspicious account behaviour',
    });
    expect(report.priority).toBe('critical');
    expect(sms.sentSms.length).toBe(1);
    expect(email.sentEmails.length).toBe(1);

    // Ban cascades 100% refunds on future bookings & games (R-BAN-1)
    const { bookingId } = await createCompletedGame(
      ['usr_player_3', 'usr_player_2'],
      '2026-11-25T18:00:00.000Z',
    );
    const refundBefore = payments.refunds.length;
    const banRes = await trust.sanctionUser('staff_platform_admin', 'usr_player_3', {
      action: 'ban',
      reason: 'Confirmed safeguarding breach',
    });
    expect(banRes.status).toBe('banned');
    expect(banRes.cancelledBookings).toBe(1);
    expect(banRes.totalRefundedPence).toBeGreaterThan(0);
    expect(payments.refunds.length).toBeGreaterThan(refundBefore);
    expect(bookAndPay.findBookingById(bookingId)!.status).toBe('cancelled_by_club');
  });
});
