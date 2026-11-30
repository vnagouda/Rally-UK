import { BookAndPayService } from './book-and-pay.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { GeoService } from '../geo/geo.service.js';
import { FakePaymentsAdapter } from '../ports/fake-adapters.js';
import { FixedClock } from '../common/clock.service.js';

describe('Slice S2 BookAndPayService Unit Tests', () => {
  let service: BookAndPayService;
  let clubConfigService: ClubConfigService;
  let venuesService: VenuesService;
  let paymentsAdapter: FakePaymentsAdapter;
  let clock: FixedClock;

  beforeEach(() => {
    clock = new FixedClock('2026-11-20T10:00:00.000Z');
    clubConfigService = new ClubConfigService();
    venuesService = new VenuesService(new GeoService(), clubConfigService);
    paymentsAdapter = new FakePaymentsAdapter();
    service = new BookAndPayService(
      clubConfigService,
      venuesService,
      clock,
      paymentsAdapter,
    );
  });

  it('R-HOLD-1/4: creates court hold with 10m expiry and enforces max 2 active holds', async () => {
    const h1 = await service.createHold('usr_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
    });
    expect(h1.bookingId).toBeDefined();
    expect(h1.priceBreakdown.courtFeePence).toBe(2600);

    const h2 = await service.createHold('usr_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_2',
      start: '2026-11-20T19:00:00.000Z',
      duration: 60,
    });
    expect(h2.bookingId).toBeDefined();

    await expect(
      service.createHold('usr_1', 'player', {
        venueId: 'ven_wrfc',
        facilityId: 'fac_wrfc_court_3',
        start: '2026-11-20T20:00:00.000Z',
        duration: 60,
      }),
    ).rejects.toMatchObject({ code: 'HOLD_LIMIT' });
  });

  it('R-HOLD-7: extends hold once by 5 minutes and rejects second extension', async () => {
    const h1 = await service.createHold('usr_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
    });
    const ext = service.extendHold('usr_1', h1.bookingId);
    expect(
      new Date(ext.holdExpiresAt).getTime() -
        new Date(h1.holdExpiresAt).getTime(),
    ).toBe(5 * 60 * 1000);

    expect(() => service.extendHold('usr_1', h1.bookingId)).toThrow();
  });

  it('R-PAY-1/5 & R-CAN-1/6: processes direct charge, confirms via webhook, and refunds under grace period', async () => {
    const hold = await service.createHold('usr_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
      game: { format: 'doubles', minPlayers: 2, maxPlayers: 4 },
    });

    const pay = await service.payBooking('usr_1', hold.bookingId);
    expect(pay.amountPence).toBe(2600);
    expect(pay.stripeAccountId).toBe('acct_wrfc');

    const nowSec = Math.floor(clock.timestamp() / 1000);
    await service.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: 'evt_test_1',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: pay.paymentIntentId,
          amount: 2600,
          metadata: { bookingId: hold.bookingId },
        },
      },
    });

    const detail = service.getBookingDetail('usr_1', 'player', hold.bookingId);
    expect(detail.status).toBe('confirmed');
    expect(detail.game.status).toBe('open');

    clock.advanceMinutes(5);
    const preview = service.getCancelPreview('usr_1', hold.bookingId);
    expect(preview.isGracePeriod).toBe(true);
    expect(preview.bookerRefundPence).toBe(2600);

    const cancel = await service.cancelBookingByPlayer('usr_1', hold.bookingId);
    expect(cancel.status).toBe('cancelled_by_user');
    expect(cancel.refundPence).toBe(2600);
  });

  it('R-HOLD-6: late webhook recovery reactivates free slot or auto-refunds on collision', async () => {
    const h1 = await service.createHold('usr_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_4',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
    });
    const p1 = await service.payBooking('usr_1', h1.bookingId);

    clock.advanceMinutes(11);
    expect(service.sweepExpiredHolds()).toBe(1);

    // Player 2 takes the slot
    const h2 = await service.createHold('usr_2', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_4',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
    });
    const p2 = await service.payBooking('usr_2', h2.bookingId);
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await service.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: 'evt_p2_ok',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: p2.paymentIntentId,
          amount: 2600,
          metadata: { bookingId: h2.bookingId },
        },
      },
    });

    // Late webhook for Player 1 arrives -> slot lost + automatic refund
    await service.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
      id: 'evt_p1_late',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: p1.paymentIntentId,
          amount: 2600,
          metadata: { bookingId: h1.bookingId },
        },
      },
    });

    const b1 = service.getBookingDetail('usr_1', 'player', h1.bookingId);
    expect(b1.status).toBe('failed_slot_lost');
    expect(paymentsAdapter.refunds.length).toBe(1);
  });

  it('R-PRICE-1 / WRFC Member Pricing: creates hold at £10/hr member rate and charges £10.00', async () => {
    const memberHold = await service.createHold('usr_member_1', 'player', {
      venueId: 'ven_wrfc',
      facilityId: 'fac_wrfc_court_1',
      start: '2026-11-20T18:00:00.000Z',
      duration: 60,
      audience: 'member',
    });
    expect(memberHold.bookingId).toBeDefined();
    expect(memberHold.priceBreakdown.courtFeePence).toBe(1000);
    expect(memberHold.priceBreakdown.hourlyRatePence).toBe(1000);

    const pay = await service.payBooking('usr_member_1', memberHold.bookingId);
    expect(pay.amountPence).toBe(1000);
  });
});
