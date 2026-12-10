import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _mspflowPostgresPool: Pool | undefined;
}

export function validateRuntimeDatabaseConfig(env: NodeJS.ProcessEnv = process.env): void {
  const required = ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'] as const;
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(
      `Missing required database environment variables: ${missing.join(', ')}. ` +
      'Copy .env.example to .env and configure the PostgreSQL connection before starting MSPFlow.',
    );
  }
}

export const createPool = (): Pool => {
  if (!global._mspflowPostgresPool) {
    global._mspflowPostgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : 5432,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._mspflowPostgresPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL pool client:', err);
    });
  }
  return global._mspflowPostgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

/**
 * Fail fast before accepting HTTP traffic. The migration runner separately
 * refuses to apply migrations to an existing, unbaselined database.
 */
export async function checkDatabaseConnection(): Promise<void> {
  validateRuntimeDatabaseConfig();

  try {
    const result = await pool.query<{ tenants_table: string | null }>(
      "SELECT to_regclass('public.tenants')::text AS tenants_table",
    );
    if (!result.rows[0]?.tenants_table) {
      throw new Error(
        'The connected database does not contain the MSPFlow schema. ' +
        'Run `npm run db:migrate` against a fresh database, then `npm run db:seed`.',
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('does not contain the MSPFlow schema')) {
      throw error;
    }
    throw new Error(
      'Unable to connect to PostgreSQL. Verify SQL_HOST, SQL_PORT, SQL_USER, SQL_PASSWORD, ' +
      'SQL_DB_NAME, and that PostgreSQL or the Cloud SQL Auth Proxy is running.',
      { cause: error },
    );
  }
}

export async function closeDatabasePool(): Promise<void> {
  await pool.end();
}

export type DbClient = typeof db;
