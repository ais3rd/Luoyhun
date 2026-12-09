import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { scanForAudioArtifacts } from '../src/services/stt/audioArtifactScan.ts';

test('scanForAudioArtifacts finds audio files anywhere under the directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'luoyhun-audio-'));
  try {
    const nested = join(dir, 'sessions');
    mkdirSync(nested);
    writeFileSync(join(dir, 'a.wav'), '');
    writeFileSync(join(dir, 'notes.txt'), '');
    writeFileSync(join(dir, 'b.MP3'), '');
    writeFileSync(join(nested, 'c.m4a'), '');
    writeFileSync(join(nested, 'payload.json'), '');

    const found = scanForAudioArtifacts(dir).map(path => basename(path));

    assert.deepEqual(found, ['a.wav', 'b.MP3', 'c.m4a']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('scanForAudioArtifacts returns an empty array for a clean directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'luoyhun-audio-'));
  try {
    writeFileSync(join(dir, 'db.sqlite'), '');
    writeFileSync(join(dir, 'model.gguf'), '');

    assert.deepEqual(scanForAudioArtifacts(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('scanForAudioArtifacts tolerates a missing directory', () => {
  assert.deepEqual(
    scanForAudioArtifacts(join(tmpdir(), 'luoyhun-missing-dir-xyz')),
    [],
  );
});
