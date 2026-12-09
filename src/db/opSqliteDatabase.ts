import { open } from '@op-engineering/op-sqlite';
import type { Scalar } from '@op-engineering/op-sqlite';

import type { SqliteDb, SqliteStatement, SqliteValue } from './schema';

type OpDb = ReturnType<typeof open>;

function toScalars(params: SqliteValue[]): Scalar[] {
  return params.map(value => (typeof value === 'bigint' ? Number(value) : value));
}

function splitStatements(sql: string): string[] {
  return sql
    .split(';')
    .map(statement => statement.trim())
    .filter(statement => statement.length > 0);
}

class OpSqliteStatement implements SqliteStatement {
  private readonly db: OpDb;
  private readonly sql: string;

  constructor(db: OpDb, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  run(...params: SqliteValue[]): { changes: number | bigint } {
    const result = this.db.executeSync(this.sql, toScalars(params));
    return { changes: result.rowsAffected };
  }

  get(...params: SqliteValue[]): unknown {
    const result = this.db.executeSync(this.sql, toScalars(params));
    return result.rows[0];
  }

  all(...params: SqliteValue[]): unknown[] {
    const result = this.db.executeSync(this.sql, toScalars(params));
    return result.rows;
  }
}

class OpSqliteDatabase implements SqliteDb {
  private readonly db: OpDb;

  constructor(db: OpDb) {
    this.db = db;
  }

  exec(sql: string): void {
    for (const statement of splitStatements(sql)) {
      this.db.executeSync(statement);
    }
  }

  prepare(sql: string): SqliteStatement {
    return new OpSqliteStatement(this.db, sql);
  }
}

export function createOpSqliteDatabase(name = 'luoyhun.db'): SqliteDb {
  return new OpSqliteDatabase(open({ name }));
}

export type { SqliteDb };
