import { Injectable, HttpStatus, Inject, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { ApiException } from '../common/api-exception.js';
import { JwtService } from './jwt.service.js';
import { TokenFamilyService } from './token-family.service.js';
import {
  OTP_PORT,
  OAUTH_PORT,
  type OtpPort,
  type OAuthPort,
  type OAuthProvider,
  type OAuthVerifyHints,
} from '../ports/ports.interface.js';
import { FakeOAuthAdapter } from '../ports/fake-adapters.js';
import { CLOCK_SERVICE, type Clock } from '../common/clock.service.js';
import {
  UserIdentityStore,
  type UserRecord,
} from './user-identity.store.js';

interface AttemptRecord {
  count: number;
  lockedUntil?: number;
}

export function normalizeUkPhone(rawPhone: string): string {
  if (!rawPhone || typeof rawPhone !== 'string') {
    throw new ApiException(
      'VALIDATION_FAILED',
      'Phone number is required',
      HttpStatus.BAD_REQUEST,
    );
  }

  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, '');

  if (digits.startsWith('07') && digits.length === 11) {
    return `+44${digits.substring(1)}`;
  }
  if (digits.startsWith('447') && digits.length === 12) {
    return `+${digits}`;
  }

  throw new ApiException(
    'VALIDATION_FAILED',
    'Invalid UK mobile phone number. Must be a valid mobile starting with 07 or +447.',
    HttpStatus.BAD_REQUEST,
  );
}

@Injectable()
export class AuthService {
  // In-memory state for rate limits and lockout (backed by Redis in production)
  private sendHourlyLimits = new Map<string, number[]>();
  private verificationAttempts = new Map<string, AttemptRecord>();
  // Legacy mirrors kept in sync for backward compatibility with existing callers/tests
  public signupBlocks = new Map<
    string,
    { blockedUntil: Date; reason: string }
  >();
  public users = new Map<string, any>();

  private readonly oauthAdapter: OAuthPort;
  public readonly userStore: UserIdentityStore;

  constructor(
    @Inject(OTP_PORT) private readonly otpPort: OtpPort,
    @Inject(CLOCK_SERVICE) private readonly clock: Clock,
    private readonly jwtService: JwtService,
    private readonly tokenFamilyService: TokenFamilyService,
    @Optional() @Inject(OAUTH_PORT) oauthPort?: OAuthPort,
    @Optional() userStore?: UserIdentityStore,
  ) {
    this.oauthAdapter = oauthPort ?? new FakeOAuthAdapter();
    this.userStore = userStore ?? new UserIdentityStore();

    // Sync any persisted users into legacy map on boot
    for (const u of this.userStore.getAllUsers()) {
      if (u.phone_e164) {
        this.users.set(u.phone_e164, u);
      }
    }
  }

  public isOnboardingRequired(user: Partial<UserRecord>): boolean {
    const ageVerified = Boolean(user.dateOfBirth || user.ageConfirmed18Plus);
    return !user.firstName || !ageVerified;
  }

  private isDateOfBirthOver18(dobIso: string, refMs: number): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso.trim());
    if (!match) return false;
    const y = parseInt(match[1]!, 10);
    const m = parseInt(match[2]!, 10) - 1;
    const d = parseInt(match[3]!, 10);
    const ref = new Date(refMs);
    let age = ref.getUTCFullYear() - y;
    const mDiff = ref.getUTCMonth() - m;
    if (mDiff < 0 || (mDiff === 0 && ref.getUTCDate() < d)) {
      age--;
    }
    return age >= 18;
  }

  private isReviewerBypassEnabled(): boolean {
    const raw = process.env.REVIEWER_BYPASS_ENABLED;
    if (raw === 'false' || raw === '0') return false;
    return true;
  }

  private getReviewerBypassConfig(): { phone: string; code: string } {
    const rawPhone = process.env.REVIEWER_BYPASS_PHONE || '+447700900999';
    const phone = normalizeUkPhone(rawPhone);
    const code = process.env.REVIEWER_BYPASS_CODE || '123456';
    return { phone, code };
  }

  private checkActiveSignupBlock(
    keys: Array<string | undefined | null>,
    nowMs: number,
  ): { blockedUntil: string; reason: string } | undefined {
    const storeBlock = this.userStore.getActiveSignupBlock(keys, nowMs);
    if (storeBlock) return storeBlock;

    for (const key of keys) {
      if (!key) continue;
      const legacy = this.signupBlocks.get(key);
      if (legacy && legacy.blockedUntil.getTime() > nowMs) {
        return {
          blockedUntil: legacy.blockedUntil.toISOString(),
          reason: legacy.reason,
        };
      }
    }
    return undefined;
  }

  public blockUserForUnderage(user: UserRecord, nowMs = this.clock.timestamp()): Date {
    const blockedUntil = new Date(nowMs + 30 * 24 * 60 * 60 * 1000);
    const reason = 'Under 18 at registration (Safeguarding R-SAF-1)';
    this.userStore.blockUserIdentifiers(user, blockedUntil, reason);
    if (user.phone_e164) {
      this.signupBlocks.set(user.phone_e164, { blockedUntil, reason });
    }
    if (user.email) {
      this.signupBlocks.set(`email:${user.email.toLowerCase()}`, {
        blockedUntil,
        reason,
      });
    }
    return blockedUntil;
  }

  async sendOtp(
    rawPhone: string,
    _ip?: string,
  ): Promise<{ success: boolean; cooldownSeconds: number }> {
    const phone = normalizeUkPhone(rawPhone);
    const now = this.clock.timestamp();

    // App Store / Play Store reviewer demo bypass (G-14)
    if (this.isReviewerBypassEnabled()) {
      const reviewer = this.getReviewerBypassConfig();
      if (phone === reviewer.phone) {
        return { success: true, cooldownSeconds: 30 };
      }
    }

    // Check signup blocks (e.g. 30-day underage block G-05, R-SAF-1)
    const block = this.checkActiveSignupBlock([phone], now);
    if (block) {
      throw new ApiException(
        'SIGNUP_BLOCKED',
        `Phone number is blocked from registration until ${block.blockedUntil}. Reason: ${block.reason}`,
        HttpStatus.FORBIDDEN,
      );
    }

    // Rate limiting: 5 requests per hour per phone
    const oneHourAgo = now - 60 * 60 * 1000;
    const timestamps = (this.sendHourlyLimits.get(phone) || []).filter(
      (t) => t > oneHourAgo,
    );

    if (timestamps.length >= 5) {
      throw new ApiException(
        'RATE_LIMITED',
        'Too many OTP requests for this phone number. Please wait an hour before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    timestamps.push(now);
    this.sendHourlyLimits.set(phone, timestamps);

    return await this.otpPort.sendVerificationCode(phone);
  }

  async verifyOtp(
    rawPhone: string,
    code: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    isNewUser: boolean;
    onboardingRequired: boolean;
    isReviewerDemo?: boolean;
    user: UserRecord;
  }> {
    const phone = normalizeUkPhone(rawPhone);
    const now = this.clock.timestamp();
    const nowIso = this.clock.toISOString();
    const nowSec = Math.floor(now / 1000);

    // App Store / Play Store reviewer demo bypass (G-14)
    if (this.isReviewerBypassEnabled()) {
      const reviewer = this.getReviewerBypassConfig();
      if (phone === reviewer.phone && code === reviewer.code) {
        let reviewerUser =
          this.userStore.getById('usr_reviewer_demo') ??
          this.userStore.getByPhone(phone);
        if (!reviewerUser) {
          reviewerUser = {
            id: 'usr_reviewer_demo',
            phone_e164: phone,
            email: 'reviewer@rally.uk',
            emailVerified: true,
            authProvider: 'phone',
            firstName: 'Alex',
            lastName: 'Reviewer',
            dateOfBirth: '1992-05-15',
            selfLevel: 4,
            preferredFormat: 'both',
            status: 'active',
            isReviewerDemo: true,
            identities: [],
            created_at: nowIso,
            updated_at: nowIso,
          };
          this.userStore.linkIdentity(reviewerUser, {
            provider: 'phone',
            providerSubject: phone,
            email: reviewerUser.email ?? undefined,
            nowIso,
          });
        } else {
          this.userStore.linkIdentity(reviewerUser, {
            provider: 'phone',
            providerSubject: phone,
            email: reviewerUser.email ?? undefined,
            nowIso,
          });
        }
        this.users.set(phone, reviewerUser);

        const accessToken = this.jwtService.issueAccessToken(
          reviewerUser.id,
          'player',
          nowSec,
        );
        const refreshToken = this.tokenFamilyService.createFamily(
          reviewerUser.id,
          nowSec,
        );

        return {
          accessToken,
          refreshToken,
          isNewUser: false,
          onboardingRequired: false,
          isReviewerDemo: true,
          user: reviewerUser,
        };
      }
    }

    // Check signup blocks (R-SAF-1)
    const block = this.checkActiveSignupBlock([phone], now);
    if (block) {
      throw new ApiException(
        'SIGNUP_BLOCKED',
        `Phone number is blocked from registration until ${block.blockedUntil}. Reason: ${block.reason}`,
        HttpStatus.FORBIDDEN,
      );
    }

    // Check lockout: 5 consecutive failed attempts locks out for 15 minutes
    const attempt = this.verificationAttempts.get(phone) || { count: 0 };
    if (attempt.lockedUntil && attempt.lockedUntil > now) {
      const waitMinutes = Math.ceil((attempt.lockedUntil - now) / 60000);
      throw new ApiException(
        'OTP_LOCKOUT',
        `Too many failed attempts. Verification locked for ${waitMinutes} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isValid = await this.otpPort.verifyCode(phone, code);
    if (!isValid) {
      attempt.count += 1;
      if (attempt.count >= 5) {
        attempt.lockedUntil = now + 15 * 60 * 1000; // 15 min lockout
        this.verificationAttempts.set(phone, attempt);
        throw new ApiException(
          'OTP_LOCKOUT',
          'Too many failed attempts. Verification locked for 15 minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      this.verificationAttempts.set(phone, attempt);
      throw new ApiException(
        'INVALID_OTP_CODE',
        `Invalid verification code. ${5 - attempt.count} attempts remaining.`,
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Successful verify - reset lockout
    this.verificationAttempts.delete(phone);

    // Look up or create user in unified UserIdentityStore
    let user =
      this.userStore.getByPhone(phone) ??
      this.userStore.getByProviderSubject('phone', phone);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = {
        id: `usr_${crypto.randomUUID()}`,
        phone_e164: phone,
        authProvider: 'phone',
        status: 'active',
        identities: [],
        created_at: nowIso,
        updated_at: nowIso,
      };
    } else if (user.status === 'banned') {
      throw new ApiException(
        'ACCOUNT_BANNED',
        'R-BAN-1: Your account has been banned from Rally.',
        HttpStatus.FORBIDDEN,
      );
    }

    this.userStore.linkIdentity(user, {
      provider: 'phone',
      providerSubject: phone,
      email: user.email ?? undefined,
      nowIso,
    });
    this.users.set(phone, user);

    const accessToken = this.jwtService.issueAccessToken(
      user.id,
      'player',
      nowSec,
    );
    const refreshToken = this.tokenFamilyService.createFamily(user.id, nowSec);

    return {
      accessToken,
      refreshToken,
      isNewUser,
      onboardingRequired: this.isOnboardingRequired(user),
      user,
    };
  }

  async signInWithOAuth(
    provider: OAuthProvider,
    idToken: string,
    hints?: OAuthVerifyHints & {
      dateOfBirth?: string;
      ageConfirmed18Plus?: boolean;
    },
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    isNewUser: boolean;
    onboardingRequired: boolean;
    profileComplete: boolean;
    linkedAccount: boolean;
    provider: OAuthProvider;
    user: UserRecord;
  }> {
    const verified = await this.oauthAdapter.verifyIdToken(
      provider,
      idToken,
      hints,
    );
    const now = this.clock.timestamp();
    const nowIso = this.clock.toISOString();
    const nowSec = Math.floor(now / 1000);

    // Enforce 30-day underage signup block by OAuth subject and email (R-SAF-1, G-05)
    const blockKeys = [
      `oauth:${provider}:${verified.subject}`,
      verified.email ? `email:${verified.email.toLowerCase()}` : undefined,
    ];
    const activeBlock = this.checkActiveSignupBlock(blockKeys, now);
    if (activeBlock) {
      throw new ApiException(
        'SIGNUP_BLOCKED',
        `Not eligible — account is blocked from registration until ${activeBlock.blockedUntil}. Reason: ${activeBlock.reason}`,
        HttpStatus.FORBIDDEN,
      );
    }

    // Enforce 18+ eligibility during OAuth (Option A: DOB optional if 18+ confirmed; under-18 blocked)
    const providedDob = hints?.dateOfBirth?.trim();
    if (providedDob && !this.isDateOfBirthOver18(providedDob, now)) {
      const blockedUntil = new Date(now + 30 * 24 * 60 * 60 * 1000);
      const reason = 'Under 18 at OAuth registration (Safeguarding R-SAF-1)';
      for (const k of blockKeys) {
        if (k) {
          this.userStore.setSignupBlock(k, blockedUntil, reason);
          this.signupBlocks.set(k, { blockedUntil, reason });
        }
      }
      throw new ApiException(
        'UNDERAGE_NOT_ELIGIBLE',
        'Not eligible — Rally is for players aged 18 and over.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (hints?.ageConfirmed18Plus === false) {
      const blockedUntil = new Date(now + 30 * 24 * 60 * 60 * 1000);
      const reason = 'Under 18 at OAuth registration (Safeguarding R-SAF-1)';
      for (const k of blockKeys) {
        if (k) {
          this.userStore.setSignupBlock(k, blockedUntil, reason);
          this.signupBlocks.set(k, { blockedUntil, reason });
        }
      }
      throw new ApiException(
        'UNDERAGE_NOT_ELIGIBLE',
        'Not eligible — Rally is for players aged 18 and over.',
        HttpStatus.FORBIDDEN,
      );
    }

    // 1. Lookup by (provider, subject)
    let user = this.userStore.getByProviderSubject(provider, verified.subject);
    let isNewUser = false;
    let linkedAccount = false;

    // 2. Account linking by verified email if not yet linked to this provider
    if (!user && verified.email && verified.emailVerified) {
      const existingByEmail = this.userStore.getByEmail(verified.email);
      if (existingByEmail) {
        user = existingByEmail;
        linkedAccount = true;
        if (!user.firstName && verified.firstName) {
          user.firstName = verified.firstName;
        }
        if (!user.lastName && verified.lastName) {
          user.lastName = verified.lastName;
        }
        if (!user.avatarUrl && verified.avatarUrl) {
          user.avatarUrl = verified.avatarUrl;
        }
        if (!user.email && verified.email) {
          user.email = verified.email;
        }
        if (verified.emailVerified) {
          user.emailVerified = true;
        }
        user.updated_at = nowIso;
      }
    }

    // 3. Create new user if neither provider subject nor verified email matched
    if (!user) {
      isNewUser = true;
      user = {
        id: `usr_${crypto.randomUUID()}`,
        phone_e164: null,
        email: verified.email ?? null,
        emailVerified: verified.emailVerified,
        authProvider: provider,
        firstName: verified.firstName,
        lastName: verified.lastName,
        avatarUrl: verified.avatarUrl,
        status: 'active',
        identities: [],
        created_at: nowIso,
        updated_at: nowIso,
      };
    } else if (user.status === 'banned') {
      throw new ApiException(
        'ACCOUNT_BANNED',
        'R-BAN-1: Your account has been banned from Rally.',
        HttpStatus.FORBIDDEN,
      );
    }

    // Record verified 18+ DOB or 18+ eligibility confirmation on user
    if (providedDob) {
      user.dateOfBirth = providedDob;
      user.ageConfirmed18Plus = true;
    } else if (hints?.ageConfirmed18Plus === true) {
      user.ageConfirmed18Plus = true;
    }

    // Attach / update provider identity link and persist
    this.userStore.linkIdentity(user, {
      provider,
      providerSubject: verified.subject,
      email: verified.email,
      nowIso,
    });
    if (user.phone_e164) {
      this.users.set(user.phone_e164, user);
    }

    const accessToken = this.jwtService.issueAccessToken(
      user.id,
      'player',
      nowSec,
    );
    const refreshToken = this.tokenFamilyService.createFamily(user.id, nowSec);
    const onboardingRequired = this.isOnboardingRequired(user);

    return {
      accessToken,
      refreshToken,
      isNewUser,
      onboardingRequired,
      profileComplete: !onboardingRequired,
      linkedAccount,
      provider,
      user,
    };
  }

  async refreshTokens(
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const nowSec = Math.floor(this.clock.timestamp() / 1000);
    const result = this.tokenFamilyService.rotate(refreshToken, nowSec);

    if (!result.success) {
      if (result.error === 'TOKEN_REUSE_DETECTED') {
        throw new ApiException(
          'TOKEN_REUSE_DETECTED',
          'Refresh token reuse detected. All tokens for this session have been revoked.',
          HttpStatus.UNAUTHORIZED,
        );
      }
      if (result.error === 'REFRESH_TOKEN_EXPIRED') {
        throw new ApiException(
          'REFRESH_TOKEN_EXPIRED',
          'Refresh token has expired. Please log in again.',
          HttpStatus.UNAUTHORIZED,
        );
      }
      throw new ApiException(
        'INVALID_REFRESH_TOKEN',
        'Invalid refresh token.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const accessToken = this.jwtService.issueAccessToken(
      result.userId!,
      'player',
      nowSec,
    );

    return {
      accessToken,
      refreshToken: result.newRefreshToken!,
    };
  }

  logout(refreshToken: string): void {
    this.tokenFamilyService.revoke(refreshToken);
  }

  getUserById(userId: string): UserRecord | undefined {
    const fromStore = this.userStore.getById(userId);
    if (fromStore) return fromStore;
    for (const u of this.users.values()) {
      if (u.id === userId) return u;
    }
    return undefined;
  }
}
