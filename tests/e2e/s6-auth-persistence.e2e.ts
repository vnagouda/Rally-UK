/**
 * Slice S6 E2E Test Suite — Multi-Provider Cloud Auth (Google + Apple + Phone OTP),
 * Reviewer Demo Bypass (G-14), Underage OAuth Safeguarding (R-SAF-1),
 * and Automatic Disk-Backed Persistence Across API Restarts.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { E2ETestClient } from "./harness/named-pipe-client.ts";

const require = createRequire(import.meta.url);

async function startRealApiOnPipe(stateFilePath: string): Promise<{
  app: any;
  pipeName: string;
  client: E2ETestClient;
}> {
  // Ensure reflection metadata is loaded for NestJS
  require("reflect-metadata");
  const { NestFactory } = require("@nestjs/core");
  const { AppModule } = require("../../apps/api/dist/app.module.js");

  const prevNodeEnv = process.env.NODE_ENV;
  const prevDisable = process.env.RALLY_DISABLE_DISK_STATE;
  const prevStatePath = process.env.LOCAL_STATE_PATH;

  process.env.NODE_ENV = "development";
  process.env.RALLY_DISABLE_DISK_STATE = "0";
  process.env.LOCAL_STATE_PATH = stateFilePath;

  try {
    const app = await NestFactory.create(AppModule, { logger: false });
    const pipeName = `\\\\.\\pipe\\rally-s6-e2e-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 7)}`;
    await app.listen(pipeName);
    const client = new E2ETestClient(pipeName);
    return { app, pipeName, client };
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    if (prevDisable === undefined) delete process.env.RALLY_DISABLE_DISK_STATE;
    else process.env.RALLY_DISABLE_DISK_STATE = prevDisable;

    if (prevStatePath === undefined) delete process.env.LOCAL_STATE_PATH;
    else process.env.LOCAL_STATE_PATH = prevStatePath;
  }
}

describe("Slice S6 — Multi-Provider OAuth, Reviewer Bypass & Restart Persistence E2E Suite", () => {
  let tmpDir: string;
  let stateFilePath: string;
  let instance1: { app: any; pipeName: string; client: E2ETestClient } | null = null;
  let instance2: { app: any; pipeName: string; client: E2ETestClient } | null = null;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rally-s6-e2e-"));
    stateFilePath = path.join(tmpDir, "local-state.json");
    instance1 = await startRealApiOnPipe(stateFilePath);
  });

  after(async () => {
    if (instance1) {
      await instance1.client.close();
      await instance1.app.close();
      instance1 = null;
    }
    if (instance2) {
      await instance2.client.close();
      await instance2.app.close();
      instance2 = null;
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("TC-S6-01 (ADR-0015): Google OAuth signup, profile completion, Apple email linking & invalid token rejection", async () => {
    const client = instance1!.client;

    // 1. Reject invalid token
    const invalidRes = await client.post("/v1/auth/oauth/google", {
      idToken: "invalid_token",
    });
    assert.equal(invalidRes.status, 401);
    assert.equal(invalidRes.data.error.code, "INVALID_OAUTH_TOKEN");

    // 2. Google OAuth signup
    const googleRes = await client.post("/v1/auth/oauth/google", {
      idToken: "dev_google_s6.player@example.co.uk",
      firstName: "Maya",
      lastName: "Patel",
    });
    assert.equal(googleRes.status, 200);
    assert.equal(googleRes.data.isNewUser, true);
    assert.equal(googleRes.data.onboardingRequired, true);
    assert.equal(googleRes.data.user.email, "s6.player@example.co.uk");
    assert.equal(googleRes.data.user.firstName, "Maya");
    const userId = googleRes.data.user.id;
    const accessToken = googleRes.data.accessToken;

    // 3. Complete 18+ onboarding via PATCH /v1/me
    const patchRes = await client.patch(
      "/v1/me",
      { dateOfBirth: "1993-08-14" },
      auth(accessToken)
    );
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.user.onboardingRequired, false);

    // 4. Apple OAuth with same verified email links to existing userId
    const appleRes = await client.post("/v1/auth/oauth/apple", {
      identityToken: "dev_apple_s6.player@example.co.uk",
      firstName: "Maya",
      lastName: "Patel",
    });
    assert.equal(appleRes.status, 200);
    assert.equal(appleRes.data.user.id, userId);
    assert.equal(appleRes.data.isNewUser, false);
    assert.equal(appleRes.data.linkedAccount, true);
    assert.equal(appleRes.data.onboardingRequired, false);
    assert.equal(appleRes.data.user.identities.length, 2);
  });

  it("TC-S6-02 (G-14): App Store reviewer demo bypass signs into seeded account without onboarding", async () => {
    const client = instance1!.client;

    const sendRes = await client.post("/v1/auth/otp/send", {
      phone: "+447700900999",
    });
    assert.equal(sendRes.status, 202);

    const verifyRes = await client.post("/v1/auth/otp/verify", {
      phone: "+447700900999",
      code: "123456",
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.isReviewerDemo, true);
    assert.equal(verifyRes.data.onboardingRequired, false);
    assert.equal(verifyRes.data.user.id, "usr_reviewer_demo");

    const meRes = await client.get("/v1/me", auth(verifyRes.data.accessToken));
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.id, "usr_reviewer_demo");
  });

  it("TC-S6-03 (R-SAF-1): Underage OAuth user is blocked across Google and Apple for 30 days", async () => {
    const client = instance1!.client;

    const signIn = await client.post("/v1/auth/oauth/google", {
      idToken: "dev_google_underage.s6@example.co.uk",
      firstName: "Junior",
      lastName: "Player",
    });
    assert.equal(signIn.status, 200);

    const dobRes = await client.patch(
      "/v1/me",
      { dateOfBirth: "2012-01-01" },
      auth(signIn.data.accessToken)
    );
    assert.equal(dobRes.status, 422);
    assert.equal(dobRes.data.error.code, "UNDERAGE");

    const retryGoogle = await client.post("/v1/auth/oauth/google", {
      idToken: "dev_google_underage.s6@example.co.uk",
    });
    assert.equal(retryGoogle.status, 403);
    assert.equal(retryGoogle.data.error.code, "SIGNUP_BLOCKED");

    const retryApple = await client.post("/v1/auth/oauth/apple", {
      idToken: "dev_apple_underage.s6@example.co.uk",
    });
    assert.equal(retryApple.status, 403);
    assert.equal(retryApple.data.error.code, "SIGNUP_BLOCKED");
  });

  it("TC-S6-04: Users, bookings, games, memberships, notifications, chat & underage blocks persist across full API restart", async () => {
    const client1 = instance1!.client;

    // Sign in returning user Maya from TC-S6-01
    const login1 = await client1.post("/v1/auth/oauth/google", {
      idToken: "dev_google_s6.player@example.co.uk",
    });
    assert.equal(login1.status, 200);
    const token1 = login1.data.accessToken;
    const userId = login1.data.user.id;

    // Create a future hold (+2 days from now), pay, confirm via webhook
    const futureStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    futureStart.setUTCMinutes(0, 0, 0);
    futureStart.setUTCHours(18);
    const startIso = futureStart.toISOString();

    const holdRes = await client1.post(
      "/v1/holds",
      {
        venueId: "ven_wrfc",
        facilityId: "fac_wrfc_court_3",
        start: startIso,
        duration: 60,
      },
      auth(token1)
    );
    assert.equal(holdRes.status, 201);
    const bookingId = holdRes.data.bookingId;

    const payRes = await client1.post(
      `/v1/bookings/${bookingId}/pay`,
      {},
      auth(token1)
    );
    assert.equal(payRes.status, 200);

    const nowSec = Math.floor(Date.now() / 1000);
    const webhookRes = await client1.post(
      "/v1/webhooks/stripe/connect",
      {
        id: `evt_s6_${bookingId}`,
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
    assert.equal(webhookRes.status, 200);

    // Open booking to game
    const gameRes = await client1.post(
      `/v1/bookings/${bookingId}/game`,
      {
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        note: "Persisted doubles match on Court 3",
      },
      auth(token1)
    );
    assert.equal(gameRes.status, 201);
    const gameId = gameRes.data.id;

    // Link membership
    const memRes = await client1.post(
      "/v1/memberships/link",
      {
        clubId: "club_wrfc",
        membershipNumber: "WRFC-7777",
        surname: "Patel",
      },
      auth(token1)
    );
    assert.equal(memRes.status, 201);
    const membershipId = memRes.data.id;

    // Post chat message
    const chatRes = await client1.post(
      `/v1/games/${gameId}/messages`,
      { body: "Bringing Yonex shuttles for Court 3!" },
      auth(token1)
    );
    assert.equal(chatRes.status, 201);

    // Shut down instance1 completely (triggers onModuleDestroy -> flushSync)
    await instance1!.client.close();
    await instance1!.app.close();
    instance1 = null;

    assert.equal(fs.existsSync(stateFilePath), true);

    // Boot fresh NestJS instance2 against the same disk state file
    instance2 = await startRealApiOnPipe(stateFilePath);
    const client2 = instance2.client;

    // 1. Returning Google login resolves same userId and skips onboarding
    const login2 = await client2.post("/v1/auth/oauth/google", {
      idToken: "dev_google_s6.player@example.co.uk",
    });
    assert.equal(login2.status, 200);
    assert.equal(login2.data.user.id, userId);
    assert.equal(login2.data.isNewUser, false);
    assert.equal(login2.data.onboardingRequired, false);
    const token2 = login2.data.accessToken;

    // 2. Confirmed booking persisted
    const bookingsRes = await client2.get("/v1/me/bookings", auth(token2));
    assert.equal(bookingsRes.status, 200);
    const persistedBooking = bookingsRes.data.data.find((b: any) => b.id === bookingId);
    assert.ok(persistedBooking, "Booking must survive API restart");
    assert.equal(persistedBooking.status, "confirmed");

    // 3. Open game persisted
    const persistedGameRes = await client2.get(`/v1/games/${gameId}`, auth(token2));
    assert.equal(persistedGameRes.status, 200);
    assert.equal(persistedGameRes.data.id, gameId);
    assert.equal(persistedGameRes.data.bookingId, bookingId);

    // 4. Membership persisted
    const memListRes = await client2.get("/v1/me/memberships", auth(token2));
    assert.equal(memListRes.status, 200);
    assert.ok(
      memListRes.data.memberships.some((m: any) => m.id === membershipId),
      "Membership must survive API restart"
    );

    // 5. Game chat message persisted
    const chatListRes = await client2.get(`/v1/games/${gameId}/messages`, auth(token2));
    assert.equal(chatListRes.status, 200);
    assert.equal(chatListRes.data.messages.length, 1);
    assert.equal(chatListRes.data.messages[0].body, "Bringing Yonex shuttles for Court 3!");

    // 6. Notifications persisted
    const notifRes = await client2.get("/v1/me/notifications", auth(token2));
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.length >= 1, "Notifications must survive API restart");

    // 7. Underage signup block persisted across restart
    const blockedAfterRestart = await client2.post("/v1/auth/oauth/google", {
      idToken: "dev_google_underage.s6@example.co.uk",
    });
    assert.equal(blockedAfterRestart.status, 403);
    assert.equal(blockedAfterRestart.data.error.code, "SIGNUP_BLOCKED");
  });
});
