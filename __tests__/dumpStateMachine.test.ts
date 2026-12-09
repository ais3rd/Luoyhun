import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { initSchema } from '../src/db/schema.ts';
import type { BlockNumber, SqliteDb } from '../src/db/schema.ts';
import { commitBlockItems } from '../src/db/repository.ts';
import { BLOCK_DEFINITIONS } from '../src/types/domain.ts';
import { createDumpStateMachine } from '../src/state/dumpStateMachine.ts';
import type { DumpStateMachineDeps } from '../src/state/dumpStateMachine.ts';
import type {
  SpeechListener,
  SpeechService,
} from '../src/services/stt/speechService.ts';

interface HarnessOptions {
  speech?: Partial<SpeechService>;
}

function makeDb(): SqliteDb {
  const db = new DatabaseSync(':memory:') as unknown as SqliteDb;
  initSchema(db);
  return db;
}

function buildHarness(options: HarnessOptions = {}) {
  const db = makeDb();
  const extractCalls: { block: BlockNumber; transcript: string }[] = [];
  let counter = 0;
  let onCompleteCalls = 0;
  let speechListener: SpeechListener | null = null;
  let stopResult = '';

  const baseSpeech: SpeechService = {
    isAvailable: () => true,
    requestPermission: async () => true,
    start: async listener => {
      speechListener = listener;
    },
    stop: async () => stopResult,
    cancel: async () => {
      speechListener = null;
    },
  };

  const speech: SpeechService = {
    isAvailable: options.speech?.isAvailable ?? baseSpeech.isAvailable,
    requestPermission:
      options.speech?.requestPermission ?? baseSpeech.requestPermission,
    start: options.speech?.start ?? baseSpeech.start,
    stop: options.speech?.stop ?? baseSpeech.stop,
    cancel: options.speech?.cancel ?? baseSpeech.cancel,
  };

  const deps: DumpStateMachineDeps = {
    createSession: () => {
      counter += 1;
      const id = `session-${counter}`;
      db.prepare(
        'INSERT INTO dump_sessions (id, started_at, current_block) VALUES (?, ?, 1)',
      ).run(id, '2026-12-09T00:00:00.000Z');
      return id;
    },
    extractBlockItems: async (block, transcript) => {
      extractCalls.push({ block, transcript });
      return transcript.trim() ? [transcript] : [];
    },
    commitBlockItems: (sessionId, block, transcript, items) =>
      commitBlockItems(db, sessionId, block, transcript, items),
    speechService: speech,
    onComplete: () => {
      onCompleteCalls += 1;
    },
  };

  const machine = createDumpStateMachine(deps);

  return {
    db,
    machine,
    extractCalls,
    get onCompleteCalls(): number {
      return onCompleteCalls;
    },
    emitSpeech(update: { transcript: string; isFinal: boolean }): void {
      speechListener?.(update);
    },
    setStopResult(value: string): void {
      stopResult = value;
    },
  };
}

function readItems(db: SqliteDb): { category: string; content: string }[] {
  const rows = db
    .prepare('SELECT category, content FROM captured_items ORDER BY category')
    .all() as { category: string; content: string }[];
  return rows.map(row => ({ category: row.category, content: row.content }));
}

test('starts on block 1 with step label and question', async () => {
  const harness = buildHarness();
  await harness.machine.start();

  const state = harness.machine.getState();
  assert.equal(state.currentBlock, 1);
  assert.equal(state.stepLabel, '1/3');
  assert.equal(state.question, BLOCK_DEFINITIONS[1].question);
  assert.equal(state.phase, 'capturing');
});

test('locking block 1 extracts, persists task items and advances to block 2', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  harness.machine.setTranscript('buy milk');
  await harness.machine.lockAndAdvance();

  const state = harness.machine.getState();
  assert.equal(state.currentBlock, 2);
  assert.equal(state.stepLabel, '2/3');
  assert.deepEqual(state.lockedBlocks, [1]);
  assert.deepEqual(harness.extractCalls, [{ block: 1, transcript: 'buy milk' }]);
  assert.deepEqual(readItems(harness.db), [
    { category: 'task', content: 'buy milk' },
  ]);
});

test('cannot reopen a locked block through back navigation', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  harness.machine.setTranscript('first task');
  await harness.machine.lockAndAdvance();

  assert.equal(harness.machine.getState().currentBlock, 2);
  const allowed = harness.machine.goBack();

  assert.equal(allowed, false);
  assert.equal(harness.machine.getState().currentBlock, 2);
  assert.deepEqual(harness.machine.getState().lockedBlocks, [1]);
});

test('locking block 3 persists every category and completes to OutputScreen', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  harness.machine.setTranscript('task one');
  await harness.machine.lockAndAdvance();
  harness.machine.setTranscript('habit one');
  await harness.machine.lockAndAdvance();
  harness.machine.setTranscript('note one');
  await harness.machine.lockAndAdvance();

  const state = harness.machine.getState();
  assert.equal(state.phase, 'completed');
  assert.equal(harness.onCompleteCalls, 1);
  assert.deepEqual(state.lockedBlocks, [1, 2, 3]);
  assert.deepEqual(readItems(harness.db), [
    { category: 'habit', content: 'habit one' },
    { category: 'note', content: 'note one' },
    { category: 'task', content: 'task one' },
  ]);

  const session = harness.db
    .prepare('SELECT current_block FROM dump_sessions')
    .get() as { current_block: number };
  assert.equal(session.current_block, 4);
});

test('skipping an empty block advances without running extraction', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  await harness.machine.skipBlock();

  const state = harness.machine.getState();
  assert.equal(state.currentBlock, 2);
  assert.deepEqual(state.lockedBlocks, [1]);
  assert.equal(harness.extractCalls.length, 0);
  const count = (
    harness.db
      .prepare('SELECT COUNT(*) AS count FROM captured_items')
      .get() as { count: number }
  ).count;
  assert.equal(count, 0);
});

test('locking a blank block advances without extraction', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  harness.machine.setTranscript('   ');
  await harness.machine.lockAndAdvance();

  assert.equal(harness.machine.getState().currentBlock, 2);
  assert.equal(harness.extractCalls.length, 0);
});

test('denied microphone permission exposes the text fallback', async () => {
  const harness = buildHarness({
    speech: { requestPermission: async () => false },
  });
  await harness.machine.start();
  await harness.machine.startRecording();

  const state = harness.machine.getState();
  assert.equal(state.isRecording, false);
  assert.equal(state.microphoneDenied, true);
  assert.match(state.notice ?? '', /type/i);
});

test('recording streams transcript updates into state', async () => {
  const harness = buildHarness();
  await harness.machine.start();
  await harness.machine.startRecording();
  harness.emitSpeech({ transcript: 'hello world', isFinal: false });

  assert.equal(harness.machine.getState().transcript, 'hello world');
  assert.equal(harness.machine.getState().isRecording, true);

  harness.setStopResult('hello world');
  await harness.machine.stopRecording();
  assert.equal(harness.machine.getState().isRecording, false);
  assert.equal(harness.machine.getState().transcript, 'hello world');
});

test('InputScreen renders no existing item lists', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(
    join(here, '..', 'src', 'screens', 'InputScreen.tsx'),
    'utf8',
  );
  assert.doesNotMatch(source, /ItemSectionList/);
  assert.doesNotMatch(source, /captured_items/);
});
