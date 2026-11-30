/**
 * Tier 4: Real-World Scenarios — Scenario 2: Underage User Safeguarding Block & Lockout
 * Scenario ID: TC-T4-E2E-02
 * Spec Rules: Spec §5.1 (P04), Spec §6.11 (R-SAF-1), G-05
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "../harness/api-server.ts";
import { E2ETestClient } from "../harness/named-pipe-client.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 4: Scenario 2 — Underage Safeguarding Block & Lockout (TC-T4-E2E-02)", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  const underageUser = FIXTURES.testUsers.underage;

  before(async () => {
    server = new ApiServer();
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  it("Enforces 18+ safeguarding rule, creates 30-day block, and prevents retry", async () => {
    // 1. Phone entry & OTP verification
    const sendRes = await client.post("/v1/auth/otp/send", { phone: underageUser.phone });
    assert.equal(sendRes.status, 202);

    const verifyRes = await client.post("/v1/auth/otp/verify", {
      phone: underageUser.phone,
      code: "123456",
    });
    assert.equal(verifyRes.status, 200);
    const token = verifyRes.data.accessToken;

    // 2. User submits date of birth making them 17 years old
    const patchRes = await client.patch(
      "/v1/me",
      {
        firstName: underageUser.firstName,
        lastName: underageUser.lastName,
        dob: underageUser.dob, // 17 years old
      },
      {
        Authorization: `Bearer ${token}`,
      }
    );

    // 3. API rejects with 422 UNDERAGE and writes phone hash to signup_blocks
    assert.equal(patchRes.status, 422);
    assert.equal(patchRes.data.error.code, "UNDERAGE");
    assert.equal(patchRes.data.error.message, "You must be 18 or older to join Rally.");

    // 4. Verify draft user was removed
    const meRes = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${token}`,
    });
    assert.equal(meRes.status, 401, "Draft user profile must be revoked upon underage detection");

    // 5. User restarts app and attempts to request OTP with the same phone number
    const retryOtp = await client.post("/v1/auth/otp/send", { phone: underageUser.phone });
    assert.equal(
      retryOtp.status,
      422,
      "Underage user must be blocked from requesting OTP for 30 days"
    );
    assert.equal(retryOtp.data.error.code, "UNDERAGE_BLOCKED");
  });
});
