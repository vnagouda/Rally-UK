import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import fs from 'node:fs';
import path from 'node:path';
import { PostgresService } from './postgres.service.js';

export const LOCAL_STATE_OPTIONS = 'LOCAL_STATE_OPTIONS';

export interface LocalStateSnapshot {
  version: number;
  updatedAt: string;
  namespaces: Record<string, unknown>;
}

export interface LocalStatePersistenceOptions {
  filePath?: string;
  enabled?: boolean;
  debounceMs?: number;
}

function resolveDefaultStatePath(): string {
  if (process.env.LOCAL_STATE_PATH) {
    return path.resolve(process.env.LOCAL_STATE_PATH);
  }
  const cwd = process.cwd();
  const monorepoApiDir = path.resolve(cwd, 'apps', 'api');
  if (fs.existsSync(monorepoApiDir) && fs.statSync(monorepoApiDir).isDirectory()) {
    return path.resolve(monorepoApiDir, '.data', 'local-state.json');
  }
  return path.resolve(cwd, '.data', 'local-state.json');
}

@Injectable()
export class LocalStatePersistenceService implements OnModuleInit, OnModuleDestroy {
  private readonly filePath: string;
  private readonly enabled: boolean;
  private readonly debounceMs: number;
  private snapshot: LocalStateSnapshot = {
    version: 1,
    updatedAt: new Date(0).toISOString(),
    namespaces: {},
  };
  private loaded = false;
  private dirty = false;
  private saveTimer: NodeJS.Timeout | null = null;
  private readonly hydrationHooks: Array<() => void> = [];

  constructor(
    @Optional()
    @Inject(LOCAL_STATE_OPTIONS)
    options?: LocalStatePersistenceOptions,
    @Optional()
    private readonly postgres?: PostgresService,
  ) {
    this.filePath = options?.filePath
      ? path.resolve(options.filePath)
      : resolveDefaultStatePath();

    if (options?.enabled !== undefined) {
      this.enabled = options.enabled;
    } else if (options?.filePath) {
      // Explicit filePath in tests enables disk persistence unless disabled
      this.enabled = true;
    } else {
      const isTestEnv = process.env.NODE_ENV === 'test';
      const isExplicitlyDisabled = process.env.RALLY_DISABLE_DISK_STATE === '1';
      this.enabled = !isTestEnv && !isExplicitlyDisabled;
    }

    this.debounceMs = options?.debounceMs ?? 150;

    if (this.enabled) {
      this.loadFromDisk();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getFilePath(): string {
    return this.filePath;
  }

  private loadFromDisk(): void {
    this.loaded = true;
    if (!this.enabled) return;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as Partial<LocalStateSnapshot>;
      if (parsed && typeof parsed === 'object' && parsed.namespaces && typeof parsed.namespaces === 'object') {
        this.snapshot = {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt:
            typeof parsed.updatedAt === 'string'
              ? parsed.updatedAt
              : new Date().toISOString(),
          namespaces: parsed.namespaces as Record<string, unknown>,
        };
      }
    } catch {
      // Corrupt or unreadable state file: start fresh cleanly rather than crashing boot
      this.snapshot = {
        version: 1,
        updatedAt: new Date().toISOString(),
        namespaces: {},
      };
    }
  }

  reloadFromDisk(): void {
    this.snapshot = {
      version: 1,
      updatedAt: new Date(0).toISOString(),
      namespaces: {},
    };
    this.loadFromDisk();
  }

  loadNamespace<T>(namespace: string): T | undefined {
    if (!this.loaded && this.enabled) {
      this.loadFromDisk();
    }
    const data = this.snapshot.namespaces[namespace];
    if (data === undefined) return undefined;
    // Return a deep clone so callers mutating their runtime objects don't corrupt snapshot references
    return JSON.parse(JSON.stringify(data)) as T;
  }

  async onModuleInit(): Promise<void> {
    if (!this.postgres) return;
    const connected = this.postgres.isConnected()
      ? true
      : await this.postgres.connect();
    if (!connected) return;

    const rows = await this.postgres.loadAllStateSnapshots();
    const keys = Object.keys(rows);
    if (keys.length > 0) {
      for (const ns of keys) {
        this.snapshot.namespaces[ns] = rows[ns];
      }
      this.snapshot.updatedAt = new Date().toISOString();
      this.loaded = true;
      for (const hook of this.hydrationHooks) {
        try {
          hook();
        } catch {
          // Best-effort service re-hydration
        }
      }
    }
  }

  registerHydrationHook(hook: () => void): void {
    this.hydrationHooks.push(hook);
  }

  saveNamespace(namespace: string, data: unknown): void {
    this.snapshot.namespaces[namespace] = data;
    this.snapshot.updatedAt = new Date().toISOString();
    if (this.postgres?.isConnected()) {
      void this.postgres.upsertStateSnapshot(namespace, data);
    }
    if (!this.enabled) return;
    this.dirty = true;
    this.scheduleWrite();
  }

  private scheduleWrite(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSync();
    }, this.debounceMs);
    if (typeof this.saveTimer.unref === 'function') {
      this.saveTimer.unref();
    }
  }

  flushSync(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.enabled || !this.dirty) return;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      const payload = JSON.stringify(this.snapshot, null, 2);
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, this.filePath);
      this.dirty = false;
    } catch {
      // Best-effort local persistence; never crash live API requests
    }
  }

  clear(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.dirty = false;
    this.snapshot = {
      version: 1,
      updatedAt: new Date().toISOString(),
      namespaces: {},
    };
    if (this.enabled) {
      try {
        if (fs.existsSync(this.filePath)) {
          fs.unlinkSync(this.filePath);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  onModuleDestroy(): void {
    this.flushSync();
  }
}
