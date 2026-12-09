import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertNoNetworkSttImports,
  findNetworkSttImports,
  scanDirectoryForNetworkSttImports,
} from '../src/services/stt/sttImportGuard.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(HERE, '..', 'src');
const STT_DIR = join(SRC_DIR, 'services', 'stt');
const NEGATIVE_FIXTURE = join(STT_DIR, '__fixtures__', 'network-stt-sample.txt');

test('detects a network-backed STT import', () => {
  const findings = findNetworkSttImports(
    'sample.ts',
    "import { Voice } from '@react-native-voice/voice';",
  );

  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.module, '@react-native-voice/voice');
});

test('detects a network-backed STT require call', () => {
  const findings = findNetworkSttImports(
    'sample.ts',
    "const voice = require('react-native-speech-recognition');",
  );

  assert.equal(findings.length, 1);
});

test('allows on-device / type-only imports', () => {
  const findings = findNetworkSttImports(
    'speechService.ts',
    "import type { SpeechListener } from './speechService.ts';",
  );

  assert.deepEqual(findings, []);
});

test('the whole src tree is free of network-backed STT imports', () => {
  const findings = scanDirectoryForNetworkSttImports(SRC_DIR);

  assert.deepEqual(findings, []);
});

test('the negative fixture trips the guard with a clear message', () => {
  const source = readFileSync(NEGATIVE_FIXTURE, 'utf8');

  const findings = findNetworkSttImports(NEGATIVE_FIXTURE, source);
  assert.ok(findings.length > 0);

  assert.throws(
    () => assertNoNetworkSttImports(NEGATIVE_FIXTURE, source),
    /network-backed STT import detected.*@react-native-voice\/voice/i,
  );
});
