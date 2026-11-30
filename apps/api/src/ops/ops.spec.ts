import { OpsService } from './ops.service.js';
import { AuthService } from '../auth/auth.service.js';
import { JwtService } from '../auth/jwt.service.js';
import { TokenFamilyService } from '../auth/token-family.service.js';
import { ClubAuthService } from '../club/auth/club-auth.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { GeoService } from '../geo/geo.service.js';
import { BookAndPayService } from '../bookings/book-and-pay.service.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import { TrustService } from '../trust/trust.service.js';
import {
  FakeEmailAdapter,
  FakeOtpAdapter,
  FakePaymentsAdapter,
  FakePushAdapter,
  FakeSmsAdapter,
} from '../ports/fake-adapters.js';
import { FixedClock } from '../common/clock.service.js';

describe('Slice S5 OpsService Unit Tests (Memberships, Notifications, Chat, GDPR & Reports)', () => {
  let ops: OpsService;
  let auth: AuthService;
  let clubAuth: ClubAuthService;
  let clubConfig: ClubConfigService;
  let bookAndPay: BookAndPayService;
  let matchmaking: MatchmakingService;
  let trust: TrustService;
  let push: FakePushAdapter;
  let sms: FakeSmsAdapter;
  let email: FakeEmailAdapter;
  let payments: FakePaymentsAdapter;
  let clock: FixedClock;

  beforeEach(() => {
    clock = new FixedClock('2026-11-20T14:00:00.000Z');
    const jwt = new JwtService();
    const families = new TokenFamilyService();
    auth = new AuthService(new FakeOtpAdapter(), clock, jwt, families);
    clubAuth = new ClubAuthService(jwt);
    clubConfig = new ClubConfigService();
    const venues = new VenuesService(new GeoService(), clubConfig);
    payments = new FakePaymentsAdapter();
    push = new FakePushAdapter();
    sms = new FakeSmsAdapter();
    email = new FakeEmailAdapter();
    bookAndPay = new BookAndPayService(clubConfig, venues, clock, payments);
    matchmaking = new MatchmakingService(clubConfig, venues, bookAndPay, clock, payments);
    trust = new TrustService(clubConfig, bookAndPay, matchmaking, clock, payments, email, sms);
    ops = new OpsService(
      auth,
      clubAuth,
      clubConfig,
      bookAndPay,
      matchmaking,
      trust,
      clock,
      push,
      sms,
      email,
    );
  });

  it('F22 & G-10: links club membership, auto-verifies via CSV import, and sweeps expired memberships', () => {
    const req = ops.linkMembership('usr_player_1', {
      clubId: 'club_wrfc',
      membershipNumber: 'WRFC-991',
      surname: 'Smith',
    });
    expect(req.status).toBe('pending');

    const imp = ops.importClubMembershipsCsv('club_wrfc', {
      csvText: 'membershipNumber,surname,email,expiresAt\nWRFC-991,Smith,david@wrfc.co.uk,2026-11-21T00:00:00.000Z',
    });
    expect(imp.importedCount).toBe(1);
    expect(imp.autoApprovedPending).toBe(1);
    expect(ops.getMyMemberships('usr_player_1').memberships[0]!.status).toBe('active');

    clock.setTime('2026-11-22T01:00:00.000Z');
    const swept = ops.sweepExpiredMemberships();
    expect(swept.expiredCount).toBe(1);
    expect(ops.getMyMemberships('usr_player_1').memberships[0]!.status).toBe('expired');
  });

  it('R-NOT-2..3: defers non-critical notifications during UK quiet hours and triggers SMS fallback on failure or critical', async () => {
    // 23:00 UK quiet hours
    clock.setTime('2026-11-20T23:00:00.000Z');
    const qRes = await ops.enqueueNotification({
      userId: 'usr_player_1',
      type: 'promo',
      title: 'Weekend Doubles',
      body: 'Join a game this weekend',
      critical: false,
    });
    expect(qRes.outboxItem.status).toBe('deferred_quiet_hours');
    expect(push.sentPushes.length).toBe(0);

    // Critical bypasses quiet hours and triggers SMS fallback on push failure (R-NOT-2)
    const critRes = await ops.enqueueNotification({
      userId: 'usr_player_1',
      type: 'club_cancellation',
      title: 'Court Closed',
      body: 'Emergency leak refund issued',
      critical: true,
      simulatePushFailure: true,
      phoneE164: '+447700900111',
    });
    expect(critRes.outboxItem.channel).toBe('sms');
    expect(sms.sentSms.length).toBe(1);
  });

  it('P31 & R-SAF-4: enforces participant access, PII filter, and 24h post-game closure on game message board', async () => {
    const hold = await bookAndPay.createHold('usr_player_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
    });
    const pay = await bookAndPay.payBooking('usr_player_1', hold.bookingId);
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: `evt_${hold.bookingId}`,
      type: 'payment_intent.succeeded',
      data: { object: { id: pay.paymentIntentId, amount: pay.amountPence, metadata: { bookingId: hold.bookingId } } },
    });
    const game = matchmaking.openBookingToGame('usr_player_1', hold.bookingId, {
      format: 'doubles',
      playersWanted: 3,
      levelMin: 1,
      levelMax: 7,
    });

    // Reject PII (R-SAF-4)
    expect(() =>
      ops.postGameMessage('usr_player_1', game.id, 'WhatsApp me on 07700900123'),
    ).toThrow();

    // Reject non-participant
    expect(() => ops.postGameMessage('usr_player_2', game.id, 'Hello!')).toThrow();

    const msg = ops.postGameMessage('usr_player_1', game.id, 'Court 1 is ready!');
    expect(msg.body).toBe('Court 1 is ready!');

    // Advance past endsAt + 24h -> closed
    clock.setTime('2026-11-21T20:00:00.000Z');
    expect(() => ops.postGameMessage('usr_player_1', game.id, 'Late message')).toThrow();
  });

  it('R-ACC-1..3 & G-12: blocks deletion with upcoming bookings, soft-deletes & erases PII after 30d while preserving ledger', async () => {
    const hold = await bookAndPay.createHold('usr_player_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-22T18:00:00.000Z',
      duration: 60,
    });
    const pay = await bookAndPay.payBooking('usr_player_1', hold.bookingId);
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await bookAndPay.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: `evt_del_${hold.bookingId}`,
      type: 'payment_intent.succeeded',
      data: { object: { id: pay.paymentIntentId, amount: pay.amountPence, metadata: { bookingId: hold.bookingId } } },
    });

    // R-ACC-1: Cannot delete while upcoming booking exists (409 HAS_UPCOMING)
    expect(() => ops.deleteMyAccount('usr_player_1')).toThrow();

    // GDPR export works
    const exp = ops.exportMyData('usr_player_1');
    expect(exp.bookings.length).toBe(1);

    // Advance past booking start and delete
    clock.setTime('2026-11-23T10:00:00.000Z');
    const del = ops.deleteMyAccount('usr_player_1');
    expect(del.status).toBe('deleted');

    // Advance +30 days -> PII erased (R-ACC-3)
    clock.advanceDays(31);
    const erased = ops.processAccountErasures();
    expect(erased.erasedCount).toBe(1);
    expect(matchmaking.getOrCreateProfile('usr_player_1').displayName).toBe('Deleted User');
  });
});
