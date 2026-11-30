import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import {
  OtpPort,
  OAuthPort,
  OAuthProvider,
  OAuthVerifyHints,
  VerifiedOAuthIdentity,
  PushPort,
  EmailPort,
  SmsPort,
  PaymentsPort,
  PushNotificationPayload,
} from './ports.interface.js';

@Injectable()
export class FakeOtpAdapter implements OtpPort {
  private sentCodes = new Map<string, string>();

  async sendVerificationCode(
    phone: string,
  ): Promise<{ success: boolean; cooldownSeconds: number }> {
    const code = '123456';
    this.sentCodes.set(phone, code);
    return { success: true, cooldownSeconds: 30 };
  }

  async verifyCode(phone: string, code: string): Promise<boolean> {
    const stored = this.sentCodes.get(phone) || '123456';
    return code === stored;
  }

  getLastCode(phone: string): string | undefined {
    return this.sentCodes.get(phone);
  }
}

@Injectable()
export class FakePushAdapter implements PushPort {
  public sentPushes: PushNotificationPayload[] = [];

  async sendPush(notification: PushNotificationPayload): Promise<void> {
    this.sentPushes.push(notification);
  }
}

@Injectable()
export class FakeEmailAdapter implements EmailPort {
  public sentEmails: Array<{ to: string; subject: string; html: string }> = [];

  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    this.sentEmails.push({ to, subject, html });
  }
}

@Injectable()
export class FakeSmsAdapter implements SmsPort {
  public sentSms: Array<{ to: string; body: string }> = [];

  async sendSms(to: string, body: string): Promise<void> {
    this.sentSms.push({ to, body });
  }
}

@Injectable()
export class FakePaymentsAdapter implements PaymentsPort {
  public charges: any[] = [];
  public refunds: any[] = [];

  async createDirectCharge(params: any): Promise<{
    paymentIntentId: string;
    clientSecret: string;
    status: string;
  }> {
    const piId = `pi_fake_${Date.now()}_${this.charges.length + 1}`;
    this.charges.push({ ...params, piId });
    return {
      paymentIntentId: piId,
      clientSecret: `${piId}_secret_test`,
      status: 'requires_capture',
    };
  }

  async createRefund(
    params: any,
  ): Promise<{ refundId: string; status: string }> {
    const refId = `re_fake_${Date.now()}_${this.refunds.length + 1}`;
    this.refunds.push({ ...params, refId });
    return {
      refundId: refId,
      status: 'succeeded',
    };
  }
}

@Injectable()
export class FakeOAuthAdapter implements OAuthPort {
  async verifyIdToken(
    provider: OAuthProvider,
    idToken: string,
    hints?: OAuthVerifyHints,
  ): Promise<VerifiedOAuthIdentity> {
    const token = typeof idToken === 'string' ? idToken.trim() : '';
    if (
      !token ||
      token === 'invalid_token' ||
      token.toLowerCase().startsWith('invalid_') ||
      token.toLowerCase() === 'invalid'
    ) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'Invalid OAuth ID token.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // 1. Structured dev tokens: dev_google_<email_or_sub> / dev_apple_<email_or_sub>
    const devMatch = token.match(/^dev_(google|apple)[_:](.+)$/i);
    if (devMatch) {
      const tokenProvider = devMatch[1]!.toLowerCase() as OAuthProvider;
      const ident = devMatch[2]!.trim();
      if (tokenProvider !== provider) {
        throw new ApiException(
          'INVALID_OAUTH_TOKEN',
          `Token provider '${tokenProvider}' does not match endpoint '${provider}'.`,
          HttpStatus.UNAUTHORIZED,
        );
      }
      if (!ident) {
        throw new ApiException(
          'INVALID_OAUTH_TOKEN',
          'Empty identity in dev OAuth token.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const isEmail = ident.includes('@');
      const email = isEmail
        ? ident.toLowerCase()
        : hints?.email?.trim().toLowerCase();
      const subject = isEmail ? `${provider}_sub_${ident.toLowerCase()}` : ident;

      return {
        provider,
        subject,
        email,
        emailVerified: Boolean(email),
        firstName: hints?.firstName?.trim() || undefined,
        lastName: hints?.lastName?.trim() || undefined,
      };
    }

    // 2. JSON-encoded payload tokens (raw JSON, dev_json_<base64url>, or 3-part unsigned/dev JWT)
    let payload: Record<string, any> | null = null;
    if (token.startsWith('{') && token.endsWith('}')) {
      try {
        payload = JSON.parse(token) as Record<string, any>;
      } catch {
        payload = null;
      }
    } else if (token.startsWith('dev_json_')) {
      try {
        const decoded = Buffer.from(token.slice('dev_json_'.length), 'base64url').toString('utf8');
        payload = JSON.parse(decoded) as Record<string, any>;
      } catch {
        payload = null;
      }
    } else if (token.split('.').length === 3) {
      try {
        const decoded = Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8');
        payload = JSON.parse(decoded) as Record<string, any>;
      } catch {
        payload = null;
      }
    }

    if (!payload || typeof payload !== 'object') {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'Unrecognized OAuth ID token format.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (
      payload.provider &&
      String(payload.provider).toLowerCase() !== provider
    ) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        `Token provider '${String(payload.provider)}' does not match endpoint '${provider}'.`,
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
    const subject =
      (typeof payload.sub === 'string' && payload.sub.trim()) ||
      (typeof payload.subject === 'string' && payload.subject.trim()) ||
      (email ? `${provider}_sub_${email}` : '');

    if (!subject) {
      throw new ApiException(
        'INVALID_OAUTH_TOKEN',
        'OAuth token payload must contain sub, subject, or email.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const emailVerified =
      payload.email_verified !== undefined
        ? payload.email_verified === true || payload.email_verified === 'true'
        : payload.emailVerified !== undefined
          ? Boolean(payload.emailVerified)
          : Boolean(email);

    const firstName =
      (typeof payload.given_name === 'string' && payload.given_name.trim()) ||
      (typeof payload.firstName === 'string' && payload.firstName.trim()) ||
      (typeof hints?.firstName === 'string' && hints.firstName.trim()) ||
      undefined;
    const lastName =
      (typeof payload.family_name === 'string' && payload.family_name.trim()) ||
      (typeof payload.lastName === 'string' && payload.lastName.trim()) ||
      (typeof hints?.lastName === 'string' && hints.lastName.trim()) ||
      undefined;
    const avatarUrl =
      (typeof payload.picture === 'string' && payload.picture.trim()) ||
      (typeof payload.avatarUrl === 'string' && payload.avatarUrl.trim()) ||
      undefined;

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
