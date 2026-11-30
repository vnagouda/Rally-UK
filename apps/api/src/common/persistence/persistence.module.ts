import { Global, Module } from '@nestjs/common';
import { LocalStatePersistenceService } from './local-state-persistence.service.js';
import { PostgresService } from './postgres.service.js';
import { RedisService } from './redis.service.js';

@Global()
@Module({
  providers: [PostgresService, RedisService, LocalStatePersistenceService],
  exports: [PostgresService, RedisService, LocalStatePersistenceService],
})
export class PersistenceModule {}
