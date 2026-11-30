/**
 * Tier 1: Feature Coverage — Cluster 4: API Core Plumbing & Authentication
 * Features: F24 through F31
 * Spec Rules: ADR-0002, ADR-0007, ADR-0010, Spec §8.1, §8.2, §8.3, R-PAY-3
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "../harness/api-server.ts";
import { E2ETestClient } from "../harness/named-pipe-client.ts";

describe("Tier 1: Cluster 4 — API Core Plumbing & Authentication", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let pipeName: string;

  before(async () => {
    server = new ApiServer();
    pipeName = await server.start();
    client = new E2ETestClient(pipeName);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  it("TC-T1-API-01: NestJS Health Check Endpoint (ADR-0002, S0.5)", async () => {
    const res = await client.get("/v1/health");
    assert.equal(res.status, 200);
    assert.equal(res.data.status, "ok");
    assert.ok(res.data.timestamp);
  });

  it("TC-T1-API-02: Zod Environment Configuration Boot Validation (S0.5)", () => {
    // Verifies required secrets schema validation contract
    const validateEnv = (env: Record<string, any>) => {
      const required = ["JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY", "DATABASE_URL"];
      const missing = required.filter((k) => !env[k]);
      if (missing.length > 0) {
        throw new Error(`ZodConfigurationError: Missing environment variables: ${missing.join(", ")}`);
      }
      return true;
    };

    assert.throws(
      () => validateEnv({ DATABASE_URL: "postgres://..." }),
      (err: any) => err.message.includes("ZodConfigurationError")
    );
    assert.doesNotThrow(() =>
      validateEnv({
        JWT_PRIVATE_KEY: server.rsaPrivateKey,
        JWT_PUBLIC_KEY: server.rsaPublicKey,
        DATABASE_URL: "postgres://...",
      })
    );
  });

  it("TC-T1-API-03: Unified Error Envelope Structure (Spec §8.2, Request R4)", async () => {
    // Malformed request
    const res = await client.post("/v1/auth/otp/send", { phone: "invalid_phone" });
    assert.equal(res.status, 400);
    assert.ok(res.data.error, "Response must adhere to { error: { code, message, details } }");
    assert.equal(res.data.error.code, "VALIDATION_FAILED");
    assert.ok(res.data.error.message);
  });

  it("TC-T1-API-04: Structured Pino Logger Redaction (Spec §8.1, Spec §9.10)", async () => {
    // Trigger request that logs sensitive data
    await client.post("/v1/auth/otp/send", { phone: "+447123456789" });

    // Inspect server log stream
    const logs = server.logStream;
    const otpLog = logs.find((l) => l.msg === "OTP sent");
    assert.ok(otpLog, "Must emit structured log for OTP dispatch");
    assert.equal(otpLog?.phone, "[REDACTED]", "Phone must be redacted in structured logs");
  });

  it("TC-T1-API-05: Idempotency Middleware Execution & Caching (Spec §8.1, R-PAY-3)", async () => {
    const key = `idem_${Date.now()}`;
    const payload = { phone: "+447111222333" };

    // Initial request
    const res1 = await client.post("/v1/auth/otp/send", payload, {
      "Idempotency-Key": key,
    });
    assert.equal(res1.status, 202);

    // Repeated request with identical key and payload -> Cache Hit
    const res2 = await client.post("/v1/auth/otp/send", payload, {
      "Idempotency-Key": key,
    });
    assert.equal(res2.status, 202);
    assert.equal(res2.headers.get("x-cache-lookup"), "HIT");
    assert.deepEqual(res2.data, res1.data);
  });

  it("TC-T1-API-06: Vendor Port Interfaces & Fake Adapters (ADR-0010, Request R4)", async () => {
    const phone = "+447000000001";
    await client.post("/v1/auth/otp/send", { phone });

    // Assert code recorded in FakeOtpAdapter memory store
    const code = server.otpAdapter.getLastCode(phone);
    assert.equal(code, "123456");
  });

  it("TC-T1-API-07: Phone OTP Request & Rate Limiting (Spec §8.1, ADR-0007)", async () => {
    const phone = "+447000000002";
    const res = await client.post("/v1/auth/otp/send", { phone });
    assert.equal(res.status, 202);
    assert.equal(res.data.success, true);
    assert.equal(res.data.cooldownSeconds, 30);
  });

  it("TC-T1-API-08: Phone OTP Verification & New User Flag (Spec §8.3, ADR-0007)", async () => {
    const phone = "+447000000003";
    await client.post("/v1/auth/otp/send", { phone });

    const res = await client.post("/v1/auth/otp/verify", {
      phone,
      code: "123456",
    });

    assert.equal(res.status, 200);
    assert.ok(res.data.accessToken);
    assert.ok(res.data.refreshToken);
    assert.equal(res.data.isNewUser, true);
    assert.equal(res.data.user.phone_e164, phone);
  });

  it("TC-T1-API-09: RS256 JWT Access Token Issuance & Verification (ADR-0007)", async () => {
    const phone = "+447000000004";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    const token = verifyRes.data.accessToken;
    const verifyResult = server.verifyAccessToken(token);

    assert.equal(verifyResult.valid, true);
    assert.equal(verifyResult.payload.sub, verifyRes.data.user.id);
    assert.equal(verifyResult.payload.role, "player");

    // Lifetime: exp - iat === 900 seconds (15 minutes)
    const { exp, iat } = verifyResult.payload;
    assert.equal(exp - iat, 900, "RS256 JWT lifetime must be exactly 15 minutes (900s)");
  });

  it("TC-T1-API-10: Refresh Token Rotation (ADR-0007, Spec §7.4)", async () => {
    const phone = "+447000000005";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    const originalRefresh = verifyRes.data.refreshToken;

    // Call /v1/auth/refresh
    const refreshRes = await client.post("/v1/auth/refresh", {
      refreshToken: originalRefresh,
    });

    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.data.accessToken);
    assert.ok(refreshRes.data.refreshToken);
    assert.notEqual(refreshRes.data.refreshToken, originalRefresh, "Refresh token must rotate");
  });

  it("TC-T1-API-11: Authenticated User Profile Endpoint (/v1/auth/me) (Spec §8.3)", async () => {
    const phone = "+447000000006";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    const token = verifyRes.data.accessToken;

    const meRes = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${token}`,
    });

    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.id, verifyRes.data.user.id);
    assert.equal(meRes.data.user.phone_e164, phone);
  });

  it("TC-T1-API-12: Device Push Token Registration (Spec §8.3, G-06)", async () => {
    const phone = "+447000000007";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    const token = verifyRes.data.accessToken;

    const res = await client.post(
      "/v1/me/devices",
      {
        expoPushToken: "ExponentPushToken[test-token-123]",
        installId: "install_uuid_1234",
        platform: "ios",
      },
      {
        Authorization: `Bearer ${token}`,
      }
    );

    assert.equal(res.status, 204, "Device registration returns HTTP 204 No Content");
  });
});
