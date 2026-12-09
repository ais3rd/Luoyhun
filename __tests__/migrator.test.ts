import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import {
  MIGRATIONS,
  readUserVersion,
  runMigrations,
} from '../src/db/migrator.ts';
import type { Migration } from '../src/db/migrator.ts';
import type { SqliteDb } from '../src/db/schema.ts';

function freshDb(): SqliteDb {
  return new DatabaseSync(':memory:') as unknown as SqliteDb;
}

function tableNames(db: SqliteDb): string[] {
  return (
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
  ).map(row => row.name);
}

function columnNames(db: SqliteDb, table: string): string[] {
  return (
    db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  ).map(row => row.name);
}

function scalar(db: SqliteDb, sql: string): number {
  return (db.prepare(sql).get() as { c: number }).c;
}

test('a fresh database migrates to user_version 2 and creates the schema', () => {
  const db = freshDb();

  assert.equal(readUserVersion(db), 0);

  const applied = runMigrations(db);

  assert.equal(applied, 2);
  assert.equal(readUserVersion(db), 2);
  const names = tableNames(db);
  assert.ok(names.includes('dump_sessions'));
  assert.ok(names.includes('captured_items'));
  assert.ok(columnNames(db, 'dump_sessions').includes('status'));
});

test('running migrations twice is idempotent', () => {
  const db = freshDb();

  runMigrations(db);
  const second = runMigrations(db);

  assert.equal(second, 2);
  assert.equal(readUserVersion(db), 2);
});

test('a version 3 additive migration applies over existing data without loss', () => {
  const db = freshDb();
  runMigrations(db);
  db.prepare(
    "INSERT INTO dump_sessions (id, started_at, current_block) VALUES ('s1', '2026-12-09T00:00:00.000Z', 1)",
  ).run();
  db.prepare(
    "INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES ('i1', 's1', 'task', 'keep me', 0, NULL, '2026-12-09')",
  ).run();

  const addMarker: Migration = {
    version: 3,
    name: '003_add_marker',
    up: migrationDb => {
      migrationDb.exec('ALTER TABLE captured_items ADD COLUMN marker TEXT');
    },
  };

  const applied = runMigrations(db, [...MIGRATIONS, addMarker]);

  assert.equal(applied, 3);
  assert.equal(readUserVersion(db), 3);
  assert.ok(columnNames(db, 'captured_items').includes('marker'));
  const content = db
    .prepare("SELECT content FROM captured_items WHERE id = 'i1'")
    .get() as { content: string };
  assert.equal(content.content, 'keep me');
});

test('migration 002 preserves seeded archived rows and enforces one active session', () => {
  const db = freshDb();

  runMigrations(db, [MIGRATIONS[0]!]);
  assert.equal(readUserVersion(db), 1);

  const insert = db.prepare(
    'INSERT INTO dump_sessions (id, started_at, current_block) VALUES (?, ?, ?)',
  );
  const archive = db.prepare(
    'UPDATE dump_sessions SET current_block = 4 WHERE id = ?',
  );
  insert.run('s1', '2026-12-09T08:00:00.000Z', 1);
  archive.run('s1');
  insert.run('s2', '2026-12-09T09:00:00.000Z', 1);
  archive.run('s2');
  insert.run('s3', '2026-12-09T10:00:00.000Z', 1);

  const applied = runMigrations(db);

  assert.equal(applied, 2);
  assert.equal(readUserVersion(db), 2);
  assert.equal(scalar(db, 'SELECT COUNT(*) AS c FROM dump_sessions'), 3);
  assert.equal(
    scalar(db, 'SELECT COUNT(*) AS c FROM dump_sessions WHERE current_block = 4'),
    2,
  );
  assert.equal(
    scalar(db, 'SELECT COUNT(*) AS c FROM dump_sessions WHERE current_block < 4'),
    1,
  );

  const index = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'ux_dump_sessions_single_active'",
    )
    .get() as { sql: string };
  assert.match(index.sql, /current_block < 4/i);

  assert.throws(
    () => insert.run('s4', '2026-12-09T11:00:00.000Z', 2),
    /UNIQUE constraint failed/i,
  );
  insert.run('s4', '2026-12-09T11:00:00.000Z', 4);
  assert.equal(scalar(db, 'SELECT COUNT(*) AS c FROM dump_sessions'), 4);
});

test('destructive migrations are rejected and fully rolled back', () => {
  const db = freshDb();
  runMigrations(db);

  const drop: Migration = {
    version: 3,
    name: '003_drop',
    up: migrationDb => {
      migrationDb.exec('DROP TABLE captured_items');
    },
  };

  assert.throws(() => runMigrations(db, [...MIGRATIONS, drop]), /destructive/i);

  assert.equal(readUserVersion(db), 2);
  assert.ok(tableNames(db).includes('captured_items'));
});

test('DELETE inside a migration is rejected as non-additive', () => {
  const db = freshDb();
  runMigrations(db);

  const wipe: Migration = {
    version: 3,
    name: '003_wipe',
    up: migrationDb => {
      migrationDb.exec('DELETE FROM captured_items');
    },
  };

  assert.throws(() => runMigrations(db, [...MIGRATIONS, wipe]), /destructive/i);
  assert.equal(readUserVersion(db), 2);
});

test('duplicate migration versions are rejected before any execution', () => {
  const db = freshDb();
  const duplicate: Migration = {
    version: 1,
    name: '001_duplicate',
    up: () => {},
  };

  assert.throws(
    () => runMigrations(db, [...MIGRATIONS, duplicate]),
    /duplicate/i,
  );
  assert.equal(readUserVersion(db), 0);
});
