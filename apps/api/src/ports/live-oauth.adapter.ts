import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { ApiException } from '../common/api-exception.js';
import type {
  OAuthPort,
  OAuthProvider,
  OAuthVerifyHints,
  VerifiedOAuthIdentity,
} from './ports.interface.js';

interface JwkKey {
  kty: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  fetchedAt: number;
}

const JWKS_ENDPOINTS: Record<OAuthProvider, string> = {
  google: 'https://www.googleapis.com/oauth2/v3/certs',
  apple: 'https://appleid.apple.com/auth/keys',
};

const VALID_ISSUERS: Record<OAuthProvider, readonly string[]> = {
  google: ['https://accounts.google.com', 'accounts.google.com'],
  apple: ['https://appleid.apple.com'],
};

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

function decodeBase64UrlJson(segment: string): Record<string, any> {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Not a JSON object');
    }
    return parsed as Record<string, any>;
  } catch {
    throw new ApiException(
      'INVALID_OAUTH_TOKEN',
      'Malformed OAuth ID token encoding.',
      HttpStatus.UNAUTHORIZED,
    );
  }
}

@Injectable()
export class LiveOAuthJwksAdapter implements OAuthPort {
  private readonly jwksCache = new Map<OAuthProvider, JwksCacheEntry>();

  private async fetchJwks(
    provider: OAuthProvider,
    forceRefresh = false,
  ): Promise<JwkKey[]> {
    const now = Date.now();
    const cached = this.jwksCache.get(provider);
    if (!forceRefresh && cached && now - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
      return cached.keys;
    }

    const url = JWKS_ENDPOINTS[provider];
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch {
      if (cached) {
        return cached.keys;
      }
      throw new ApiException(
        'OAUTH_PROVIDER_UNAVAILABLE',
        `Unable to reach ${provider} JWKS endpoint.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!res.ok) {
      if (cached) {
        return cached.keys;
      }
      throw new ApiException(
        'OAUTH_PROVIDER_UNAVAILABLE',
        `JWKS fetch for ${provider} returned HTTP ${res.status}.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const body = (await res.json()) as { keys?: JwkKey[] };
    if (!Array.isArray(body?.keys) || body.keys.length === 0) {
      throw new ApiException(
        'OAUTH_PROVIDER_UNAVAILABLE',
        `Invalid JWKS payload received from ${provider}.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    this.jwksCache.set(provider, { keys: body.keys, fetchedAt: now });
    return body.keys;
  }

  private getAllowedAudiences(provider: OAuthProvider): string[] {
    const raw =
      provider === 'google'
        ? process.env.GOOGLE_OAUTH_CLIENT_IDS
        : process.env.APPLE_OAUTH_CLIENT_IDS;
    if (!raw) return [];
    return raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }

  async verifyIdToken(
    provider: OAuthProvider,
    idToken: string,
    hints?: OAuthVerifyHints,
  ): Promise<VerifiedOAuthIdentity> {
    if (!idToken || typeof idToken !== 'string') {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token is required.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const parts = idToken.trim().split('.');
    if (parts.length !== 3) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token must be a valid 3-part JWT.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const [headerB64, payloadB64, signatureB64] = parts as [
      string,
      string,
      string,
    ];
    const header = decodeBase64UrlJson(headerB64);
    const payload = decodeBase64UrlJson(payloadB64);

    if (header.alg !== 'RS256') {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        `Unsupported OAuth JWT algorithm: ${String(header.alg || 'none')}.`,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const kid = typeof header.kid === 'string' ? header.kid : undefined;
    if (!kid) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token header is missing key identifier (kid).',
        HttpStatus.UNAUTHORIZED,
      );
    }

    let keys = await this.fetchJwks(provider, false);
    let jwk = keys.find((k) => k.kid === kid);
    if (!jwk) {
      // Handle key rotation with one forced refresh
      keys = await this.fetchJwks(provider, true);
      jwk = keys.find((k) => k.kid === kid);
    }
    if (!jwk) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        `No matching ${provider} public key found for kid=${kid}.`,
        HttpStatus.UNAUTHORIZED,
      );
    }

    let publicKey: crypto.KeyObject;
    try {
      publicKey = crypto.createPublicKey({
        key: jwk as crypto.JsonWebKey,
        format: 'jwk',
      });
    } catch {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        `Failed to parse ${provider} JWK public key.`,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = Buffer.from(signatureB64, 'base64url');
    const signatureValid = crypto.verify(
      'RSA-SHA256',
      signingInput,
      publicKey,
      signature,
    );

    if (!signatureValid) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token signature verification failed.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const exp = Number(payload.exp);
    if (!Number.isFinite(exp) || exp <= nowSec) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token has expired.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const iss = typeof payload.iss === 'string' ? payload.iss : '';
    if (!VALID_ISSUERS[provider].includes(iss)) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        `Unexpected ${provider} token issuer.`,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const allowedAudiences = this.getAllowedAudiences(provider);
    if (allowedAudiences.length > 0) {
      const aud = payload.aud;
      const audList = Array.isArray(aud) ? aud : typeof aud === 'string' ? [aud] : [];
      const audMatched = audList.some((a) => allowedAudiences.includes(String(a)));
      if (!audMatched) {
        throw new ApiException(
          'INVALID_OAUTH_TOKEN',
          `OAuth token audience does not match configured ${provider} client IDs.`,
          HttpStatus.UNAUTHORIZED,
        );
      }
    }

    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!subject) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth ID token is missing subject (sub).',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const rawEmail =
      typeof payload.email === 'string'
        ? payload.email
        : typeof hints?.email === 'string'
          ? hints.email
          : undefined;
    const email = rawEmail ? rawEmail.trim().toLowerCase() : undefined;
    const emailVerified =
      payload.email_verified === true || payload.email_verified === 'true';

    const firstName =
      (typeof payload.given_name === 'string' && payload.given_name.trim()) ||
      (typeof hints?.firstName === 'string' && hints.firstName.trim()) ||
      undefined;
    const lastName =
      (typeof payload.family_name === 'string' && payload.family_name.trim()) ||
      (typeof hints?.lastName === 'string' && hints.lastName.trim()) ||
      undefined;
    const avatarUrl =
      typeof payload.picture === 'string' && payload.picture.trim()
        ? payload.picture.trim()
        : undefined;

    return {
      provider,
      subject,
      email,
      emailVerified,
      firstName,
      lastName,
      avatarUrl,
    };
  }
}
