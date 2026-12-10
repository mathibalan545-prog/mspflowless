import { describe, expect, it } from 'vitest';
import { isUnbaselinedExistingDatabase } from '../../src/db/migration-safety.ts';

describe('database migration safety guard', () => {
  it('allows a fresh database with no application schema', () => {
    expect(
      isUnbaselinedExistingDatabase({
        hasTenantsTable: false,
        hasMigrationTable: false,
        migrationCount: 0,
      }),
    ).toBe(false);
  });

  it('refuses a schema created without a Drizzle migration table', () => {
    expect(
      isUnbaselinedExistingDatabase({
        hasTenantsTable: true,
        hasMigrationTable: false,
        migrationCount: 0,
      }),
    ).toBe(true);
  });

  it('refuses an empty migration history on an existing schema', () => {
    expect(
      isUnbaselinedExistingDatabase({
        hasTenantsTable: true,
        hasMigrationTable: true,
        migrationCount: 0,
      }),
    ).toBe(true);
  });

  it('allows an existing schema with recorded migration history', () => {
    expect(
      isUnbaselinedExistingDatabase({
        hasTenantsTable: true,
        hasMigrationTable: true,
        migrationCount: 2,
      }),
    ).toBe(false);
  });
});
