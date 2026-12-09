export type SqliteValue = string | number | bigint | null | Uint8Array;

export interface SqliteStatement {
  run(...params: SqliteValue[]): { changes: number | bigint };
  get(...params: SqliteValue[]): unknown;
  all(...params: SqliteValue[]): unknown[];
}

export interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

export type BlockNumber = 1 | 2 | 3;
export type ItemCategory = 'task' | 'habit' | 'note';

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS dump_sessions (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  current_block INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  raw_transcript_b1 TEXT,
  raw_transcript_b2 TEXT,
  raw_transcript_b3 TEXT,
  active_flag INTEGER GENERATED ALWAYS AS (CASE WHEN current_block < 4 THEN 1 ELSE NULL END) VIRTUAL
);

CREATE TABLE IF NOT EXISTS captured_items (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('task', 'habit', 'note')),
  content TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  last_completed_date TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES dump_sessions (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_captured_items_session_id
  ON captured_items (session_id);

CREATE UNIQUE INDEX IF NOT EXISTS ux_dump_sessions_single_active
  ON dump_sessions (active_flag);
`;

export function initSchema(db: SqliteDb): void {
  db.exec(SCHEMA_SQL);
}
