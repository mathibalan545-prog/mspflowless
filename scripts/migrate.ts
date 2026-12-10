import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { Client } from 'pg';
import { isUnbaselinedExistingDatabase } from '../src/db/migration-safety.ts';

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be configured before running database migrations.`);
  }
  return value;
}

async function main(): Promise<void> {
  const client = new Client({
    host: requiredEnv('SQL_HOST'),
    port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : 5432,
    user: requiredEnv('SQL_ADMIN_USER'),
    password: requiredEnv('SQL_ADMIN_PASSWORD'),
    database: requiredEnv('SQL_DB_NAME'),
    ssl: false,
    connectionTimeoutMillis: 10_000,
  });

  let hasLegacySchema = false;
  try {
    await client.connect();
    const result = await client.query<{
      tenants_table: string | null;
      migration_table: string | null;
    }>(
      `SELECT
        to_regclass('public.tenants')::text AS tenants_table,
        to_regclass('public.__drizzle_migrations')::text AS migration_table`,
    );

    const state = result.rows[0];
    let migrationCount = 0;
    if (state?.tenants_table && state.migration_table) {
      const countResult = await client.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM public.__drizzle_migrations',
      );
      migrationCount = Number(countResult.rows[0]?.count ?? 0);
    }
    hasLegacySchema = isUnbaselinedExistingDatabase({
      hasTenantsTable: Boolean(state?.tenants_table),
      hasMigrationTable: Boolean(state?.migration_table),
      migrationCount,
    });
  } finally {
    await client.end().catch(() => undefined);
  }

  if (hasLegacySchema) {
    throw new Error(
      'Refusing to migrate: this database already has the MSPFlow tenants table but has no ' +
      'recorded Drizzle migration baseline. This usually means it was initialized with ' +
      '`drizzle-kit push`. Do not run migrations against it. Provision a fresh database, ' +
      'or have an administrator create and verify a proper baseline before migrating it.',
    );
  }

  const cliPath = 'node_modules/drizzle-kit/bin.cjs';
  const child = spawnSync(
    process.execPath,
    [cliPath, 'migrate', '--config=src/db/drizzle.config.ts'],
    { stdio: 'inherit' },
  );

  if (child.error) throw child.error;
  if (child.status !== 0) {
    process.exitCode = child.status ?? 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown migration error';
  console.error(`Database migration failed: ${message}`);
  process.exitCode = 1;
});
