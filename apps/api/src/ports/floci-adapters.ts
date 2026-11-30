import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type {
  EmailPort,
  StorageObjectResult,
  StoragePort,
} from './ports.interface.js';

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function buildSigV4Headers(params: {
  method: string;
  url: URL;
  service: 's3' | 'ses';
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  body: Buffer | string;
  extraHeaders?: Record<string, string>;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body);

  const baseHeaders: Record<string, string> = {
    host: params.url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...(params.extraHeaders ?? {}),
  };

  const sortedKeys = Object.keys(baseHeaders)
    .map((k) => k.toLowerCase())
    .sort();
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(baseHeaders)) {
    lowerHeaders[k.toLowerCase()] = v.trim();
  }

  const canonicalHeaders =
    sortedKeys.map((k) => `${k}:${lowerHeaders[k]}`).join('\n') + '\n';
  const signedHeaders = sortedKeys.join(';');

  const canonicalUri = params.url.pathname || '/';
  const canonicalQuery = params.url.searchParams.toString();
  const canonicalRequest = [
    params.method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/${params.service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, params.service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  return {
    ...baseHeaders,
    Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * S3-compatible StoragePort adapter supporting Floci (http://localhost:4566),
 * AWS S3, and Cloudflare R2 via standard AWS Signature V4 HTTP requests (ADR-0010).
 * Falls back gracefully to in-memory storage when the emulator is unreachable in dev/test.
 */
@Injectable()
export class FlociS3StorageAdapter implements StoragePort {
  private readonly endpoint: string;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly defaultBucket: string;
  private readonly forcePathStyle: boolean;
  private readonly memoryFallback = new Map<
    string,
    { body: Buffer; contentType: string }
  >();
  private bucketEnsured = new Set<string>();

  constructor() {
    this.endpoint = (
      process.env.AWS_ENDPOINT ||
      process.env.STORAGE_ENDPOINT ||
      'http://localhost:4566'
    ).replace(/\/+$/, '');
    this.region = process.env.AWS_REGION || 'eu-west-2';
    this.accessKeyId = process.env.AWS_ACCESS_KEY_ID || 'test';
    this.secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || 'test';
    this.defaultBucket = process.env.S3_BUCKET_MEDIA || 'rally-media';
    this.forcePathStyle =
      (process.env.S3_FORCE_PATH_STYLE ?? process.env.STORAGE_FORCE_PATH_STYLE ?? 'true') !==
      'false';
  }

  private isLiveS3Enabled(): boolean {
    return (
      process.env.NODE_ENV !== 'test' &&
      (process.env.STORAGE_PROVIDER ?? 's3') !== 'fake' &&
      Boolean(this.endpoint)
    );
  }

  private buildObjectUrl(bucket: string, key?: string): URL {
    const cleanKey = key ? key.replace(/^\/+/, '') : '';
    if (this.forcePathStyle) {
      return new URL(
        cleanKey
          ? `${this.endpoint}/${encodeURIComponent(bucket)}/${cleanKey}`
          : `${this.endpoint}/${encodeURIComponent(bucket)}`,
      );
    }
    const base = new URL(this.endpoint);
    base.hostname = `${bucket}.${base.hostname}`;
    base.pathname = cleanKey ? `/${cleanKey}` : '/';
    return base;
  }

  async ensureBucket(bucket = this.defaultBucket): Promise<boolean> {
    if (!this.isLiveS3Enabled()) return false;
    if (this.bucketEnsured.has(bucket)) return true;

    try {
      const url = this.buildObjectUrl(bucket);
      const headers = buildSigV4Headers({
        method: 'PUT',
        url,
        service: 's3',
        region: this.region,
        accessKeyId: this.accessKeyId,
        secretAccessKey: this.secretAccessKey,
        body: '',
      });
      const res = await fetch(url, {
        method: 'PUT',
        headers,
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok || res.status === 409) {
        this.bucketEnsured.add(bucket);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async putObject(params: {
    key: string;
    body: Buffer | string;
    contentType: string;
    bucket?: string;
  }): Promise<StorageObjectResult> {
    const bucket = params.bucket || this.defaultBucket;
    const buf = Buffer.isBuffer(params.body)
      ? params.body
      : Buffer.from(params.body, 'utf8');
    const url = this.buildObjectUrl(bucket, params.key);

    // Always mirror into memory cache so reads work even if emulator restarts
    this.memoryFallback.set(`${bucket}/${params.key}`, {
      body: buf,
      contentType: params.contentType,
    });

    if (this.isLiveS3Enabled()) {
      try {
        await this.ensureBucket(bucket);
        const headers = buildSigV4Headers({
          method: 'PUT',
          url,
          service: 's3',
          region: this.region,
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
          body: buf,
          extraHeaders: {
            'content-type': params.contentType,
          },
        });
        const res = await fetch(url, {
          method: 'PUT',
          headers,
          body: new Uint8Array(buf),
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) {
          return {
            key: params.key,
            url: url.toString(),
            contentType: params.contentType,
            etag: res.headers.get('etag') ?? undefined,
            backend: 's3',
          };
        }
      } catch {
        // Fall through to memory storage
      }
    }

    return {
      key: params.key,
      url: url.toString(),
      contentType: params.contentType,
      backend: 'memory',
    };
  }

  async getObject(params: {
    key: string;
    bucket?: string;
  }): Promise<{ body: Buffer; contentType: string } | null> {
    const bucket = params.bucket || this.defaultBucket;
    if (this.isLiveS3Enabled()) {
      try {
        const url = this.buildObjectUrl(bucket, params.key);
        const headers = buildSigV4Headers({
          method: 'GET',
          url,
          service: 's3',
          region: this.region,
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
          body: '',
        });
        const res = await fetch(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) {
          const arr = new Uint8Array(await res.arrayBuffer());
          return {
            body: Buffer.from(arr),
            contentType:
              res.headers.get('content-type') || 'application/octet-stream',
          };
        }
      } catch {
        // Fall back to memory cache
      }
    }
    return this.memoryFallback.get(`${bucket}/${params.key}`) ?? null;
  }

  async deleteObject(params: { key: string; bucket?: string }): Promise<void> {
    const bucket = params.bucket || this.defaultBucket;
    this.memoryFallback.delete(`${bucket}/${params.key}`);
    if (this.isLiveS3Enabled()) {
      try {
        const url = this.buildObjectUrl(bucket, params.key);
        const headers = buildSigV4Headers({
          method: 'DELETE',
          url,
          service: 's3',
          region: this.region,
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
          body: '',
        });
        await fetch(url, {
          method: 'DELETE',
          headers,
          signal: AbortSignal.timeout(1500),
        });
      } catch {
        // Ignore emulator offline
      }
    }
  }

  async healthCheck(): Promise<{
    provider: 's3' | 'fake';
    endpoint?: string;
    bucket: string;
    reachable: boolean;
  }> {
    if (!this.isLiveS3Enabled()) {
      return {
        provider: 'fake',
        endpoint: this.endpoint,
        bucket: this.defaultBucket,
        reachable: false,
      };
    }
    const reachable = await this.ensureBucket(this.defaultBucket);
    return {
      provider: 's3',
      endpoint: this.endpoint,
      bucket: this.defaultBucket,
      reachable,
    };
  }
}

/**
 * SES EmailPort adapter targeting Floci (:4566) or AWS SES in production,
 * while recording sent emails in-memory for tests and diagnostics.
 */
@Injectable()
export class FlociSesEmailAdapter implements EmailPort {
  public sentEmails: Array<{ to: string; subject: string; html: string }> = [];
  private readonly endpoint: string;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly fromEmail: string;

  constructor() {
    this.endpoint = (
      process.env.AWS_ENDPOINT ||
      process.env.SES_ENDPOINT ||
      'http://localhost:4566'
    ).replace(/\/+$/, '');
    this.region = process.env.AWS_REGION || 'eu-west-2';
    this.accessKeyId = process.env.AWS_ACCESS_KEY_ID || 'test';
    this.secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || 'test';
    this.fromEmail = process.env.EMAIL_FROM || 'noreply@rally.uk';
  }

  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    this.sentEmails.push({ to, subject, html });

    if (
      process.env.NODE_ENV === 'test' ||
      (process.env.EMAIL_PROVIDER ?? 'ses') === 'fake'
    ) {
      return;
    }

    try {
      const form = new URLSearchParams({
        Action: 'SendEmail',
        Version: '2010-12-01',
        Source: this.fromEmail,
        'Destination.ToAddresses.member.1': to,
        'Message.Subject.Data': subject,
        'Message.Body.Html.Data': html,
      });
      const bodyStr = form.toString();
      const url = new URL(`${this.endpoint}/`);
      const headers = buildSigV4Headers({
        method: 'POST',
        url,
        service: 'ses',
        region: this.region,
        accessKeyId: this.accessKeyId,
        secretAccessKey: this.secretAccessKey,
        body: bodyStr,
        extraHeaders: {
          'content-type': 'application/x-www-form-urlencoded',
        },
      });
      await fetch(url, {
        method: 'POST',
        headers,
        body: bodyStr,
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      // Floci / SES offline — email already recorded in sentEmails
    }
  }
}
