import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, type QueryResult, type QueryResultRow } from 'pg';

export interface PostgresHealthStatus {
  provider: 'postgres' | 'local';
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

@Injectable()
export class PostgresService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;
  private connected = false;
  private readonly mode: 'auto' | 'postgres' | 'local';
  private readonly databaseUrl: string;

  constructor() {
    const rawMode = (process.env.PERSISTENCE_MODE || 'auto').toLowerCase();
    this.mode =
      rawMode === 'postgres' || rawMode === 'local' ? rawMode : 'auto';
    this.databaseUrl =
      process.env.DATABASE_URL ||
      'postgres://rally:rally_dev_password@localhost:5432/rally';
  }

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async connect(): Promise<boolean> {
    if (this.connected && this.pool) return true;

    const isTestEnv = process.env.NODE_ENV === 'test';
    if (this.mode === 'local' || (isTestEnv && this.mode !== 'postgres')) {
      this.connected = false;
      return false;
    }

    try {
      const pool = new Pool({
        connectionString: this.databaseUrl,
        max: Number(process.env.PG_POOL_MAX || 10),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS || 2_500),
      });

      // Prevent unhandled pool-level errors from crashing the Nest process
      pool.on('error', () => {
        this.connected = false;
      });

      await pool.query('SELECT 1');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS rally_state_snapshots (
          namespace TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      this.pool = pool;
      this.connected = true;
      return true;
    } catch {
      this.connected = false;
      if (this.pool) {
        try {
          await this.pool.end();
        } catch {
          // Ignore pool cleanup errors
        }
        this.pool = null;
      }
      if (this.mode === 'postgres' && process.env.NODE_ENV === 'production') {
        throw new Error(
          'PostgresService: Failed to connect to PostgreSQL in production mode (PERSISTENCE_MODE=postgres)',
        );
      }
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected && this.pool !== null;
  }

  getPool(): Pool | null {
    return this.pool;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>> {
    if (!this.pool || !this.connected) {
      throw new Error('PostgresService is not connected');
    }
    return this.pool.query<T>(text, params);
  }

  async loadAllStateSnapshots(): Promise<Record<string, unknown>> {
    if (!this.pool || !this.connected) return {};
    try {
      const res = await this.pool.query<{
        namespace: string;
        payload: unknown;
      }>('SELECT namespace, payload FROM rally_state_snapshots');
      const out: Record<string, unknown> = {};
      for (const row of res.rows) {
        out[row.namespace] = row.payload;
      }
      return out;
    } catch {
      return {};
    }
  }

  async upsertStateSnapshot(
    namespace: string,
    payload: unknown,
  ): Promise<boolean> {
    if (!this.pool || !this.connected) return false;
    try {
      await this.pool.query(
        `
        INSERT INTO rally_state_snapshots (namespace, payload, updated_at)
        VALUES ($1, $2::jsonb, NOW())
        ON CONFLICT (namespace)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();
        `,
        [namespace, JSON.stringify(payload)],
      );
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Cross-replica Stripe webhook idempotency guard (R-PAY-2 / R-PAY-3).
   * Returns true if the event was newly inserted, false if already processed.
   */
  async recordStripeEventIdempotent(
    stripeEventId: string,
    eventType: string,
    payload: unknown,
  ): Promise<boolean> {
    if (!this.pool || !this.connected) return true;
    try {
      const res = await this.pool.query<{ stripe_event_id: string }>(
        `
        INSERT INTO stripe_events (stripe_event_id, event_type, payload_json, received_at)
        VALUES ($1, $2, $3::jsonb, NOW())
        ON CONFLICT (stripe_event_id) DO NOTHING
        RETURNING stripe_event_id;
        `,
        [stripeEventId, eventType, JSON.stringify(payload)],
      );
      return res.rowCount !== null && res.rowCount > 0;
    } catch {
      // If stripe_events table hasn't been migrated yet, fall back to service-level check
      return true;
    }
  }

  /**
   * Detects PostgreSQL EXCLUDE USING gist violation (SQLSTATE 23P01, R-HOLD-2).
   */
  isExclusionViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const err = error as { code?: string; cause?: { code?: string } };
    return err.code === '23P01' || err.cause?.code === '23P01';
  }

  async healthCheck(): Promise<PostgresHealthStatus> {
    if (!this.pool || !this.connected) {
      return {
        provider: 'local',
        connected: false,
      };
    }
    const start = Date.now();
    try {
      await this.pool.query('SELECT 1');
      return {
        provider: 'postgres',
        connected: true,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      this.connected = false;
      return {
        provider: 'postgres',
        connected: false,
        error: err instanceof Error ? err.message : 'Postgres ping failed',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      const pool = this.pool;
      this.pool = null;
      this.connected = false;
      try {
        await pool.end();
      } catch {
        // Ignore shutdown errors
      }
    }
  }
}
