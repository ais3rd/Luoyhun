import type { BlockNumber, ItemCategory, SqliteDb } from './schema';
import type { CapturedItem } from '../types/domain';

const BLOCK_CATEGORY: Record<BlockNumber, ItemCategory> = {
  1: 'task',
  2: 'habit',
  3: 'note',
};

const BLOCK_TRANSCRIPT_COLUMN = {
  1: 'raw_transcript_b1',
  2: 'raw_transcript_b2',
  3: 'raw_transcript_b3',
} as const;

export interface CryptoKeyStoreLike {
  deleteKey(): Promise<void>;
}

export interface StartNewSessionOptions {
  now?: () => Date;
  generateId?: () => string;
}

let writeTail: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => T | Promise<T>): Promise<T> {
  const result = writeTail.then(task);
  writeTail = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function runTransaction<T>(db: SqliteDb, work: () => T): T {
  db.exec('BEGIN');
  try {
    const value = work();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function isBlockNumber(value: number): value is BlockNumber {
  return value === 1 || value === 2 || value === 3;
}

function generateId(): string {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } })
    .crypto;
  if (cryptoObject?.randomUUID) {
    return cryptoObject.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export async function commitBlockItems(
  db: SqliteDb,
  sessionId: string,
  blockNumber: BlockNumber,
  rawTranscript: string,
  extractedStrings: string[],
): Promise<void> {
  if (!isBlockNumber(blockNumber)) {
    throw new Error(`Invalid block number: ${String(blockNumber)}`);
  }

  const category = BLOCK_CATEGORY[blockNumber];
  const transcriptColumn = BLOCK_TRANSCRIPT_COLUMN[blockNumber];
  const now = new Date().toISOString();

  return enqueueWrite(() =>
    runTransaction(db, () => {
      db.prepare(
        `UPDATE dump_sessions SET ${transcriptColumn} = ?, current_block = ? WHERE id = ?`,
      ).run(rawTranscript, blockNumber + 1, sessionId);

      const insertItem = db.prepare(
        'INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES (?, ?, ?, ?, 0, NULL, ?)',
      );
      for (const content of extractedStrings) {
        insertItem.run(generateId(), sessionId, category, content, now);
      }
    }),
  );
}

export async function resetDailyHabits(
  db: SqliteDb,
  todayDateStr: string,
): Promise<number> {
  return enqueueWrite(() => {
    const result = db
      .prepare(
        "UPDATE captured_items SET is_completed = 0 WHERE category = 'habit' AND is_completed = 1 AND last_completed_date < ?",
      )
      .run(todayDateStr);
    return Number(result.changes);
  });
}

export async function startNewSession(
  db: SqliteDb,
  options: StartNewSessionOptions = {},
): Promise<string> {
  return enqueueWrite(() => createSessionSync(db, options));
}

export function createSessionSync(
  db: SqliteDb,
  options: StartNewSessionOptions = {},
): string {
  const now = options.now ?? (() => new Date());
  const makeId = options.generateId ?? generateId;

  return runTransaction(db, () => {
    const timestamp = now().toISOString();
    const id = makeId();

    db.prepare(
      "UPDATE dump_sessions SET status = 'abandoned', completed_at = ?, current_block = 4 WHERE current_block < 4",
    ).run(timestamp);

    db.prepare(
      "INSERT INTO dump_sessions (id, started_at, current_block, status) VALUES (?, ?, 1, 'active')",
    ).run(id, timestamp);

    return id;
  });
}

export interface ActiveItemBuckets {
  tasks: CapturedItem[];
  habits: CapturedItem[];
  notes: CapturedItem[];
}

export function getActiveItems(db: SqliteDb): ActiveItemBuckets {
  const rows = db
    .prepare(
      `SELECT ci.id, ci.session_id, ci.category, ci.content, ci.is_completed,
              ci.last_completed_date, ci.created_at
         FROM captured_items ci
         JOIN dump_sessions ds ON ds.id = ci.session_id
        WHERE ds.status <> 'abandoned'
        ORDER BY ci.created_at ASC`,
    )
    .all() as CapturedItem[];

  const buckets: ActiveItemBuckets = { tasks: [], habits: [], notes: [] };
  for (const row of rows) {
    if (row.category === 'task') {
      buckets.tasks.push(row);
    } else if (row.category === 'habit') {
      buckets.habits.push(row);
    } else if (row.category === 'note') {
      buckets.notes.push(row);
    }
  }
  return buckets;
}

export async function toggleItemComplete(
  db: SqliteDb,
  itemId: string,
  isCompleted: boolean,
  completedDate: string | null = null,
): Promise<number> {
  return enqueueWrite(() => {
    const result = db
      .prepare(
        'UPDATE captured_items SET is_completed = ?, last_completed_date = ? WHERE id = ?',
      )
      .run(isCompleted ? 1 : 0, isCompleted ? completedDate : null, itemId);
    return Number(result.changes);
  });
}

export async function wipeAllData(
  db: SqliteDb,
  cryptoKeyStore: CryptoKeyStoreLike,
  cleanupTemp?: () => void | Promise<void>,
): Promise<boolean> {
  try {
    // Order matters: rows are deleted inside a single transaction first, then the
    // encryption key and temp files are cleared. Running this again is safe
    // (idempotent) because DELETE on empty tables and deleting an absent key are
    // both no-ops; a partial failure returns false without throwing.
    await enqueueWrite(() =>
      runTransaction(db, () => {
        db.prepare('DELETE FROM captured_items').run();
        db.prepare('DELETE FROM dump_sessions').run();
      }),
    );
    await cryptoKeyStore.deleteKey();
    if (cleanupTemp) {
      await cleanupTemp();
    }
    return true;
  } catch {
    return false;
  }
}
