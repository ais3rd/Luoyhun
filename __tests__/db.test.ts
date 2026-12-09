import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { initSchema } from '../src/db/schema.ts';
import { commitBlockItems, resetDailyHabits } from '../src/db/repository.ts';
import type { BlockNumber, SqliteDb } from '../src/db/schema.ts';

function makeDb(): SqliteDb {
  const db = new DatabaseSync(':memory:') as unknown as SqliteDb;
  initSchema(db);
  return db;
}

function seedSession(db: SqliteDb, id = 'session-1'): void {
  db.prepare(
    'INSERT INTO dump_sessions (id, started_at, current_block) VALUES (?, ?, 1)',
  ).run(id, '2026-12-09T00:00:00.000Z');
}

function sessionRow(db: SqliteDb, id = 'session-1') {
  return db.prepare('SELECT * FROM dump_sessions WHERE id = ?').get(id) as {
    current_block: number;
    raw_transcript_b1: string | null;
    raw_transcript_b2: string | null;
    raw_transcript_b3: string | null;
  };
}

function itemCategoryCount(db: SqliteDb): Record<string, number> {
  const rows = db
    .prepare(
      'SELECT category, COUNT(*) AS count FROM captured_items GROUP BY category',
    )
    .all() as { category: string; count: number }[];
  const result: Record<string, number> = {};
  for (const row of rows) {
    result[row.category] = row.count;
  }
  return result;
}

test('initSchema creates the dump_sessions and captured_items tables', () => {
  const db = makeDb();
  const names = (
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
  ).map(row => row.name);

  assert.ok(names.includes('dump_sessions'));
  assert.ok(names.includes('captured_items'));
});

test('commitBlockItems(block 1) inserts task items, saves b1 transcript, advances to block 2', async () => {
  const db = makeDb();
  seedSession(db);

  await commitBlockItems(db, 'session-1', 1, 'raw block one', [
    'buy milk',
    'email professor',
  ]);

  assert.deepEqual(itemCategoryCount(db), { task: 2 });
  const session = sessionRow(db);
  assert.equal(session.current_block, 2);
  assert.equal(session.raw_transcript_b1, 'raw block one');
});

test('commitBlockItems(block 2) inserts habit items and saves b2 transcript', async () => {
  const db = makeDb();
  seedSession(db);

  await commitBlockItems(db, 'session-1', 2, 'raw block two', ['drink water']);

  assert.deepEqual(itemCategoryCount(db), { habit: 1 });
  const session = sessionRow(db);
  assert.equal(session.current_block, 3);
  assert.equal(session.raw_transcript_b2, 'raw block two');
});

test('commitBlockItems(block 3) inserts note items and saves b3 transcript', async () => {
  const db = makeDb();
  seedSession(db);

  await commitBlockItems(db, 'session-1', 3, 'raw block three', ['idea: app']);

  assert.deepEqual(itemCategoryCount(db), { note: 1 });
  const session = sessionRow(db);
  assert.equal(session.current_block, 4);
  assert.equal(session.raw_transcript_b3, 'raw block three');
});

test('commitBlockItems rejects an invalid block number', async () => {
  const db = makeDb();
  seedSession(db);
  const invalid = 4 as unknown as BlockNumber;

  await assert.rejects(
    () => commitBlockItems(db, 'session-1', invalid, 'raw', ['x']),
    /invalid block/i,
  );
});

test('commitBlockItems rolls back entirely when an insert fails', async () => {
  const db = makeDb();
  seedSession(db);
  const withNull = ['valid item', null] as unknown as string[];

  await assert.rejects(() =>
    commitBlockItems(db, 'session-1', 1, 'raw', withNull),
  );

  const count = (
    db.prepare('SELECT COUNT(*) AS count FROM captured_items').get() as {
      count: number;
    }
  ).count;
  assert.equal(count, 0);
  const session = sessionRow(db);
  assert.equal(session.current_block, 1);
  assert.equal(session.raw_transcript_b1, null);
});

test('resetDailyHabits resets only habits completed before today', async () => {
  const db = makeDb();
  seedSession(db);
  const insert = db.prepare(
    'INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  insert.run('h-old', 'session-1', 'habit', 'old habit', 1, '2026-12-08', '2026-12-08');
  insert.run('h-today', 'session-1', 'habit', 'today habit', 1, '2026-12-09', '2026-12-09');
  insert.run('t-old', 'session-1', 'task', 'old task', 1, '2026-12-08', '2026-12-08');
  insert.run('n-old', 'session-1', 'note', 'old note', 1, '2026-12-08', '2026-12-08');

  const changed = await resetDailyHabits(db, '2026-12-09');

  assert.equal(changed, 1);
  const isCompleted = (id: string): number => {
    const row = db
      .prepare('SELECT is_completed FROM captured_items WHERE id = ?')
      .get(id) as { is_completed: number };
    return row.is_completed;
  };
  assert.equal(isCompleted('h-old'), 0);
  assert.equal(isCompleted('h-today'), 1);
  assert.equal(isCompleted('t-old'), 1);
  assert.equal(isCompleted('n-old'), 1);
});
