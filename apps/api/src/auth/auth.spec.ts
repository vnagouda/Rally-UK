import assert from 'node:assert/strict';
import { AuthService, normalizeUkPhone } from './auth.service.js';
import { JwtService } from './jwt.service.js';
import { TokenFamilyService } from './token-family.service.js';
import { FakeOtpAdapter } from '../ports/fake-adapters.js';
import { FixedClock } from '../common/clock.service.js';

describe('API Auth & Token Security Unit Tests', () => {
  let authService: AuthService;
  let jwtService: JwtService;
  let tokenFamilyService: TokenFamilyService;
  let otpAdapter: FakeOtpAdapter;
  let clock: FixedClock;

  beforeEach(() => {
    clock = new FixedClock(new Date('2026-11-10T12:00:00Z'));
    jwtService = new JwtService();
    tokenFamilyService = new TokenFamilyService();
    otpAdapter = new FakeOtpAdapter();
    authService = new AuthService(
      otpAdapter,
      clock,
      jwtService,
      tokenFamilyService,
    );
  });

  it('normalizeUkPhone: correctly formats UK mobile numbers (Spec §5.1 P02)', () => {
    assert.equal(normalizeUkPhone('07123456789'), '+447123456789');
    assert.equal(normalizeUkPhone('+447123456789'), '+447123456789');
    assert.equal(normalizeUkPhone('07123 456 789'), '+447123456789');
    assert.equal(normalizeUkPhone('+44 7123 456789'), '+447123456789');

    // Invalid numbers
    assert.throws(() => normalizeUkPhone('01234567890'), /VALIDATION_FAILED/);
    assert.throws(() => normalizeUkPhone('07123'), /VALIDATION_FAILED/);
    assert.throws(() => normalizeUkPhone('+12025550123'), /VALIDATION_FAILED/);
  });

  it('sendOtp: rate limits to 5 requests per hour (ADR-0007)', async () => {
    const phone = '07111222333';
    for (let i = 0; i < 5; i++) {
      const res = await authService.sendOtp(phone);
      assert.equal(res.success, true);
    }

    // 6th request within hour throws RATE_LIMITED
    await assert.rejects(
      async () => await authService.sendOtp(phone),
      (err: any) => err.code === 'RATE_LIMITED',
    );

    // After 1 hour, requests succeed again
    clock.advanceHours(1);
    const resAfterHour = await authService.sendOtp(phone);
    assert.equal(resAfterHour.success, true);
  });

  it('verifyOtp: verifies code, marks new user, and issues RS256 token', async () => {
    const phone = '07222333444';
    await authService.sendOtp(phone);

    const res = await authService.verifyOtp(phone, '123456');
    assert.equal(res.isNewUser, true);
    assert.ok(res.accessToken);
    assert.ok(res.refreshToken);
    assert.equal(res.user.phone_e164, '+447222333444');

    // Verify RS256 token validity and 15-minute lifetime
    const verified = jwtService.verifyAccessToken(
      res.accessToken,
      Math.floor(clock.now().getTime() / 1000),
    );
    assert.equal(verified.valid, true);
    assert.equal(verified.payload?.exp! - verified.payload?.iat!, 900);
  });

  it('verifyOtp: enforces 5 failed attempts lockout threshold (ADR-0007)', async () => {
    const phone = '07333444555';
    await authService.sendOtp(phone);

    // 4 failed attempts
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        async () => await authService.verifyOtp(phone, '000000'),
        (err: any) => err.code === 'INVALID_OTP_CODE',
      );
    }

    // 5th failed attempt triggers OTP_LOCKOUT
    await assert.rejects(
      async () => await authService.verifyOtp(phone, '000000'),
      (err: any) => err.code === 'OTP_LOCKOUT',
    );

    // Even with correct code, locked out
    await assert.rejects(
      async () => await authService.verifyOtp(phone, '123456'),
      (err: any) => err.code === 'OTP_LOCKOUT',
    );
  });

  it('TokenFamilyService: rotates refresh tokens and detects token reuse (ADR-0007, Spec §9.2)', () => {
    const userId = 'usr_test_123';
    const initialToken = tokenFamilyService.createFamily(userId);

    // Rotate token
    const rotated = tokenFamilyService.rotate(initialToken);
    assert.equal(rotated.success, true);
    assert.ok(rotated.newRefreshToken);
    assert.notEqual(rotated.newRefreshToken, initialToken);

    // Attempt to reuse old token -> TOKEN_REUSE_DETECTED and revocation
    const reuseAttempt = tokenFamilyService.rotate(initialToken);
    assert.equal(reuseAttempt.success, false);
    assert.equal(reuseAttempt.error, 'TOKEN_REUSE_DETECTED');

    // Now even the new token should fail because family was revoked
    const familyRevokedAttempt = tokenFamilyService.rotate(
      rotated.newRefreshToken,
    );
    assert.equal(familyRevokedAttempt.success, false);
    assert.equal(familyRevokedAttempt.error, 'TOKEN_FAMILY_REVOKED');
  });
});
