import { Injectable, HttpStatus } from '@nestjs/common';
import crypto from 'node:crypto';
import { JwtService } from '../../auth/jwt.service.js';
import { ApiException } from '../../common/api-exception.js';
import { StaffLoginInput } from '@sportsapp/shared';

export interface StaffAccountEntity {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: 'club_staff' | 'club_manager' | 'platform_admin';
  clubId: string;
  totpSecret?: string;
  failedAttempts: number;
  lockedUntil?: number;
}

@Injectable()
export class ClubAuthService {
  public staffAccounts = new Map<string, StaffAccountEntity>();

  constructor(private readonly jwtService: JwtService) {
    this.seedDefaultStaff();
  }

  private seedDefaultStaff() {
    // WRFC Club Manager
    this.staffAccounts.set('manager@wrfc.co.uk', {
      id: 'staff_wrfc_mgr',
      email: 'manager@wrfc.co.uk',
      passwordHash: this.hashPassword('Password123!'),
      firstName: 'Sarah',
      lastName: 'Manager',
      role: 'club_manager',
      clubId: 'club_wrfc',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      failedAttempts: 0,
    });

    // WRFC Club Staff (Receptionist)
    this.staffAccounts.set('staff@wrfc.co.uk', {
      id: 'staff_wrfc_rec',
      email: 'staff@wrfc.co.uk',
      passwordHash: this.hashPassword('Password123!'),
      firstName: 'Alex',
      lastName: 'Reception',
      role: 'club_staff',
      clubId: 'club_wrfc',
      failedAttempts: 0,
    });

    // Cross-tenant Club Other Staff (for tenancy tests)
    this.staffAccounts.set('manager@otherclub.co.uk', {
      id: 'staff_other_mgr',
      email: 'manager@otherclub.co.uk',
      passwordHash: this.hashPassword('Password123!'),
      firstName: 'David',
      lastName: 'Other',
      role: 'club_manager',
      clubId: 'club_other',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      failedAttempts: 0,
    });

    // Platform Super Admin (Spec §8.5, mandatory TOTP)
    this.staffAccounts.set('admin@rally.uk', {
      id: 'staff_platform_admin',
      email: 'admin@rally.uk',
      passwordHash: this.hashPassword('Password123!'),
      firstName: 'Rally',
      lastName: 'Admin',
      role: 'platform_admin',
      clubId: 'platform',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      failedAttempts: 0,
    });
  }

  private base32Decode(secret: string): Buffer {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const cleaned = secret
      .toUpperCase()
      .replace(/=+$/, '')
      .replace(/[\s-]/g, '');
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];

    for (let i = 0; i < cleaned.length; i++) {
      const char = cleaned[i]!;
      const val = alphabet.indexOf(char);
      if (val === -1) {
        throw new Error(`Invalid base32 character: ${char}`);
      }
      value = (value << 5) | val;
      bits += 5;

      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }

    return Buffer.from(bytes);
  }

  generateTotp(
    secret: string,
    epochSeconds: number = Math.floor(Date.now() / 1000),
  ): string {
    const key = this.base32Decode(secret);
    const timeStep = 30;
    const counter = Math.floor(epochSeconds / timeStep);

    const counterBuf = Buffer.alloc(8);
    counterBuf.writeBigUInt64BE(BigInt(counter));

    const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
    const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
    const b0 = hmac[offset] ?? 0;
    const b1 = hmac[offset + 1] ?? 0;
    const b2 = hmac[offset + 2] ?? 0;
    const b3 = hmac[offset + 3] ?? 0;

    const code =
      ((b0 & 0x7f) << 24) |
      ((b1 & 0xff) << 16) |
      ((b2 & 0xff) << 8) |
      (b3 & 0xff);

    return (code % 1_000_000).toString().padStart(6, '0');
  }

  verifyTotp(token: string, secret: string, window: number = 1): boolean {
    if (!token || !/^\d{6}$/.test(token)) {
      return false;
    }
    const now = Math.floor(Date.now() / 1000);
    const timeStep = 30;
    for (let error = -window; error <= window; error++) {
      const expected = this.generateTotp(secret, now + error * timeStep);
      if (crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
        return true;
      }
    }
    return false;
  }

  public hashPassword(password: string): string {
    return crypto.createHash('sha256').update(password).digest('hex');
  }

  private verifyPassword(inputPassword: string, storedHash: string): boolean {
    const inputHash = this.hashPassword(inputPassword);
    return crypto.timingSafeEqual(
      Buffer.from(inputHash),
      Buffer.from(storedHash),
    );
  }

  async login(input: StaffLoginInput): Promise<{
    accessToken: string;
    expiresIn: number;
    staffAccount: {
      id: string;
      email: string;
      role: string;
      clubId: string;
      firstName: string;
      lastName: string;
    };
  }> {
    await Promise.resolve();
    const email = input.email.toLowerCase().trim();
    const staff = this.staffAccounts.get(email);

    if (!staff) {
      throw new ApiException(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const now = Math.floor(Date.now() / 1000);
    if (staff.lockedUntil && staff.lockedUntil > now) {
      throw new ApiException(
        'ACCOUNT_LOCKED',
        'Account temporarily locked due to repeated failed attempts',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isValidPassword = this.verifyPassword(
      input.password,
      staff.passwordHash,
    );
    if (!isValidPassword) {
      staff.failedAttempts += 1;
      if (staff.failedAttempts >= 10) {
        staff.lockedUntil = now + 900; // 15 min lockout after 10 failures (Spec §9.2)
      }
      throw new ApiException(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Spec §9.2 & Spec §5.2 A01: Mandatory TOTP for manager accounts
    const requiresTotp =
      staff.role === 'club_manager' || Boolean(staff.totpSecret);
    if (requiresTotp) {
      if (!input.totpCode) {
        throw new ApiException(
          'INVALID_CREDENTIALS',
          'TOTP code required for manager account',
          HttpStatus.UNAUTHORIZED,
        );
      }
      const secret = staff.totpSecret || 'JBSWY3DPEHPK3PXP';
      const isValidTotp = this.verifyTotp(input.totpCode, secret);
      if (!isValidTotp) {
        staff.failedAttempts += 1;
        if (staff.failedAttempts >= 10) {
          staff.lockedUntil = now + 900;
        }
        throw new ApiException(
          'INVALID_CREDENTIALS',
          'Invalid TOTP code',
          HttpStatus.UNAUTHORIZED,
        );
      }
    }

    // Reset failed attempts upon successful authentication
    staff.failedAttempts = 0;
    staff.lockedUntil = undefined;

    // Issue 12-hour RS256 token scoped to club or platform audience
    const expiresIn = 12 * 3600; // 43200s
    const accessToken = this.jwtService.issueAccessToken({
      userId: staff.id,
      role: staff.role,
      aud: staff.role === 'platform_admin' ? 'platform' : 'club',
      clubId: staff.clubId,
      expiresInSec: expiresIn,
    });

    return {
      accessToken,
      expiresIn,
      staffAccount: {
        id: staff.id,
        email: staff.email,
        role: staff.role,
        clubId: staff.clubId,
        firstName: staff.firstName,
        lastName: staff.lastName,
      },
    };
  }

  getStaffAccount(id: string): StaffAccountEntity | undefined {
    for (const acc of this.staffAccounts.values()) {
      if (acc.id === id) return acc;
    }
    return undefined;
  }
}
