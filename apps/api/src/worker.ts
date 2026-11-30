import { validateEnv } from './config/env.js';
import { StructuredLogger } from './common/logger.js';
import { PostgresService } from './common/persistence/postgres.service.js';
import { RedisService } from './common/persistence/redis.service.js';

async function bootstrapWorker() {
  const env = validateEnv();
  const logger = new StructuredLogger();
  const postgres = new PostgresService();
  const redis = new RedisService();

  const [pgConnected, redisConnected] = await Promise.all([
    postgres.connect(),
    redis.connect(),
  ]);

  logger.log('Rally Background Worker started', {
    env: env.NODE_ENV,
    postgresConnected: pgConnected,
    redisConnected,
  });

  // Periodic maintenance heartbeat (stale hold cleanup / health telemetry)
  const interval = setInterval(async () => {
    const [dbHealth, redisHealth] = await Promise.all([
      postgres.healthCheck(),
      redis.healthCheck(),
    ]);
    logger.log('Worker heartbeat', {
      database: dbHealth.provider,
      databaseConnected: dbHealth.connected,
      redis: redisHealth.provider,
      redisConnected: redisHealth.connected,
    });
  }, 60_000);

  if (typeof interval.unref === 'function') {
    interval.unref();
  }

  const shutdown = async (signal: string) => {
    logger.log(`Worker ${signal} received, shutting down gracefully...`);
    clearInterval(interval);
    await Promise.all([
      postgres.onModuleDestroy(),
      redis.onModuleDestroy(),
    ]);
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrapWorker();
