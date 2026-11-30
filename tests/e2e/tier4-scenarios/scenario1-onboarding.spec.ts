/**
 * Tier 4: Real-World Scenarios — Scenario 1: Fresh Player Complete Onboarding at WRFC
 * Scenario ID: TC-T4-E2E-01
 * Spec Rules: Spec §5.1 (P01–P06), ADR-0007, ADR-0009, Spec §8.3
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "../harness/api-server.ts";
import { E2ETestClient } from "../harness/named-pipe-client.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 4: Scenario 1 — Fresh Player Complete Onboarding at WRFC (TC-T4-E2E-01)", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  const userFixture = FIXTURES.testUsers.david;

  before(async () => {
    server = new ApiServer();
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
    server.db.seedWrfc();
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  it("Executes end-to-end player onboarding journey from splash to authenticated profile", async () => {
    // 1. Splash & Remote Config (Screen P01)
    const configRes = await client.get("/v1/config");
    assert.equal(configRes.status, 200);
    assert.equal(configRes.data.maintenance, false);
    assert.equal(configRes.data.min_supported_version, "1.0.0");

    // 2. Phone Entry & E.164 Validation (Screen P02)
    const otpSendRes = await client.post("/v1/auth/otp/send", {
      phone: userFixture.phone,
    });
    assert.equal(otpSendRes.status, 202);
    assert.equal(otpSendRes.data.success, true);
    assert.equal(otpSendRes.data.cooldownSeconds, 30);

    // 3. OTP Verification (Screen P03)
    const otpCode = server.otpAdapter.getLastCode(userFixture.phone) ?? "123456";
    const otpVerifyRes = await client.post("/v1/auth/otp/verify", {
      phone: userFixture.phone,
      code: otpCode,
    });
    assert.equal(otpVerifyRes.status, 200);
    assert.equal(otpVerifyRes.data.isNewUser, true);
    const { accessToken, refreshToken } = otpVerifyRes.data;
    assert.ok(accessToken);
    assert.ok(refreshToken);

    // 4. Profile Creation & 18+ DOB Gate (Screen P04)
    const profileRes = await client.patch(
      "/v1/me",
      {
        firstName: userFixture.firstName,
        lastName: userFixture.lastName,
        dob: userFixture.dob, // 28 years old
      },
      {
        Authorization: `Bearer ${accessToken}`,
      }
    );
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.data.user.status, "active");
    assert.equal(profileRes.data.user.publicName, "David S.");

    // 5. Badminton Skill Level Selection (Screen P05)
    const levelRes = await client.put(
      "/v1/me/sports/badminton/level",
      {
        level: userFixture.sportLevel, // Level 4: Intermediate
        format: "doubles",
      },
      {
        Authorization: `Bearer ${accessToken}`,
      }
    );
    assert.equal(levelRes.status, 200);
    assert.equal(levelRes.data.profile.level, 4);

    // 6. Permissions Primer & Push Device Registration (Screen P06)
    const deviceRes = await client.post(
      "/v1/me/devices",
      {
        expoPushToken: "ExponentPushToken[david_phone_e2e]",
        installId: "install_david_uuid_999",
        platform: "ios",
      },
      {
        Authorization: `Bearer ${accessToken}`,
      }
    );
    assert.equal(deviceRes.status, 204);

    // 7. Final Verification: Query /v1/auth/me
    const meRes = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${accessToken}`,
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.phone_e164, userFixture.phone);
    assert.equal(meRes.data.user.publicName, "David S.");
    assert.equal(meRes.data.user.status, "active");
    assert.equal(meRes.data.user.badmintonProfile.level, 4);
    assert.equal(meRes.data.user.device.installId, "install_david_uuid_999");
  });
});
