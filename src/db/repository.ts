import type { BlockNumber, ItemCategory, SqliteDb } from './schema';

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

export function commitBlockItems(
  db: SqliteDb,
  sessionId: string,
  blockNumber: BlockNumber,
  rawTranscript: string,
  extractedStrings: string[],
): void {
  if (!isBlockNumber(blockNumber)) {
    throw new Error(`Invalid block number: ${String(blockNumber)}`);
  }

  const category = BLOCK_CATEGORY[blockNumber];
  const transcriptColumn = BLOCK_TRANSCRIPT_COLUMN[blockNumber];
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE dump_sessions SET ${transcriptColumn} = ?, current_block = ? WHERE id = ?`,
    ).run(rawTranscript, blockNumber + 1, sessionId);

    const insertItem = db.prepare(
      'INSERT INTO captured_items (id, session_id, category, content, is_completed, last_completed_date, created_at) VALUES (?, ?, ?, ?, 0, NULL, ?)',
    );
    for (const content of extractedStrings) {
      insertItem.run(generateId(), sessionId, category, content, now);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function resetDailyHabits(db: SqliteDb, todayDateStr: string): number {
  const result = db
    .prepare(
      "UPDATE captured_items SET is_completed = 0 WHERE category = 'habit' AND is_completed = 1 AND last_completed_date < ?",
    )
    .run(todayDateStr);
  return Number(result.changes);
}
