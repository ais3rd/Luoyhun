import { DatabaseSync } from 'node:sqlite';

import { NotImplementedOnNodeError } from './crypto.ts';
import type { SqliteDb } from './schema';

export interface DatabaseFactory {
  open(path: string): SqliteDb;
}

export function createNodeSqliteFactory(): DatabaseFactory {
  return {
    open: path => new DatabaseSync(path) as unknown as SqliteDb,
  };
}

export function createSqlCipherFactory(): DatabaseFactory {
  return {
    open: () => {
      throw new NotImplementedOnNodeError('SQLCipher-encrypted database');
    },
  };
}
