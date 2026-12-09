import type { SqliteDb } from './schema';
import { SCHEMA_SQL } from './schema.ts';

export interface Migration {
  readonly version: number;
  readonly name: string;
  up(db: SqliteDb): void;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    up: db => {
      db.exec(SCHEMA_SQL);
    },
  },
  {
    version: 2,
    name: '002_partial_unique_active_session',
    up: db => {
      // The v1 index was UNIQUE on the generated active_flag. Archived rows map to
      // NULL (which unique indexes allow repeatedly), so multiple archives already
      // worked, but the invariant relied on that subtlety. Replace it with an
      // explicit partial unique index: all rows with current_block < 4 collapse to
      // the same expression value, so at most one active session exists while any
      // number of archived sessions (current_block = 4) are permitted.
      db.exec('DROP INDEX IF EXISTS ux_dump_sessions_single_active');
      db.exec(
        'CREATE UNIQUE INDEX IF NOT EXISTS ux_dump_sessions_single_active ' +
          'ON dump_sessions ((current_block < 4)) WHERE current_block < 4',
      );
    },
  },
];

// DROP INDEX is intentionally NOT treated as destructive: rebuilding an index only
// touches schema metadata and never removes row data. Dropping tables/columns/views
// or deleting rows remains forbidden for forward-only additive migrations.
const DESTRUCTIVE_PATTERNS: readonly RegExp[] = [
  /\bDROP\s+(?:TABLE|VIEW|TRIGGER|COLUMN)\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bTRUNCATE\b/i,
];

function assertAdditiveSql(sql: string): void {
  for (const pattern of DESTRUCTIVE_PATTERNS) {
    if (pattern.test(sql)) {
      throw new Error(
        `Migration rejected destructive SQL (${pattern}): only forward-only additive migrations are allowed.`,
      );
    }
  }
}

function guardMigrations(db: SqliteDb): SqliteDb {
  return {
    exec: sql => {
      assertAdditiveSql(sql);
      db.exec(sql);
    },
    prepare: sql => {
      assertAdditiveSql(sql);
      return db.prepare(sql);
    },
  };
}

function validateMigrations(migrations: readonly Migration[]): void {
  const seen = new Set<number>();
  for (const migration of migrations) {
    if (!Number.isInteger(migration.version) || migration.version < 1) {
      throw new Error(`Invalid migration version: ${String(migration.version)}`);
    }
    if (seen.has(migration.version)) {
      throw new Error(`Duplicate migration version: ${migration.version}`);
    }
    seen.add(migration.version);
  }
}

export function readUserVersion(db: SqliteDb): number {
  const row = db.prepare('PRAGMA user_version').get() as
    | { user_version?: number }
    | undefined;
  return typeof row?.user_version === 'number' ? row.user_version : 0;
}

export function runMigrations(
  db: SqliteDb,
  migrations: readonly Migration[] = MIGRATIONS,
): number {
  validateMigrations(migrations);

  const current = readUserVersion(db);
  const pending = migrations
    .filter(migration => migration.version > current)
    .sort((a, b) => a.version - b.version);

  if (pending.length === 0) {
    return current;
  }

  const target = pending.reduce(
    (highest, migration) =>
      migration.version > highest ? migration.version : highest,
    current,
  );
  const guarded = guardMigrations(db);

  db.exec('PRAGMA foreign_keys = ON');
  db.exec('BEGIN');
  try {
    for (const migration of pending) {
      migration.up(guarded);
    }
    db.exec(`PRAGMA user_version = ${target}`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return target;
}
