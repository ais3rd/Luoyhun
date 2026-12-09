import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { runMigrations } from '../src/db/migrator.ts';
import type { SqliteDb } from '../src/db/schema.ts';
import {
  commitBlockItems,
  getActiveItems,
  resetDailyHabits,
  startNewSession,
  toggleItemComplete,
  wipeAllData,
} from '../src/db/repository.ts';

function freshDb(): SqliteDb {
  const db = new DatabaseSync(':memory:') as unknown as SqliteDb;
  runMigrations(db);
  return db;
}

function count(db: SqliteDb, table: string): number {
  return (
    db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }
  ).c;
}

function activeSessions(db: SqliteDb): { id: string; current_block: number }[] {
  const rows = db
    .prepare('SELECT id, current_block FROM dump_sessions WHERE current_block < 4')
    .all() as { id: string; current_block: number }[];
  return rows.map(row => ({ id: row.id, current_block: row.current_block }));
}

test('startNewSession creates a single active session', async () => {
  const db = freshDb();

  const id = await startNewSession(db, { generateId: () => 's1' });

  assert.equal(id, 's1');
  assert.equal(count(db, 'dump_sessions'), 1);
  assert.deepEqual(activeSessions(db), [{ id: 's1', current_block: 1 }]);
});

test('starting a new session archives the prior incomplete one', async () => {
  const db = freshDb();
  await startNewSession(db, {
    now: () => new Date('2026-12-09T10:00:00.000Z'),
    generateId: () => 's1',
  });

  const id2 = await startNewSession(db, {
    now: () => new Date('2026-12-09T11:00:00.000Z'),
    generateId: () => 's2',
  });

  assert.equal(id2, 's2');
  assert.deepEqual(activeSessions(db), [{ id: 's2', current_block: 1 }]);
  const archived = db
    .prepare("SELECT status, completed_at, current_block FROM dump_sessions WHERE id = 's1'")
    .get() as { status: string; completed_at: string | null; current_block: number };
  assert.equal(archived.status, 'abandoned');
  assert.equal(archived.completed_at, '2026-12-09T11:00:00.000Z');
  assert.equal(archived.current_block, 4);
});

test('four sequential dumps keep exactly one active session', async () => {
  const db = freshDb();

  for (let index = 1; index <= 4; index += 1) {
    await startNewSession(db, {
      now: () => new Date(`2026-12-09T0${index}:00:00.000Z`),
      generateId: () => `s${index}`,
    });
  }

  assert.equal(count(db, 'dump_sessions'), 4);
  assert.deepEqual(activeSessions(db), [{ id: 's4', current_block: 1 }]);
  const archived = (
    db
      .prepare('SELECT COUNT(*) AS c FROM dump_sessions WHERE current_block = 4')
      .get() as { c: number }
  ).c;
  assert.equal(archived, 3);
});

test('toggleItemComplete marks an item done and clears it again', async () => {
  const db = freshDb();
  await startNewSession(db, { generateId: () => 's1' });
  db.prepare(
    "INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES ('i1', 's1', 'habit', 'drink water', 0, NULL, '2026-12-09')",
  ).run();

  const done = await toggleItemComplete(db, 'i1', true, '2026-12-09');
  assert.equal(done, 1);
  const afterDone = db
    .prepare('SELECT is_completed, last_completed_date FROM captured_items WHERE id = ?')
    .get('i1') as { is_completed: number; last_completed_date: string | null };
  assert.equal(afterDone.is_completed, 1);
  assert.equal(afterDone.last_completed_date, '2026-12-09');

  const reopened = await toggleItemComplete(db, 'i1', false);
  assert.equal(reopened, 1);
  const afterReopen = db
    .prepare('SELECT is_completed, last_completed_date FROM captured_items WHERE id = ?')
    .get('i1') as { is_completed: number; last_completed_date: string | null };
  assert.equal(afterReopen.is_completed, 0);
  assert.equal(afterReopen.last_completed_date, null);

  const missing = await toggleItemComplete(db, 'nope', true, '2026-12-09');
  assert.equal(missing, 0);
});

test('wipeAllData deletes all rows and clears the encryption key', async () => {
  const db = freshDb();
  await startNewSession(db, { generateId: () => 's1' });
  db.prepare(
    "INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES ('i1', 's1', 'task', 'x', 0, NULL, '2026-12-09')",
  ).run();
  let keyDeleted = 0;
  let tempCleaned = 0;

  const ok = await wipeAllData(
    db,
    { deleteKey: async () => { keyDeleted += 1; } },
    () => { tempCleaned += 1; },
  );

  assert.equal(ok, true);
  assert.equal(keyDeleted, 1);
  assert.equal(tempCleaned, 1);
  assert.equal(count(db, 'dump_sessions'), 0);
  assert.equal(count(db, 'captured_items'), 0);
});

test('wipeAllData reports failure when the key cannot be cleared', async () => {
  const db = freshDb();

  const ok = await wipeAllData(db, {
    deleteKey: async () => {
      throw new Error('keystore unavailable');
    },
  });

  assert.equal(ok, false);
});

test('concurrent writes are serialized without corrupting state', async () => {
  const db = freshDb();
  await startNewSession(db, { generateId: () => 's1' });
  await commitBlockItems(db, 's1', 1, 'raw one', ['buy milk']);
  const item = db.prepare('SELECT id FROM captured_items LIMIT 1').get() as {
    id: string;
  };

  await Promise.all([
    commitBlockItems(db, 's1', 2, 'raw two', ['drink water']),
    toggleItemComplete(db, item.id, true, '2026-12-09'),
  ]);

  const session = db
    .prepare("SELECT current_block FROM dump_sessions WHERE id = 's1'")
    .get() as { current_block: number };
  assert.equal(session.current_block, 3);
  const completed = db
    .prepare('SELECT is_completed FROM captured_items WHERE id = ?')
    .get(item.id) as { is_completed: number };
  assert.equal(completed.is_completed, 1);
  const habitCount = (
    db
      .prepare("SELECT COUNT(*) AS c FROM captured_items WHERE category = 'habit'")
      .get() as { c: number }
  ).c;
  assert.equal(habitCount, 1);
});

test('a failed write does not block later writes in the queue', async () => {
  const db = freshDb();
  await startNewSession(db, { generateId: () => 's1' });
  const withNull = ['ok', null] as unknown as string[];

  await assert.rejects(() =>
    commitBlockItems(db, 's1', 1, 'bad', withNull),
  );
  await commitBlockItems(db, 's1', 1, 'good', ['fine']);

  const contents = (
    db.prepare('SELECT content FROM captured_items').all() as { content: string }[]
  ).map(row => row.content);
  assert.deepEqual(contents, ['fine']);
});

test('getActiveItems excludes abandoned sessions and buckets by category', () => {
  const db = freshDb();
  const insertSession = db.prepare(
    'INSERT INTO dump_sessions (id, started_at, current_block, status) VALUES (?, ?, ?, ?)',
  );
  insertSession.run('abandoned', '2026-12-09T00:00:00.000Z', 4, 'abandoned');
  insertSession.run('active', '2026-12-09T01:00:00.000Z', 2, 'active');

  const insertItem = db.prepare(
    'INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)',
  );
  insertItem.run('hidden-task', 'abandoned', 'task', 'stale task', 0, '2026-12-09T00:00:00.000Z');
  insertItem.run('task-late', 'active', 'task', 'second task', 0, '2026-12-09T02:00:00.000Z');
  insertItem.run('note-1', 'active', 'note', 'a note', 0, '2026-12-09T03:00:00.000Z');
  insertItem.run('habit-1', 'active', 'habit', 'done habit', 1, '2026-12-09T01:30:00.000Z');
  insertItem.run('task-early', 'active', 'task', 'first task', 0, '2026-12-09T01:45:00.000Z');

  const buckets = getActiveItems(db);

  assert.deepEqual(buckets.tasks.map(item => item.id), ['task-early', 'task-late']);
  assert.deepEqual(buckets.habits.map(item => item.id), ['habit-1']);
  assert.deepEqual(buckets.notes.map(item => item.id), ['note-1']);
  assert.equal(buckets.habits[0]?.is_completed, 1);
});

test('resetDailyHabits still resets only stale habits', async () => {
  const db = freshDb();
  await startNewSession(db, { generateId: () => 's1' });
  const insert = db.prepare(
    'INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  insert.run('h-old', 's1', 'habit', 'old habit', 1, '2026-12-08', '2026-12-08');
  insert.run('h-today', 's1', 'habit', 'today habit', 1, '2026-12-09', '2026-12-09');

  const changed = await resetDailyHabits(db, '2026-12-09');

  assert.equal(changed, 1);
});
