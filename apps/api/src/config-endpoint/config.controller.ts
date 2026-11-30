import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { STORAGE_PORT, type StoragePort } from '../ports/ports.interface.js';
import { PostgresService } from '../common/persistence/postgres.service.js';
import { RedisService } from '../common/persistence/redis.service.js';

@Controller('v1')
export class ConfigController {
  constructor(
    @Optional() @Inject(STORAGE_PORT) private readonly storagePort?: StoragePort,
    @Optional() private readonly postgres?: PostgresService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  @Get('health')
  @HttpCode(HttpStatus.OK)
  async health() {
    const [storage, db, cache] = await Promise.all([
      this.storagePort
        ? this.storagePort.healthCheck()
        : Promise.resolve({
            provider: 'fake',
            bucket: 'rally-media',
            reachable: false,
          }),
      this.postgres
        ? this.postgres.healthCheck()
        : Promise.resolve({ provider: 'local' as const, connected: false }),
      this.redis
        ? this.redis.healthCheck()
        : Promise.resolve({ provider: 'memory' as const, connected: false }),
    ]);

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: db,
      redis: cache,
      storage,
    };
  }

  @Get('ready')
  @HttpCode(HttpStatus.OK)
  async ready() {
    const [storage, db, cache] = await Promise.all([
      this.storagePort
        ? this.storagePort.healthCheck()
        : Promise.resolve({
            provider: 'fake',
            bucket: 'rally-media',
            reachable: false,
          }),
      this.postgres
        ? this.postgres.healthCheck()
        : Promise.resolve({ provider: 'local' as const, connected: false }),
      this.redis
        ? this.redis.healthCheck()
        : Promise.resolve({ provider: 'memory' as const, connected: false }),
    ]);

    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && (!db.connected || !cache.connected)) {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: db.connected ? 'connected' : 'disconnected',
        redis: cache.connected ? 'connected' : 'disconnected',
        storage,
      });
    }

    return {
      status: 'ready',
      database: db.connected ? 'connected' : 'local_fallback',
      redis: cache.connected ? 'connected' : 'memory_fallback',
      databaseDetails: db,
      redisDetails: cache,
      storage,
    };
  }

  @Get('config')
  @HttpCode(HttpStatus.OK)
  getConfig() {
    return {
      min_supported_version: process.env.MIN_SUPPORTED_VERSION || '1.0.0',
      events_enabled: process.env.EVENTS_ENABLED === 'true',
      maintenance: process.env.MAINTENANCE_MODE === 'true',
      privacy_policy_url: 'https://rallybadminton.co.uk/privacy',
      terms_url: 'https://rallybadminton.co.uk/terms',
    };
  }
}
