import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CONSTANTS,
  ERROR_CODES,
  USER_STATUSES,
  BOOKING_STATUSES,
  GAME_STATUSES,
  PriceBreakdownSchema,
  HoldGameConfigSchema,
  CreateHoldSchema,
  HoldResponseSchema,
  ExtendHoldResponseSchema,
  PayBookingRequestSchema,
  PayBookingResponseSchema,
  CancelPreviewResponseSchema,
  CancelBookingSchema,
  CancelBookingResponseSchema,
  BookingDetailResponseSchema,
  BookingSummarySchema,
  MyBookingsResponseSchema,
  StripeConnectLinkRequestSchema,
  StripeConnectLinkResponseSchema,
  StripeStatusResponseSchema,
  CourtBlockCreateRequestSchema,
  CourtBlockSchema,
  CourtBlockResponseSchema,
  CourtBlockSeriesCreateRequestSchema,
  DaySheetQuerySchema,
  DaySheetResponseSchema,
} from "../dist/index.js";

describe("packages/shared Contracts Conformance (Spec §6.1, §7.3, §8.2)", () => {
  it("R-CONST-1: Canonical timing and threshold constants match Spec §6.1", () => {
    assert.equal(CONSTANTS.HOLD_TTL_MINUTES, 10);
    assert.equal(CONSTANTS.HOLD_TTL_MS, 600000);
    assert.equal(CONSTANTS.HOLD_EXTENSION_MINUTES, 5);
    assert.equal(CONSTANTS.APPROVAL_PAY_WINDOW_HOURS, 2);
    assert.equal(CONSTANTS.WAITLIST_OFFER_WINDOW_MINUTES, 15);
    assert.equal(CONSTANTS.RELIABILITY_GATE_REQUEST_ONLY_PERCENT, 70);
    assert.equal(CONSTANTS.RELIABILITY_GATE_SUSPENDED_PERCENT, 50);
  });

  it("R-ENUM-1: Canonical enums are strictly lowercase per Spec §7.3", () => {
    assert.deepEqual([...USER_STATUSES], ["active", "suspended", "banned", "deleted"]);
    assert.ok(BOOKING_STATUSES.includes("confirmed"));
    assert.ok(BOOKING_STATUSES.includes("pending_payment"));
    assert.ok(GAME_STATUSES.includes("open"));
    assert.ok(GAME_STATUSES.includes("full"));
    assert.ok(GAME_STATUSES.includes("draft"));
    assert.ok(GAME_STATUSES.includes("closed"));
    assert.ok(GAME_STATUSES.includes("locked"));
  });

  it("R-ERR-1: Canonical error codes and HTTP statuses match Spec §8.2", () => {
    assert.equal(ERROR_CODES.VALIDATION_FAILED.status, 400);
    assert.equal(ERROR_CODES.UNAUTHENTICATED.status, 401);
    assert.equal(ERROR_CODES.FORBIDDEN.status, 403);
    assert.equal(ERROR_CODES.NOT_FOUND.status, 404);
    assert.equal(ERROR_CODES.SLOT_TAKEN.status, 409);
    assert.equal(ERROR_CODES.GAME_FULL.status, 409);
    assert.equal(ERROR_CODES.HOLD_EXPIRED.status, 410);
    assert.equal(ERROR_CODES.RULE_VIOLATION.status, 422);
    assert.equal(ERROR_CODES.RATE_LIMITED.status, 429);
    assert.equal(ERROR_CODES.PAYMENT_PROVIDER_ERROR.status, 502);
  });
});

describe("Slice S2 Booking Contracts (Spec §6.2–§6.8, R-HOLD-1..7, R-PAY-1..5, R-CAN-1..7)", () => {
  it("PriceBreakdownSchema validates non-negative amounts and defaults", () => {
    const valid = PriceBreakdownSchema.parse({
      courtFeePence: 2000,
      totalAmountPence: 2000,
    });
    assert.equal(valid.courtFeePence, 2000);
    assert.equal(valid.guestFeePence, 0);
    assert.equal(valid.platformFeePence, 0);
    assert.equal(valid.currency, "GBP");

    assert.throws(() => PriceBreakdownSchema.parse({ courtFeePence: -100, totalAmountPence: 2000 }));
  });

  it("HoldGameConfigSchema validates playersWanted and level bounds", () => {
    const config = HoldGameConfigSchema.parse({
      format: "doubles",
      playersWanted: 3,
      levelMin: 2,
      levelMax: 5,
    });
    assert.equal(config.format, "doubles");
    assert.equal(config.playersWanted, 3);

    // singles cannot want 2 or 3 joiners
    assert.throws(() =>
      HoldGameConfigSchema.parse({
        format: "singles",
        playersWanted: 2,
        levelMin: 1,
        levelMax: 7,
      })
    );

    // levelMin cannot exceed levelMax
    assert.throws(() =>
      HoldGameConfigSchema.parse({
        format: "doubles",
        playersWanted: 3,
        levelMin: 6,
        levelMax: 3,
      })
    );
  });

  it("CreateHoldSchema validates hold request with optional game config", () => {
    const hold = CreateHoldSchema.parse({
      venueId: "ven-1",
      facilityId: "fac-1",
      start: "2027-05-01T10:00:00.000Z",
      duration: 60,
      openToPlayers: true,
      gameConfig: {
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
      },
    });
    assert.equal(hold.venueId, "ven-1");
    assert.equal(hold.openToPlayers, true);
    assert.equal(hold.gameConfig?.playersWanted, 3);
  });

  it("HoldResponseSchema and ExtendHoldResponseSchema validate hold responses", () => {
    const holdRes = HoldResponseSchema.parse({
      bookingId: "b0000000-0000-0000-0000-000000000001",
      holdExpiresAt: "2027-05-01T10:10:00.000Z",
      priceBreakdown: {
        courtFeePence: 2400,
        totalAmountPence: 2400,
      },
      draftGameId: "g0000000-0000-0000-0000-000000000001",
    });
    assert.equal(holdRes.bookingId, "b0000000-0000-0000-0000-000000000001");
    assert.equal(holdRes.priceBreakdown.courtFeePence, 2400);

    const extendRes = ExtendHoldResponseSchema.parse({
      bookingId: "b0000000-0000-0000-0000-000000000001",
      holdExpiresAt: "2027-05-01T10:15:00.000Z",
    });
    assert.equal(extendRes.holdExpiresAt, "2027-05-01T10:15:00.000Z");
  });

  it("PayBookingRequestSchema and PayBookingResponseSchema validate payment flow", () => {
    const req = PayBookingRequestSchema.parse({ returnUrl: "https://rally.app/return" });
    assert.equal(req.returnUrl, "https://rally.app/return");

    const res = PayBookingResponseSchema.parse({
      clientSecret: "pi_123_secret_456",
      stripeAccountId: "acct_test123",
      amountPence: 2400,
      currency: "GBP",
    });
    assert.equal(res.clientSecret, "pi_123_secret_456");
    assert.equal(res.amountPence, 2400);
  });

  it("CancelPreviewResponseSchema and CancelBookingResponseSchema validate cancellations", () => {
    const preview = CancelPreviewResponseSchema.parse({
      bookingId: "b0000000-0000-0000-0000-000000000001",
      courtFeePence: 2400,
      effectiveRefundPct: 100,
      bookerRefundPence: 2400,
      isGracePeriod: true,
      joinerCount: 0,
      joinerRefundPence: 0,
    });
    assert.equal(preview.effectiveRefundPct, 100);
    assert.equal(preview.isGracePeriod, true);

    const cancelRes = CancelBookingResponseSchema.parse({
      bookingId: "b0000000-0000-0000-0000-000000000001",
      status: "cancelled_by_user",
      refundPence: 2400,
    });
    assert.equal(cancelRes.refundPence, 2400);
  });

  it("BookingDetailResponseSchema and MyBookingsResponseSchema validate booking detail/listing", () => {
    const detail = BookingDetailResponseSchema.parse({
      id: "b0000000-0000-0000-0000-000000000001",
      clubId: "c0000000-0000-0000-0000-000000000001",
      facilityId: "f0000000-0000-0000-0000-000000000001",
      userId: "u0000000-0000-0000-0000-000000000001",
      startsAt: "2027-05-01T10:00:00.000Z",
      endsAt: "2027-05-01T11:00:00.000Z",
      status: "confirmed",
      courtFeePence: 2400,
      totalAmountPence: 2400,
      currency: "GBP",
    });
    assert.equal(detail.status, "confirmed");

    const myBookings = MyBookingsResponseSchema.parse({
      data: [
        {
          id: "b0000000-0000-0000-0000-000000000001",
          clubId: "c0000000-0000-0000-0000-000000000001",
          facilityId: "f0000000-0000-0000-0000-000000000001",
          startsAt: "2027-05-01T10:00:00.000Z",
          endsAt: "2027-05-01T11:00:00.000Z",
          status: "confirmed",
          courtFeePence: 2400,
          totalAmountPence: 2400,
        },
      ],
    });
    assert.equal(myBookings.data.length, 1);
  });
});

describe("Stripe Connect Contracts (Spec F23, A12)", () => {
  it("validates connect link and account status schemas", () => {
    const linkReq = StripeConnectLinkRequestSchema.parse({
      returnUrl: "https://rally.app/stripe-return",
    });
    assert.equal(linkReq.returnUrl, "https://rally.app/stripe-return");

    const linkRes = StripeConnectLinkResponseSchema.parse({
      url: "https://connect.stripe.com/setup/s/123",
    });
    assert.equal(linkRes.url, "https://connect.stripe.com/setup/s/123");

    const status = StripeStatusResponseSchema.parse({
      connected: true,
      stripeAccountId: "acct_test123",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    assert.equal(status.chargesEnabled, true);
  });
});

describe("Court Blocks Contracts (Spec A05, G-11)", () => {
  it("validates court block creation and preview response", () => {
    const blockReq = CourtBlockCreateRequestSchema.parse({
      facilityId: "fac-1",
      startsAt: "2027-05-01T10:00:00.000Z",
      endsAt: "2027-05-01T12:00:00.000Z",
      reason: "maintenance",
      note: "Routine floor polishing",
      preview: false,
    });
    assert.equal(blockReq.reason, "maintenance");

    const blockRes = CourtBlockResponseSchema.parse({
      block: {
        id: "blk-1",
        clubId: "clb-1",
        facilityId: "fac-1",
        startsAt: "2027-05-01T10:00:00.000Z",
        endsAt: "2027-05-01T12:00:00.000Z",
        reason: "maintenance",
      },
      affectedBookings: [],
      affectedCount: 0,
    });
    assert.equal(blockRes.block?.id, "blk-1");

    const seriesReq = CourtBlockSeriesCreateRequestSchema.parse({
      facilityId: "fac-1",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=TU",
      startTime: "10:00",
      endTime: "12:00",
      reason: "club_event",
    });
    assert.equal(seriesReq.reason, "club_event");
  });
});

describe("Day Sheet Contracts (Spec A03, R-TIME-2)", () => {
  it("validates day sheet query and grid response", () => {
    const query = DaySheetQuerySchema.parse({ date: "2027-05-01" });
    assert.equal(query.date, "2027-05-01");
    assert.throws(() => DaySheetQuerySchema.parse({ date: "01-05-2027" }));

    const res = DaySheetResponseSchema.parse({
      date: "2027-05-01",
      courts: [
        { id: "c1", name: "Court 1", number: 1 },
        { id: "c2", name: "Court 2", number: 2 },
      ],
      slots: [
        {
          id: "s1",
          facilityId: "c1",
          startsAt: "2027-05-01T09:00:00.000Z",
          endsAt: "2027-05-01T10:00:00.000Z",
          status: "available",
        },
        {
          id: "s2",
          facilityId: "c1",
          startsAt: "2027-05-01T10:00:00.000Z",
          endsAt: "2027-05-01T11:00:00.000Z",
          status: "booking",
          bookingId: "b0000000-0000-0000-0000-000000000001",
        },
      ],
      isDstAmbiguous: false,
    });
    assert.equal(res.courts.length, 2);
    assert.equal(res.slots.length, 2);
    assert.equal(res.isDstAmbiguous, false);
  });
});
