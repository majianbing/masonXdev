import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as url from 'node:url';
import { db } from './client.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function migrate() {
  // Ensure the tracking table exists before anything else
  await db`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     TEXT PRIMARY KEY,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const applied = await db<{ version: string }[]>`
    SELECT version FROM schema_migrations ORDER BY version
  `;
  const appliedSet = new Set(applied.map((r) => r.version));

  const files = (await fs.readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const pending = files.filter((f) => !appliedSet.has(f));

  if (pending.length === 0) {
    console.log('No pending migrations.');
    return;
  }

  for (const file of pending) {
    const filePath = path.join(MIGRATIONS_DIR, file);
    const sql = await fs.readFile(filePath, 'utf8');

    console.log(`Applying migration: ${file}`);

    // Run migration + record atomically
    await db.begin(async (tx) => {
      await tx.unsafe(sql);
      await tx`
        INSERT INTO schema_migrations (version) VALUES (${file})
      `;
    });

    console.log(`  ✓ ${file}`);
  }

  console.log(`\nApplied ${pending.length} migration(s).`);
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(() => db.end());
