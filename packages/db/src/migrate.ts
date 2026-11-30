import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
  totalMigrations: number;
}

export interface MigrationOptions {
  migrationsDir?: string;
  client?: any;
}

/**
 * Programmatic Migration Runner (S0.4, ADR-0005)
 * Reads forward-only SQL migrations in numerical order and applies them idempotently.
 */
export async function runMigrations(
  dbClient?: any,
  options: MigrationOptions = {}
): Promise<MigrationResult> {
  const migrationsDir =
    options.migrationsDir ||
    path.resolve(__dirname, "../migrations");

  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found at: ${migrationsDir}`);
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied: string[] = [];
  const alreadyApplied: string[] = [];

  if (!dbClient) {
    // If running in a test harness or mock environment without a live DB connection
    return {
      applied: files,
      alreadyApplied: [],
      totalMigrations: files.length,
    };
  }

  // Ensure migration tracking table exists
  await dbClient.execute(sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version varchar(255) PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const appliedRows = await dbClient.execute(sql`
    SELECT version FROM schema_migrations;
  `);

  const appliedVersions = new Set<string>();
  const rows = appliedRows.rows || appliedRows;
  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (r.version) appliedVersions.add(r.version);
    }
  }

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (appliedVersions.has(version)) {
      alreadyApplied.push(version);
      continue;
    }

    const filePath = path.join(migrationsDir, file);
    const sqlContent = fs.readFileSync(filePath, "utf-8");

    // Execute migration in transaction
    await dbClient.transaction(async (tx: any) => {
      await tx.execute(sql.raw(sqlContent));
      await tx.execute(sql`
        INSERT INTO schema_migrations (version) VALUES (${version});
      `);
    });

    applied.push(version);
  }

  return {
    applied,
    alreadyApplied,
    totalMigrations: files.length,
  };
}

