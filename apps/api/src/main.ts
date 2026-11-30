import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { validateEnv } from './config/env.js';
import { StructuredLogger } from './common/logger.js';
import { MatchmakingService } from './games/matchmaking.service.js';
import { OpsService } from './ops/ops.service.js';
import { STORAGE_PORT, type StoragePort } from './ports/ports.interface.js';

async function bootstrap() {
  const env = validateEnv();
  const logger = new StructuredLogger();

  const app = await NestFactory.create(AppModule, {
    logger,
  });

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type,Accept,Authorization,Idempotency-Key,stripe-signature',
  });

  if (env.NODE_ENV !== 'test') {
    const matchmaking = app.get(MatchmakingService);
    const ops = app.get(OpsService);
    matchmaking.seedDemoGamesForDev();
    ops.seedDevDemoData();
    const storage = app.get<StoragePort>(STORAGE_PORT);
    const storageHealth = await storage.healthCheck();
    logger.log(
      `Storage adapter (${storageHealth.provider} @ ${storageHealth.endpoint}): ${
        storageHealth.reachable ? 'connected to Floci/S3' : 'in-memory fallback active'
      }`,
    );
  }

  await app.listen(env.PORT, '0.0.0.0');
  logger.log(`Rally API running on port ${env.PORT} in ${env.NODE_ENV} mode`);
}

void bootstrap();
