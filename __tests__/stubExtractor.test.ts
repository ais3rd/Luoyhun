import { test } from 'node:test';
import assert from 'node:assert/strict';

import { stubExtractBlockItems } from '../src/services/llm/stubExtractor.ts';
import { splitTranscriptFallback } from '../src/services/llm/transcriptSplit.ts';

test('stub extractor splits a typed transcript into phrases', () => {
  assert.deepEqual(
    stubExtractBlockItems(1, 'buy milk. call mom and email boss!'),
    ['buy milk', 'call mom', 'email boss'],
  );
});

test('stub extractor returns no items for a blank transcript', () => {
  assert.deepEqual(stubExtractBlockItems(2, '   \n  '), []);
});

test('stub extractor matches the deterministic fallback splitter', () => {
  const transcript = 'one; two, three\nfour then five';
  assert.deepEqual(
    stubExtractBlockItems(3, transcript),
    splitTranscriptFallback(transcript),
  );
});
