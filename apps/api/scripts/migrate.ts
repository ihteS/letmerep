import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { readConfig } from '../src/config.js';

const pool = new pg.Pool({ connectionString: readConfig().DATABASE_URL, max: 1 });
const root = resolve(import.meta.dirname, '../migrations');
try {
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock(857941)');
    await client.query('create schema if not exists app');
    await client.query('create table if not exists app.schema_migrations (version text primary key, applied_at timestamptz not null default now())');
    for (const version of readdirSync(root).filter((file) => /^\d+.*\.sql$/.test(file)).sort()) {
      const already = await client.query('select 1 from app.schema_migrations where version=$1', [version]);
      if (already.rowCount) continue;
      await client.query(readFileSync(resolve(root, version), 'utf8'));
      await client.query('insert into app.schema_migrations(version) values($1)', [version]);
      process.stdout.write(`Applied ${version}\n`);
    }
  } finally {
    await client.query('select pg_advisory_unlock(857941)');
    client.release();
  }
} finally {
  await pool.end();
}
