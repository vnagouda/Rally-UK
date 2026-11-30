/**
 * Hexagonal Vendor Port Interfaces & In-Memory Fake Adapters
 * Spec: ADR-0010, ADR-0007, Spec §8.1, Request R4
 */

import crypto from "node:crypto";

export abstract class OtpPort {
  abstract sendOtp(phone: string): Promise<{ success: boolean; cooldownSeconds: number }>;
  abstract verifyOtp(phone: string, code: string): Promise<{ success: boolean; reason?: string; attemptsRemaining?: number }>;
  abstract getLastCode(phone: string): string | undefined;
  abstract reset(): void;
}

export class FakeOtpAdapter implements OtpPort {
  private codes = new Map<string, { code: string; expiresAt: number; attempts: number }>();
  private sendHistory = new Map<string, number[]>(); // timestamps
  private lockouts = new Map<string, number>(); // locked until timestamp

  defaultCode = "123456";
  cooldownSeconds = 30;
  maxSendsPerHour = 5;
  maxFailedAttempts = 5;
  lockoutMinutes = 15;

  async sendOtp(phone: string): Promise<{ success: boolean; cooldownSeconds: number }> {
    const now = Date.now();

    // Check lockout
    const lockoutUntil = this.lockouts.get(phone);
    if (lockoutUntil && now < lockoutUntil) {
      throw new Error("RATE_LIMITED: Phone number is temporarily locked out.");
    }

    // Check rate limit: max 5 per hour
    const history = this.sendHistory.get(phone) || [];
    const recentSends = history.filter((t) => now - t < 60 * 60 * 1000);
    if (recentSends.length >= this.maxSendsPerHour) {
      throw new Error("RATE_LIMITED: Maximum OTP requests exceeded (5 per hour).");
    }

    // Check cooldown from last send
    if (history.length > 0) {
      const lastSend = history[history.length - 1]!;
      if (now - lastSend < this.cooldownSeconds * 1000) {
        // Cooldown active
      }
    }

    recentSends.push(now);
    this.sendHistory.set(phone, recentSends);

    // Store OTP code (expires in 10 minutes)
    this.codes.set(phone, {
      code: this.defaultCode,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
    });

    return {
      success: true,
      cooldownSeconds: this.cooldownSeconds,
    };
  }

  async verifyOtp(
    phone: string,
    code: string
  ): Promise<{ success: boolean; reason?: string; attemptsRemaining?: number }> {
    const now = Date.now();

    const lockoutUntil = this.lockouts.get(phone);
    if (lockoutUntil && now < lockoutUntil) {
      return {
        success: false,
        reason: "LOCKED_OUT",
        attemptsRemaining: 0,
      };
    }

    const record = this.codes.get(phone);
    if (!record) {
      return { success: false, reason: "NO_OTP_REQUESTED", attemptsRemaining: 0 };
    }

    if (now > record.expiresAt) {
      return { success: false, reason: "EXPIRED", attemptsRemaining: 0 };
    }

    if (record.code !== code) {
      record.attempts += 1;
      const remaining = Math.max(0, this.maxFailedAttempts - record.attempts);
      if (record.attempts >= this.maxFailedAttempts) {
        this.lockouts.set(phone, now + this.lockoutMinutes * 60 * 1000);
        return { success: false, reason: "LOCKED_OUT", attemptsRemaining: 0 };
      }
      return { success: false, reason: "INVALID_CODE", attemptsRemaining: remaining };
    }

    // Success - consume code
    this.codes.delete(phone);
    return { success: true };
  }

  getLastCode(phone: string): string | undefined {
    return this.codes.get(phone)?.code;
  }

  reset(): void {
    this.codes.clear();
    this.sendHistory.clear();
    this.lockouts.clear();
  }
}

export abstract class SmsPort {
  abstract sendSms(to: string, body: string): Promise<{ id: string; success: boolean }>;
  abstract getSentMessages(to?: string): Array<{ to: string; body: string; timestamp: number }>;
  abstract reset(): void;
}

export class FakeSmsAdapter implements SmsPort {
  private sent: Array<{ to: string; body: string; timestamp: number }> = [];

  async sendSms(to: string, body: string): Promise<{ id: string; success: boolean }> {
    const id = `sms_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    this.sent.push({ to, body, timestamp: Date.now() });
    return { id, success: true };
  }

  getSentMessages(to?: string): Array<{ to: string; body: string; timestamp: number }> {
    if (!to) return [...this.sent];
    return this.sent.filter((s) => s.to === to);
  }

  reset(): void {
    this.sent = [];
  }
}

export abstract class PushPort {
  abstract sendPush(token: string, payload: { title: string; body: string; data?: any }): Promise<{ success: boolean }>;
  abstract getSentPushes(token?: string): Array<{ token: string; payload: any; timestamp: number }>;
  abstract reset(): void;
}

export class FakePushAdapter implements PushPort {
  private sent: Array<{ token: string; payload: any; timestamp: number }> = [];

  async sendPush(token: string, payload: { title: string; body: string; data?: any }): Promise<{ success: boolean }> {
    this.sent.push({ token, payload, timestamp: Date.now() });
    return { success: true };
  }

  getSentPushes(token?: string): Array<{ token: string; payload: any; timestamp: number }> {
    if (!token) return [...this.sent];
    return this.sent.filter((p) => p.token === token);
  }

  reset(): void {
    this.sent = [];
  }
}

export abstract class PaymentsPort {
  abstract createPaymentIntent(params: {
    amountPence: number;
    currency: string;
    clubAccountId: string;
    metadata: Record<string, string>;
    idempotencyKey?: string;
  }): Promise<{ id: string; clientSecret: string; status: string; amountPence: number }>;

  abstract refund(params: {
    paymentIntentId: string;
    amountPence?: number;
    reason?: string;
    idempotencyKey?: string;
  }): Promise<{ id: string; status: string; amountRefundedPence: number }>;

  abstract createAccountLink?(clubAccountId: string, returnUrl?: string): Promise<{ url: string }>;
  abstract getAccount?(clubAccountId: string): Promise<{
    connected: boolean;
    stripeAccountId: string;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
    detailsSubmitted: boolean;
  }>;

  abstract reset(): void;
}

export class FakePaymentsAdapter implements PaymentsPort {
  private intents = new Map<string, { id: string; amountPence: number; status: string; refundedPence: number; metadata: any }>();
  private idempotencyStore = new Map<string, any>();
  public accounts = new Map<
    string,
    {
      connected: boolean;
      stripeAccountId: string;
      chargesEnabled: boolean;
      payoutsEnabled: boolean;
      detailsSubmitted: boolean;
    }
  >();

  constructor() {
    this.accounts.set("acct_wrfc", {
      connected: true,
      stripeAccountId: "acct_wrfc",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
  }

  async createAccountLink(clubAccountId: string, returnUrl?: string): Promise<{ url: string }> {
    return { url: `https://connect.stripe.com/setup/s/link_${clubAccountId}` };
  }

  async getAccount(clubAccountId: string): Promise<{
    connected: boolean;
    stripeAccountId: string;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
    detailsSubmitted: boolean;
  }> {
    const acct = this.accounts.get(clubAccountId);
    if (!acct) {
      return {
        connected: false,
        stripeAccountId: clubAccountId,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
      };
    }
    return acct;
  }

  generateWebhookSignature(payload: string, secret = "whsec_test", timestamp?: number): string {
    const ts = timestamp !== undefined ? timestamp : Math.floor(Date.now() / 1000);
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${ts}.${payload}`)
      .digest("hex");
    return `t=${ts},v1=${signature}`;
  }

  async createPaymentIntent(params: {
    amountPence: number;
    currency: string;
    clubAccountId: string;
    metadata: Record<string, string>;
    idempotencyKey?: string;
  }): Promise<{ id: string; clientSecret: string; status: string; amountPence: number }> {
    if (params.idempotencyKey && this.idempotencyStore.has(params.idempotencyKey)) {
      return this.idempotencyStore.get(params.idempotencyKey);
    }

    const id = `pi_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const result = {
      id,
      clientSecret: `${id}_secret_${Math.random().toString(36).substring(7)}`,
      status: "succeeded",
      amountPence: params.amountPence,
    };

    this.intents.set(id, {
      id,
      amountPence: params.amountPence,
      status: "succeeded",
      refundedPence: 0,
      metadata: params.metadata,
    });

    if (params.idempotencyKey) {
      this.idempotencyStore.set(params.idempotencyKey, result);
    }

    return result;
  }

  async refund(params: {
    paymentIntentId: string;
    amountPence?: number;
    reason?: string;
    idempotencyKey?: string;
  }): Promise<{ id: string; status: string; amountRefundedPence: number }> {
    if (params.idempotencyKey && this.idempotencyStore.has(params.idempotencyKey)) {
      return this.idempotencyStore.get(params.idempotencyKey);
    }

    const intent = this.intents.get(params.paymentIntentId);
    const amount = params.amountPence ?? (intent ? intent.amountPence - intent.refundedPence : 0);

    if (intent) {
      intent.refundedPence += amount;
      if (intent.refundedPence >= intent.amountPence) {
        intent.status = "refunded";
      } else {
        intent.status = "partially_refunded";
      }
    }

    const refundId = `re_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const result = {
      id: refundId,
      status: "succeeded",
      amountRefundedPence: amount,
    };

    if (params.idempotencyKey) {
      this.idempotencyStore.set(params.idempotencyKey, result);
    }

    return result;
  }

  reset(): void {
    this.intents.clear();
    this.idempotencyStore.clear();
    this.accounts.clear();
    this.accounts.set("acct_wrfc", {
      connected: true,
      stripeAccountId: "acct_wrfc",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
  }
}
