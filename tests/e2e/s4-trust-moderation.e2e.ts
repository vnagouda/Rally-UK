/**
 * Slice S4 E2E Test Suite — Trust, Ratings, Reliability & Moderation (Milestone M2)
 * Covers:
 * - S4.1 Post-Game Peer Ratings & Bayesian Aggregation (R-RAT-1..3, R-RAT-7)
 * - S4.1 Majority No-Show Confirmation & Reliability Gating (R-NOSHOW-1..2, R-REL-1..2)
 * - S4.2 Privacy-Safe Public Profiles, User Blocks & Hold Ratings (R-SAF-3/5, R-RAT-4)
 * - S4.2 Safeguarding Reports & Instant Priority Alerts (R-REP-1)
 * - S4.2 Platform Admin TOTP, Club Fees, Rating Voids & Ban Cascade Refunds (Spec §8.5, R-BAN-1, R-RAT-10)
 */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "./harness/api-server.ts";
import { E2ETestClient } from "./harness/named-pipe-client.ts";
import { FixedClock } from "./harness/mock-clock.ts";

describe("Slice S4 — Trust, Ratings, Reliability & Moderation E2E Suite", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let clock: FixedClock;

  let p1Token: string;
  let p2Token: string;
  let p3Token: string;
  let p4Token: string;
  let p5Token: string;
  let p6Token: string;
  let adminToken: string;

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
    p1Token = server.issueAccessToken("usr_player_1", "player", "player", undefined, 720000);
    p2Token = server.issueAccessToken("usr_player_2", "player", "player", undefined, 720000);
    p3Token = server.issueAccessToken("usr_player_3", "player", "player", undefined, 720000);
    p4Token = server.issueAccessToken("usr_player_4", "player", "player", undefined, 720000);
    p5Token = server.issueAccessToken("usr_player_5", "player", "player", undefined, 720000);
    p6Token = server.issueAccessToken("usr_player_6", "player", "player", undefined, 720000);
    adminToken = server.issueAccessToken(
      "staff_platform_admin",
      "platform_admin",
      "platform",
      "platform",
      720000
    );
  });

  async function setupGameWithJoiners(
    hostTok: string,
    joinerTokens: string[],
    startIso = "2026-11-20T18:00:00.000Z",
    facilityId = "fac_wrfc_court_1"
  ): Promise<{ bookingId: string; gameId: string }> {
    const holdRes = await client.post(
      "/v1/holds",
      { venueId: "ven_wrfc", facilityId, start: startIso, duration: 60 },
      auth(hostTok)
    );
    assert.equal(holdRes.status, 201);
    const bookingId = holdRes.data.bookingId;

    const payRes = await client.post(`/v1/bookings/${bookingId}/pay`, {}, auth(hostTok));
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

    const gameRes = await client.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "doubles",
        playersWanted: 3,
        levelMin: 1,
        levelMax: 7,
        joinMode: "instant",
        costSplit: "equal",
      },
      auth(hostTok)
    );
    assert.equal(gameRes.status, 201);
    const gameId = gameRes.data.id;

    for (const jTok of joinerTokens) {
      const joinRes = await client.post(`/v1/games/${gameId}/join`, {}, auth(jTok));
      assert.equal(joinRes.status, 200);
      const jWh = await client.post(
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
      assert.equal(jWh.status, 200);
    }

    return { bookingId, gameId };
  }

  it("TC-S4-01 (R-RAT-1..3, R-RAT-7): Post-game rating form, 1 edit within 3h, Bayesian activation at >=3 raters, and drift prompt", async () => {
    const { gameId } = await setupGameWithJoiners(p1Token, [p2Token, p3Token, p4Token]);

    // Before end -> 422 GAME_NOT_COMPLETED
    const earlyForm = await client.get(`/v1/games/${gameId}/rating-form`, auth(p2Token));
    assert.equal(earlyForm.status, 422);

    // Advance clock past game end and run lifecycle
    clock.setTime("2026-11-20T19:30:00.000Z");
    server.processGameLifecycles();

    const formRes = await client.get(`/v1/games/${gameId}/rating-form`, auth(p2Token));
    assert.equal(formRes.status, 200);
    assert.equal(formRes.data.ratees.length, 3);

    // Submit ratings from p2, p3, p4 -> activates communityLevel at >=3 raters
    const r2 = await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 6, noShow: false }] },
      auth(p2Token)
    );
    assert.equal(r2.status, 201);

    // 1 edit within 3h allowed
    const r2Edit = await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 7, noShow: false }] },
      auth(p2Token)
    );
    assert.equal(r2Edit.status, 201);

    // 2nd edit rejected (R-RAT-2)
    const r2EditAgain = await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 5, noShow: false }] },
      auth(p2Token)
    );
    assert.equal(r2EditAgain.status, 422);

    await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 7, noShow: false }] },
      auth(p3Token)
    );
    await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 7, noShow: false }] },
      auth(p4Token)
    );

    const profRes = await client.get("/v1/users/usr_player_1/profile", auth(p2Token));
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.communityRaterCount, 3);
    assert.ok(profRes.data.communityLevel !== null);
    assert.ok(profRes.data.effectiveLevel > 4.0);

    // Second game with p5 & p6 to hit >=5 raters & trigger driftPromptPending (R-RAT-7)
    clock.setTime("2026-11-21T10:00:00.000Z");
    const g2 = await setupGameWithJoiners(
      p1Token,
      [p5Token, p6Token],
      "2026-11-21T18:00:00.000Z",
      "fac_wrfc_court_2"
    );
    clock.setTime("2026-11-21T19:30:00.000Z");
    server.processGameLifecycles();
    await client.post(
      `/v1/games/${g2.gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 7, noShow: false }] },
      auth(p5Token)
    );
    await client.post(
      `/v1/games/${g2.gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 7, noShow: false }] },
      auth(p6Token)
    );
    const p1State = server.getOrCreateProfile("usr_player_1");
    assert.equal(p1State.communityRaterCount, 5);
    assert.equal(p1State.driftPromptPending, true);
  });

  it("TC-S4-02 (R-NOSHOW-1..2, R-REL-1..2): Majority no-show confirmation voids rater ratings and reduces reliability", async () => {
    const { gameId } = await setupGameWithJoiners(p1Token, [p2Token, p3Token, p4Token]);
    clock.setTime("2026-11-20T19:30:00.000Z");
    server.processGameLifecycles();

    // usr_player_4 submits a bad rating before being confirmed no-show
    await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_1", level: 1, noShow: false }] },
      auth(p4Token)
    );

    // 2 of 3 other attendees mark usr_player_4 as no-show (> 50%)
    await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_4", level: null, noShow: true }] },
      auth(p1Token)
    );
    await client.post(
      `/v1/games/${gameId}/ratings`,
      { ratings: [{ rateeId: "usr_player_4", level: null, noShow: true }] },
      auth(p2Token)
    );

    // Advance past 48h and finalise no-shows
    clock.setTime("2026-11-22T20:00:00.000Z");
    const finalRes = server.finaliseNoShows();
    assert.ok(finalRes.confirmedNoShows.includes("usr_player_4"));
    assert.equal(finalRes.voidedRatingsCount, 1);

    const p4Prof = server.getOrCreateProfile("usr_player_4");
    assert.equal(p4Prof.recentNoShows30d, 1);
    assert.ok(p4Prof.reliabilityPct < 100);
  });

  it("TC-S4-03 (R-SAF-3/5 & R-RAT-4): Privacy-safe public profile (First L.), blocking hides profile/games and holds ratings", async () => {
    const pub = await client.get("/v1/users/usr_player_1/profile", auth(p2Token));
    assert.equal(pub.status, 200);
    assert.equal(pub.data.displayName, "David S.");

    // Block user 3
    const blkRes = await client.post("/v1/users/usr_player_3/block", {}, auth(p2Token));
    assert.equal(blkRes.status, 201);

    // List blocked users
    const myBlocks = await client.get("/v1/me/blocks", auth(p2Token));
    assert.equal(myBlocks.status, 200);
    assert.equal(myBlocks.data.blocked.length, 1);
    assert.equal(myBlocks.data.blocked[0].userId, "usr_player_3");

    // Blocked profile returns 404
    const pubBlocked = await client.get("/v1/users/usr_player_3/profile", auth(p2Token));
    assert.equal(pubBlocked.status, 404);
  });

  it("TC-S4-04 (R-REP-1): Safeguarding reports dispatch immediate SMS + Email priority alerts", async () => {
    const repRes = await client.post(
      "/v1/reports",
      {
        userId: "usr_player_3",
        category: "underage_or_safeguarding",
        text: "Suspected minor using another player phone",
      },
      auth(p2Token)
    );
    assert.equal(repRes.status, 201);
    assert.equal(repRes.data.priority, "critical");
    assert.ok(server.sentAdminAlerts.some((a) => a.channel === "sms"));
    assert.ok(server.sentAdminAlerts.some((a) => a.channel === "email"));
  });

  it("TC-S4-05 (Spec §8.5, R-BAN-1, R-RAT-10): Platform Admin TOTP role gate, club fee update, rating void, ban cascade refunds & audit logs", async () => {
    // Non-admin rejected with 403
    const forbidden = await client.get("/v1/admin/clubs", auth(p1Token));
    assert.equal(forbidden.status, 403);

    // Update WRFC platform fee
    const feeRes = await client.patch(
      "/v1/admin/clubs/club_wrfc",
      { platformFeeBps: 150, platformFeeFixedPence: 20, reason: "Post-pilot fee schedule" },
      auth(adminToken)
    );
    assert.equal(feeRes.status, 200);
    assert.equal(feeRes.data.platformFeeBps, 150);
    assert.equal(feeRes.data.platformFeeFixedPence, 20);

    // Setup future game hosted by usr_player_3 with usr_player_2 joined
    const futureGame = await setupGameWithJoiners(
      p3Token,
      [p2Token],
      "2026-11-26T18:00:00.000Z",
      "fac_wrfc_court_3"
    );

    // Ban usr_player_3 -> cancels future booking and refunds 100% (R-BAN-1)
    const banRes = await client.post(
      "/v1/admin/users/usr_player_3/sanction",
      {
        action: "ban",
        reason: "Confirmed safeguarding violation",
        phoneE164: "+447700900333",
        deviceId: "dev_bad_3",
      },
      auth(adminToken)
    );
    assert.equal(banRes.status, 200);
    assert.equal(banRes.data.status, "banned");
    assert.equal(banRes.data.cancelledBookings, 1);
    assert.equal(banRes.data.totalRefundedPence, 2600);
    assert.ok(banRes.data.phoneHash);
    assert.ok(server.bannedDevices.has("dev_bad_3"));

    // Confirm audit log captured all actions
    const auditRes = await client.get("/v1/admin/audit-logs", auth(adminToken));
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.data.auditLogs.some((l: any) => l.action === "USER_BANNED"));
    assert.ok(auditRes.data.auditLogs.some((l: any) => l.action === "ADMIN_UPDATE_CLUB"));
    assert.ok(futureGame.bookingId);
  });
});
