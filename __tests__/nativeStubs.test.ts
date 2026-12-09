import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createNodeSqliteFactory,
  createSqlCipherFactory,
} from '../src/db/databaseFactory.ts';
import {
  createSecureStoreKeyStore,
  NotImplementedOnNodeError,
} from '../src/db/crypto.ts';
import { initSchema } from '../src/db/schema.ts';

test('the node sqlite factory opens a working in-memory database', () => {
  const db = createNodeSqliteFactory().open(':memory:');
  initSchema(db);

  const names = (
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
  ).map(row => row.name);

  assert.ok(names.includes('dump_sessions'));
  assert.ok(names.includes('captured_items'));
});

test('the sqlcipher factory refuses to fake encryption', () => {
  assert.throws(
    () => createSqlCipherFactory().open('app.db'),
    NotImplementedOnNodeError,
  );
});

test('the secure-store key store refuses to fake key management on Node', async () => {
  const store = createSecureStoreKeyStore();

  await assert.rejects(() => store.generateKey(), NotImplementedOnNodeError);
  await assert.rejects(() => store.getKey(), NotImplementedOnNodeError);
  await assert.rejects(() => store.deleteKey(), NotImplementedOnNodeError);
});
