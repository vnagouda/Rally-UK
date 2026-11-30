import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';

export interface JwtPayload {
  sub: string;
  role: string;
  aud?: string;
  clubId?: string;
  iat: number;
  exp: number;
  [key: string]: any;
}

export interface IssueTokenOptions {
  userId: string;
  role?: string;
  aud?: 'player' | 'club' | string;
  clubId?: string;
  nowSec?: number;
  expiresInSec?: number;
}

@Injectable()
export class JwtService {
  private rsaPrivateKey: string;
  private rsaPublicKey: string;

  constructor() {
    const privateKeyEnv = process.env.JWT_PRIVATE_KEY;
    const publicKeyEnv = process.env.JWT_PUBLIC_KEY;

    if (privateKeyEnv && publicKeyEnv) {
      this.rsaPrivateKey = privateKeyEnv;
      this.rsaPublicKey = publicKeyEnv;
    } else {
      // Generate keypair in dev/test
      const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      this.rsaPrivateKey = privateKey;
      this.rsaPublicKey = publicKey;
    }
  }

  getPublicKey(): string {
    return this.rsaPublicKey;
  }

  issueAccessToken(
    userIdOrOptions: string | IssueTokenOptions,
    role = 'player',
    nowSec?: number,
    aud = 'player',
    clubId?: string,
    expiresInSec?: number,
  ): string {
    let targetUserId: string;
    let targetRole = role;
    let targetAud = aud;
    let targetClubId = clubId;
    let targetNowSec = nowSec;
    let targetExpiresIn = expiresInSec;

    if (typeof userIdOrOptions === 'object') {
      targetUserId = userIdOrOptions.userId;
      targetRole = userIdOrOptions.role ?? 'player';
      targetAud = userIdOrOptions.aud ?? 'player';
      targetClubId = userIdOrOptions.clubId;
      targetNowSec = userIdOrOptions.nowSec;
      targetExpiresIn = userIdOrOptions.expiresInSec;
    } else {
      targetUserId = userIdOrOptions;
    }

    const defaultExpDuration = targetAud === 'club' ? 12 * 3600 : 15 * 60;
    const duration = targetExpiresIn ?? defaultExpDuration;

    const iat = targetNowSec ?? Math.floor(Date.now() / 1000);
    const exp = iat + duration;

    const header = { alg: 'RS256', typ: 'JWT' };
    const payload: JwtPayload = {
      sub: targetUserId,
      role: targetRole,
      aud: targetAud,
      iat,
      exp,
    };

    if (targetClubId) {
      payload.clubId = targetClubId;
    }

    const encodedHeader = Buffer.from(JSON.stringify(header)).toString(
      'base64url',
    );
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
      'base64url',
    );
    const dataToSign = `${encodedHeader}.${encodedPayload}`;

    const signer = crypto.createSign('RSA-SHA256');
    signer.update(dataToSign);
    const signature = signer.sign(this.rsaPrivateKey, 'base64url');

    return `${dataToSign}.${signature}`;
  }

  verifyAccessToken(
    token: string,
    nowSec?: number,
  ): { valid: boolean; payload?: JwtPayload; error?: string } {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return { valid: false, error: 'MALFORMED_TOKEN' };
      }

      const [encodedHeader, encodedPayload, signature] = parts;
      const dataToVerify = `${encodedHeader}.${encodedPayload}`;

      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(dataToVerify);
      const isSigValid = verifier.verify(
        this.rsaPublicKey,
        signature!,
        'base64url',
      );

      if (!isSigValid) {
        return { valid: false, error: 'INVALID_SIGNATURE' };
      }

      const payloadJson = Buffer.from(encodedPayload!, 'base64url').toString(
        'utf-8',
      );
      const payload: JwtPayload = JSON.parse(payloadJson);

      const currentSec = nowSec ?? Math.floor(Date.now() / 1000);
      if (payload.exp < currentSec) {
        return { valid: false, payload, error: 'TOKEN_EXPIRED' };
      }

      return { valid: true, payload };
    } catch {
      return { valid: false, error: 'TOKEN_VERIFICATION_FAILED' };
    }
  }
}
