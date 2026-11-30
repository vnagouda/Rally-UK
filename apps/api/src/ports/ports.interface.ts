export interface OtpPort {
  sendVerificationCode(
    phone: string,
  ): Promise<{ success: boolean; cooldownSeconds: number }>;
  verifyCode(phone: string, code: string): Promise<boolean>;
  getLastCode?(phone: string): string | undefined;
}

export type OAuthProvider = 'google' | 'apple';

export interface OAuthVerifyHints {
  firstName?: string;
  lastName?: string;
  email?: string;
}

export interface VerifiedOAuthIdentity {
  provider: OAuthProvider;
  subject: string;
  email?: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
}

export interface OAuthPort {
  verifyIdToken(
    provider: OAuthProvider,
    idToken: string,
    hints?: OAuthVerifyHints,
  ): Promise<VerifiedOAuthIdentity>;
}

export interface PushNotificationPayload {
  to: string;
  title: string;
  body: string;
  data?: Record<string, any>;
}

export interface PushPort {
  sendPush(notification: PushNotificationPayload): Promise<void>;
}

export interface EmailPort {
  sendEmail(to: string, subject: string, html: string): Promise<void>;
}

export interface SmsPort {
  sendSms(to: string, body: string): Promise<void>;
}

export interface StorageObjectResult {
  key: string;
  url: string;
  contentType: string;
  etag?: string;
  backend: 's3' | 'memory';
}

export interface StoragePort {
  ensureBucket(bucket?: string): Promise<boolean>;
  putObject(params: {
    key: string;
    body: Buffer | string;
    contentType: string;
    bucket?: string;
  }): Promise<StorageObjectResult>;
  getObject(params: {
    key: string;
    bucket?: string;
  }): Promise<{ body: Buffer; contentType: string } | null>;
  deleteObject(params: { key: string; bucket?: string }): Promise<void>;
  healthCheck(): Promise<{
    provider: 's3' | 'fake';
    endpoint?: string;
    bucket: string;
    reachable: boolean;
  }>;
}

export interface PaymentsPort {
  createDirectCharge(params: {
    clubStripeAccountId: string;
    amountPence: number;
    currency: string;
    customerId?: string;
    idempotencyKey: string;
  }): Promise<{
    paymentIntentId: string;
    clientSecret: string;
    status: string;
  }>;

  createRefund(params: {
    clubStripeAccountId: string;
    paymentIntentId: string;
    amountPence: number;
    reason?: string;
  }): Promise<{ refundId: string; status: string }>;
}

export const OTP_PORT = 'OTP_PORT';
export const OAUTH_PORT = 'OAUTH_PORT';
export const PUSH_PORT = 'PUSH_PORT';
export const EMAIL_PORT = 'EMAIL_PORT';
export const SMS_PORT = 'SMS_PORT';
export const PAYMENTS_PORT = 'PAYMENTS_PORT';
export const STORAGE_PORT = 'STORAGE_PORT';
