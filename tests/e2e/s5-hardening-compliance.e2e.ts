/**
 * Slice S5 E2E Test Suite — Pilot Hardening, Notifications, Compliance & QA
 * Covers:
 * - S5.1 Club Memberships Link, CSV Roster Import & Expiry Sweeper (F22, G-10)
 * - S5.2 Notifications Inbox, UK Quiet Hours & SMS Fallback (R-NOT-2..3)
 * - S5.3 Game Message Board with PII Filter & 24h Close (P31, R-SAF-4)
 * - S5.4 Support Tickets (F26), GDPR Data Export (G-12) & Account Deletion/Erasure (R-ACC-1..3)
 * - S5.5 Club Reports/CSV (A13) & Staff Management (A14)
 */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "./harness/api-server.ts";
import { E2ETestClient } from "./harness/named-pipe-client.ts";
import { FixedClock } from "./harness/mock-clock.ts";

describe("Slice S5 — Pilot Hardening, Notifications, Compliance & QA E2E Suite", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let clock: FixedClock;

  let playerToken: string;
  let player2Token: string;
  let clubManagerToken: string;
  let clubStaffToken: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  before(async () => {
    clock = new FixedClock("2026-11-20T14:00:00.000Z");
    server = new ApiServer({ clock });
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  beforeEach(() => {
    clock.setTime("2026-11-20T14:00:00.000Z");
    server.resetS2State();
    playerToken = server.issueAccessToken("usr_player_1", "player", "player", undefined, 720000);
    player2Token = server.issueAccessToken("usr_player_2", "player", "player", undefined, 720000);
    clubManagerToken = server.issueAccessToken(
      "staff_wrfc_mgr",
      "club_manager",
      "club",
      "club_wrfc",
      720000
    );
    clubStaffToken = server.issueAccessToken(
      "staff_wrfc_rec",
      "club_staff",
      "club",
      "club_wrfc",
      720000
    );
  });

  it("TC-S5-01 (F22, G-10): Club membership link, CSV import auto-approval & expiry sweep", async () => {
    // Player submits pending link
    const linkRes = await client.post(
      "/v1/memberships/link",
      { clubId: "club_wrfc", membershipNumber: "WRFC-1001", surname: "Smith" },
      auth(playerToken)
    );
    assert.equal(linkRes.status, 201);
    assert.equal(linkRes.data.status, "pending");

    // Club imports CSV roster matching WRFC-1001 & Smith -> auto-approves pending link
    const importRes = await client.post(
      "/v1/club/club_wrfc/memberships/import",
      {
        csvText:
          "membershipNumber,surname,email,expiresAt\nWRFC-1001,Smith,david@wrfc.co.uk,2026-11-21T00:00:00.000Z",
      },
      auth(clubManagerToken)
    );
    assert.equal(importRes.status, 200);
    assert.equal(importRes.data.autoApprovedPending, 1);

    const listRes = await client.get("/v1/me/memberships", auth(playerToken));
    assert.equal(listRes.data.memberships[0].status, "active");

    // Advance past expiresAt and run expiry job (G-10)
    clock.setTime("2026-11-22T01:00:00.000Z");
    const sweep = server.sweepExpiredMemberships();
    assert.equal(sweep.expiredCount, 1);

    const afterExpiry = await client.get("/v1/me/memberships", auth(playerToken));
    assert.equal(afterExpiry.data.memberships[0].status, "expired");
  });

  it("TC-S5-02 (R-NOT-2..3): Quiet hours defer non-critical push & critical SMS fallback works", async () => {
    // 23:00 UK quiet hours
    clock.setTime("2026-11-20T23:00:00.000Z");
    const deferred = server.enqueueNotification({
      userId: "usr_player_1",
      type: "promo",
      title: "Evening Open Session",
      body: "Spots available tomorrow",
      critical: false,
    });
    assert.equal(deferred.outboxItem.status, "deferred_quiet_hours");
    assert.equal(server.sentPushNotifications.length, 0);

    // Critical alert overrides quiet hours & falls back to SMS if push fails
    const smsRes = server.enqueueNotification({
      userId: "usr_player_1",
      type: "club_cancellation",
      title: "Court Closed",
      body: "Emergency roof leak",
      critical: true,
      simulatePushFailure: true,
    });
    assert.equal(smsRes.outboxItem.channel, "sms");
    assert.equal(server.sentSmsNotifications.length, 1);

    // Inbox reflects both & mark-all-read works
    const inboxRes = await client.get("/v1/me/notifications", auth(playerToken));
    assert.equal(inboxRes.status, 200);
    assert.equal(inboxRes.data.unreadCount, 2);

    const readAll = await client.post("/v1/me/notifications/read-all", {}, auth(playerToken));
    assert.equal(readAll.data.updated, 2);
  });

  it("TC-S5-03 (P31, R-SAF-4): Game message board blocks non-participants, filters PII, and closes at endsAt + 24h", async () => {
    const holdRes = await client.post(
      "/v1/holds",
      { venueId: "ven_wrfc", facilityId: "fac_wrfc_court_1", start: "2026-11-20T18:00:00.000Z", duration: 60 },
      auth(playerToken)
    );
    const payRes = await client.post(`/v1/bookings/${holdRes.data.bookingId}/pay`, {}, auth(playerToken));
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await client.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_chat_${holdRes.data.bookingId}`,
        type: "payment_intent.succeeded",
        data: { object: { id: payRes.data.paymentIntentId, amount: payRes.data.amountPence, metadata: { bookingId: holdRes.data.bookingId } } },
      },
      { "stripe-signature": `t=${nowSec},v1=abcdef123456` }
    );
    const gameRes = await client.post(
      `/v1/bookings/${holdRes.data.bookingId}/game`,
      { format: "doubles", playersWanted: 3, levelMin: 1, levelMax: 7 },
      auth(playerToken)
    );
    const gameId = gameRes.data.id;

    // Non-participant blocked with 403
    const nonPart = await client.post(
      `/v1/games/${gameId}/messages`,
      { body: "Can I play?" },
      auth(player2Token)
    );
    assert.equal(nonPart.status, 403);

    // PII rejected with 400 PII_DETECTED (R-SAF-4)
    const piiMsg = await client.post(
      `/v1/games/${gameId}/messages`,
      { body: "Message me at david@wrfc.co.uk" },
      auth(playerToken)
    );
    assert.equal(piiMsg.status, 400);
    assert.equal(piiMsg.data.error.code, "PII_DETECTED");

    // Clean message succeeds
    const okMsg = await client.post(
      `/v1/games/${gameId}/messages`,
      { body: "Bringing feather shuttles for Court 1!" },
      auth(playerToken)
    );
    assert.equal(okMsg.status, 201);

    // Advance past endsAt + 24h -> chat closes (422 CHAT_CLOSED)
    clock.setTime("2026-11-21T20:00:00.000Z");
    const lateMsg = await client.post(
      `/v1/games/${gameId}/messages`,
      { body: "Thanks all!" },
      auth(playerToken)
    );
    assert.equal(lateMsg.status, 422);
    assert.equal(lateMsg.data.error.code, "CHAT_CLOSED");
  });

  it("TC-S5-04 (F19, G-12, R-ACC-1..3): GDPR export, deletion blocked on upcoming booking, and 30-day PII erasure", async () => {
    const holdRes = await client.post(
      "/v1/holds",
      { venueId: "ven_wrfc", facilityId: "fac_wrfc_court_1", start: "2026-11-22T18:00:00.000Z", duration: 60 },
      auth(playerToken)
    );
    const payRes = await client.post(`/v1/bookings/${holdRes.data.bookingId}/pay`, {}, auth(playerToken));
    const nowSec = Math.floor(clock.timestamp() / 1000);
    await client.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_gdpr_${holdRes.data.bookingId}`,
        type: "payment_intent.succeeded",
        data: { object: { id: payRes.data.paymentIntentId, amount: payRes.data.amountPence, metadata: { bookingId: holdRes.data.bookingId } } },
      },
      { "stripe-signature": `t=${nowSec},v1=abcdef123456` }
    );

    // Support ticket creation (F26)
    const tktRes = await client.post(
      "/v1/support/tickets",
      { subject: "Gate code check", body: "Just checking access PIN", bookingId: holdRes.data.bookingId },
      auth(playerToken)
    );
    assert.equal(tktRes.status, 201);

    // GDPR export
    const expRes = await client.post("/v1/me/data-export", {}, auth(playerToken));
    assert.equal(expRes.status, 200);
    assert.equal(expRes.data.bookings.length, 1);

    // R-ACC-1: Deletion blocked while upcoming confirmed booking exists (409 HAS_UPCOMING)
    const blockedDel = await client.delete("/v1/me", auth(playerToken));
    assert.equal(blockedDel.status, 409);
    assert.equal(blockedDel.data.error.code, "HAS_UPCOMING");

    // Advance past booking start -> soft-delete allowed -> 30d later erased
    clock.setTime("2026-11-23T10:00:00.000Z");
    const delRes = await client.delete("/v1/me", auth(playerToken));
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.status, "deleted");

    clock.advanceDays(31);
    const erased = server.processAccountErasures();
    assert.equal(erased.erasedCount, 1);
    assert.equal(server.getOrCreateProfile("usr_player_1").displayName, "Deleted User");
  });

  it("TC-S5-05 (A13, A14): Club reports/CSV export and staff role isolation", async () => {
    const repRes = await client.get("/v1/club/club_wrfc/reports/summary", auth(clubManagerToken));
    assert.equal(repRes.status, 200);

    // Non-manager staff cannot invite new staff (403)
    const staffForbid = await client.post(
      "/v1/club/club_wrfc/staff",
      { email: "new@wrfc.co.uk", role: "club_staff" },
      auth(clubStaffToken)
    );
    assert.equal(staffForbid.status, 403);

    // Manager invites receptionist cleanly
    const inviteRes = await client.post(
      "/v1/club/club_wrfc/staff",
      { email: "frontdesk2@wrfc.co.uk", firstName: "Sam", lastName: "Desk", role: "club_staff" },
      auth(clubManagerToken)
    );
    assert.equal(inviteRes.status, 201);

    const listStaff = await client.get("/v1/club/club_wrfc/staff", auth(clubManagerToken));
    assert.equal(listStaff.status, 200);
    assert.ok(listStaff.data.staff.some((s: any) => s.email === "frontdesk2@wrfc.co.uk"));
  });
});
