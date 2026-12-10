export interface DatabaseMigrationState {
  hasTenantsTable: boolean;
  hasMigrationTable: boolean;
  migrationCount: number;
}

/**
 * A populated schema without recorded Drizzle history may have been created by
 * `drizzle-kit push`. Never replay the initial migration over that database.
 */
export function isUnbaselinedExistingDatabase(state: DatabaseMigrationState): boolean {
  if (!state.hasTenantsTable) return false;
  if (!state.hasMigrationTable) return true;
  return state.migrationCount === 0;
}
