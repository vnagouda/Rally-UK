/**
 * Tier 2: Boundary & Corner Cases — Cluster 4: API Boundaries
 * Features: F27, F29, F30
 * Catalog: TC-T2-API-01 through TC-T2-API-06
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "../harness/api-server.ts";
import { E2ETestClient } from "../harness/named-pipe-client.ts";
import { FixedClock } from "../harness/mock-clock.ts";

describe("Tier 2: Cluster 4 — API Boundaries", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let clock: FixedClock;

  before(async () => {
    clock = FixedClock.at("2026-11-10T12:00:00.000Z");
    server = new ApiServer({ clock });
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  it("TC-T2-API-01: OTP Rate Limiting Exhaustion (5 requests per hour limit) (ADR-0007)", async () => {
    const phone = "+447999000111";

    // First 5 requests must succeed (HTTP 202)
    for (let i = 1; i <= 5; i++) {
      const res = await client.post("/v1/auth/otp/send", { phone });
      assert.equal(res.status, 202, `Request ${i} must succeed`);
    }

    // 6th request within the hour must be rate-limited (HTTP 429)
    const res6 = await client.post("/v1/auth/otp/send", { phone });
    assert.equal(res6.status, 429, "6th request must return HTTP 429 RATE_LIMITED");
    assert.equal(res6.data.error.code, "RATE_LIMITED");
  });

  it("TC-T2-API-02: OTP Verification Lockout Threshold (5 Failed Attempts) (ADR-0007)", async () => {
    const phone = "+447999000222";
    await client.post("/v1/auth/otp/send", { phone });

    // Submit 4 incorrect codes
    for (let i = 1; i <= 4; i++) {
      const res = await client.post("/v1/auth/otp/verify", { phone, code: "000000" });
      assert.equal(res.status, 400);
      assert.equal(res.data.error.details.attemptsRemaining, 5 - i);
    }

    // 5th incorrect attempt triggers lockout
    const res5 = await client.post("/v1/auth/otp/verify", { phone, code: "000000" });
    assert.equal(res5.status, 429, "5th failed attempt must trigger 15m lockout (HTTP 429)");

    // 6th attempt (even if correct code) is rejected during lockout
    const res6 = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    assert.equal(res6.status, 429, "Subsequent attempt within lockout window must return 429");
  });

  it("TC-T2-API-03: Idempotency Key Payload Mismatch Collision (Spec §8.1, R-PAY-3)", async () => {
    const key = `idem_boundary_${Date.now()}`;

    // Request 1: sends format 'doubles'
    const res1 = await client.post("/v1/games/notes", { note: "Doubles game", format: "doubles" }, {
      "Idempotency-Key": key,
    });
    assert.equal(res1.status, 200);

    // Request 2: alters body to 'singles' with same Idempotency-Key
    const res2 = await client.post("/v1/games/notes", { note: "Doubles game", format: "singles" }, {
      "Idempotency-Key": key,
    });
    assert.equal(res2.status, 422, "Altered payload with duplicate key must return HTTP 422 IDEMPOTENCY_MISMATCH");
    assert.equal(res2.data.error.code, "IDEMPOTENCY_MISMATCH");
  });

  it("TC-T2-API-04: RS256 JWT Access Token Expiry (T+15m00s vs T+15m01s) (ADR-0007)", async () => {
    const phone = "+447999000333";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    const token = verifyRes.data.accessToken;

    // Advance clock by 14m 59s -> Still valid
    clock.advanceSeconds(14 * 60 + 59);
    const resValid = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(resValid.status, 200, "Token must be valid at T+14m59s");

    // Advance by 2 more seconds -> T+15m01s (expired)
    clock.advanceSeconds(2);
    const resExpired = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(resExpired.status, 401, "Token must be expired at T+15m01s");
    assert.equal(resExpired.data.error.code, "TOKEN_EXPIRED");
  });

  it("TC-T2-API-05: Refresh Token Family Reuse Detection & Full Revocation (ADR-0007, Spec §9.2)", async () => {
    const phone = "+447999000444";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    const tokenA = verifyRes.data.refreshToken;

    // Legitimate rotation: Token_A -> Token_B
    const rotateRes = await client.post("/v1/auth/refresh", { refreshToken: tokenA });
    assert.equal(rotateRes.status, 200);
    const tokenB = rotateRes.data.refreshToken;

    // Malicious reuse attempt: Replaying Token_A again
    const replayRes = await client.post("/v1/auth/refresh", { refreshToken: tokenA });
    assert.equal(replayRes.status, 401, "Replaying already-rotated token must trigger 401");
    assert.equal(replayRes.data.error.code, "TOKEN_REVOKED");

    // Replay attack must have revoked entire family: Token_B is now also invalid!
    const tokenBRes = await client.post("/v1/auth/refresh", { refreshToken: tokenB });
    assert.equal(tokenBRes.status, 401, "Entire family must be revoked after reuse detection");
    assert.equal(tokenBRes.data.error.code, "TOKEN_REVOKED");
  });

  it("TC-T2-API-06: Expired Refresh Token 30-Day Boundary (Spec §7.4, ADR-0007)", async () => {
    const phone = "+447999000555";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    const refreshToken = verifyRes.data.refreshToken;

    // Advance clock past 30 days (30 days + 1 minute)
    clock.advanceDays(30);
    clock.advanceMinutes(1);

    const refreshRes = await client.post("/v1/auth/refresh", { refreshToken });
    assert.equal(refreshRes.status, 401, "Expired refresh token must return 401 TOKEN_EXPIRED");
    assert.equal(refreshRes.data.error.code, "TOKEN_EXPIRED");
  });
});
