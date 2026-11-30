import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtService } from './jwt.service.js';
import { TokenFamilyService } from './token-family.service.js';
import { UserIdentityStore } from './user-identity.store.js';
import { PlayerController } from '../player/player.controller.js';
import {
  FakeEmailAdapter,
  FakeOAuthAdapter,
  FakeOtpAdapter,
  FakePaymentsAdapter,
  FakePushAdapter,
  FakeSmsAdapter,
} from '../ports/fake-adapters.js';
import { LiveOAuthJwksAdapter } from '../ports/live-oauth.adapter.js';
import { FixedClock } from '../common/clock.service.js';
import { LocalStatePersistenceService } from '../common/persistence/local-state-persistence.service.js';
import { ClubAuthService } from '../club/auth/club-auth.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import { GeoService } from '../geo/geo.service.js';
import { VenuesService } from '../venues/venues.service.js';
import { BookAndPayService } from '../bookings/book-and-pay.service.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import { TrustService } from '../trust/trust.service.js';
import { OpsService } from '../ops/ops.service.js';

describe('Multi-Provider OAuth, Reviewer Bypass, Safeguarding & Disk Persistence', () => {
  let clock: FixedClock;
  let jwtService: JwtService;
  let tokenFamilyService: TokenFamilyService;
  let userStore: UserIdentityStore;
  let authService: AuthService;
  let authController: AuthController;
  let playerController: PlayerController;

  beforeEach(() => {
    clock = new FixedClock(new Date());
    jwtService = new JwtService();
    tokenFamilyService = new TokenFamilyService();
    userStore = new UserIdentityStore();
    authService = new AuthService(
      new FakeOtpAdapter(),
      clock,
      jwtService,
      tokenFamilyService,
      new FakeOAuthAdapter(),
      userStore,
    );
    authController = new AuthController(authService, jwtService);
    playerController = new PlayerController(
      authService,
      jwtService,
      undefined,
      undefined,
      userStore,
    );
  });

  it('ADR-0015: Google OAuth creates new user, prefills name/email, and requires onboarding until DOB set', async () => {
    const res = await authController.signInWithGoogle({
      idToken: 'dev_google_priya.patel@example.co.uk',
      firstName: 'Priya',
      lastName: 'Patel',
    });

    assert.equal(res.isNewUser, true);
    assert.equal(res.onboardingRequired, true);
    assert.equal(res.linkedAccount, false);
    assert.equal(res.provider, 'google');
    assert.equal(res.user.email, 'priya.patel@example.co.uk');
    assert.equal(res.user.firstName, 'Priya');
    assert.equal(res.user.lastName, 'Patel');
    assert.equal(res.user.phone_e164, null);
    assert.equal(res.user.identities.length, 1);
    assert.equal(res.user.identities[0]!.provider, 'google');

    const verified = jwtService.verifyAccessToken(
      res.accessToken,
      Math.floor(clock.timestamp() / 1000),
    );
    assert.equal(verified.valid, true);
    assert.equal(verified.payload?.sub, res.user.id);

    // Complete 18+ onboarding via PlayerController
    const updated = playerController.updateProfile(
      { dateOfBirth: '1994-06-12' },
      `Bearer ${res.accessToken}`,
    );
    assert.equal(updated.user.onboardingRequired, false);

    // Returning login skips onboarding
    const returning = await authController.signInWithGoogle({
      idToken: 'dev_google_priya.patel@example.co.uk',
    });
    assert.equal(returning.isNewUser, false);
    assert.equal(returning.onboardingRequired, false);
    assert.equal(returning.user.id, res.user.id);
  });

  it('ADR-0015: Apple OAuth accepts identityToken + hints and links by verified email to existing Google user', async () => {
    const googleRes = await authController.signInWithGoogle({
      idToken: 'dev_google_david.smith@example.co.uk',
      firstName: 'David',
      lastName: 'Smith',
    });
    playerController.updateProfile(
      { dateOfBirth: '1990-04-01' },
      `Bearer ${googleRes.accessToken}`,
    );

    const appleRes = await authController.signInWithApple({
      identityToken: 'dev_apple_david.smith@example.co.uk',
      firstName: 'David',
      lastName: 'Smith',
    });

    assert.equal(appleRes.user.id, googleRes.user.id);
    assert.equal(appleRes.isNewUser, false);
    assert.equal(appleRes.linkedAccount, true);
    assert.equal(appleRes.onboardingRequired, false);
    assert.equal(appleRes.user.identities.length, 2);
    const providers = appleRes.user.identities.map((i) => i.provider).sort();
    assert.deepEqual(providers, ['apple', 'google']);
  });

  it('ADR-0010: FakeOAuthAdapter supports JSON payload tokens and rejects invalid_token or provider mismatch', async () => {
    const jsonToken = JSON.stringify({
      sub: 'apple_user_9912',
      email: 'claire@icloud.com',
      email_verified: true,
      given_name: 'Claire',
      family_name: 'Bennett',
    });
    const res = await authService.signInWithOAuth('apple', jsonToken);
    assert.equal(res.user.firstName, 'Claire');
    assert.equal(res.user.email, 'claire@icloud.com');

    await assert.rejects(
      async () => authService.signInWithOAuth('google', 'invalid_token'),
      (err: any) => err.code === 'INVALID_OAUTH_TOKEN',
    );

    await assert.rejects(
      async () =>
        authService.signInWithOAuth('apple', 'dev_google_wrong@example.co.uk'),
      (err: any) => err.code === 'INVALID_OAUTH_TOKEN',
    );
  });

  it('ADR-0010: LiveOAuthJwksAdapter verifies RS256 JWT against JWKS using node:crypto and rejects tampered tokens', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const publicJwk = publicKey.export({ format: 'jwk' }) as Record<string, any>;
    publicJwk.kid = 'test-key-1';
    publicJwk.alg = 'RS256';
    publicJwk.use = 'sig';

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ keys: [publicJwk] }),
      }) as any) as typeof fetch;

    try {
      const adapter = new LiveOAuthJwksAdapter();
      const nowSec = Math.floor(Date.now() / 1000);
      const header = Buffer.from(
        JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-key-1' }),
      ).toString('base64url');
      const payload = Buffer.from(
        JSON.stringify({
          iss: 'https://accounts.google.com',
          sub: 'google-live-sub-42',
          email: 'live.player@example.co.uk',
          email_verified: true,
          given_name: 'Oliver',
          family_name: 'Grant',
          exp: nowSec + 3600,
        }),
      ).toString('base64url');
      const sig = crypto
        .sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey)
        .toString('base64url');

      const verified = await adapter.verifyIdToken(
        'google',
        `${header}.${payload}.${sig}`,
      );
      assert.equal(verified.provider, 'google');
      assert.equal(verified.subject, 'google-live-sub-42');
      assert.equal(verified.email, 'live.player@example.co.uk');
      assert.equal(verified.emailVerified, true);
      assert.equal(verified.firstName, 'Oliver');
      assert.equal(verified.lastName, 'Grant');

      // Tampered payload fails signature check
      const tamperedPayload = Buffer.from(
        JSON.stringify({
          iss: 'https://accounts.google.com',
          sub: 'attacker-sub',
          exp: nowSec + 3600,
        }),
      ).toString('base64url');
      await assert.rejects(
        async () =>
          adapter.verifyIdToken('google', `${header}.${tamperedPayload}.${sig}`),
        (err: any) => err.code === 'INVALID_OAUTH_TOKEN',
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('G-14: App Store reviewer demo bypass (+447700900999 / 123456) signs into seeded demo account', async () => {
    const sendRes = await authService.sendOtp('+447700900999');
    assert.equal(sendRes.success, true);

    const verifyRes = await authService.verifyOtp('+447700900999', '123456');
    assert.equal(verifyRes.isNewUser, false);
    assert.equal(verifyRes.onboardingRequired, false);
    assert.equal(verifyRes.isReviewerDemo, true);
    assert.equal(verifyRes.user.id, 'usr_reviewer_demo');
    assert.equal(verifyRes.user.firstName, 'Alex');
    assert.equal(verifyRes.user.lastName, 'Reviewer');
    assert.ok(verifyRes.accessToken);
    assert.ok(verifyRes.refreshToken);

    // Unified store makes reviewer immediately visible in PlayerController
    const profile = playerController.getProfile(`Bearer ${verifyRes.accessToken}`);
    assert.equal(profile.user.id, 'usr_reviewer_demo');
    assert.equal(profile.user.onboardingRequired, false);
  });

  it('R-SAF-1 & G-05: underage OAuth user gets 30-day signup block across email and provider subject', async () => {
    const signIn = await authService.signInWithOAuth(
      'google',
      'dev_google_teen.player@example.co.uk',
      { firstName: 'Sam', lastName: 'Young' },
    );

    // Attempt under-18 DOB on PATCH /v1/me -> 422 UNDERAGE
    assert.throws(
      () =>
        playerController.updateProfile(
          { dateOfBirth: '2012-03-10' },
          `Bearer ${signIn.accessToken}`,
        ),
      (err: any) => err.code === 'UNDERAGE',
    );

    // Re-attempt Google login with same email/subject -> 403 SIGNUP_BLOCKED
    await assert.rejects(
      async () =>
        authService.signInWithOAuth(
          'google',
          'dev_google_teen.player@example.co.uk',
        ),
      (err: any) => err.code === 'SIGNUP_BLOCKED',
    );

    // Re-attempt Apple login with same email -> also 403 SIGNUP_BLOCKED
    await assert.rejects(
      async () =>
        authService.signInWithOAuth(
          'apple',
          'dev_apple_teen.player@example.co.uk',
        ),
      (err: any) => err.code === 'SIGNUP_BLOCKED',
    );

    // After 31 days block expires
    clock.advanceDays(31);
    const unblocked = await authService.signInWithOAuth(
      'google',
      'dev_google_teen.player@example.co.uk',
    );
    assert.equal(unblocked.user.id, signIn.user.id);
  });

  it('LocalStatePersistenceService: skips disk I/O in test mode by default and persists full runtime state across restarts when enabled', async () => {
    // 1. Default instance in NODE_ENV=test disables disk I/O
    const origNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const disabledPersistence = new LocalStatePersistenceService();
      assert.equal(disabledPersistence.isEnabled(), false);
    } finally {
      process.env.NODE_ENV = origNodeEnv;
    }

    // 2. Round-trip test with isolated temp file simulating full API restart
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rally-persist-'));
    const stateFile = path.join(tmpDir, 'local-state.json');

    try {
      const persistence1 = new LocalStatePersistenceService({
        filePath: stateFile,
        enabled: true,
        debounceMs: 10,
      });
      const store1 = new UserIdentityStore(persistence1);
      const auth1 = new AuthService(
        new FakeOtpAdapter(),
        clock,
        jwtService,
        tokenFamilyService,
        new FakeOAuthAdapter(),
        store1,
      );
      const clubConfig1 = new ClubConfigService();
      const venues1 = new VenuesService(new GeoService(), clubConfig1);
      const payments1 = new FakePaymentsAdapter();
      const bookAndPay1 = new BookAndPayService(
        clubConfig1,
        venues1,
        clock,
        payments1,
        persistence1,
      );
      const matchmaking1 = new MatchmakingService(
        clubConfig1,
        venues1,
        bookAndPay1,
        clock,
        payments1,
        persistence1,
      );
      const trust1 = new TrustService(
        clubConfig1,
        bookAndPay1,
        matchmaking1,
        clock,
        payments1,
        new FakeEmailAdapter(),
        new FakeSmsAdapter(),
      );
      const ops1 = new OpsService(
        auth1,
        new ClubAuthService(jwtService),
        clubConfig1,
        bookAndPay1,
        matchmaking1,
        trust1,
        clock,
        new FakePushAdapter(),
        new FakeSmsAdapter(),
        new FakeEmailAdapter(),
        persistence1,
      );

      // Mutate users, bookings, games, memberships, notifications, and chat
      const oauthRes = await auth1.signInWithOAuth(
        'google',
        'dev_google_persist.user@example.co.uk',
        { firstName: 'Hannah', lastName: 'Reed' },
      );
      const userId = oauthRes.user.id;

      const futureStart = new Date(clock.timestamp() + 2 * 24 * 60 * 60 * 1000);
      futureStart.setUTCMinutes(0, 0, 0);
      futureStart.setUTCHours(18);
      const hold = await bookAndPay1.createHold(userId, 'player', {
        venueId: 'ven_wrfc',
        facilityId: 'fac_wrfc_court_2',
        start: futureStart.toISOString(),
        duration: 60,
      });
      const pay = await bookAndPay1.payBooking(userId, hold.bookingId);
      const nowSec = Math.floor(clock.timestamp() / 1000);
      await bookAndPay1.handleConnectWebhook(`t=${nowSec},v1=abcdef123456`, {
        id: `evt_persist_${hold.bookingId}`,
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: pay.paymentIntentId,
            amount: pay.amountPence,
            metadata: { bookingId: hold.bookingId },
          },
        },
      });
      const game = matchmaking1.openBookingToGame(userId, hold.bookingId, {
        format: 'doubles',
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
      });
      const membership = ops1.linkMembership(userId, {
        clubId: 'club_wrfc',
        membershipNumber: 'WRFC-5555',
        surname: 'Reed',
      });
      const chatMsg = ops1.postGameMessage(
        userId,
        game.id,
        'See everyone on Court 2!',
      );

      // Flush to disk and simulate full process restart with fresh service instances
      persistence1.flushSync();
      assert.equal(fs.existsSync(stateFile), true);

      const persistence2 = new LocalStatePersistenceService({
        filePath: stateFile,
        enabled: true,
        debounceMs: 10,
      });
      const store2 = new UserIdentityStore(persistence2);
      const auth2 = new AuthService(
        new FakeOtpAdapter(),
        clock,
        jwtService,
        tokenFamilyService,
        new FakeOAuthAdapter(),
        store2,
      );
      const clubConfig2 = new ClubConfigService();
      const venues2 = new VenuesService(new GeoService(), clubConfig2);
      const payments2 = new FakePaymentsAdapter();
      const bookAndPay2 = new BookAndPayService(
        clubConfig2,
        venues2,
        clock,
        payments2,
        persistence2,
      );
      const matchmaking2 = new MatchmakingService(
        clubConfig2,
        venues2,
        bookAndPay2,
        clock,
        payments2,
        persistence2,
      );
      const trust2 = new TrustService(
        clubConfig2,
        bookAndPay2,
        matchmaking2,
        clock,
        payments2,
        new FakeEmailAdapter(),
        new FakeSmsAdapter(),
      );
      const ops2 = new OpsService(
        auth2,
        new ClubAuthService(jwtService),
        clubConfig2,
        bookAndPay2,
        matchmaking2,
        trust2,
        clock,
        new FakePushAdapter(),
        new FakeSmsAdapter(),
        new FakeEmailAdapter(),
        persistence2,
      );

      // Verify all domains survived the simulated restart
      const reloadedUser = auth2.getUserById(userId);
      assert.ok(reloadedUser);
      assert.equal(reloadedUser.email, 'persist.user@example.co.uk');
      assert.equal(reloadedUser.firstName, 'Hannah');

      const reloadedBooking = bookAndPay2.findBookingById(hold.bookingId);
      assert.ok(reloadedBooking);
      assert.equal(reloadedBooking.status, 'confirmed');

      const reloadedGame = matchmaking2.games.get(game.id);
      assert.ok(reloadedGame);
      assert.equal(reloadedGame.bookingId, hold.bookingId);

      const reloadedMemberships = ops2.getMyMemberships(userId).memberships;
      assert.equal(reloadedMemberships.length, 1);
      assert.equal(reloadedMemberships[0]!.id, membership.id);

      const reloadedChat = ops2.getGameMessages(userId, game.id);
      assert.equal(reloadedChat.messages.length, 1);
      assert.equal(reloadedChat.messages[0]!.id, chatMsg.id);
      assert.equal(reloadedChat.messages[0]!.body, 'See everyone on Court 2!');

      const reloadedNotifications = ops2.getMyNotifications(userId);
      assert.ok(reloadedNotifications.notifications.length >= 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
