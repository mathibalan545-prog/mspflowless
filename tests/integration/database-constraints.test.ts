import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

const ENABLED = process.env['DB_CONSTRAINT_TESTS'] === 'true';

describe.runIf(ENABLED)('PostgreSQL append-only triggers', () => {
  const client = new Client({
    host: process.env['SQL_HOST'],
    port: process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : 5432,
    database: process.env['SQL_DB_NAME'],
    user: process.env['SQL_ADMIN_USER'],
    password: process.env['SQL_ADMIN_PASSWORD'],
    ssl: false,
    connectionTimeoutMillis: 10_000,
  });

  beforeAll(async () => {
    const required = ['SQL_HOST', 'SQL_DB_NAME', 'SQL_ADMIN_USER', 'SQL_ADMIN_PASSWORD'];
    const missing = required.filter((name) => !process.env[name]?.trim());
    if (missing.length) {
      throw new Error(`DB_CONSTRAINT_TESTS requires: ${missing.join(', ')}`);
    }
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  async function expectAppendOnlyFailure(query: string): Promise<void> {
    // Keep the database unchanged even when the trigger is missing and the
    // mutation unexpectedly succeeds.
    await client.query('BEGIN');
    try {
      await expect(client.query(query)).rejects.toThrow(/append-only/i);
    } finally {
      await client.query('ROLLBACK');
    }
  }

  it('rejects UPDATE and DELETE on audit_logs', async () => {
    const result = await client.query<{ id: string }>(
      'SELECT id FROM audit_logs ORDER BY created_at LIMIT 1',
    );
    expect(result.rows[0]?.id).toBeTruthy();
    const id = result.rows[0]!.id;

    await expectAppendOnlyFailure(
      `UPDATE audit_logs SET action = action WHERE id = '${id}'`,
    );
    await expectAppendOnlyFailure(`DELETE FROM audit_logs WHERE id = '${id}'`);
  });

  it('rejects UPDATE and DELETE on ticket_history', async () => {
    const result = await client.query<{ id: string }>(
      'SELECT id FROM ticket_history ORDER BY created_at LIMIT 1',
    );
    expect(result.rows[0]?.id).toBeTruthy();
    const id = result.rows[0]!.id;

    await expectAppendOnlyFailure(
      `UPDATE ticket_history SET field = field WHERE id = '${id}'`,
    );
    await expectAppendOnlyFailure(`DELETE FROM ticket_history WHERE id = '${id}'`);
  });
});
