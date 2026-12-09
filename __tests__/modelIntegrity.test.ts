import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { verifyModel, MODEL_PATH, MODEL_SHA256 } from '../src/services/llm/modelIntegrity.ts';

function sha256OfFile(path: string): string {
  const hash = createHash('sha256');
  hash.update(readFileSync(path));
  return hash.digest('hex');
}

test('verifyModel passes when the hash matches', () => {
  const dir = mkdtempSync(join(tmpdir(), 'luoyhun-model-'));
  try {
    const path = join(dir, 'model.gguf');
    writeFileSync(path, 'synthetic model bytes');
    const expected = sha256OfFile(path);

    const result = verifyModel(path, expected);

    assert.deepEqual(result, { ok: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyModel refuses a corrupted model without throwing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'luoyhun-model-'));
  try {
    const path = join(dir, 'model.gguf');
    writeFileSync(path, 'tampered bytes');

    const result = verifyModel(path, 'deadbeef'.repeat(8));

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /mismatch/i);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyModel refuses a missing model without throwing', () => {
  const result = verifyModel(join(tmpdir(), 'definitely-missing-luoyhun.gguf'));

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.reason, /read|cannot|no such/i);
  }
});

test('the shipped placeholder hash does not validate any real file', () => {
  assert.match(MODEL_SHA256, /^[0-9a-f]{64}$/);
  const result = verifyModel(MODEL_PATH);
  assert.equal(result.ok, false);
});
