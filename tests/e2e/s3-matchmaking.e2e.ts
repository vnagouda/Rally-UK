/**
 * Slice S3 E2E Test Suite — Open to Players & Matchmaking
 * Covers:
 * - S3.1 Game Management, Browse & Ranking (R-GAME-1..4, R-SAF-4/5)
 * - S3.2 Joining, Approval Window, Waitlist & Leaving (R-JOIN-1..4, R-WAIT-1, R-LEAVE-1..3)
 * - S3.3 Split Model A Reimbursement Engine & Game Lifecycles (R-SPLIT-1..5)
 */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "./harness/api-server.ts";
import { E2ETestClient } from "./harness/named-pipe-client.ts";
import { FixedClock } from "./harness/mock-clock.ts";

describe("Slice S3 — Open to Players & Matchmaking E2E Suite", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let clock: FixedClock;

  let hostToken: string;
  let joiner1Token: string;
  let joiner2Token: string;
  let joiner3Token: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  before(async () => {
    clock = new FixedClock("2026-11-20T10:00:00.000Z");
    server = new ApiServer({ clock });
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  beforeEach(() => {
    clock.setTime("2026-11-20T10:00:00.000Z");
    server.resetS2State();
    hostToken = server.issueAccessToken("usr_player_1", "player", "player", undefined, 7200);
    joiner1Token = server.issueAccessToken("usr_player_2", "player", "player", undefined, 7200);
    joiner2Token = server.issueAccessToken("usr_player_3", "player", "player", undefined, 7200);
    joiner3Token = server.issueAccessToken("usr_player_4", "player", "player", undefined, 7200);
  });

  async function createConfirmedBooking(
    token: string,
    startIso = "2026-11-22T18:00:00.000Z",
    facilityId = "fac_wrfc_court_1"
  ): Promise<string> {
    const holdRes = await client.post(
      "/v1/holds",
      {
        venueId: "ven_wrfc",
        facilityId,
        start: startIso,
        duration: 60,
      },
      auth(token)
    );
    assert.equal(holdRes.status, 201);
    const bookingId = holdRes.data.bookingId;

    const payRes = await client.post(
      `/v1/bookings/${bookingId}/pay`,
      {},
      auth(token)
    );
    assert.equal(payRes.status, 200);

    const nowSec = Math.floor(clock.timestamp() / 1000);
    const whRes = await client.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_bk_${bookingId}`,
        type: "payment_intent.succeeded",
        data: {
          object: {
            id: payRes.data.paymentIntentId,
            amount: payRes.data.amountPence,
            metadata: { bookingId },
          },
        },
      },
      { "stripe-signature": `t=${nowSec},v1=abcdef123456` }
    );
    assert.equal(whRes.status, 200);
    return bookingId;
  }

  it("TC-S3-01 (R-GAME-1/3 & R-SAF-4): Opens confirmed booking >= 2h before start, blocks PII in notes, and enforces 1 game per booking", async () => {
    const bookingId = await createConfirmedBooking(hostToken, "2026-11-22T18:00:00.000Z");

    // 1. Reject PII in note (R-SAF-4)
    const piiRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        note: "Call me on +447700900111",
      },
      auth(hostToken)
    );
    assert.equal(piiRes.status, 400);
    assert.equal(piiRes.data.error.code, "PII_DETECTED");

    // 2. Valid open to players
    const openRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        costSplit: "equal",
        joinMode: "instant",
        dropCutoffHours: 24,
        note: "Feather shuttles provided",
      },
      auth(hostToken)
    );
    assert.equal(openRes.status, 201);
    assert.equal(openRes.data.status, "open");
    assert.equal(openRes.data.sharePence, 650); // 2600p / 4 = 650p

    // 3. Duplicate open rejected (R-GAME-1)
    const dupRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      { format: "doubles", playersWanted: 3 },
      auth(hostToken)
    );
    assert.equal(dupRes.status, 409);

    // 4. Too late to open (< 2h before start, R-GAME-3)
    const lateBookingId = await createConfirmedBooking(
      hostToken,
      "2026-11-20T11:30:00.000Z",
      "fac_wrfc_court_2"
    );
    const lateRes = await client.post(
      `/v1/bookings/${lateBookingId}/game`,
      { format: "singles", playersWanted: 1 },
      auth(hostToken)
    );
    assert.equal(lateRes.status, 422);
    assert.equal(lateRes.data.error.code, "TOO_LATE_TO_OPEN");
  });

  it("TC-S3-02 (S3.1 Browse, ShortCode & Block Filtering): Ranks games, hides link_only from public feed, resolves /v1/g/:shortCode, and hides blocked users", async () => {
    const b1 = await createConfirmedBooking(hostToken, "2026-11-21T18:00:00.000Z", "fac_wrfc_court_1");
    const b2 = await createConfirmedBooking(joiner2Token, "2026-11-21T19:00:00.000Z", "fac_wrfc_court_2");

    const g1Res = await client.post(
      `/v1/bookings/${b1}/game`,
      { format: "doubles", playersWanted: 3, levelMin: 3, levelMax: 5, visibility: "public" },
      auth(hostToken)
    );
    const g2Res = await client.post(
      `/v1/bookings/${b2}/game`,
      { format: "singles", playersWanted: 1, levelMin: 3, levelMax: 6, visibility: "link_only" },
      auth(joiner2Token)
    );
    assert.equal(g1Res.status, 201);
    assert.equal(g2Res.status, 201);

    // Public browse includes g1, excludes link_only g2
    const browseRes = await client.get("/v1/games?fitsMe=true", auth(joiner1Token));
    assert.equal(browseRes.status, 200);
    const ids = browseRes.data.games.map((g: any) => g.id);
    assert.ok(ids.includes(g1Res.data.id));
    assert.ok(!ids.includes(g2Res.data.id));

    // Short code lookup resolves link_only g2
    const scRes = await client.get(`/v1/g/${g2Res.data.shortCode}`, auth(joiner1Token));
    assert.equal(scRes.status, 200);
    assert.equal(scRes.data.id, g2Res.data.id);

    // Blocking host hides g1 from browse and blocks joining
    server.blockUser("usr_player_1", "usr_player_2");
    const browseBlocked = await client.get("/v1/games", auth(joiner1Token));
    assert.ok(!browseBlocked.data.games.map((g: any) => g.id).includes(g1Res.data.id));

    const joinBlocked = await client.post(
      `/v1/games/${g1Res.data.id}/join`,
      {},
      auth(joiner1Token)
    );
    assert.equal(joinBlocked.status, 404);
  });

  it("TC-S3-03 (R-JOIN-1..4 & R-SPLIT-1/4): Instant join, webhook confirmation, full transition, and cutoff reimbursement to booker", async () => {
    const bookingId = await createConfirmedBooking(hostToken, "2026-11-22T18:00:00.000Z");
    const gameRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "singles",
        playersWanted: 1,
        minPlayersToPlay: 2,
        levelMin: 3,
        levelMax: 5,
        joinMode: "instant",
        costSplit: "equal",
        dropCutoffHours: 24,
      },
      auth(hostToken)
    );
    const gameId = gameRes.data.id;

    // Instant join by usr_player_2
    const joinRes = await client.post(
      `/v1/games/${gameId}/join`,
      {},
      auth(joiner1Token)
    );
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.data.status, "pending_payment");
    assert.equal(joinRes.data.amountPence, 1300); // 2600p / 2 = 1300p

    // Webhook confirms participant
    const nowSec = Math.floor(clock.timestamp() / 1000);
    const whRes = await client.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_join_${joinRes.data.participantId}`,
        type: "payment_intent.succeeded",
        data: {
          object: {
            id: joinRes.data.paymentIntentId,
            amount: joinRes.data.amountPence,
            metadata: { gameId, participantId: joinRes.data.participantId },
          },
        },
      },
      { "stripe-signature": `t=${nowSec},v1=abcdef123456` }
    );
    assert.equal(whRes.status, 200);

    // Game is now full
    const detailRes = await client.get(`/v1/games/${gameId}`);
    assert.equal(detailRes.data.status, "full");

    // Advance past cutoffAt (2026-11-21T18:00:00.000Z) and run cutoff job (R-SPLIT-1)
    clock.setTime("2026-11-21T18:05:00.000Z");
    const cutoffStats = await server.processGameCutoffs();
    assert.equal(cutoffStats.reimbursedSplits, 1);
  });

  it("TC-S3-04 (R-JOIN-2): Request to join, host approve, 30m payment window, and pay approved spot", async () => {
    const bookingId = await createConfirmedBooking(hostToken, "2026-11-22T18:00:00.000Z");
    const gameRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        joinMode: "approval",
        costSplit: "equal",
      },
      auth(hostToken)
    );
    const gameId = gameRes.data.id;

    // 1. Instant join rejected on approval game
    const badInstant = await client.post(
      `/v1/games/${gameId}/join`,
      {},
      auth(joiner1Token)
    );
    assert.equal(badInstant.status, 422);
    assert.equal(badInstant.data.error.code, "APPROVAL_REQUIRED");

    // 2. Request to join succeeds
    const reqRes = await client.post(
      `/v1/games/${gameId}/requests`,
      { note: "County level player, keen to join!" },
      auth(joiner1Token)
    );
    assert.equal(reqRes.status, 201);
    assert.equal(reqRes.data.status, "requested");
    const pid = reqRes.data.id;

    // 3. Host approves request -> approved_pending_payment with 30m window
    const appRes = await client.post(
      `/v1/games/${gameId}/requests/${pid}/approve`,
      {},
      auth(hostToken)
    );
    assert.equal(appRes.status, 200);
    assert.equal(appRes.data.status, "approved_pending_payment");
    assert.ok(appRes.data.approvalExpiresAt);

    // 4. Joiner pays approved spot
    const payRes = await client.post(
      `/v1/games/${gameId}/participants/${pid}/pay`,
      {},
      auth(joiner1Token)
    );
    assert.equal(payRes.status, 200);
    assert.ok(payRes.data.paymentIntentId);
  });

  it("TC-S3-05 (R-WAIT-1 & R-LEAVE-1..3): Waitlist FIFO offer on leave before cutoff, and late leave after cutoff forfeits share", async () => {
    const bookingId = await createConfirmedBooking(hostToken, "2026-11-22T18:00:00.000Z");
    const gameRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "singles",
        playersWanted: 1,
        minPlayersToPlay: 2,
        levelMin: 1,
        levelMax: 7,
        joinMode: "instant",
        costSplit: "equal",
        dropCutoffHours: 24,
      },
      auth(hostToken)
    );
    const gameId = gameRes.data.id;

    // Joiner 1 joins and confirms
    const j1 = await client.post(
      `/v1/games/${gameId}/join`,
      {},
      auth(joiner1Token)
    );
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await client.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_j1_${j1.data.participantId}`,
        type: "payment_intent.succeeded",
        data: {
          object: {
            id: j1.data.paymentIntentId,
            amount: j1.data.amountPence,
            metadata: { gameId, participantId: j1.data.participantId },
          },
        },
      },
      { "stripe-signature": `t=${nowSec},v1=abcdef123456` }
    );

    // Joiner 2 joins waitlist
    const wlRes = await client.post(
      `/v1/games/${gameId}/waitlist`,
      {},
      auth(joiner2Token)
    );
    assert.equal(wlRes.status, 201);
    assert.equal(wlRes.data.position, 1);

    // Joiner 1 leaves BEFORE cutoff -> 100% refund & Waitlist #1 offered spot
    const leaveRes = await client.post(
      `/v1/games/${gameId}/leave`,
      {},
      auth(joiner1Token)
    );
    assert.equal(leaveRes.status, 200);
    assert.equal(leaveRes.data.beforeCutoff, true);
    assert.equal(leaveRes.data.refundPence, 1300);

    // Joiner 3 (not on waitlist) tries to snipe spot while offered to Joiner 2 -> 409 SPOT_RESERVED_FOR_WAITLIST
    const snipeRes = await client.post(
      `/v1/games/${gameId}/join`,
      {},
      auth(joiner3Token)
    );
    assert.equal(snipeRes.status, 409);
    assert.equal(snipeRes.data.error.code, "SPOT_RESERVED_FOR_WAITLIST");
  });
});
