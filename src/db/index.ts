import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _mspflowPostgresPool: Pool | undefined;
}

export const createPool = (): Pool => {
  if (!global._mspflowPostgresPool) {
    global._mspflowPostgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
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
export type DbClient = typeof db;
