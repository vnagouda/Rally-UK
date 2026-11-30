import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpStatus,
  Optional,
} from '@nestjs/common';
import { Observable, from, of } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import crypto from 'node:crypto';
import { ApiException } from './api-exception.js';
import { RedisService } from './persistence/redis.service.js';

interface CachedResponse {
  bodyHash: string;
  statusCode: number;
  data: any;
  headers: Record<string, string>;
}

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private cache = new Map<string, CachedResponse>();

  constructor(
    @Optional() private readonly redisService?: RedisService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const httpCtx = context.switchToHttp();
    const req = httpCtx.getRequest<Request>();
    const res = httpCtx.getResponse<Response>();

    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;

    if (!idempotencyKey || req.method === 'GET' || req.method === 'HEAD') {
      return next.handle();
    }

    const bodyString = JSON.stringify(req.body || {});
    const bodyHash = crypto
      .createHash('sha256')
      .update(bodyString)
      .digest('hex');

    const checkCached = (cached: CachedResponse | null | undefined) => {
      if (!cached) return null;
      if (cached.bodyHash !== bodyHash) {
        throw new ApiException(
          'IDEMPOTENCY_MISMATCH',
          'Idempotency-Key collision with different request payload (Spec §8.1, R-PAY-3)',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      res.setHeader('X-Cache-Lookup', 'HIT');
      res.status(cached.statusCode);
      return of(cached.data);
    };

    const localHit = checkCached(this.cache.get(idempotencyKey));
    if (localHit) {
      return localHit;
    }

    const redisKey = `idemp:${idempotencyKey}`;

    const executeAndCache = () =>
      next.handle().pipe(
        tap((data) => {
          const statusCode = res.statusCode || HttpStatus.OK;
          const entry: CachedResponse = {
            bodyHash,
            statusCode,
            data,
            headers: {},
          };
          this.cache.set(idempotencyKey, entry);
          if (this.redisService?.isConnected()) {
            void this.redisService.setJson(
              redisKey,
              entry,
              IDEMPOTENCY_TTL_SECONDS,
            );
          }
        }),
      );

    if (this.redisService?.isConnected()) {
      return from(this.redisService.getJson<CachedResponse>(redisKey)).pipe(
        switchMap((remoteCached) => {
          const remoteHit = checkCached(remoteCached);
          if (remoteHit) {
            this.cache.set(idempotencyKey, remoteCached!);
            return remoteHit;
          }
          return executeAndCache();
        }),
      );
    }

    return executeAndCache();
  }
}
