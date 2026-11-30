import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';

interface TokenFamily {
  familyId: string;
  userId: string;
  currentToken: string;
  revoked: boolean;
  expiresAt: number;
}

@Injectable()
export class TokenFamilyService {
  private families = new Map<string, TokenFamily>();
  private tokenToFamilyId = new Map<string, string>();

  createFamily(userId: string, nowSec?: number): string {
    const currentSec = nowSec ?? Math.floor(Date.now() / 1000);
    const familyId = `fam_${crypto.randomUUID()}`;
    const token = `rft_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = currentSec + 30 * 24 * 60 * 60; // 30 days

    const record: TokenFamily = {
      familyId,
      userId,
      currentToken: token,
      revoked: false,
      expiresAt,
    };

    this.families.set(familyId, record);
    this.tokenToFamilyId.set(token, familyId);
    return token;
  }

  rotate(
    refreshToken: string,
    nowSec?: number,
  ): {
    success: boolean;
    newRefreshToken?: string;
    userId?: string;
    error?: string;
  } {
    const currentSec = nowSec ?? Math.floor(Date.now() / 1000);
    const familyId = this.tokenToFamilyId.get(refreshToken);

    if (!familyId) {
      return { success: false, error: 'INVALID_REFRESH_TOKEN' };
    }

    const family = this.families.get(familyId);
    if (!family) {
      return { success: false, error: 'INVALID_REFRESH_TOKEN' };
    }

    // Family is revoked
    if (family.revoked) {
      return { success: false, error: 'TOKEN_FAMILY_REVOKED' };
    }

    // Check expiry
    if (family.expiresAt < currentSec) {
      return { success: false, error: 'REFRESH_TOKEN_EXPIRED' };
    }

    // Reuse detection (ADR-0007, Spec §9.2)
    // If presented token is not the current valid token, someone used an old token!
    if (family.currentToken !== refreshToken) {
      family.revoked = true;
      return { success: false, error: 'TOKEN_REUSE_DETECTED' };
    }

    // Rotate: generate new token, retain family, advance expiry
    const newToken = `rft_${crypto.randomBytes(32).toString('hex')}`;
    family.currentToken = newToken;
    family.expiresAt = currentSec + 30 * 24 * 60 * 60;

    this.tokenToFamilyId.set(newToken, familyId);

    return {
      success: true,
      newRefreshToken: newToken,
      userId: family.userId,
    };
  }

  revoke(refreshToken: string): void {
    const familyId = this.tokenToFamilyId.get(refreshToken);
    if (familyId) {
      const family = this.families.get(familyId);
      if (family) {
        family.revoked = true;
      }
    }
  }
}
