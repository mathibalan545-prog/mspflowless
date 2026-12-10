import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('Drizzle migration journal', () => {
  it('registers the custom constraints and immutable-trigger migration', async () => {
    const journal = JSON.parse(
      await readFile(new URL('../../drizzle/meta/_journal.json', import.meta.url), 'utf8'),
    ) as { entries: Array<{ idx: number; tag: string; breakpoints: boolean }> };

    expect(journal.entries.map((entry) => entry.tag)).toEqual([
      '0000_wonderful_tempest',
      '0001_constraints_and_triggers',
    ]);
    expect(journal.entries.map((entry) => entry.idx)).toEqual([0, 1]);
    expect(journal.entries[1]?.breakpoints).toBe(true);

    const customSql = await readFile(
      new URL('../../drizzle/0001_constraints_and_triggers.sql', import.meta.url),
      'utf8',
    );
    expect(customSql).toContain('chk_users_role_client_scope');
    expect(customSql).toContain('chk_tickets_exactly_one_requester');
    expect(customSql).toContain('chk_time_entries_duration_bounds');
    expect(customSql).toContain('trg_audit_logs_immutable');
    expect(customSql).toContain('trg_ticket_history_immutable');
    expect(customSql.split('--> statement-breakpoint').length).toBeGreaterThan(5);
  });
});
