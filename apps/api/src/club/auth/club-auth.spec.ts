import assert from 'node:assert/strict';
import { ExecutionContext } from '@nestjs/common';
import { ClubAuthService } from './club-auth.service.js';
import { ClubRoleGuard } from '../../common/guards/club-role.guard.js';
import { JwtService } from '../../auth/jwt.service.js';
import { ApiException } from '../../common/api-exception.js';

describe('ClubAuthService & ClubRoleGuard Unit Tests', () => {
  let jwtService: JwtService;
  let authService: ClubAuthService;
  let guard: ClubRoleGuard;

  beforeEach(() => {
    jwtService = new JwtService();
    authService = new ClubAuthService(jwtService);
    guard = new ClubRoleGuard(jwtService);
  });

  describe('ClubAuthService (Spec §9.2, Spec §5.2 A01)', () => {
    it('Manager login with valid RFC 6238 TOTP succeeds and issues 12h RS256 token', async () => {
      const validTotp = authService.generateTotp('JBSWY3DPEHPK3PXP');
      const res = await authService.login({
        email: 'manager@wrfc.co.uk',
        password: 'Password123!',
        totpCode: validTotp,
      });

      assert.ok(res.accessToken);
      assert.equal(res.expiresIn, 43200);
      assert.equal(res.staffAccount.role, 'club_manager');
      assert.equal(res.staffAccount.clubId, 'club_wrfc');

      const verified = jwtService.verifyAccessToken(res.accessToken);
      assert.equal(verified.valid, true);
      assert.ok(verified.payload);
      assert.equal(verified.payload.aud, 'club');
      assert.equal(verified.payload.clubId, 'club_wrfc');
      assert.equal(verified.payload.role, 'club_manager');
    });

    it('Manager login with missing TOTP throws 401 INVALID_CREDENTIALS', async () => {
      await assert.rejects(
        async () => {
          await authService.login({
            email: 'manager@wrfc.co.uk',
            password: 'Password123!',
          });
        },
        (err: ApiException) => {
          assert.equal(err.getStatus(), 401);
          assert.equal(err.code, 'INVALID_CREDENTIALS');
          assert.match(err.message, /TOTP/i);
          return true;
        },
      );
    });

    it('Manager login with invalid TOTP throws 401 INVALID_CREDENTIALS', async () => {
      await assert.rejects(
        async () => {
          await authService.login({
            email: 'manager@wrfc.co.uk',
            password: 'Password123!',
            totpCode: '000000',
          });
        },
        (err: ApiException) => {
          assert.equal(err.getStatus(), 401);
          assert.equal(err.code, 'INVALID_CREDENTIALS');
          return true;
        },
      );
    });

    it('Receptionist staff login succeeds without TOTP', async () => {
      const res = await authService.login({
        email: 'staff@wrfc.co.uk',
        password: 'Password123!',
      });

      assert.ok(res.accessToken);
      assert.equal(res.staffAccount.role, 'club_staff');
      assert.equal(res.staffAccount.clubId, 'club_wrfc');
    });

    it('Invalid password throws 401 INVALID_CREDENTIALS', async () => {
      await assert.rejects(
        async () => {
          await authService.login({
            email: 'staff@wrfc.co.uk',
            password: 'WrongPassword!',
          });
        },
        (err: ApiException) => {
          assert.equal(err.getStatus(), 401);
          assert.equal(err.code, 'INVALID_CREDENTIALS');
          return true;
        },
      );
    });
  });

  describe('ClubRoleGuard Tenancy & Audience Enforcement (Spec §9.3, AGENTS.md §4)', () => {
    function createMockContext(token?: string, routeClubId?: string): ExecutionContext {
      const headers: Record<string, string> = {};
      if (token) {
        headers['authorization'] = `Bearer ${token}`;
      }
      const req = {
        headers,
        params: routeClubId ? { clubId: routeClubId } : {},
      };
      return {
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      } as unknown as ExecutionContext;
    }

    it('Unscoped club token (missing clubId) accessing /v1/club/:clubId throws 404 NOT_FOUND', () => {
      const unscopedToken = jwtService.issueAccessToken({
        userId: 'hacker',
        role: 'club_manager',
        aud: 'club',
      });

      const ctx = createMockContext(unscopedToken, 'club_wrfc');
      assert.throws(
        () => guard.canActivate(ctx),
        (err: ApiException) => {
          assert.equal(err.getStatus(), 404);
          assert.equal(err.code, 'NOT_FOUND');
          return true;
        },
      );
    });

    it('Cross-tenant club token accessing different club throws 404 NOT_FOUND', () => {
      const otherClubToken = jwtService.issueAccessToken({
        userId: 'mgr_other',
        role: 'club_manager',
        aud: 'club',
        clubId: 'club_other',
      });

      const ctx = createMockContext(otherClubToken, 'club_wrfc');
      assert.throws(
        () => guard.canActivate(ctx),
        (err: ApiException) => {
          assert.equal(err.getStatus(), 404);
          assert.equal(err.code, 'NOT_FOUND');
          return true;
        },
      );
    });

    it('Valid club token matching route clubId passes guard', () => {
      const validToken = jwtService.issueAccessToken({
        userId: 'staff_wrfc_mgr',
        role: 'club_manager',
        aud: 'club',
        clubId: 'club_wrfc',
      });

      const ctx = createMockContext(validToken, 'club_wrfc');
      assert.equal(guard.canActivate(ctx), true);
    });

    it('Player token is rejected with 403 FORBIDDEN', () => {
      const playerToken = jwtService.issueAccessToken({
        userId: 'usr_player',
        role: 'player',
        aud: 'player',
      });

      const ctx = createMockContext(playerToken, 'club_wrfc');
      assert.throws(
        () => guard.canActivate(ctx),
        (err: ApiException) => {
          assert.equal(err.getStatus(), 403);
          assert.equal(err.code, 'FORBIDDEN');
          return true;
        },
      );
    });

    it('Missing auth header throws 401 UNAUTHENTICATED', () => {
      const ctx = createMockContext(undefined, 'club_wrfc');
      assert.throws(
        () => guard.canActivate(ctx),
        (err: ApiException) => {
          assert.equal(err.getStatus(), 401);
          assert.equal(err.code, 'UNAUTHENTICATED');
          return true;
        },
      );
    });
  });
});
