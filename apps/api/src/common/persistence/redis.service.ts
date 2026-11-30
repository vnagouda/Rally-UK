import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

export interface RedisHealthStatus {
  provider: 'redis' | 'memory';
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const RELEASE_IF_MATCH_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
else
  return 0
end
`;

const EXTEND_IF_MATCH_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("EXPIRE", KEYS[1], ARGV[2])
else
  return 0
end
`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis | null = null;
  private connected = false;
  private readonly mode: 'auto' | 'redis' | 'memory';
  private readonly redisUrl: string;
  private readonly memoryStore = new Map<string, MemoryEntry>();

  constructor() {
    const rawMode = (process.env.REDIS_MODE || 'auto').toLowerCase();
    this.mode = rawMode === 'redis' || rawMode === 'memory' ? rawMode : 'auto';
    this.redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  }

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async connect(): Promise<boolean> {
    if (this.connected && this.client) return true;

    const isTestEnv = process.env.NODE_ENV === 'test';
    if (this.mode === 'memory' || (isTestEnv && this.mode !== 'redis')) {
      this.connected = false;
      return false;
    }

    try {
      const client = new Redis(this.redisUrl, {
        lazyConnect: true,
        connectTimeout: Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 2_000),
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
        enableOfflineQueue: false,
      });

      client.on('error', () => {
        this.connected = false;
      });
      client.on('end', () => {
        this.connected = false;
      });

      await client.connect();
      await client.ping();

      this.client = client;
      this.connected = true;
      return true;
    } catch {
      this.connected = false;
      if (this.client) {
        try {
          this.client.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.client = null;
      }
      if (this.mode === 'redis' && process.env.NODE_ENV === 'production') {
        throw new Error(
          'RedisService: Failed to connect to Redis in production mode (REDIS_MODE=redis)',
        );
      }
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected && this.client !== null;
  }

  private pruneExpiredMemoryKey(key: string): void {
    const existing = this.memoryStore.get(key);
    if (existing && existing.expiresAt <= Date.now()) {
      this.memoryStore.delete(key);
    }
  }

  /**
   * Atomic slot hold fast-path (R-HOLD-1 / R-HOLD-2).
   * Redis: SET key token EX ttlSeconds NX.
   */
  async acquireSlotHold(
    key: string,
    token: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    if (this.client && this.connected) {
      try {
        const result = await this.client.set(
          key,
          token,
          'EX',
          ttlSeconds,
          'NX',
        );
        return result === 'OK';
      } catch {
        // Fall through to memory fallback if Redis hiccups
      }
    }

    this.pruneExpiredMemoryKey(key);
    if (this.memoryStore.has(key)) {
      return false;
    }
    this.memoryStore.set(key, {
      value: token,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  /**
   * Safe compare-and-delete hold release so one player cannot evict another's hold.
   */
  async releaseSlotHold(key: string, expectedToken: string): Promise<boolean> {
    if (this.client && this.connected) {
      try {
        const res = await this.client.eval(
          RELEASE_IF_MATCH_LUA,
          1,
          key,
          expectedToken,
        );
        return Number(res) === 1;
      } catch {
        // Fall through
      }
    }

    this.pruneExpiredMemoryKey(key);
    const existing = this.memoryStore.get(key);
    if (!existing || existing.value !== expectedToken) {
      return false;
    }
    this.memoryStore.delete(key);
    return true;
  }

  /**
   * Safe compare-and-extend hold TTL (e.g. 1x +5 min extension during checkout).
   */
  async extendSlotHold(
    key: string,
    expectedToken: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    if (this.client && this.connected) {
      try {
        const res = await this.client.eval(
          EXTEND_IF_MATCH_LUA,
          1,
          key,
          expectedToken,
          String(ttlSeconds),
        );
        return Number(res) === 1;
      } catch {
        // Fall through
      }
    }

    this.pruneExpiredMemoryKey(key);
    const existing = this.memoryStore.get(key);
    if (!existing || existing.value !== expectedToken) {
      return false;
    }
    this.memoryStore.set(key, {
      value: existing.value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (this.client && this.connected) {
      try {
        const raw = await this.client.get(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
      } catch {
        // Fall through
      }
    }

    this.pruneExpiredMemoryKey(key);
    const existing = this.memoryStore.get(key);
    if (!existing) return null;
    try {
      return JSON.parse(existing.value) as T;
    } catch {
      return null;
    }
  }

  async setJson(
    key: string,
    value: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.client && this.connected) {
      try {
        await this.client.set(key, serialized, 'EX', ttlSeconds);
        return;
      } catch {
        // Fall through
      }
    }

    this.memoryStore.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async incrementRateLimit(
    key: string,
    windowSeconds: number,
  ): Promise<number> {
    if (this.client && this.connected) {
      try {
        const count = await this.client.incr(key);
        if (count === 1) {
          await this.client.expire(key, windowSeconds);
        }
        return count;
      } catch {
        // Fall through
      }
    }

    this.pruneExpiredMemoryKey(key);
    const existing = this.memoryStore.get(key);
    const next = existing ? Number(existing.value) + 1 : 1;
    const expiresAt = existing
      ? existing.expiresAt
      : Date.now() + windowSeconds * 1000;
    this.memoryStore.set(key, {
      value: String(next),
      expiresAt,
    });
    return next;
  }

  async healthCheck(): Promise<RedisHealthStatus> {
    if (!this.client || !this.connected) {
      return {
        provider: 'memory',
        connected: false,
      };
    }
    const start = Date.now();
    try {
      await this.client.ping();
      return {
        provider: 'redis',
        connected: true,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      this.connected = false;
      return {
        provider: 'redis',
        connected: false,
        error: err instanceof Error ? err.message : 'Redis ping failed',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      const client = this.client;
      this.client = null;
      this.connected = false;
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }
  }
}
