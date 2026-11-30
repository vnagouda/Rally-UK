import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../../../packages/db/migrations');

const databaseUrl =
  process.env.DATABASE_URL ||
  'postgres://rally:rally_dev_password@localhost:5432/rally';

async function main() {
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found: ${migrationsDir}`);
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existing = await pool.query('SELECT version FROM schema_migrations');
    const appliedSet = new Set(existing.rows.map((r) => r.version));

    let appliedCount = 0;
    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      if (appliedSet.has(version)) {
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1)',
          [version],
        );
        await client.query('COMMIT');
        appliedCount++;
        console.log(`[db:migrate] Applied ${version}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(
          `Migration ${version} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      } finally {
        client.release();
      }
    }

    console.log(
      `[db:migrate] Done. Applied ${appliedCount} new migration(s); ${files.length} total.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[db:migrate] Error:', err);
  process.exit(1);
});
