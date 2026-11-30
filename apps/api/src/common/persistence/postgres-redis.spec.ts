import { ServiceUnavailableException } from '@nestjs/common';
import { PostgresService } from './postgres.service.js';
import { RedisService } from './redis.service.js';
import { LocalStatePersistenceService } from './local-state-persistence.service.js';
import { ConfigController } from '../../config-endpoint/config.controller.js';

describe('PostgresService & RedisService Persistence Layer', () => {
  it('R-HOLD-2: 200 concurrent slot holds via RedisService -> exactly 1 succeeds', async () => {
    const redis = new RedisService();
    const key = 'hold:fac_wrfc_c1:2026-12-01T18:00:00Z:2026-12-01T19:00:00Z';

    const results = await Promise.all(
      Array.from({ length: 200 }, (_, i) =>
        redis.acquireSlotHold(key, `usr_${i}`, 600),
      ),
    );

    const successes = results.filter(Boolean).length;
    expect(successes).toBe(1);
  });

  it('R-HOLD-1: releaseSlotHold enforces token ownership before freeing slot', async () => {
    const redis = new RedisService();
    const key = 'hold:fac_wrfc_c2:2026-12-01T19:00:00Z:2026-12-01T20:00:00Z';

    expect(await redis.acquireSlotHold(key, 'usr_owner', 600)).toBe(true);
    // Another player cannot release the owner's hold
    expect(await redis.releaseSlotHold(key, 'usr_intruder')).toBe(false);
    expect(await redis.acquireSlotHold(key, 'usr_intruder', 600)).toBe(false);

    // Owner releases hold -> next player can acquire
    expect(await redis.releaseSlotHold(key, 'usr_owner')).toBe(true);
    expect(await redis.acquireSlotHold(key, 'usr_next', 600)).toBe(true);
  });

  it('R-HOLD-3: extendSlotHold only extends matching holder token', async () => {
    const redis = new RedisService();
    const key = 'hold:fac_wrfc_c3:2026-12-01T20:00:00Z:2026-12-01T21:00:00Z';

    await redis.acquireSlotHold(key, 'usr_a', 600);
    expect(await redis.extendSlotHold(key, 'usr_b', 900)).toBe(false);
    expect(await redis.extendSlotHold(key, 'usr_a', 900)).toBe(true);
  });

  it('R-PAY-3 & R-AUTH-1: RedisService supports JSON idempotency cache and rate-limit counter', async () => {
    const redis = new RedisService();
    await redis.setJson('idemp:key_1', { statusCode: 201, ok: true }, 300);
    const cached = await redis.getJson<{ statusCode: number; ok: boolean }>(
      'idemp:key_1',
    );
    expect(cached).toEqual({ statusCode: 201, ok: true });

    expect(await redis.incrementRateLimit('otp:+447700900111', 60)).toBe(1);
    expect(await redis.incrementRateLimit('otp:+447700900111', 60)).toBe(2);
    expect(await redis.incrementRateLimit('otp:+447700900111', 60)).toBe(3);
  });

  it('R-HOLD-2: PostgresService identifies PostgreSQL 23P01 exclusion_violation errors', () => {
    const pg = new PostgresService();
    expect(pg.isExclusionViolation({ code: '23P01' })).toBe(true);
    expect(pg.isExclusionViolation({ cause: { code: '23P01' } })).toBe(true);
    expect(pg.isExclusionViolation({ code: '23505' })).toBe(false);
    expect(pg.isExclusionViolation(null)).toBe(false);
  });

  it('LocalStatePersistenceService hydrates from PostgresService and upserts on saveNamespace', async () => {
    const upserts: Array<{ ns: string; payload: unknown }> = [];
    const mockPostgres = {
      isConnected: () => true,
      connect: async () => true,
      loadAllStateSnapshots: async () => ({
        users: { users: [{ id: 'usr_pg_1', firstName: 'Maya' }] },
      }),
      upsertStateSnapshot: async (ns: string, payload: unknown) => {
        upserts.push({ ns, payload });
        return true;
      },
    } as unknown as PostgresService;

    const persistence = new LocalStatePersistenceService(
      { enabled: false },
      mockPostgres,
    );

    let hydratedCount = 0;
    persistence.registerHydrationHook(() => {
      hydratedCount++;
    });

    await persistence.onModuleInit();
    expect(hydratedCount).toBe(1);
    expect(
      persistence.loadNamespace<{ users: Array<{ id: string }> }>('users')
        ?.users[0]?.id,
    ).toBe('usr_pg_1');

    persistence.saveNamespace('bookings', { count: 4 });
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).toEqual({ ns: 'bookings', payload: { count: 4 } });
  });

  it('/v1/ready reports fallback in non-prod and throws 503 in production when DB/Redis disconnected', async () => {
    const pg = new PostgresService();
    const redis = new RedisService();
    const controller = new ConfigController(undefined, pg, redis);

    const devReady = await controller.ready();
    expect(devReady.status).toBe('ready');
    expect(devReady.database).toBe('local_fallback');
    expect(devReady.redis).toBe('memory_fallback');

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(controller.ready()).rejects.toThrow(
        ServiceUnavailableException,
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
